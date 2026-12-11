package ma.moroccotravel.api.controller;

import ma.moroccotravel.api.config.CorsConfig;
import ma.moroccotravel.api.config.SecurityConfig;
import ma.moroccotravel.api.dto.AuthResponse;
import ma.moroccotravel.api.dto.UserResponse;
import ma.moroccotravel.api.entity.RoleName;
import ma.moroccotravel.api.exception.AuthenticationFailedException;
import ma.moroccotravel.api.exception.DuplicateResourceException;
import ma.moroccotravel.api.security.JwtUserAuthenticationConverter;
import ma.moroccotravel.api.security.RestSecurityErrorHandler;
import ma.moroccotravel.api.service.AuthService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import java.time.Instant;
import java.util.Set;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(AuthController.class)
@ActiveProfiles("test")
@Import({SecurityConfig.class, CorsConfig.class, RestSecurityErrorHandler.class})
class AuthControllerTest {

    private static final String REGISTER_BODY = """
            {"email": "amina@example.ma", "password": "Atlas2026", "firstName": "Amina", "lastName": "Alaoui"}
            """;

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private AuthService authService;

    /** Requis par SecurityConfig ; jamais sollicité ici (pas de vrai JWT dans ces tests). */
    @MockitoBean
    private JwtUserAuthenticationConverter jwtConverter;

    private static AuthResponse authResponse() {
        UserResponse user = new UserResponse(1L, "amina@example.ma", "Amina", "Alaoui", Set.of(RoleName.USER), true,
                Instant.parse("2026-01-01T10:00:00Z"), Instant.parse("2026-01-01T10:00:00Z"));
        return new AuthResponse("jwt-value", AuthResponse.BEARER, 900, "refresh-value", user);
    }

    @Test
    void register_isPublicAndReturns201WithTokensButNoPassword() throws Exception {
        when(authService.register(any())).thenReturn(authResponse());

        mockMvc.perform(post("/api/auth/register").contentType(MediaType.APPLICATION_JSON).content(REGISTER_BODY))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.accessToken").value("jwt-value"))
                .andExpect(jsonPath("$.tokenType").value("Bearer"))
                .andExpect(jsonPath("$.expiresIn").value(900))
                .andExpect(jsonPath("$.refreshToken").value("refresh-value"))
                .andExpect(jsonPath("$.user.email").value("amina@example.ma"))
                .andExpect(jsonPath("$.user.roles[0]").value("USER"))
                .andExpect(jsonPath("$.user.password").doesNotExist())
                .andExpect(jsonPath("$.user.passwordHash").doesNotExist());
    }

    @Test
    void register_returns400WithFieldErrorsForInvalidInput() throws Exception {
        mockMvc.perform(post("/api/auth/register").contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"email": "pas-un-email", "password": "court", "firstName": "", "lastName": "Alaoui"}
                                """))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors.email").value("L'email est invalide"))
                .andExpect(jsonPath("$.fieldErrors.password").exists())
                .andExpect(jsonPath("$.fieldErrors.firstName").value("Le prénom est obligatoire"));
        verify(authService, never()).register(any());
    }

    @Test
    void register_rejectsPasswordWithoutDigit() throws Exception {
        mockMvc.perform(post("/api/auth/register").contentType(MediaType.APPLICATION_JSON)
                        .content(REGISTER_BODY.replace("Atlas2026", "AtlasAtlas")))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors.password")
                        .value("Le mot de passe doit contenir au moins une lettre et un chiffre"));
    }

    @Test
    void register_returns409WhenEmailAlreadyUsed() throws Exception {
        when(authService.register(any())).thenThrow(new DuplicateResourceException("Un compte existe déjà avec cet email"));

        mockMvc.perform(post("/api/auth/register").contentType(MediaType.APPLICATION_JSON).content(REGISTER_BODY))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.message").value("Un compte existe déjà avec cet email"));
    }

    @Test
    void login_returns200WithTokens() throws Exception {
        when(authService.login(any())).thenReturn(authResponse());

        mockMvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\": \"amina@example.ma\", \"password\": \"Atlas2026\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.accessToken").value("jwt-value"));
    }

    @Test
    void authEndpoints_ignoreExpiredOrInvalidBearerHeader() throws Exception {
        when(authService.login(any())).thenReturn(authResponse());
        when(authService.refresh(any())).thenReturn(authResponse());

        mockMvc.perform(post("/api/auth/login").header(HttpHeaders.AUTHORIZATION, "Bearer jeton.expire.invalide")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\": \"amina@example.ma\", \"password\": \"Atlas2026\"}"))
                .andExpect(status().isOk());
        mockMvc.perform(post("/api/auth/refresh").header(HttpHeaders.AUTHORIZATION, "Bearer jeton.expire.invalide")
                        .contentType(MediaType.APPLICATION_JSON).content("{\"refreshToken\": \"abc\"}"))
                .andExpect(status().isOk());
    }

    @Test
    void login_returns401JsonWithoutChallengeForBadCredentials() throws Exception {
        when(authService.login(any())).thenThrow(new AuthenticationFailedException("Email ou mot de passe incorrect"));

        mockMvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\": \"amina@example.ma\", \"password\": \"Mauvais1\"}"))
                .andExpect(status().isUnauthorized())
                .andExpect(header().doesNotExist(HttpHeaders.WWW_AUTHENTICATE))
                .andExpect(jsonPath("$.status").value(401))
                .andExpect(jsonPath("$.message").value("Email ou mot de passe incorrect"))
                .andExpect(jsonPath("$.path").value("/api/auth/login"));
    }

    @Test
    void refresh_returns400WhenTokenMissing() throws Exception {
        mockMvc.perform(post("/api/auth/refresh").contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors.refreshToken").value("Le refresh token est obligatoire"));
    }

    @Test
    void logout_returns204() throws Exception {
        mockMvc.perform(post("/api/auth/logout").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"refreshToken\": \"abc\"}"))
                .andExpect(status().isNoContent());
        verify(authService).logout(any());
    }
}
