package ma.moroccotravel.api.repository;

import ma.moroccotravel.api.entity.User;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;

import java.util.Optional;

public interface UserRepository extends JpaRepository<User, Long> {

    /** Les rôles sont toujours chargés avec l'utilisateur (ils servent à construire les réponses et les tokens). */
    @EntityGraph(attributePaths = "roles")
    Optional<User> findByEmail(String email);

    @EntityGraph(attributePaths = "roles")
    Optional<User> findWithRolesById(Long id);

    boolean existsByEmail(String email);

    /**
     * Incrément atomique en base de la version des jetons (sûr en cas de requêtes concurrentes : verrou de ligne
     * InnoDB, aucune lecture-modification-écriture côté Java). SQL natif volontaire : la colonne est
     * {@code updatable = false} dans le mapping, pour qu'aucune écriture d'entité ne puisse l'écraser.
     */
    @Modifying(flushAutomatically = true)
    @Query(value = "UPDATE users SET token_version = token_version + 1, updated_at = :now WHERE id = :userId",
            nativeQuery = true)
    int incrementTokenVersion(@Param("userId") Long userId, @Param("now") Instant now);
}
