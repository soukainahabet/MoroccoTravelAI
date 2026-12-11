package ma.moroccotravel.api.service;

import ma.moroccotravel.api.dto.ChangePasswordRequest;
import ma.moroccotravel.api.dto.PageResponse;
import ma.moroccotravel.api.dto.PasswordRules;
import ma.moroccotravel.api.dto.UpdateProfileRequest;
import ma.moroccotravel.api.dto.UpdateUserRolesRequest;
import ma.moroccotravel.api.dto.UserResponse;
import ma.moroccotravel.api.entity.RevocationReason;
import ma.moroccotravel.api.entity.Role;
import ma.moroccotravel.api.entity.RoleName;
import ma.moroccotravel.api.entity.User;
import ma.moroccotravel.api.exception.InvalidRequestException;
import ma.moroccotravel.api.exception.OperationNotAllowedException;
import ma.moroccotravel.api.exception.ResourceNotFoundException;
import ma.moroccotravel.api.repository.RefreshTokenRepository;
import ma.moroccotravel.api.repository.RoleRepository;
import ma.moroccotravel.api.repository.UserRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Instant;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

/** Profil de l'utilisateur connecté et administration des comptes. */
@Service
@Transactional(readOnly = true)
public class UserService {

    private static final Logger log = LoggerFactory.getLogger(UserService.class);
    private static final String RESOURCE = "Utilisateur";
    private static final Sort DEFAULT_SORT = Sort.by("email").ascending();
    static final Set<String> SORTABLE_FIELDS = Set.of("id", "email", "firstName", "lastName", "createdAt", "updatedAt");

    private final UserRepository userRepository;
    private final RoleRepository roleRepository;
    private final RefreshTokenRepository refreshTokenRepository;
    private final PasswordHasher passwordHasher;
    private final UserMapper mapper;
    private final Clock clock;

    public UserService(UserRepository userRepository, RoleRepository roleRepository,
                       RefreshTokenRepository refreshTokenRepository, PasswordHasher passwordHasher,
                       UserMapper mapper, Clock clock) {
        this.userRepository = userRepository;
        this.roleRepository = roleRepository;
        this.refreshTokenRepository = refreshTokenRepository;
        this.passwordHasher = passwordHasher;
        this.mapper = mapper;
        this.clock = clock;
    }

    // ---------- Utilisateur connecté ----------

    public UserResponse findById(Long id) {
        return mapper.toResponse(getExisting(id));
    }

    @Transactional
    public UserResponse updateProfile(Long userId, UpdateProfileRequest request) {
        User user = getExisting(userId);
        user.setFirstName(request.firstName().trim());
        user.setLastName(request.lastName().trim());
        return mapper.toResponse(userRepository.saveAndFlush(user));
    }

    /** Change le mot de passe et ferme toutes les sessions ouvertes (refresh et access tokens invalidés). */
    @Transactional
    public void changePassword(Long userId, ChangePasswordRequest request) {
        User user = getExisting(userId);
        if (!passwordHasher.matches(request.currentPassword(), user.getPasswordHash())) {
            throw new InvalidRequestException("Le mot de passe actuel est incorrect");
        }
        user.setPasswordHash(passwordHasher.hash(request.newPassword()));
        revokeAllSessions(userId, RevocationReason.PASSWORD_CHANGE);
    }

    // ---------- Administration ----------

    public PageResponse<UserResponse> findAll(Pageable pageable) {
        Pageable validated = PageableSupport.withValidatedSort(pageable, SORTABLE_FIELDS, DEFAULT_SORT);
        return PageResponse.from(userRepository.findAll(validated), mapper::toResponse);
    }

    /** Remplace les rôles d'un utilisateur ; ses sessions sont fermées pour appliquer les nouveaux droits. */
    @Transactional
    public UserResponse updateRoles(Long adminId, Long userId, UpdateUserRolesRequest request) {
        if (adminId.equals(userId) && !request.roles().contains(RoleName.ADMIN)) {
            throw new OperationNotAllowedException("Un administrateur ne peut pas retirer son propre rôle ADMIN");
        }
        User user = getExisting(userId);
        List<Role> roles = roleRepository.findByNameIn(request.roles());
        if (roles.size() != request.roles().size()) {
            throw new IllegalStateException("Rôles de référence manquants en base : " + request.roles());
        }
        user.setRoles(new HashSet<>(roles));
        revokeAllSessions(userId, RevocationReason.ROLE_CHANGE);
        log.info("Rôles de l'utilisateur id={} modifiés par l'administrateur id={} : {}", userId, adminId, request.roles());
        return mapper.toResponse(userRepository.saveAndFlush(user));
    }

    /** Active ou désactive un compte ; la désactivation ferme immédiatement ses sessions. */
    @Transactional
    public UserResponse updateStatus(Long adminId, Long userId, boolean enabled) {
        if (adminId.equals(userId) && !enabled) {
            throw new OperationNotAllowedException("Un administrateur ne peut pas désactiver son propre compte");
        }
        User user = getExisting(userId);
        user.setEnabled(enabled);
        if (!enabled) {
            revokeAllSessions(userId, RevocationReason.ACCOUNT_DISABLED);
        }
        log.info("Compte id={} {} par l'administrateur id={}", userId, enabled ? "activé" : "désactivé", adminId);
        return mapper.toResponse(userRepository.saveAndFlush(user));
    }

    /**
     * Crée le premier compte administrateur s'il n'existe pas encore (variables ADMIN_EMAIL / ADMIN_PASSWORD).
     * Un compte existant avec cet email n'est jamais modifié.
     *
     * @return true si le compte a été créé
     */
    @Transactional
    public boolean createAdminIfAbsent(String rawEmail, String rawPassword) {
        String email = UserMapper.normalizeEmail(rawEmail);
        if (userRepository.existsByEmail(email)) {
            return false;
        }
        if (rawPassword.length() < 8 || !rawPassword.matches(PasswordRules.REGEX)) {
            throw new IllegalStateException("ADMIN_PASSWORD invalide : 8 caractères minimum, au moins une lettre et un chiffre");
        }
        User admin = new User();
        admin.setEmail(email);
        admin.setPasswordHash(passwordHasher.hash(rawPassword));
        admin.setFirstName("Administrateur");
        admin.setLastName("MoroccoTravelAI");
        admin.setRoles(new HashSet<>(roleRepository.findByNameIn(Set.of(RoleName.USER, RoleName.ADMIN))));
        userRepository.save(admin);
        return true;
    }

    /**
     * Refresh tokens révoqués avec leur cause et access tokens déjà émis invalidés (incrément atomique de
     * token_version). Un ancien token ainsi révoqué, présenté plus tard, reçoit une simple 401 (pas de détection de vol).
     */
    private void revokeAllSessions(Long userId, RevocationReason reason) {
        Instant now = clock.instant();
        refreshTokenRepository.revokeAllActiveByUserId(userId, now, reason);
        userRepository.incrementTokenVersion(userId, now);
    }

    private User getExisting(Long id) {
        return userRepository.findWithRolesById(id).orElseThrow(() -> new ResourceNotFoundException(RESOURCE, id));
    }
}
