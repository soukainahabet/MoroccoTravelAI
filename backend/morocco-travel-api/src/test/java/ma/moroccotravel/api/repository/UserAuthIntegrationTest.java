package ma.moroccotravel.api.repository;

import ma.moroccotravel.api.TestDatabaseGuard;
import ma.moroccotravel.api.entity.RefreshToken;
import ma.moroccotravel.api.entity.RevocationReason;
import ma.moroccotravel.api.entity.RoleName;
import ma.moroccotravel.api.entity.User;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.data.jpa.test.autoconfigure.DataJpaTest;
import org.springframework.boot.jdbc.test.autoconfigure.AutoConfigureTestDatabase;
import org.springframework.boot.jpa.test.autoconfigure.TestEntityManager;
import org.springframework.context.annotation.Import;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.test.context.ActiveProfiles;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/**
 * Vérifie sur MySQL (base morocco_travel_db_test, schéma posé par Flyway, validé par Hibernate)
 * les tables users / roles / user_roles / refresh_tokens, dont les causes de révocation et contraintes CHECK de V10.
 * Transactionnel : rollback après chaque test.
 */
@DataJpaTest
@ActiveProfiles("test")
@Import(TestDatabaseGuard.class)
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
class UserAuthIntegrationTest {

    private final String email = "it-" + UUID.randomUUID() + "@example.ma";

    @Autowired
    private UserRepository userRepository;
    @Autowired
    private RoleRepository roleRepository;
    @Autowired
    private RefreshTokenRepository refreshTokenRepository;
    @Autowired
    private TestEntityManager entityManager;

    private User newUser(String mail) {
        User user = new User();
        user.setEmail(mail);
        user.setPasswordHash("$2a$10$hashfactice");
        user.setFirstName("Test");
        user.setLastName("Integration");
        user.getRoles().add(roleRepository.findByName(RoleName.USER).orElseThrow());
        return user;
    }

    private RefreshToken newToken(User user, String hash, Instant expiresAt) {
        RefreshToken token = new RefreshToken();
        token.setUser(user);
        token.setTokenHash(hash);
        token.setExpiresAt(expiresAt);
        return refreshTokenRepository.save(token);
    }

    /** Empreinte unique de 64 caractères (longueur de la colonne token_hash). */
    private static String randomHash() {
        return (UUID.randomUUID().toString() + UUID.randomUUID()).replace("-", "");
    }

    @Test
    void referenceRolesAreSeededByMigration() {
        assertThat(roleRepository.findByName(RoleName.USER)).isPresent();
        assertThat(roleRepository.findByName(RoleName.ADMIN)).isPresent();
    }

    @Test
    void savedUser_isFoundByEmailWithRolesAndTimestamps() {
        userRepository.saveAndFlush(newUser(email));
        entityManager.clear();

        User found = userRepository.findByEmail(email).orElseThrow();

        assertThat(found.hasRole(RoleName.USER)).isTrue();
        assertThat(found.isEnabled()).isTrue();
        assertThat(found.getTokenVersion()).isZero();
        assertThat(found.getCreatedAt()).isNotNull();
        assertThat(userRepository.existsByEmail(email)).isTrue();
    }

    @Test
    void emailIsUnique() {
        userRepository.saveAndFlush(newUser(email));

        assertThatThrownBy(() -> userRepository.saveAndFlush(newUser(email)))
                .isInstanceOf(DataIntegrityViolationException.class);
    }

    @Test
    void revokeAllActiveByUserId_revokesOnlyActiveTokensOfThatUser() {
        Instant now = Instant.now().truncatedTo(ChronoUnit.MICROS);
        User user = userRepository.saveAndFlush(newUser(email));
        User other = userRepository.saveAndFlush(newUser("other-" + email));
        newToken(user, UUID.randomUUID().toString().replace("-", "") + "a1", now.plusSeconds(3600));
        newToken(user, UUID.randomUUID().toString().replace("-", "") + "b2", now.plusSeconds(3600));
        RefreshToken otherToken = newToken(other, UUID.randomUUID().toString().replace("-", "") + "c3", now.plusSeconds(3600));

        int revoked = refreshTokenRepository.revokeAllActiveByUserId(user.getId(), now, RevocationReason.PASSWORD_CHANGE);
        entityManager.clear();

        assertThat(revoked).isEqualTo(2);
        assertThat(refreshTokenRepository.findById(otherToken.getId()).orElseThrow().getRevokedAt()).isNull();
    }

    @Test
    void revocations_storeTheirReason_andNeverOverwriteAnEarlierOne() {
        Instant now = Instant.now().truncatedTo(ChronoUnit.MICROS);
        User user = userRepository.saveAndFlush(newUser(email));
        RefreshToken loggedOut = newToken(user, randomHash(), now.plusSeconds(3600));
        RefreshToken active = newToken(user, randomHash(), now.plusSeconds(3600));
        entityManager.flush();

        assertThat(refreshTokenRepository.revokeIfActive(loggedOut.getId(), now, RevocationReason.LOGOUT)).isEqualTo(1);
        assertThat(refreshTokenRepository.revokeAllActiveByUserId(user.getId(), now, RevocationReason.ROLE_CHANGE))
                .as("seul le token encore actif est révoqué").isEqualTo(1);
        entityManager.clear();

        RefreshToken reloadedLoggedOut = refreshTokenRepository.findById(loggedOut.getId()).orElseThrow();
        RefreshToken reloadedActive = refreshTokenRepository.findById(active.getId()).orElseThrow();
        assertThat(reloadedLoggedOut.getRevocationReason()).isEqualTo(RevocationReason.LOGOUT);
        assertThat(reloadedLoggedOut.getRevokedAt()).isEqualTo(now);
        assertThat(reloadedActive.getRevocationReason()).isEqualTo(RevocationReason.ROLE_CHANGE);
        assertThat(reloadedActive.getReuseDetectedAt()).isNull();
    }

    @Test
    void markReuseDetected_marksOnlyRotatedTokens_andOnlyOnce() {
        Instant now = Instant.now().truncatedTo(ChronoUnit.MICROS);
        User user = userRepository.saveAndFlush(newUser(email));
        RefreshToken rotated = newToken(user, randomHash(), now.plusSeconds(3600));
        RefreshToken loggedOut = newToken(user, randomHash(), now.plusSeconds(3600));
        RefreshToken stillActive = newToken(user, randomHash(), now.plusSeconds(3600));
        entityManager.flush();
        refreshTokenRepository.revokeIfActive(rotated.getId(), now, RevocationReason.ROTATION);
        refreshTokenRepository.revokeIfActive(loggedOut.getId(), now, RevocationReason.LOGOUT);

        assertThat(refreshTokenRepository.markReuseDetected(rotated.getId(), now)).as("première détection").isEqualTo(1);
        assertThat(refreshTokenRepository.markReuseDetected(rotated.getId(), now.plusSeconds(60)))
                .as("détection déjà enregistrée").isZero();
        assertThat(refreshTokenRepository.markReuseDetected(loggedOut.getId(), now)).as("cause non suspecte").isZero();
        assertThat(refreshTokenRepository.markReuseDetected(stillActive.getId(), now)).as("token actif").isZero();
        entityManager.clear();

        assertThat(refreshTokenRepository.findById(rotated.getId()).orElseThrow().getReuseDetectedAt())
                .as("la date de la première détection est conservée").isEqualTo(now);
        assertThat(refreshTokenRepository.findById(loggedOut.getId()).orElseThrow().getReuseDetectedAt()).isNull();
    }

    @Test
    void migrationV10_rejectsRevokedTokenWithoutReason() {
        Instant now = Instant.now().truncatedTo(ChronoUnit.MICROS);
        RefreshToken withoutReason = revokedToken(userRepository.saveAndFlush(newUser(email)), now, null);

        assertThatThrownBy(() -> refreshTokenRepository.saveAndFlush(withoutReason))
                .as("chk_refresh_token_reason").isInstanceOf(DataIntegrityViolationException.class);
    }

    @Test
    void migrationV10_rejectsReuseMarkOnTokenNotRevokedByRotation() {
        Instant now = Instant.now().truncatedTo(ChronoUnit.MICROS);
        RefreshToken markedLogout = revokedToken(userRepository.saveAndFlush(newUser(email)), now, RevocationReason.LOGOUT);
        markedLogout.setReuseDetectedAt(now);

        assertThatThrownBy(() -> refreshTokenRepository.saveAndFlush(markedLogout))
                .as("chk_refresh_token_reuse").isInstanceOf(DataIntegrityViolationException.class);
    }

    private static RefreshToken revokedToken(User user, Instant now, RevocationReason reason) {
        RefreshToken token = new RefreshToken();
        token.setUser(user);
        token.setTokenHash(randomHash());
        token.setExpiresAt(now.plusSeconds(3600));
        token.setRevokedAt(now);
        token.setRevocationReason(reason);
        return token;
    }

    @Test
    void incrementTokenVersion_isAtomicAndNeverOverwrittenByAStaleEntity() {
        User user = userRepository.saveAndFlush(newUser(email));

        assertThat(userRepository.incrementTokenVersion(user.getId(), Instant.now())).isEqualTo(1);
        assertThat(userRepository.incrementTokenVersion(user.getId(), Instant.now())).isEqualTo(1);
        // L'entité en mémoire a toujours tokenVersion = 0 : la sauver ne doit pas écraser la valeur en base.
        user.setFirstName("Modifie");
        user.setTokenVersion(0);
        userRepository.saveAndFlush(user);
        entityManager.clear();

        User reloaded = userRepository.findById(user.getId()).orElseThrow();
        assertThat(reloaded.getTokenVersion()).isEqualTo(2);
        assertThat(reloaded.getFirstName()).isEqualTo("Modifie");
    }

    @Test
    void revokeIfActive_consumesATokenOnlyOnce() {
        Instant now = Instant.now().truncatedTo(ChronoUnit.MICROS);
        User user = userRepository.saveAndFlush(newUser(email));
        RefreshToken token = newToken(user, UUID.randomUUID().toString().replace("-", "") + "d4", now.plusSeconds(3600));

        assertThat(refreshTokenRepository.revokeIfActive(token.getId(), now, RevocationReason.ROTATION)).isEqualTo(1);
        assertThat(refreshTokenRepository.revokeIfActive(token.getId(), now, RevocationReason.LOGOUT)).isZero();
        entityManager.clear();
        assertThat(refreshTokenRepository.findById(token.getId()).orElseThrow().getRevocationReason())
                .as("la cause de la première révocation est conservée").isEqualTo(RevocationReason.ROTATION);
    }

    @Test
    void findByTokenHash_loadsUserAndRoles() {
        User user = userRepository.saveAndFlush(newUser(email));
        String hash = UUID.randomUUID().toString().replace("-", "") + UUID.randomUUID().toString().replace("-", "");
        newToken(user, hash, Instant.now().plusSeconds(3600));
        entityManager.flush();
        entityManager.clear();

        RefreshToken found = refreshTokenRepository.findByTokenHash(hash).orElseThrow();

        assertThat(found.getUser().getEmail()).isEqualTo(email);
        assertThat(found.getUser().hasRole(RoleName.USER)).isTrue();
    }
}
