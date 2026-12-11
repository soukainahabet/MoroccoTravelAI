package ma.moroccotravel.api.controller;

import ma.moroccotravel.api.config.CorsConfig;
import ma.moroccotravel.api.config.SecurityConfig;
import ma.moroccotravel.api.dto.AccommodationResponse;
import ma.moroccotravel.api.dto.DestinationSummary;
import ma.moroccotravel.api.dto.PageResponse;
import ma.moroccotravel.api.entity.AccommodationType;
import ma.moroccotravel.api.entity.ListingStatus;
import ma.moroccotravel.api.entity.Role;
import ma.moroccotravel.api.entity.RoleName;
import ma.moroccotravel.api.entity.User;
import ma.moroccotravel.api.repository.UserRepository;
import ma.moroccotravel.api.security.JwtProperties;
import ma.moroccotravel.api.security.JwtTokenService;
import ma.moroccotravel.api.security.JwtUserAuthenticationConverter;
import ma.moroccotravel.api.security.RestSecurityErrorHandler;
import ma.moroccotravel.api.service.AccommodationService;
import ma.moroccotravel.api.service.ActivityService;
import ma.moroccotravel.api.service.EventService;
import ma.moroccotravel.api.service.ListingAdminService;
import ma.moroccotravel.api.service.ListingCatalogService;
import ma.moroccotravel.api.service.MediaService;
import ma.moroccotravel.api.service.RestaurantService;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.NimbusJwtEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import javax.crypto.KeyGenerator;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import java.util.stream.Stream;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.endsWith;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyBoolean;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.head;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.options;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Règles d'accès du catalogue avec le flux JWT RÉEL : token signé par la clé de l'application
 * ({@link JwtTokenService}), décodé et validé par le serveur de ressources (signature, émetteur, expiration), puis
 * converti par le vrai {@link JwtUserAuthenticationConverter} (compte actif, version, rôles relus en base).
 * Seul {@link UserRepository} est simulé : aucun post-processeur jwt() ne contourne le convertisseur ici.
 */
@WebMvcTest({AccommodationController.class, RestaurantController.class, ActivityController.class,
        EventController.class, MediaController.class, AdminListingController.class})
@ActiveProfiles("test")
@Import({SecurityConfig.class, CorsConfig.class, RestSecurityErrorHandler.class, JwtUserAuthenticationConverter.class})
class CatalogSecurityTest {

    /** Origine autorisée par application-test.properties (app.cors.allowed-origins). */
    private static final String ANGULAR_ORIGIN = "http://localhost:4200";
    private static final String UNKNOWN_ORIGIN = "http://evil.example";
    private static final String BASE = """
            "destinationId": 1, "name": "Test", "description": "Description"\
            """;
    private static final String ACCOMMODATION_BODY = "{" + BASE + ", \"accommodationType\": \"RIAD\"}";
    private static final String MEDIA_BODY = "{\"mediaType\": \"IMAGE\", \"url\": \"https://example.ma/photo.jpg\"}";

    @Autowired
    private MockMvc mockMvc;
    @Autowired
    private JwtEncoder jwtEncoder;
    @Autowired
    private JwtProperties jwtProperties;

    @MockitoBean
    private AccommodationService accommodationService;
    @MockitoBean
    private RestaurantService restaurantService;
    @MockitoBean
    private ActivityService activityService;
    @MockitoBean
    private EventService eventService;
    @MockitoBean
    private MediaService mediaService;
    @MockitoBean
    private ListingAdminService listingAdminService;
    /** Lu par le vrai JwtUserAuthenticationConverter à chaque requête portant un token valide. */
    @MockitoBean
    private UserRepository userRepository;

    /** Chaque route d'écriture du catalogue avec un corps VALIDE : un refus ne peut venir que de la sécurité. */
    static Stream<Arguments> writableRoutes() {
        return Stream.of(
                Arguments.of("/api/accommodations", ACCOMMODATION_BODY),
                Arguments.of("/api/restaurants", "{" + BASE + "}"),
                Arguments.of("/api/activities", "{" + BASE + ", \"activityCategory\": \"MUSEUM\"}"),
                Arguments.of("/api/events", "{" + BASE + ", \"eventCategory\": \"FESTIVAL\","
                        + " \"startDate\": \"2027-06-20\", \"endDate\": \"2027-06-22\"}"));
    }

    // ---------- Comptes et vrais tokens ----------

    /** Compte actif (version de jetons 0), NON déclaré au dépôt simulé. */
    private static User newUser(Long id, RoleName... roles) {
        User user = new User();
        user.setId(id);
        user.setEmail("compte" + id + "@example.ma");
        for (RoleName roleName : roles) {
            Role role = new Role();
            role.setName(roleName);
            user.getRoles().add(role);
        }
        return user;
    }

    /** Compte tel qu'il est en base, renvoyé au convertisseur JWT. */
    private User account(Long id, RoleName... roles) {
        User user = newUser(id, roles);
        when(userRepository.findWithRolesById(id)).thenReturn(Optional.of(user));
        return user;
    }

    /** En-tête Authorization avec un vrai token signé par la clé de l'application, comme après un login. */
    private String bearer(User user) {
        return bearer(jwtEncoder, Clock.systemUTC(), user);
    }

    private String bearer(JwtEncoder encoder, Clock clock, User user) {
        return "Bearer " + new JwtTokenService(encoder, jwtProperties, clock).createAccessToken(user).value();
    }

    private String userToken() {
        return bearer(account(7L, RoleName.USER));
    }

    private String adminToken() {
        return bearer(account(1L, RoleName.USER, RoleName.ADMIN));
    }

    private MockHttpServletRequestBuilder json(MockHttpServletRequestBuilder builder, String body) {
        return builder.contentType(MediaType.APPLICATION_JSON).content(body);
    }

    private static AccommodationResponse accommodation(Long id) {
        return new AccommodationResponse(id, new DestinationSummary(1L, "Marrakech", "Marrakech", "Marrakech-Safi"),
                "Riad Test", "Description", null, null, null, null, ListingStatus.ACTIVE, AccommodationType.RIAD,
                null, null, null, null, null, null);
    }

    @SuppressWarnings({"rawtypes", "unchecked"})
    private ListingCatalogService serviceFor(String route) {
        return switch (route) {
            case "/api/accommodations" -> accommodationService;
            case "/api/restaurants" -> restaurantService;
            case "/api/activities" -> activityService;
            case "/api/events" -> eventService;
            default -> throw new IllegalArgumentException(route);
        };
    }

    @SuppressWarnings("unchecked")
    private void verifyNoWrite(String route) {
        ListingCatalogService<?, ?, ?> service = serviceFor(route);
        verify(service, never()).create(any());
        verify(service, never()).update(anyLong(), any());
        verify(service, never()).delete(anyLong());
    }

    /** 401 au format ApiError, sans en-tête WWW-Authenticate ni détail sur le token ou la cause du refus. */
    private static void assertUnauthorizedApiError(ResultActions result, String path) throws Exception {
        result.andExpect(status().isUnauthorized())
                .andExpect(header().doesNotExist(HttpHeaders.WWW_AUTHENTICATE))
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
                .andExpect(jsonPath("$.timestamp").exists())
                .andExpect(jsonPath("$.status").value(401))
                .andExpect(jsonPath("$.error").value("Unauthorized"))
                .andExpect(jsonPath("$.message").value("Authentification requise"))
                .andExpect(jsonPath("$.path").value(path))
                .andExpect(jsonPath("$.fieldErrors").doesNotExist());
        assertThat(result.andReturn().getResponse().getContentAsString())
                .doesNotContainIgnoringCase("jwt")
                .doesNotContainIgnoringCase("expired")
                .doesNotContainIgnoringCase("signature")
                .doesNotContain("Bearer")
                .doesNotContain("eyJ"); // début de tout token JWT encodé
    }

    // ---------- Lecture publique : sans token, token invalide, expiré, compte désactivé ----------

    @Test
    void publicGet_withoutToken_isAllowed() throws Exception {
        when(accommodationService.search(any(), any(), any(), any(), anyBoolean(), any()))
                .thenReturn(new PageResponse<>(List.of(accommodation(3L)), 0, 10, 1, 1, true, true));

        mockMvc.perform(get("/api/accommodations"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].name").value("Riad Test"));
        verify(accommodationService).search(any(), any(), any(), any(), eq(false), any());
        verifyNoInteractions(userRepository);
    }

    @Test
    void publicGet_withMalformedToken_returns401() throws Exception {
        assertUnauthorizedApiError(mockMvc.perform(get("/api/accommodations")
                .header(HttpHeaders.AUTHORIZATION, "Bearer ceci-n-est-pas-un-jwt")), "/api/accommodations");
        verifyNoInteractions(userRepository, accommodationService);
    }

    @Test
    void publicGet_withTokenSignedByAnotherKey_returns401() throws Exception {
        KeyGenerator generator = KeyGenerator.getInstance("HmacSHA256");
        generator.init(256);
        JwtEncoder foreignEncoder = NimbusJwtEncoder.withSecretKey(generator.generateKey())
                .algorithm(MacAlgorithm.HS256).build();
        String forged = bearer(foreignEncoder, Clock.systemUTC(), newUser(1L, RoleName.USER, RoleName.ADMIN));

        assertUnauthorizedApiError(mockMvc.perform(get("/api/restaurants/1")
                .header(HttpHeaders.AUTHORIZATION, forged)), "/api/restaurants/1");
        // Refus par le décodeur (signature), avant toute lecture du compte
        verifyNoInteractions(userRepository, restaurantService);
    }

    @Test
    void publicGet_withExpiredToken_returns401() throws Exception {
        // Émis il y a 1 h avec la vraie clé : expiré depuis 45 min (durée de vie 15 min, tolérance du décodeur 60 s)
        Clock oneHourAgo = Clock.fixed(Instant.now().minus(Duration.ofHours(1)), ZoneOffset.UTC);
        String expired = bearer(jwtEncoder, oneHourAgo, newUser(7L, RoleName.USER));

        assertUnauthorizedApiError(mockMvc.perform(get("/api/activities")
                .header(HttpHeaders.AUTHORIZATION, expired)), "/api/activities");
        // Refus par le décodeur (expiration), avant toute lecture du compte
        verifyNoInteractions(userRepository, activityService);
    }

    @Test
    void publicGet_withTokenOfDisabledAccount_returns401() throws Exception {
        User user = account(9L, RoleName.USER);
        String token = bearer(user);
        user.setEnabled(false); // compte désactivé après l'émission du token

        assertUnauthorizedApiError(mockMvc.perform(get("/api/events/1")
                .header(HttpHeaders.AUTHORIZATION, token)), "/api/events/1");
        verify(userRepository).findWithRolesById(9L); // refus décidé par le vrai convertisseur, après lecture en base
        verifyNoInteractions(eventService);
    }

    // ---------- Écriture du catalogue : anonyme 401, USER 403, ADMIN autorisé ----------

    @ParameterizedTest(name = "{0}")
    @MethodSource("writableRoutes")
    void anonymousWrite_returns401Json(String route, String body) throws Exception {
        for (MockHttpServletRequestBuilder request : new MockHttpServletRequestBuilder[]{
                json(post(route), body), json(put(route + "/1"), body), delete(route + "/1")}) {
            mockMvc.perform(request)
                    .andExpect(status().isUnauthorized())
                    .andExpect(header().doesNotExist(HttpHeaders.WWW_AUTHENTICATE))
                    .andExpect(jsonPath("$.status").value(401));
        }
        verifyNoWrite(route);
        verifyNoInteractions(userRepository); // sans token, aucun compte lu : refus par la règle d'accès seule
    }

    @ParameterizedTest(name = "{0}")
    @MethodSource("writableRoutes")
    void userWrite_withRealToken_returns403(String route, String body) throws Exception {
        String token = userToken();
        for (MockHttpServletRequestBuilder request : new MockHttpServletRequestBuilder[]{
                json(post(route), body), json(put(route + "/1"), body), delete(route + "/1")}) {
            mockMvc.perform(request.header(HttpHeaders.AUTHORIZATION, token))
                    .andExpect(status().isForbidden())
                    .andExpect(jsonPath("$.status").value(403));
        }
        verifyNoWrite(route);
    }

    @SuppressWarnings("unchecked")
    @ParameterizedTest(name = "{0}")
    @MethodSource("writableRoutes")
    void adminWrite_withRealToken_reachesService(String route, String body) throws Exception {
        String token = adminToken();

        mockMvc.perform(json(put(route + "/1"), body).header(HttpHeaders.AUTHORIZATION, token))
                .andExpect(status().isOk());
        mockMvc.perform(delete(route + "/1").header(HttpHeaders.AUTHORIZATION, token))
                .andExpect(status().isNoContent());

        ListingCatalogService<?, ?, ?> service = serviceFor(route);
        verify(service).update(eq(1L), any());
        verify(service).delete(1L);
    }

    @Test
    void adminCreate_withRealToken_returns201WithLocation() throws Exception {
        when(accommodationService.create(any())).thenReturn(accommodation(42L));

        mockMvc.perform(json(post("/api/accommodations"), ACCOMMODATION_BODY)
                        .header(HttpHeaders.AUTHORIZATION, adminToken()))
                .andExpect(status().isCreated())
                .andExpect(header().string(HttpHeaders.LOCATION, endsWith("/api/accommodations/42")))
                .andExpect(jsonPath("$.id").value(42));
        verify(accommodationService).create(any());
    }

    @Test
    void adminRoleInTokenButNotInDatabase_returns403() throws Exception {
        User demoted = account(1L, RoleName.USER, RoleName.ADMIN);
        String token = bearer(demoted);
        demoted.getRoles().removeIf(role -> role.getName() == RoleName.ADMIN); // rôle retiré après l'émission

        mockMvc.perform(delete("/api/accommodations/1").header(HttpHeaders.AUTHORIZATION, token))
                .andExpect(status().isForbidden());
        verify(accommodationService, never()).delete(anyLong());
    }

    @Test
    void disabledAdminAccount_returns401() throws Exception {
        User admin = account(1L, RoleName.USER, RoleName.ADMIN);
        String token = bearer(admin);
        admin.setEnabled(false);

        mockMvc.perform(delete("/api/events/1").header(HttpHeaders.AUTHORIZATION, token))
                .andExpect(status().isUnauthorized());
        verify(eventService, never()).delete(anyLong());
    }

    @Test
    void unmappedMethod_patch_isStillProtected() throws Exception {
        mockMvc.perform(json(patch("/api/accommodations/1"), "{}"))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(json(patch("/api/accommodations/1"), "{}").header(HttpHeaders.AUTHORIZATION, userToken()))
                .andExpect(status().isForbidden());
    }

    // ---------- Médias : écriture réservée à l'ADMIN ----------

    @Test
    void mediaWrite_anonymous401_user403_withRealToken() throws Exception {
        MockHttpServletRequestBuilder[] anonymous = {
                json(post("/api/listings/1/media"), MEDIA_BODY), json(post("/api/destinations/1/media"), MEDIA_BODY),
                json(put("/api/media/1"), MEDIA_BODY), delete("/api/media/1")};
        for (MockHttpServletRequestBuilder request : anonymous) {
            mockMvc.perform(request).andExpect(status().isUnauthorized());
        }
        verifyNoInteractions(userRepository);

        String token = userToken();
        MockHttpServletRequestBuilder[] asUser = {
                json(post("/api/listings/1/media"), MEDIA_BODY), json(post("/api/destinations/1/media"), MEDIA_BODY),
                json(put("/api/media/1"), MEDIA_BODY), delete("/api/media/1")};
        for (MockHttpServletRequestBuilder request : asUser) {
            mockMvc.perform(request.header(HttpHeaders.AUTHORIZATION, token)).andExpect(status().isForbidden());
        }
        verifyNoInteractions(mediaService);
    }

    // ---------- Routes /api/admin/** ----------

    @Test
    void adminListings_requireAdminRole_withRealToken() throws Exception {
        String statusBody = "{\"status\": \"INACTIVE\"}";

        mockMvc.perform(get("/api/admin/listings")).andExpect(status().isUnauthorized());
        mockMvc.perform(json(put("/api/admin/listings/1/status"), statusBody)).andExpect(status().isUnauthorized());

        String user = userToken();
        mockMvc.perform(get("/api/admin/listings").header(HttpHeaders.AUTHORIZATION, user))
                .andExpect(status().isForbidden());
        mockMvc.perform(json(put("/api/admin/listings/1/status"), statusBody).header(HttpHeaders.AUTHORIZATION, user))
                .andExpect(status().isForbidden());
        verifyNoInteractions(listingAdminService);

        mockMvc.perform(get("/api/admin/listings").header(HttpHeaders.AUTHORIZATION, adminToken()))
                .andExpect(status().isOk());
        verify(listingAdminService).findAll(any(), any(), any(), any());
    }

    // ---------- Lecture par l'ADMIN : indicateur transmis au service ----------

    /** Vérifie seulement que le contrôleur transmet admin = true ; le filtrage des INACTIVE est testé côté service. */
    @Test
    void adminRead_withRealToken_passesAdminFlagToService() throws Exception {
        mockMvc.perform(get("/api/accommodations").header(HttpHeaders.AUTHORIZATION, adminToken()))
                .andExpect(status().isOk());
        verify(accommodationService).search(any(), any(), any(), any(), eq(true), any());
    }

    // ---------- HEAD : même règle que GET, traité par le handler GET ----------

    /**
     * HEAD est servi par le handler GET : même statut, même type de contenu, même appel au service.
     * L'absence de corps n'est PAS vérifiable ici : avec Servlet 6.1 / Tomcat 11, HttpServlet#doHead appelle doGet
     * sans envelopper la réponse ; c'est le connecteur HTTP du conteneur qui n'émet pas le corps, et MockMvc n'a pas
     * de connecteur. Une assertion « corps vide » y serait fausse (vérification sur serveur réel : curl -I).
     */
    @Test
    void head_isServedByGetHandler_withSameStatusAndContentType() throws Exception {
        when(accommodationService.findById(anyLong(), anyBoolean())).thenReturn(accommodation(5L));

        // Référence : le GET renvoie un vrai corps JSON non vide
        mockMvc.perform(get("/api/accommodations/5"))
                .andExpect(status().isOk())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
                .andExpect(jsonPath("$.name").value("Riad Test"));
        mockMvc.perform(head("/api/accommodations/5"))
                .andExpect(status().isOk())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON));

        verify(accommodationService, times(2)).findById(5L, false);
        verifyNoInteractions(userRepository);
    }

    @ParameterizedTest(name = "{0}")
    @ValueSource(strings = {"/api/accommodations", "/api/restaurants/1", "/api/activities", "/api/events/1",
            "/api/listings/1/media"})
    void anonymousHead_isAllowedLikeGet(String route) throws Exception {
        // Sans la règle HEAD, ces requêtes tomberaient sur la règle ADMIN (401)
        mockMvc.perform(head(route)).andExpect(status().isOk());
        verifyNoInteractions(userRepository);
    }

    // ---------- CORS ----------

    @ParameterizedTest(name = "{0}")
    @ValueSource(strings = {"/api/accommodations", "/api/restaurants/1", "/api/activities/1", "/api/events",
            "/api/listings/1/media", "/api/media/1"})
    void corsPreflight_isAnsweredWithoutAuthentication(String route) throws Exception {
        mockMvc.perform(options(route)
                        .header(HttpHeaders.ORIGIN, ANGULAR_ORIGIN)
                        .header(HttpHeaders.ACCESS_CONTROL_REQUEST_METHOD, "PUT")
                        .header(HttpHeaders.ACCESS_CONTROL_REQUEST_HEADERS, "authorization,content-type"))
                .andExpect(status().isOk())
                .andExpect(header().string(HttpHeaders.ACCESS_CONTROL_ALLOW_ORIGIN, ANGULAR_ORIGIN))
                .andExpect(header().string(HttpHeaders.ACCESS_CONTROL_ALLOW_METHODS, containsString("PUT")));
        verifyNoInteractions(userRepository, accommodationService, restaurantService, activityService, eventService,
                mediaService);
    }

    @Test
    void corsHead_preflightAndActualRequest_fromAngularOrigin() throws Exception {
        mockMvc.perform(options("/api/accommodations")
                        .header(HttpHeaders.ORIGIN, ANGULAR_ORIGIN)
                        .header(HttpHeaders.ACCESS_CONTROL_REQUEST_METHOD, "HEAD")
                        .header(HttpHeaders.ACCESS_CONTROL_REQUEST_HEADERS, "authorization"))
                .andExpect(status().isOk())
                .andExpect(header().string(HttpHeaders.ACCESS_CONTROL_ALLOW_ORIGIN, ANGULAR_ORIGIN))
                .andExpect(header().string(HttpHeaders.ACCESS_CONTROL_ALLOW_METHODS, containsString("HEAD")));

        // Requête HEAD réelle depuis Angular : refusée par CORS (403) si HEAD n'est pas une méthode autorisée
        mockMvc.perform(head("/api/accommodations").header(HttpHeaders.ORIGIN, ANGULAR_ORIGIN))
                .andExpect(status().isOk())
                .andExpect(header().string(HttpHeaders.ACCESS_CONTROL_ALLOW_ORIGIN, ANGULAR_ORIGIN));
    }

    @Test
    void cors_unknownOrigin_isRejected_forPreflightAndActualRequest() throws Exception {
        mockMvc.perform(options("/api/accommodations")
                        .header(HttpHeaders.ORIGIN, UNKNOWN_ORIGIN)
                        .header(HttpHeaders.ACCESS_CONTROL_REQUEST_METHOD, "HEAD"))
                .andExpect(status().isForbidden())
                .andExpect(header().doesNotExist(HttpHeaders.ACCESS_CONTROL_ALLOW_ORIGIN));
        mockMvc.perform(head("/api/accommodations").header(HttpHeaders.ORIGIN, UNKNOWN_ORIGIN))
                .andExpect(status().isForbidden())
                .andExpect(header().doesNotExist(HttpHeaders.ACCESS_CONTROL_ALLOW_ORIGIN));
        verifyNoInteractions(userRepository, accommodationService);
    }
}
