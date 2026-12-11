package ma.moroccotravel.api.controller;

import ma.moroccotravel.api.config.CorsConfig;
import ma.moroccotravel.api.config.SecurityConfig;
import ma.moroccotravel.api.security.JwtUserAuthenticationConverter;
import ma.moroccotravel.api.security.RestSecurityErrorHandler;
import ma.moroccotravel.api.service.DestinationService;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import static org.hamcrest.Matchers.containsString;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.httpBasic;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.options;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * C1 : erreurs Spring MVC standard (404 / 405 / 415) au format ApiError.
 * C2 : CORS pour le client Angular, intégré à Spring Security.
 * C3 : 401 JSON sans "WWW-Authenticate: Basic" (pas de popup navigateur).
 */
@WebMvcTest(DestinationController.class)
@ActiveProfiles("test")
@Import({SecurityConfig.class, CorsConfig.class, RestSecurityErrorHandler.class})
class WebErrorsAndCorsTest {

    private static final String ANGULAR_ORIGIN = "http://localhost:4200";
    private static final String DESTINATIONS = "/api/destinations";

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private DestinationService destinationService;

    /** Requis par SecurityConfig ; jamais sollicité ici (pas de vrai JWT dans ces tests). */
    @MockitoBean
    private JwtUserAuthenticationConverter jwtConverter;

    @Nested
    @WithMockUser(roles = "ADMIN")
    class C1_SpringMvcErrors {

        @Test
        void unknownUrl_returns404ApiError() throws Exception {
            mockMvc.perform(get("/api/does-not-exist"))
                    .andExpect(status().isNotFound())
                    .andExpect(jsonPath("$.status").value(404))
                    .andExpect(jsonPath("$.error").value("Not Found"))
                    .andExpect(jsonPath("$.path").value("/api/does-not-exist"));
        }

        @Test
        void unsupportedMethod_returns405ApiErrorWithAllowHeader() throws Exception {
            mockMvc.perform(patch(DESTINATIONS + "/1"))
                    .andExpect(status().isMethodNotAllowed())
                    .andExpect(header().string(HttpHeaders.ALLOW, containsString("PUT")))
                    .andExpect(header().string(HttpHeaders.ALLOW, containsString("DELETE")))
                    .andExpect(jsonPath("$.status").value(405))
                    .andExpect(jsonPath("$.message").value(containsString("PATCH")))
                    .andExpect(jsonPath("$.path").value(DESTINATIONS + "/1"));
        }

        @Test
        void unsupportedContentType_returns415ApiError() throws Exception {
            mockMvc.perform(post(DESTINATIONS).contentType(MediaType.TEXT_PLAIN).content("x"))
                    .andExpect(status().isUnsupportedMediaType())
                    .andExpect(header().string(HttpHeaders.ACCEPT, containsString(MediaType.APPLICATION_JSON_VALUE)))
                    .andExpect(jsonPath("$.status").value(415))
                    .andExpect(jsonPath("$.message").value(containsString("text/plain")));
        }
    }

    @Nested
    class C2_Cors {

        @Test
        void preflightFromAngular_isAllowedWithoutAuthentication() throws Exception {
            mockMvc.perform(options(DESTINATIONS)
                            .header(HttpHeaders.ORIGIN, ANGULAR_ORIGIN)
                            .header(HttpHeaders.ACCESS_CONTROL_REQUEST_METHOD, "POST")
                            .header(HttpHeaders.ACCESS_CONTROL_REQUEST_HEADERS, "authorization,content-type"))
                    .andExpect(status().isOk())
                    .andExpect(header().string(HttpHeaders.ACCESS_CONTROL_ALLOW_ORIGIN, ANGULAR_ORIGIN))
                    .andExpect(header().string(HttpHeaders.ACCESS_CONTROL_ALLOW_METHODS, containsString("POST")))
                    .andExpect(header().string(HttpHeaders.ACCESS_CONTROL_ALLOW_HEADERS, containsString("authorization")));
        }

        @Test
        void simpleGetFromAngular_returnsAllowOriginHeader() throws Exception {
            mockMvc.perform(get(DESTINATIONS + "/search").header(HttpHeaders.ORIGIN, ANGULAR_ORIGIN))
                    .andExpect(header().string(HttpHeaders.ACCESS_CONTROL_ALLOW_ORIGIN, ANGULAR_ORIGIN))
                    .andExpect(header().string(HttpHeaders.ACCESS_CONTROL_EXPOSE_HEADERS, containsString("Location")));
        }

        @Test
        void preflightFromUnknownOrigin_isRejected() throws Exception {
            mockMvc.perform(options(DESTINATIONS)
                            .header(HttpHeaders.ORIGIN, "http://evil.example")
                            .header(HttpHeaders.ACCESS_CONTROL_REQUEST_METHOD, "DELETE"))
                    .andExpect(status().isForbidden())
                    .andExpect(header().doesNotExist(HttpHeaders.ACCESS_CONTROL_ALLOW_ORIGIN));
        }

        @Test
        void unauthorizedResponse_stillCarriesCorsHeaders() throws Exception {
            mockMvc.perform(post(DESTINATIONS).header(HttpHeaders.ORIGIN, ANGULAR_ORIGIN)
                            .contentType(MediaType.APPLICATION_JSON).content("{}"))
                    .andExpect(status().isUnauthorized())
                    .andExpect(header().string(HttpHeaders.ACCESS_CONTROL_ALLOW_ORIGIN, ANGULAR_ORIGIN));
        }
    }

    @Nested
    class C3_NoBrowserBasicPopup {

        @Test
        void anonymousWrite_returns401JsonWithoutBasicChallenge() throws Exception {
            mockMvc.perform(post(DESTINATIONS).contentType(MediaType.APPLICATION_JSON).content("{}"))
                    .andExpect(status().isUnauthorized())
                    .andExpect(header().doesNotExist(HttpHeaders.WWW_AUTHENTICATE))
                    .andExpect(jsonPath("$.status").value(401))
                    .andExpect(jsonPath("$.message").value("Authentification requise"));
        }

        @Test
        void wrongBasicCredentials_returns401JsonWithoutBasicChallenge() throws Exception {
            mockMvc.perform(post(DESTINATIONS).with(httpBasic("admin", "wrong-password"))
                            .contentType(MediaType.APPLICATION_JSON).content("{}"))
                    .andExpect(status().isUnauthorized())
                    .andExpect(header().doesNotExist(HttpHeaders.WWW_AUTHENTICATE))
                    .andExpect(jsonPath("$.status").value(401));
        }

        @Test
        @WithMockUser(roles = "USER")
        void nonAdminWrite_stillReturns403Json() throws Exception {
            mockMvc.perform(post(DESTINATIONS).contentType(MediaType.APPLICATION_JSON).content("{}"))
                    .andExpect(status().isForbidden())
                    .andExpect(header().doesNotExist(HttpHeaders.WWW_AUTHENTICATE))
                    .andExpect(jsonPath("$.status").value(403));
        }
    }
}
