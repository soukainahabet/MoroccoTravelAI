package ma.moroccotravel.api.service;

import ma.moroccotravel.api.dto.ChangePasswordRequest;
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
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class UserServiceTest {

    private static final Instant NOW = Instant.parse("2026-06-01T10:00:00Z");
    private static final Long ADMIN_ID = 1L;
    private static final Long USER_ID = 2L;

    @Mock
    private UserRepository userRepository;
    @Mock
    private RoleRepository roleRepository;
    @Mock
    private RefreshTokenRepository refreshTokenRepository;

    private final PasswordHasher passwordHasher = new PasswordHasher(new BCryptPasswordEncoder(4));
    private UserService service;

    @BeforeEach
    void setUp() {
        service = new UserService(userRepository, roleRepository, refreshTokenRepository, passwordHasher,
                new UserMapper(), Clock.fixed(NOW, ZoneOffset.UTC));
    }

    private User user(Long id, RoleName... roles) {
        User user = new User();
        user.setId(id);
        user.setEmail("user" + id + "@example.ma");
        user.setPasswordHash(passwordHasher.hash("Atlas2026"));
        user.setFirstName("Prenom");
        user.setLastName("Nom");
        for (RoleName name : roles) {
            user.getRoles().add(role(name));
        }
        return user;
    }

    private static Role role(RoleName name) {
        Role role = new Role();
        role.setName(name);
        return role;
    }

    @Test
    void findById_throwsWhenUnknown() {
        when(userRepository.findWithRolesById(99L)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.findById(99L)).isInstanceOf(ResourceNotFoundException.class);
    }

    @Test
    void updateProfile_trimsNames() {
        User user = user(USER_ID, RoleName.USER);
        when(userRepository.findWithRolesById(USER_ID)).thenReturn(Optional.of(user));
        when(userRepository.saveAndFlush(user)).thenReturn(user);

        UserResponse response = service.updateProfile(USER_ID, new UpdateProfileRequest(" Youssef ", " Bennani "));

        assertThat(response.firstName()).isEqualTo("Youssef");
        assertThat(response.lastName()).isEqualTo("Bennani");
    }

    @Test
    void changePassword_rehashesAndRevokesAllSessions() {
        User user = user(USER_ID, RoleName.USER);
        String oldHash = user.getPasswordHash();
        when(userRepository.findWithRolesById(USER_ID)).thenReturn(Optional.of(user));

        service.changePassword(USER_ID, new ChangePasswordRequest("Atlas2026", "Sahara2027"));

        assertThat(user.getPasswordHash()).isNotEqualTo(oldHash);
        assertThat(passwordHasher.matches("Sahara2027", user.getPasswordHash())).isTrue();
        verify(refreshTokenRepository).revokeAllActiveByUserId(USER_ID, NOW, RevocationReason.PASSWORD_CHANGE);
        verify(userRepository).incrementTokenVersion(USER_ID, NOW);
    }

    @Test
    void changePassword_rejectsWrongCurrentPassword() {
        User user = user(USER_ID, RoleName.USER);
        when(userRepository.findWithRolesById(USER_ID)).thenReturn(Optional.of(user));

        assertThatThrownBy(() -> service.changePassword(USER_ID, new ChangePasswordRequest("Mauvais1", "Sahara2027")))
                .isInstanceOf(InvalidRequestException.class);
        verify(refreshTokenRepository, never()).revokeAllActiveByUserId(anyLong(), any(), any());
        verify(userRepository, never()).incrementTokenVersion(anyLong(), any());
    }

    @Test
    void findAll_defaultsToEmailSortWithIdTieBreaker() {
        when(userRepository.findAll(any(Pageable.class))).thenReturn(new PageImpl<>(List.of(user(USER_ID, RoleName.USER))));

        service.findAll(PageRequest.of(0, 10));

        ArgumentCaptor<Pageable> captor = ArgumentCaptor.forClass(Pageable.class);
        verify(userRepository).findAll(captor.capture());
        assertThat(captor.getValue().getSort()).isEqualTo(Sort.by("email").ascending().and(Sort.by("id").ascending()));
    }

    @Test
    void findAll_rejectsSortOnPasswordHash() {
        assertThatThrownBy(() -> service.findAll(PageRequest.of(0, 10, Sort.by("passwordHash"))))
                .isInstanceOf(InvalidRequestException.class);
    }

    @Test
    void updateRoles_replacesRolesAndRevokesSessions() {
        User user = user(USER_ID, RoleName.USER);
        when(userRepository.findWithRolesById(USER_ID)).thenReturn(Optional.of(user));
        when(roleRepository.findByNameIn(Set.of(RoleName.USER, RoleName.ADMIN)))
                .thenReturn(List.of(role(RoleName.USER), role(RoleName.ADMIN)));
        when(userRepository.saveAndFlush(user)).thenReturn(user);

        UserResponse response = service.updateRoles(ADMIN_ID, USER_ID,
                new UpdateUserRolesRequest(Set.of(RoleName.USER, RoleName.ADMIN)));

        assertThat(response.roles()).containsExactlyInAnyOrder(RoleName.USER, RoleName.ADMIN);
        verify(refreshTokenRepository).revokeAllActiveByUserId(USER_ID, NOW, RevocationReason.ROLE_CHANGE);
        verify(userRepository).incrementTokenVersion(USER_ID, NOW);
    }

    @Test
    void updateRoles_adminCannotRemoveOwnAdminRole() {
        assertThatThrownBy(() -> service.updateRoles(ADMIN_ID, ADMIN_ID, new UpdateUserRolesRequest(Set.of(RoleName.USER))))
                .isInstanceOf(OperationNotAllowedException.class);
        verify(userRepository, never()).saveAndFlush(any());
    }

    @Test
    void updateStatus_disablingRevokesSessions() {
        User user = user(USER_ID, RoleName.USER);
        when(userRepository.findWithRolesById(USER_ID)).thenReturn(Optional.of(user));
        when(userRepository.saveAndFlush(user)).thenReturn(user);

        UserResponse response = service.updateStatus(ADMIN_ID, USER_ID, false);

        assertThat(response.enabled()).isFalse();
        verify(refreshTokenRepository).revokeAllActiveByUserId(USER_ID, NOW, RevocationReason.ACCOUNT_DISABLED);
        verify(userRepository).incrementTokenVersion(USER_ID, NOW);
    }

    @Test
    void updateStatus_adminCannotDisableHimself() {
        assertThatThrownBy(() -> service.updateStatus(ADMIN_ID, ADMIN_ID, false))
                .isInstanceOf(OperationNotAllowedException.class);
    }

    @Test
    void createAdminIfAbsent_createsAdminOnlyWhenEmailIsFree() {
        when(userRepository.existsByEmail("admin@moroccotravel.ma")).thenReturn(false, true);
        when(roleRepository.findByNameIn(Set.of(RoleName.USER, RoleName.ADMIN)))
                .thenReturn(List.of(role(RoleName.USER), role(RoleName.ADMIN)));

        assertThat(service.createAdminIfAbsent(" Admin@MoroccoTravel.ma", "Atlas2026")).isTrue();
        assertThat(service.createAdminIfAbsent("admin@moroccotravel.ma", "Atlas2026")).isFalse();

        ArgumentCaptor<User> captor = ArgumentCaptor.forClass(User.class);
        verify(userRepository).save(captor.capture());
        assertThat(captor.getValue().hasRole(RoleName.ADMIN)).isTrue();
        assertThat(captor.getValue().getEmail()).isEqualTo("admin@moroccotravel.ma");
    }

    @Test
    void createAdminIfAbsent_rejectsWeakPassword() {
        when(userRepository.existsByEmail(any())).thenReturn(false);

        assertThatThrownBy(() -> service.createAdminIfAbsent("admin@moroccotravel.ma", "faible"))
                .isInstanceOf(IllegalStateException.class);
        verify(userRepository, never()).save(any());
    }
}
