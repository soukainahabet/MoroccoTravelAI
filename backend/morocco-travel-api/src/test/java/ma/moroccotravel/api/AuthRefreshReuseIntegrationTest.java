package ma.moroccotravel.api;

import ma.moroccotravel.api.entity.RefreshToken;
import ma.moroccotravel.api.entity.RevocationReason;
import ma.moroccotravel.api.entity.User;
import ma.moroccotravel.api.repository.RefreshTokenRepository;
import ma.moroccotravel.api.repository.UserRepository;
import ma.moroccotravel.api.security.RefreshTokenCodec;
import org.junit.jupiter.api.RepeatedTest;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Bout en bout sur MySQL (base morocco_travel_db_test) : réutilisation et concurrence des refresh tokens.
 * <p>
 * Volontairement <b>non transactionnel</b> : chaque requête HTTP valide (commit) réellement ses écritures,
 * ce qui permet de prouver que la révocation et l'incrément de token_version survivent à la réponse 401
 * (noRollbackFor). Les données créées (comptes à email unique) sont conservées dans la base de test.
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Import(TestDatabaseGuard.class)
class AuthRefreshReuseIntegrationTest {

    private static final String PASSWORD = "Atlas2026";

    @Autowired
    private MockMvc mockMvc;
    @Autowired
    private ObjectMapper objectMapper;
    @Autowired
    private UserRepository userRepository;
    @Autowired
    private RefreshTokenRepository refreshTokenRepository;
    @Autowired
    private TransactionTemplate transactionTemplate;

    private record Session(String accessToken, String refreshToken, Long userId) {
    }

    private Session register() throws Exception {
        return register(uniqueEmail());
    }

    private static String uniqueEmail() {
        return "reuse-" + UUID.randomUUID() + "@example.ma";
    }

    private Session register(String email) throws Exception {
        MvcResult result = mockMvc.perform(post("/api/auth/register").contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"email": "%s", "password": "%s", "firstName": "Test", "lastName": "Reutilisation"}
                                """.formatted(email, PASSWORD)))
                .andExpect(status().isCreated())
                .andReturn();
        return session(result);
    }

    private Session session(MvcResult result) throws Exception {
        JsonNode json = objectMapper.readTree(result.getResponse().getContentAsString());
        return new Session(json.get("accessToken").asString(), json.get("refreshToken").asString(),
                json.get("user").get("id").asLong());
    }

    private MvcResult refresh(String refreshToken) throws Exception {
        return mockMvc.perform(post("/api/auth/refresh").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"refreshToken\": \"" + refreshToken + "\"}"))
                .andReturn();
    }

    private Session login(String email, String password) throws Exception {
        MvcResult result = mockMvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"email": "%s", "password": "%s"}
                                """.formatted(email, password)))
                .andExpect(status().isOk())
                .andReturn();
        return session(result);
    }

    private void logout(String refreshToken) throws Exception {
        mockMvc.perform(post("/api/auth/logout").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"refreshToken\": \"" + refreshToken + "\"}"))
                .andExpect(status().isNoContent());
    }

    private void assertAccessTokenAccepted(String accessToken, boolean accepted) throws Exception {
        mockMvc.perform(get("/api/users/me").header(HttpHeaders.AUTHORIZATION, "Bearer " + accessToken))
                .andExpect(accepted ? status().isOk() : status().isUnauthorized());
    }

    private RefreshToken committedToken(String rawRefreshToken) {
        String hash = RefreshTokenCodec.hash(rawRefreshToken);
        return transactionTemplate.execute(tx -> refreshTokenRepository.findByTokenHash(hash).orElseThrow());
    }

    /** Lecture dans une transaction neuve : ne voit que ce qui a réellement été validé en base. */
    private int committedTokenVersion(Long userId) {
        return transactionTemplate.execute(tx -> userRepository.findById(userId).map(User::getTokenVersion).orElseThrow());
    }

    private List<RefreshToken> committedTokens(Long userId) {
        return transactionTemplate.execute(tx -> refreshTokenRepository.findAll().stream()
                .filter(token -> token.getUser().getId().equals(userId))
                .toList());
    }

    @Test
    void reuseOfConsumedRefreshToken_returns401_andRevocationsAreCommitted() throws Exception {
        Session first = register();
        MvcResult rotated = refresh(first.refreshToken());
        assertThat(rotated.getResponse().getStatus()).isEqualTo(200);
        Session second = session(rotated);
        assertThat(committedTokenVersion(first.userId())).isZero();

        // Réutilisation du premier refresh token, déjà consommé par la rotation
        MvcResult reuse = refresh(first.refreshToken());

        assertThat(reuse.getResponse().getStatus()).isEqualTo(401);
        assertThat(committedTokenVersion(first.userId())).as("token_version incrémenté malgré la 401").isEqualTo(1);
        assertThat(committedTokens(first.userId()))
                .as("toutes les sessions révoquées malgré la 401")
                .hasSize(2)
                .allSatisfy(token -> assertThat(token.getRevokedAt()).isNotNull());

        // Traçabilité : le token réutilisé garde sa cause (ROTATION) et la date de la première détection ;
        // la session légitime la plus récente a été révoquée par la détection.
        RefreshToken stolen = committedToken(first.refreshToken());
        assertThat(stolen.getRevocationReason()).isEqualTo(RevocationReason.ROTATION);
        assertThat(stolen.getReuseDetectedAt()).isNotNull();
        assertThat(committedToken(second.refreshToken()).getRevocationReason()).isEqualTo(RevocationReason.REUSE_DETECTED);

        // Le refresh token légitime le plus récent et l'access token déjà émis sont désormais refusés
        assertThat(refresh(second.refreshToken()).getResponse().getStatus()).isEqualTo(401);
        mockMvc.perform(get("/api/users/me").header(HttpHeaders.AUTHORIZATION, "Bearer " + second.accessToken()))
                .andExpect(status().isUnauthorized());
        assertThat(committedTokenVersion(first.userId()))
                .as("un token révoqué par la détection n'en déclenche pas une nouvelle").isEqualTo(1);
    }

    /** Décision 4 : après la première détection, le même token volé ne provoque plus qu'une simple 401. */
    @Test
    void repeatedReuseOfSameStolenToken_isASimple401_andDoesNotRevokeTheNewSession() throws Exception {
        String email = uniqueEmail();
        Session first = register(email);
        assertThat(refresh(first.refreshToken()).getResponse().getStatus()).isEqualTo(200);
        assertThat(refresh(first.refreshToken()).getResponse().getStatus()).isEqualTo(401);
        assertThat(committedTokenVersion(first.userId())).isEqualTo(1);
        var firstDetection = committedToken(first.refreshToken()).getReuseDetectedAt();

        // L'utilisateur se reconnecte ; le voleur retente avec le même token, plusieurs fois.
        Session fresh = login(email, PASSWORD);
        for (int attempt = 0; attempt < 3; attempt++) {
            assertThat(refresh(first.refreshToken()).getResponse().getStatus()).isEqualTo(401);
        }

        assertThat(committedTokenVersion(first.userId())).as("aucun nouvel incrément").isEqualTo(1);
        assertThat(committedToken(first.refreshToken()).getReuseDetectedAt())
                .as("date de la première détection conservée").isEqualTo(firstDetection);
        assertThat(committedToken(fresh.refreshToken()).getRevokedAt()).as("nouvelle session intacte").isNull();
        assertAccessTokenAccepted(fresh.accessToken(), true);
        assertThat(refresh(fresh.refreshToken()).getResponse().getStatus()).isEqualTo(200);
    }

    @Test
    void tokenRevokedByLogout_isASimple401_andOtherSessionsSurvive() throws Exception {
        String email = uniqueEmail();
        Session phone = register(email);
        Session laptop = login(email, PASSWORD);

        logout(phone.refreshToken());
        assertThat(refresh(phone.refreshToken()).getResponse().getStatus()).isEqualTo(401);
        assertThat(refresh(phone.refreshToken()).getResponse().getStatus()).isEqualTo(401);

        assertThat(committedToken(phone.refreshToken()).getRevocationReason()).isEqualTo(RevocationReason.LOGOUT);
        assertThat(committedToken(phone.refreshToken()).getReuseDetectedAt()).isNull();
        assertThat(committedTokenVersion(phone.userId())).as("aucune révocation globale").isZero();
        assertAccessTokenAccepted(laptop.accessToken(), true);
        assertThat(refresh(laptop.refreshToken()).getResponse().getStatus()).isEqualTo(200);
    }

    /** Scénario M1 : changement de mot de passe sur un appareil, ancien token présenté plus tard par un autre. */
    @Test
    void tokenRevokedByPasswordChange_isASimple401_andTheNewSessionSurvives() throws Exception {
        String email = uniqueEmail();
        Session phone = register(email);
        Session laptop = login(email, PASSWORD);
        String newPassword = "Sahara2027";

        mockMvc.perform(put("/api/users/me/password")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + phone.accessToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"currentPassword": "%s", "newPassword": "%s"}
                                """.formatted(PASSWORD, newPassword)))
                .andExpect(status().isNoContent());
        assertThat(committedTokenVersion(phone.userId())).as("access tokens invalidés").isEqualTo(1);
        Session phoneAgain = login(email, newPassword);

        // Le portable présente son ancien refresh token, révoqué par le changement de mot de passe
        assertThat(refresh(laptop.refreshToken()).getResponse().getStatus()).isEqualTo(401);

        assertThat(committedToken(laptop.refreshToken()).getRevocationReason())
                .isEqualTo(RevocationReason.PASSWORD_CHANGE);
        assertThat(committedTokenVersion(phone.userId())).as("pas de nouvel incrément").isEqualTo(1);
        assertAccessTokenAccepted(phoneAgain.accessToken(), true);
        assertThat(refresh(phoneAgain.refreshToken()).getResponse().getStatus()).isEqualTo(200);
    }

    @Test
    void normalRotation_keepsAccessTokenValid_andDoesNotIncrementVersion() throws Exception {
        Session first = register();
        Session second = session(refresh(first.refreshToken()));

        mockMvc.perform(get("/api/users/me").header(HttpHeaders.AUTHORIZATION, "Bearer " + second.accessToken()))
                .andExpect(status().isOk());
        assertThat(committedTokenVersion(first.userId())).isZero();
    }

    /** Deux rafraîchissements simultanés du même token : exactement un succès, l'autre traité comme une réutilisation. */
    @RepeatedTest(5)
    void concurrentRefreshWithSameToken_onlyOneSucceeds() throws Exception {
        Session session = register();
        CountDownLatch start = new CountDownLatch(1);
        ExecutorService pool = Executors.newFixedThreadPool(2);
        try {
            Callable<Integer> call = () -> {
                start.await();
                return refresh(session.refreshToken()).getResponse().getStatus();
            };
            List<Future<Integer>> futures = new ArrayList<>(List.of(pool.submit(call), pool.submit(call)));
            start.countDown();
            List<Integer> statuses = new ArrayList<>();
            for (Future<Integer> future : futures) {
                statuses.add(future.get(30, TimeUnit.SECONDS));
            }

            assertThat(statuses).containsExactlyInAnyOrder(200, 401);
            assertThat(committedTokenVersion(session.userId())).isEqualTo(1);
            assertThat(committedTokens(session.userId()))
                    .as("aucune session ne survit : celle du gagnant est révoquée par la détection")
                    .allSatisfy(token -> assertThat(token.getRevokedAt()).isNotNull());
        } finally {
            pool.shutdownNow();
        }
    }
}
