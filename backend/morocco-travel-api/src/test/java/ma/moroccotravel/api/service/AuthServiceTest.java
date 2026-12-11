package ma.moroccotravel.api.service;

import ma.moroccotravel.api.dto.AuthResponse;
import ma.moroccotravel.api.dto.LoginRequest;
import ma.moroccotravel.api.dto.RefreshTokenRequest;
import ma.moroccotravel.api.dto.RegisterRequest;
import ma.moroccotravel.api.entity.RefreshToken;
import ma.moroccotravel.api.entity.RevocationReason;
import ma.moroccotravel.api.entity.Role;
import ma.moroccotravel.api.entity.RoleName;
import ma.moroccotravel.api.entity.User;
import ma.moroccotravel.api.exception.AuthenticationFailedException;
import ma.moroccotravel.api.exception.DuplicateResourceException;
import ma.moroccotravel.api.exception.InvalidRequestException;
import ma.moroccotravel.api.repository.RefreshTokenRepository;
import ma.moroccotravel.api.repository.RoleRepository;
import ma.moroccotravel.api.repository.UserRepository;
import ma.moroccotravel.api.security.JwtProperties;
import ma.moroccotravel.api.security.JwtTokenService;
import ma.moroccotravel.api.security.RefreshTokenCodec;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class AuthServiceTest {

    private static final Instant NOW = Instant.parse("2026-06-01T10:00:00Z");
    private static final String PASSWORD = "Atlas2026";

    @Mock
    private UserRepository userRepository;
    @Mock
    private RoleRepository roleRepository;
    @Mock
    private RefreshTokenRepository refreshTokenRepository;
    @Mock
    private JwtTokenService jwtTokenService;

    /** BCrypt réel (coût minimal pour la vitesse des tests). */
    private final PasswordHasher passwordHasher = new PasswordHasher(new BCryptPasswordEncoder(4));
    private AuthService service;

    @BeforeEach
    void setUp() {
        JwtProperties properties = new JwtProperties(null, "morocco-travel-api", Duration.ofMinutes(15), Duration.ofDays(7));
        service = new AuthService(userRepository, roleRepository, refreshTokenRepository, passwordHasher,
                jwtTokenService, new UserMapper(), properties, Clock.fixed(NOW, ZoneOffset.UTC));
    }

    private void stubAccessToken() {
        when(jwtTokenService.createAccessToken(any())).thenReturn(new JwtTokenService.AccessToken("jwt", 900));
    }

    private User existingUser(boolean enabled) {
        User user = new User();
        user.setId(7L);
        user.setEmail("amina@example.ma");
        user.setPasswordHash(passwordHasher.hash(PASSWORD));
        user.setFirstName("Amina");
        user.setLastName("Alaoui");
        user.setEnabled(enabled);
        user.getRoles().add(role(RoleName.USER));
        return user;
    }

    private static Role role(RoleName name) {
        Role role = new Role();
        role.setName(name);
        return role;
    }

    private static RefreshToken storedToken(User user, Instant expiresAt, Instant revokedAt) {
        RefreshToken token = new RefreshToken();
        token.setId(100L);
        token.setUser(user);
        token.setExpiresAt(expiresAt);
        token.setRevokedAt(revokedAt);
        return token;
    }

    // ---------- Inscription ----------

    @Test
    void register_createsUserWithHashedPasswordNormalizedEmailAndUserRole() {
        stubAccessToken();
        when(userRepository.existsByEmail("amina@example.ma")).thenReturn(false);
        when(roleRepository.findByName(RoleName.USER)).thenReturn(Optional.of(role(RoleName.USER)));
        when(userRepository.save(any(User.class))).thenAnswer(inv -> {
            User user = inv.getArgument(0);
            user.setId(1L);
            return user;
        });

        AuthResponse response = service.register(new RegisterRequest("  Amina@Example.MA ", PASSWORD, " Amina ", "Alaoui"));

        ArgumentCaptor<User> captor = ArgumentCaptor.forClass(User.class);
        verify(userRepository).save(captor.capture());
        User saved = captor.getValue();
        assertThat(saved.getEmail()).isEqualTo("amina@example.ma");
        assertThat(saved.getFirstName()).isEqualTo("Amina");
        assertThat(saved.getPasswordHash()).isNotEqualTo(PASSWORD).startsWith("$2");
        assertThat(saved.hasRole(RoleName.USER)).isTrue();
        assertThat(saved.hasRole(RoleName.ADMIN)).isFalse();
        assertThat(response.accessToken()).isEqualTo("jwt");
        assertThat(response.tokenType()).isEqualTo("Bearer");
        assertThat(response.refreshToken()).isNotBlank();
        assertThat(response.user().roles()).containsExactly(RoleName.USER);
    }

    @Test
    void register_throwsWhenEmailAlreadyUsed() {
        when(userRepository.existsByEmail("amina@example.ma")).thenReturn(true);

        assertThatThrownBy(() -> service.register(new RegisterRequest("AMINA@example.ma", PASSWORD, "A", "B")))
                .isInstanceOf(DuplicateResourceException.class);
        verify(userRepository, never()).save(any());
    }

    @Test
    void register_rejectsPasswordLongerThan72Bytes() {
        when(userRepository.existsByEmail(any())).thenReturn(false);
        String tooLong = "é1".repeat(30); // 60 caractères mais 90 octets

        assertThatThrownBy(() -> service.register(new RegisterRequest("a@b.ma", tooLong, "A", "B")))
                .isInstanceOf(InvalidRequestException.class);
    }

    @Test
    void register_storesOnlyTheHashOfTheRefreshToken() {
        stubAccessToken();
        when(userRepository.existsByEmail(any())).thenReturn(false);
        when(roleRepository.findByName(RoleName.USER)).thenReturn(Optional.of(role(RoleName.USER)));
        when(userRepository.save(any(User.class))).thenAnswer(inv -> inv.getArgument(0));

        AuthResponse response = service.register(new RegisterRequest("a@b.ma", PASSWORD, "A", "B"));

        ArgumentCaptor<RefreshToken> captor = ArgumentCaptor.forClass(RefreshToken.class);
        verify(refreshTokenRepository).save(captor.capture());
        assertThat(captor.getValue().getTokenHash())
                .isEqualTo(RefreshTokenCodec.hash(response.refreshToken()))
                .isNotEqualTo(response.refreshToken());
        assertThat(captor.getValue().getExpiresAt()).isEqualTo(NOW.plus(Duration.ofDays(7)));
    }

    // ---------- Connexion ----------

    @Test
    void login_returnsTokensForValidCredentials() {
        stubAccessToken();
        when(userRepository.findByEmail("amina@example.ma")).thenReturn(Optional.of(existingUser(true)));

        AuthResponse response = service.login(new LoginRequest(" AMINA@example.ma", PASSWORD));

        assertThat(response.user().id()).isEqualTo(7L);
        assertThat(response.expiresIn()).isEqualTo(900);
    }

    @Test
    void login_failsWithSameMessageForWrongPasswordAndUnknownEmail() {
        when(userRepository.findByEmail("amina@example.ma")).thenReturn(Optional.of(existingUser(true)));
        when(userRepository.findByEmail("inconnu@example.ma")).thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.login(new LoginRequest("amina@example.ma", "Mauvais123")))
                .isInstanceOf(AuthenticationFailedException.class).hasMessage(AuthService.INVALID_CREDENTIALS);
        assertThatThrownBy(() -> service.login(new LoginRequest("inconnu@example.ma", PASSWORD)))
                .isInstanceOf(AuthenticationFailedException.class).hasMessage(AuthService.INVALID_CREDENTIALS);
        verify(refreshTokenRepository, never()).save(any());
    }

    @Test
    void login_failsForDisabledAccount() {
        when(userRepository.findByEmail("amina@example.ma")).thenReturn(Optional.of(existingUser(false)));

        assertThatThrownBy(() -> service.login(new LoginRequest("amina@example.ma", PASSWORD)))
                .isInstanceOf(AuthenticationFailedException.class).hasMessage(AuthService.ACCOUNT_DISABLED);
    }

    // ---------- Rafraîchissement ----------

    @Test
    void refresh_rotatesTheToken() {
        stubAccessToken();
        User user = existingUser(true);
        RefreshToken old = storedToken(user, NOW.plus(Duration.ofDays(1)), null);
        when(refreshTokenRepository.findByTokenHash(RefreshTokenCodec.hash("ancien"))).thenReturn(Optional.of(old));
        when(refreshTokenRepository.revokeIfActive(100L, NOW, RevocationReason.ROTATION)).thenReturn(1);

        AuthResponse response = service.refresh(new RefreshTokenRequest("ancien"));

        verify(refreshTokenRepository).revokeIfActive(100L, NOW, RevocationReason.ROTATION);
        assertThat(response.refreshToken()).isNotEqualTo("ancien");
        verify(refreshTokenRepository).save(any(RefreshToken.class));
        verify(refreshTokenRepository, never()).markReuseDetected(anyLong(), any());
        verify(userRepository, never()).incrementTokenVersion(anyLong(), any());
    }

    @Test
    void refresh_whenAtomicRotationUpdatesNoRow_afterConcurrentRotation_isTreatedAsReuse() {
        // Le token était actif à la lecture, mais une requête concurrente l'a consommé par rotation avant nous.
        User user = existingUser(true);
        RefreshToken token = storedToken(user, NOW.plus(Duration.ofDays(1)), null);
        when(refreshTokenRepository.findByTokenHash(any())).thenReturn(Optional.of(token));
        when(refreshTokenRepository.revokeIfActive(100L, NOW, RevocationReason.ROTATION)).thenReturn(0);
        when(refreshTokenRepository.markReuseDetected(100L, NOW)).thenReturn(1);

        assertThatThrownBy(() -> service.refresh(new RefreshTokenRequest("concurrent")))
                .isInstanceOf(AuthenticationFailedException.class).hasMessage(AuthService.INVALID_REFRESH_TOKEN);
        verify(refreshTokenRepository).revokeAllActiveByUserId(7L, NOW, RevocationReason.REUSE_DETECTED);
        verify(userRepository).incrementTokenVersion(7L, NOW);
        verify(jwtTokenService, never()).createAccessToken(any());
        verify(refreshTokenRepository, never()).save(any());
    }

    @Test
    void refresh_whenAtomicRotationUpdatesNoRow_afterConcurrentLogout_isASimple401() {
        // Une requête concurrente a révoqué le token pour une cause non suspecte (logout, mot de passe…).
        User user = existingUser(true);
        RefreshToken token = storedToken(user, NOW.plus(Duration.ofDays(1)), null);
        when(refreshTokenRepository.findByTokenHash(any())).thenReturn(Optional.of(token));
        when(refreshTokenRepository.revokeIfActive(100L, NOW, RevocationReason.ROTATION)).thenReturn(0);
        when(refreshTokenRepository.markReuseDetected(100L, NOW)).thenReturn(0);

        assertThatThrownBy(() -> service.refresh(new RefreshTokenRequest("concurrent")))
                .isInstanceOf(AuthenticationFailedException.class).hasMessage(AuthService.INVALID_REFRESH_TOKEN);
        verify(refreshTokenRepository, never()).revokeAllActiveByUserId(anyLong(), any(), any());
        verify(userRepository, never()).incrementTokenVersion(anyLong(), any());
        verify(refreshTokenRepository, never()).save(any());
    }

    @Test
    void refresh_withTokenConsumedByRotation_firstDetection_revokesAllSessionsOfTheUser() {
        User user = existingUser(true);
        RefreshToken reused = storedToken(user, NOW.plus(Duration.ofDays(1)), NOW.minus(Duration.ofHours(1)));
        reused.setRevocationReason(RevocationReason.ROTATION);
        when(refreshTokenRepository.findByTokenHash(any())).thenReturn(Optional.of(reused));
        when(refreshTokenRepository.markReuseDetected(100L, NOW)).thenReturn(1);

        assertThatThrownBy(() -> service.refresh(new RefreshTokenRequest("vole")))
                .isInstanceOf(AuthenticationFailedException.class).hasMessage(AuthService.INVALID_REFRESH_TOKEN);
        verify(refreshTokenRepository).revokeAllActiveByUserId(7L, NOW, RevocationReason.REUSE_DETECTED);
        verify(userRepository).incrementTokenVersion(7L, NOW);
        verify(jwtTokenService, never()).createAccessToken(any());
        verify(refreshTokenRepository, never()).revokeIfActive(anyLong(), any(), any());
    }

    @Test
    void refresh_withTokenWhoseReuseWasAlreadyDetected_isASimple401_withoutNewIncrement() {
        // Le même token volé présenté une deuxième fois : la détection a déjà eu lieu (reuse_detected_at renseigné).
        User user = existingUser(true);
        RefreshToken reused = storedToken(user, NOW.plus(Duration.ofDays(1)), NOW.minus(Duration.ofHours(1)));
        reused.setRevocationReason(RevocationReason.ROTATION);
        reused.setReuseDetectedAt(NOW.minus(Duration.ofMinutes(5)));
        when(refreshTokenRepository.findByTokenHash(any())).thenReturn(Optional.of(reused));
        when(refreshTokenRepository.markReuseDetected(100L, NOW)).thenReturn(0);

        assertThatThrownBy(() -> service.refresh(new RefreshTokenRequest("vole")))
                .isInstanceOf(AuthenticationFailedException.class).hasMessage(AuthService.INVALID_REFRESH_TOKEN);
        verify(refreshTokenRepository, never()).revokeAllActiveByUserId(anyLong(), any(), any());
        verify(userRepository, never()).incrementTokenVersion(anyLong(), any());
    }

    /** Causes non suspectes : l'UPDATE conditionnel ne marque rien (0 ligne) → 401 sans effet sur les autres sessions. */
    @ParameterizedTest
    @EnumSource(value = RevocationReason.class, mode = EnumSource.Mode.EXCLUDE, names = "ROTATION")
    void refresh_withTokenRevokedForNonSuspiciousReason_isASimple401(RevocationReason reason) {
        User user = existingUser(true);
        RefreshToken revoked = storedToken(user, NOW.plus(Duration.ofDays(1)), NOW.minus(Duration.ofHours(1)));
        revoked.setRevocationReason(reason);
        when(refreshTokenRepository.findByTokenHash(any())).thenReturn(Optional.of(revoked));
        when(refreshTokenRepository.markReuseDetected(100L, NOW)).thenReturn(0);

        assertThatThrownBy(() -> service.refresh(new RefreshTokenRequest("ancien")))
                .isInstanceOf(AuthenticationFailedException.class).hasMessage(AuthService.INVALID_REFRESH_TOKEN);
        verify(refreshTokenRepository, never()).revokeAllActiveByUserId(anyLong(), any(), any());
        verify(userRepository, never()).incrementTokenVersion(anyLong(), any());
        verify(refreshTokenRepository, never()).revokeIfActive(anyLong(), any(), any());
        verify(jwtTokenService, never()).createAccessToken(any());
    }

    @Test
    void refresh_failsForExpiredOrUnknownToken() {
        RefreshToken expired = storedToken(existingUser(true), NOW.minusSeconds(1), null);
        when(refreshTokenRepository.findByTokenHash(RefreshTokenCodec.hash("expire"))).thenReturn(Optional.of(expired));
        when(refreshTokenRepository.findByTokenHash(RefreshTokenCodec.hash("inconnu"))).thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.refresh(new RefreshTokenRequest("expire")))
                .isInstanceOf(AuthenticationFailedException.class).hasMessage(AuthService.INVALID_REFRESH_TOKEN);
        assertThatThrownBy(() -> service.refresh(new RefreshTokenRequest("inconnu")))
                .isInstanceOf(AuthenticationFailedException.class).hasMessage(AuthService.INVALID_REFRESH_TOKEN);
        verify(jwtTokenService, never()).createAccessToken(any());
    }

    @Test
    void refresh_failsAndRevokesSessionsWhenAccountDisabled() {
        RefreshToken token = storedToken(existingUser(false), NOW.plus(Duration.ofDays(1)), null);
        when(refreshTokenRepository.findByTokenHash(any())).thenReturn(Optional.of(token));

        assertThatThrownBy(() -> service.refresh(new RefreshTokenRequest("t")))
                .isInstanceOf(AuthenticationFailedException.class).hasMessage(AuthService.ACCOUNT_DISABLED);
        verify(refreshTokenRepository).revokeAllActiveByUserId(7L, NOW, RevocationReason.ACCOUNT_DISABLED);
        verify(refreshTokenRepository, never()).revokeIfActive(anyLong(), any(), any());
    }

    // ---------- Déconnexion ----------

    @Test
    void logout_revokesTheToken_andIsIdempotent() {
        RefreshToken token = storedToken(existingUser(true), NOW.plus(Duration.ofDays(1)), null);
        when(refreshTokenRepository.findByTokenHash(RefreshTokenCodec.hash("t"))).thenReturn(Optional.of(token));
        when(refreshTokenRepository.findByTokenHash(RefreshTokenCodec.hash("inconnu"))).thenReturn(Optional.empty());

        service.logout(new RefreshTokenRequest("t"));
        service.logout(new RefreshTokenRequest("inconnu"));

        verify(refreshTokenRepository).revokeIfActive(100L, NOW, RevocationReason.LOGOUT);
        verify(refreshTokenRepository, never()).revokeAllActiveByUserId(anyLong(), any(), any());
        verify(userRepository, never()).incrementTokenVersion(anyLong(), any());
    }
}
