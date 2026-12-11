package ma.moroccotravel.api.service;

import ma.moroccotravel.api.dto.AuthResponse;
import ma.moroccotravel.api.dto.LoginRequest;
import ma.moroccotravel.api.dto.RefreshTokenRequest;
import ma.moroccotravel.api.dto.RegisterRequest;
import ma.moroccotravel.api.entity.RefreshToken;
import ma.moroccotravel.api.entity.RevocationReason;
import ma.moroccotravel.api.entity.RoleName;
import ma.moroccotravel.api.entity.User;
import ma.moroccotravel.api.exception.AuthenticationFailedException;
import ma.moroccotravel.api.exception.DuplicateResourceException;
import ma.moroccotravel.api.repository.RefreshTokenRepository;
import ma.moroccotravel.api.repository.RoleRepository;
import ma.moroccotravel.api.repository.UserRepository;
import ma.moroccotravel.api.security.JwtProperties;
import ma.moroccotravel.api.security.JwtTokenService;
import ma.moroccotravel.api.security.RefreshTokenCodec;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Instant;

/**
 * Inscription, connexion, rafraîchissement et déconnexion.
 * <p>
 * Access token JWT court + refresh token opaque à usage unique (rotation). Présenter de nouveau un refresh token
 * déjà consommé par rotation révoque toutes les sessions de l'utilisateur (signe probable de vol du token), une seule
 * fois par token ; un token révoqué pour une autre cause (logout, mot de passe, etc.) est simplement refusé.
 */
@Service
@Transactional(readOnly = true)
public class AuthService {

    private static final Logger log = LoggerFactory.getLogger(AuthService.class);
    static final String INVALID_CREDENTIALS = "Email ou mot de passe incorrect";
    static final String INVALID_REFRESH_TOKEN = "Session expirée ou invalide, veuillez vous reconnecter";
    static final String ACCOUNT_DISABLED = "Ce compte est désactivé";

    private final UserRepository userRepository;
    private final RoleRepository roleRepository;
    private final RefreshTokenRepository refreshTokenRepository;
    private final PasswordHasher passwordHasher;
    private final JwtTokenService jwtTokenService;
    private final UserMapper mapper;
    private final JwtProperties jwtProperties;
    private final Clock clock;

    public AuthService(UserRepository userRepository, RoleRepository roleRepository,
                       RefreshTokenRepository refreshTokenRepository, PasswordHasher passwordHasher,
                       JwtTokenService jwtTokenService, UserMapper mapper, JwtProperties jwtProperties, Clock clock) {
        this.userRepository = userRepository;
        this.roleRepository = roleRepository;
        this.refreshTokenRepository = refreshTokenRepository;
        this.passwordHasher = passwordHasher;
        this.jwtTokenService = jwtTokenService;
        this.mapper = mapper;
        this.jwtProperties = jwtProperties;
        this.clock = clock;
    }

    /** Crée un compte USER et ouvre directement une session. */
    @Transactional
    public AuthResponse register(RegisterRequest request) {
        String email = UserMapper.normalizeEmail(request.email());
        if (userRepository.existsByEmail(email)) {
            throw new DuplicateResourceException("Un compte existe déjà avec cet email");
        }
        User user = new User();
        user.setEmail(email);
        user.setPasswordHash(passwordHasher.hash(request.password()));
        user.setFirstName(request.firstName().trim());
        user.setLastName(request.lastName().trim());
        user.getRoles().add(roleRepository.findByName(RoleName.USER)
                .orElseThrow(() -> new IllegalStateException("Rôle USER absent : migration V2 non appliquée")));
        User saved = userRepository.save(user);
        log.info("Nouveau compte créé (id={})", saved.getId());
        return issueTokens(saved);
    }

    @Transactional
    public AuthResponse login(LoginRequest request) {
        User user = userRepository.findByEmail(UserMapper.normalizeEmail(request.email())).orElse(null);
        if (user == null) {
            passwordHasher.simulateCheck(request.password());
            throw new AuthenticationFailedException(INVALID_CREDENTIALS);
        }
        if (!passwordHasher.matches(request.password(), user.getPasswordHash())) {
            throw new AuthenticationFailedException(INVALID_CREDENTIALS);
        }
        if (!user.isEnabled()) {
            throw new AuthenticationFailedException(ACCOUNT_DISABLED);
        }
        return issueTokens(user);
    }

    /**
     * Échange un refresh token valide contre une nouvelle paire de tokens (rotation : l'ancien est consommé).
     * <p>
     * {@code noRollbackFor} est <b>indispensable</b> : en cas de réutilisation d'un token ou de compte désactivé,
     * la révocation des sessions et l'incrément de {@code token_version} doivent être validés (commit) en base
     * <i>avant</i> que l'exception ne remonte et ne produise la réponse 401. Sans lui, la 401 annulerait
     * ces écritures et un token volé resterait exploitable. L'exception doit être levée par cette méthode
     * elle-même (pas par un appel transactionnel interne, qui marquerait la transaction rollback-only).
     */
    @Transactional(noRollbackFor = AuthenticationFailedException.class)
    public AuthResponse refresh(RefreshTokenRequest request) {
        Instant now = clock.instant();
        RefreshToken token = refreshTokenRepository.findByTokenHash(RefreshTokenCodec.hash(request.refreshToken()))
                .orElseThrow(() -> new AuthenticationFailedException(INVALID_REFRESH_TOKEN));
        User user = token.getUser();
        if (token.getRevokedAt() != null) {
            throw revokedTokenPresented(token, now);
        }
        if (!token.isActive(now)) {
            throw new AuthenticationFailedException(INVALID_REFRESH_TOKEN);
        }
        if (!user.isEnabled()) {
            refreshTokenRepository.revokeAllActiveByUserId(user.getId(), now, RevocationReason.ACCOUNT_DISABLED);
            throw new AuthenticationFailedException(ACCOUNT_DISABLED);
        }
        // Consommation atomique : si une requête concurrente a révoqué ce token entre la lecture et ici,
        // 0 ligne est modifiée → la cause enregistrée par cette requête décide de la suite.
        if (refreshTokenRepository.revokeIfActive(token.getId(), now, RevocationReason.ROTATION) == 0) {
            throw revokedTokenPresented(token, now);
        }
        return issueTokens(user);
    }

    /**
     * Présentation d'un token déjà révoqué.
     * <ul>
     *   <li>Consommé par rotation et première détection → vol probable : toutes les sessions et tous les access
     *       tokens sont révoqués ; la date de détection est conservée sur le token ({@code reuse_detected_at}).</li>
     *   <li>Sinon (logout, mot de passe, rôles, désactivation, révocation par détection, cause historique inconnue,
     *       ou réutilisation déjà détectée) → simple 401, sans effet sur les autres sessions.</li>
     * </ul>
     * La décision est prise par un UPDATE conditionnel ({@link RefreshTokenRepository#markReuseDetected}) qui lit la
     * dernière version validée de la ligne : sûr même si le token vient d'être révoqué par une requête concurrente.
     */
    private AuthenticationFailedException revokedTokenPresented(RefreshToken token, Instant now) {
        Long userId = token.getUser().getId();
        if (refreshTokenRepository.markReuseDetected(token.getId(), now) == 1) {
            log.warn("Réutilisation d'un refresh token consommé par rotation (utilisateur id={}, token id={}) : "
                    + "toutes ses sessions sont révoquées", userId, token.getId());
            refreshTokenRepository.revokeAllActiveByUserId(userId, now, RevocationReason.REUSE_DETECTED);
            userRepository.incrementTokenVersion(userId, now);
        } else {
            log.debug("Refresh token déjà révoqué présenté (utilisateur id={}, token id={}) : refusé sans autre effet",
                    userId, token.getId());
        }
        return new AuthenticationFailedException(INVALID_REFRESH_TOKEN);
    }

    /** Révoque le refresh token présenté. Idempotent : un token inconnu ou déjà révoqué est ignoré. */
    @Transactional
    public void logout(RefreshTokenRequest request) {
        refreshTokenRepository.findByTokenHash(RefreshTokenCodec.hash(request.refreshToken()))
                .ifPresent(token -> refreshTokenRepository.revokeIfActive(token.getId(), clock.instant(),
                        RevocationReason.LOGOUT));
    }

    private AuthResponse issueTokens(User user) {
        JwtTokenService.AccessToken accessToken = jwtTokenService.createAccessToken(user);
        String rawRefreshToken = RefreshTokenCodec.generate();
        RefreshToken refreshToken = new RefreshToken();
        refreshToken.setUser(user);
        refreshToken.setTokenHash(RefreshTokenCodec.hash(rawRefreshToken));
        refreshToken.setExpiresAt(clock.instant().plus(jwtProperties.refreshTokenTtl()));
        refreshTokenRepository.save(refreshToken);
        return new AuthResponse(accessToken.value(), AuthResponse.BEARER, accessToken.expiresInSeconds(),
                rawRefreshToken, mapper.toResponse(user));
    }
}
