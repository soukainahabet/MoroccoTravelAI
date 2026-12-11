package ma.moroccotravel.api.controller;

import ma.moroccotravel.api.config.CorsConfig;
import ma.moroccotravel.api.config.SecurityConfig;
import ma.moroccotravel.api.dto.PageResponse;
import ma.moroccotravel.api.dto.UpdateUserRolesRequest;
import ma.moroccotravel.api.dto.UserResponse;
import ma.moroccotravel.api.entity.Role;
import ma.moroccotravel.api.entity.RoleName;
import ma.moroccotravel.api.entity.User;
import ma.moroccotravel.api.exception.OperationNotAllowedException;
import ma.moroccotravel.api.repository.UserRepository;
import ma.moroccotravel.api.security.JwtProperties;
import ma.moroccotravel.api.security.JwtTokenService;
import ma.moroccotravel.api.security.JwtUserAuthenticationConverter;
import ma.moroccotravel.api.security.RestSecurityErrorHandler;
import ma.moroccotravel.api.service.UserService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.Set;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Profil (/api/users/me) et administration (/api/admin/users) : authentification et autorisations. */
@WebMvcTest({UserController.class, AdminUserController.class})
@ActiveProfiles("test")
@Import({SecurityConfig.class, CorsConfig.class, RestSecurityErrorHandler.class, JwtUserAuthenticationConverter.class})
class UserControllerTest {

    @Autowired
    private MockMvc mockMvc;
    @Autowired
    private JwtEncoder jwtEncoder;
    @Autowired
    private JwtProperties jwtProperties;

    @MockitoBean
    private UserService userService;
    /** Lu par JwtUserAuthenticationConverter à chaque requête portant un vrai token. */
    @MockitoBean
    private UserRepository userRepository;

    private static UserResponse response(Long id, RoleName... roles) {
        return new UserResponse(id, "user" + id + "@example.ma", "Prenom", "Nom", Set.of(roles), true,
                Instant.parse("2026-01-01T10:00:00Z"), Instant.parse("2026-01-01T10:00:00Z"));
    }

    private static SimpleGrantedAuthority role(String name) {
        return new SimpleGrantedAuthority("ROLE_" + name);
    }

    /** Compte tel qu'il est en base (actif, version de jetons 0), renvoyé au convertisseur JWT. */
    private User account(Long id, RoleName roleName) {
        User user = new User();
        user.setId(id);
        user.setEmail("user" + id + "@example.ma");
        Role role = new Role();
        role.setName(roleName);
        user.getRoles().add(role);
        when(userRepository.findWithRolesById(id)).thenReturn(Optional.of(user));
        return user;
    }

    /** Vrai token signé avec la clé de l'application, comme après un login. */
    private String realAccessToken(User user) {
        return new JwtTokenService(jwtEncoder, jwtProperties, Clock.systemUTC()).createAccessToken(user).value();
    }

    private String bearer(User user) {
        return "Bearer " + realAccessToken(user);
    }

    // ---------- /api/users/me ----------

    @Test
    void me_returns401WhenAnonymous() throws Exception {
        mockMvc.perform(get("/api/users/me"))
                .andExpect(status().isUnauthorized())
                .andExpect(header().doesNotExist(HttpHeaders.WWW_AUTHENTICATE))
                .andExpect(jsonPath("$.message").value("Authentification requise"));
    }

    @Test
    void me_returnsProfileOfTokenSubject() throws Exception {
        when(userService.findById(5L)).thenReturn(response(5L, RoleName.USER));

        mockMvc.perform(get("/api/users/me").with(jwt().jwt(j -> j.subject("5")).authorities(role("USER"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(5))
                .andExpect(jsonPath("$.passwordHash").doesNotExist());
    }

    @Test
    void me_acceptsRealSignedToken() throws Exception {
        when(userService.findById(5L)).thenReturn(response(5L, RoleName.USER));

        mockMvc.perform(get("/api/users/me")
                        .header(HttpHeaders.AUTHORIZATION, bearer(account(5L, RoleName.USER))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(5));
    }

    @Test
    void tokenIssuedBeforeVersionChange_isRejected() throws Exception {
        User user = account(5L, RoleName.USER);
        String token = bearer(user);
        user.setTokenVersion(1); // ex. mot de passe ou rôles changés après l'émission

        mockMvc.perform(get("/api/users/me").header(HttpHeaders.AUTHORIZATION, token))
                .andExpect(status().isUnauthorized())
                .andExpect(header().doesNotExist(HttpHeaders.WWW_AUTHENTICATE))
                .andExpect(jsonPath("$.status").value(401));
        verify(userService, never()).findById(any());
    }

    @Test
    void tokenOfDisabledAccount_isRejectedImmediately() throws Exception {
        User user = account(5L, RoleName.USER);
        String token = bearer(user);
        user.setEnabled(false);

        mockMvc.perform(get("/api/users/me").header(HttpHeaders.AUTHORIZATION, token))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void tokenOfDeletedAccount_isRejected() throws Exception {
        String token = bearer(account(5L, RoleName.USER));
        when(userRepository.findWithRolesById(5L)).thenReturn(Optional.empty());

        mockMvc.perform(get("/api/users/me").header(HttpHeaders.AUTHORIZATION, token))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void authorizationUsesCurrentRolesInDatabase_notRolesInToken() throws Exception {
        User user = account(1L, RoleName.ADMIN);
        String adminToken = bearer(user);
        Role demoted = new Role();
        demoted.setName(RoleName.USER);
        user.getRoles().clear();
        user.getRoles().add(demoted); // rôle ADMIN retiré en base, version inchangée

        mockMvc.perform(get("/api/admin/users").header(HttpHeaders.AUTHORIZATION, adminToken))
                .andExpect(status().isForbidden());
    }

    @Test
    void invalidBearerToken_returns401JsonWithoutChallenge() throws Exception {
        mockMvc.perform(get("/api/users/me").header(HttpHeaders.AUTHORIZATION, "Bearer pas.un.jwt"))
                .andExpect(status().isUnauthorized())
                .andExpect(header().doesNotExist(HttpHeaders.WWW_AUTHENTICATE))
                .andExpect(jsonPath("$.status").value(401));
    }

    @Test
    void updateProfile_validatesInput() throws Exception {
        mockMvc.perform(put("/api/users/me").with(jwt().jwt(j -> j.subject("5")))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"firstName\": \"\", \"lastName\": \"Nom\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors.firstName").value("Le prénom est obligatoire"));
        verify(userService, never()).updateProfile(any(), any());
    }

    @Test
    void changePassword_returns204() throws Exception {
        mockMvc.perform(put("/api/users/me/password").with(jwt().jwt(j -> j.subject("5")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"currentPassword\": \"Atlas2026\", \"newPassword\": \"Sahara2027\"}"))
                .andExpect(status().isNoContent());
        verify(userService).changePassword(eq(5L), any());
    }

    // ---------- /api/admin/users ----------

    @Test
    void adminEndpoints_return403ForSimpleUser() throws Exception {
        mockMvc.perform(get("/api/admin/users").with(jwt().jwt(j -> j.subject("5")).authorities(role("USER"))))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.status").value(403));
        verify(userService, never()).findAll(any());
    }

    @Test
    void adminEndpoints_return403ForRealUserToken() throws Exception {
        mockMvc.perform(get("/api/admin/users")
                        .header(HttpHeaders.AUTHORIZATION, bearer(account(5L, RoleName.USER))))
                .andExpect(status().isForbidden());
    }

    @Test
    void adminList_returnsPageForRealAdminToken() throws Exception {
        when(userService.findAll(any())).thenReturn(
                new PageResponse<>(List.of(response(5L, RoleName.USER)), 0, 10, 1, 1, true, true));

        mockMvc.perform(get("/api/admin/users")
                        .header(HttpHeaders.AUTHORIZATION, bearer(account(1L, RoleName.ADMIN))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.content[0].email").value("user5@example.ma"));
    }

    @Test
    void updateRoles_passesAdminIdFromToken() throws Exception {
        when(userService.updateRoles(eq(1L), eq(5L), any())).thenReturn(response(5L, RoleName.USER, RoleName.ADMIN));

        mockMvc.perform(put("/api/admin/users/5/roles").with(jwt().jwt(j -> j.subject("1")).authorities(role("ADMIN")))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"roles\": [\"USER\", \"ADMIN\"]}"))
                .andExpect(status().isOk());
        verify(userService).updateRoles(1L, 5L, new UpdateUserRolesRequest(Set.of(RoleName.USER, RoleName.ADMIN)));
    }

    @Test
    void updateRoles_rejectsEmptyAndUnknownRoles() throws Exception {
        var admin = jwt().jwt(j -> j.subject("1")).authorities(role("ADMIN"));
        mockMvc.perform(put("/api/admin/users/5/roles").with(admin)
                        .contentType(MediaType.APPLICATION_JSON).content("{\"roles\": []}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors.roles").value("Au moins un rôle est obligatoire"));
        mockMvc.perform(put("/api/admin/users/5/roles").with(admin)
                        .contentType(MediaType.APPLICATION_JSON).content("{\"roles\": [\"SUPERADMIN\"]}"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void updateStatus_returns422WhenBusinessRuleForbidsIt() throws Exception {
        when(userService.updateStatus(1L, 1L, false))
                .thenThrow(new OperationNotAllowedException("Un administrateur ne peut pas désactiver son propre compte"));

        mockMvc.perform(put("/api/admin/users/1/status").with(jwt().jwt(j -> j.subject("1")).authorities(role("ADMIN")))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"enabled\": false}"))
                .andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.message").value("Un administrateur ne peut pas désactiver son propre compte"));
    }
}
