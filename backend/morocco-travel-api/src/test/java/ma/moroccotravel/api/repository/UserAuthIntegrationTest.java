package ma.moroccotravel.api.repository;

import ma.moroccotravel.api.TestDatabaseGuard;
import ma.moroccotravel.api.entity.RefreshToken;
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
 * Vérifie sur MySQL (base morocco_travel_db_test, schéma posé par Flyway V1 + V2, validé par Hibernate)
 * les tables users / roles / user_roles / refresh_tokens. Transactionnel : rollback après chaque test.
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

        int revoked = refreshTokenRepository.revokeAllActiveByUserId(user.getId(), now);
        entityManager.clear();

        assertThat(revoked).isEqualTo(2);
        assertThat(refreshTokenRepository.findById(otherToken.getId()).orElseThrow().getRevokedAt()).isNull();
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

        assertThat(refreshTokenRepository.revokeIfActive(token.getId(), now)).isEqualTo(1);
        assertThat(refreshTokenRepository.revokeIfActive(token.getId(), now)).isZero();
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
