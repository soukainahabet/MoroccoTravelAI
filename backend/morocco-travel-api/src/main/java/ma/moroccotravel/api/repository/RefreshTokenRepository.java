package ma.moroccotravel.api.repository;

import ma.moroccotravel.api.entity.RefreshToken;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.Optional;

public interface RefreshTokenRepository extends JpaRepository<RefreshToken, Long> {

    /** Charge aussi l'utilisateur et ses rôles : nécessaires pour émettre le nouvel access token. */
    @EntityGraph(attributePaths = {"user", "user.roles"})
    Optional<RefreshToken> findByTokenHash(String tokenHash);

    /**
     * Consomme un refresh token de façon atomique : ne le révoque que s'il est encore actif.
     * Sous InnoDB, deux requêtes concurrentes sur le même token sont sérialisées par le verrou de ligne :
     * une seule obtient 1, l'autre obtient 0 (token déjà consommé → traité comme une réutilisation).
     */
    @Modifying(flushAutomatically = true)
    @Query("update RefreshToken t set t.revokedAt = :now where t.id = :id and t.revokedAt is null")
    int revokeIfActive(@Param("id") Long id, @Param("now") Instant now);

    /** Révoque tous les tokens encore actifs d'un utilisateur (déconnexion globale, réutilisation suspecte, compte désactivé). */
    @Modifying(flushAutomatically = true)
    @Query("update RefreshToken t set t.revokedAt = :now where t.user.id = :userId and t.revokedAt is null")
    int revokeAllActiveByUserId(@Param("userId") Long userId, @Param("now") Instant now);
}
