package ma.moroccotravel.api.repository;

import ma.moroccotravel.api.entity.RefreshToken;
import ma.moroccotravel.api.entity.RevocationReason;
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
     * Révoque un refresh token de façon atomique, avec sa cause : ne le révoque que s'il est encore actif.
     * Sous InnoDB, deux requêtes concurrentes sur le même token sont sérialisées par le verrou de ligne :
     * une seule obtient 1, l'autre obtient 0 (token déjà révoqué : sa cause décide alors de la suite).
     */
    @Modifying(flushAutomatically = true)
    @Query("update RefreshToken t set t.revokedAt = :now, t.revocationReason = :reason "
            + "where t.id = :id and t.revokedAt is null")
    int revokeIfActive(@Param("id") Long id, @Param("now") Instant now, @Param("reason") RevocationReason reason);

    /** Révoque tous les tokens encore actifs d'un utilisateur, avec la cause (tokens déjà révoqués : cause inchangée). */
    @Modifying(flushAutomatically = true)
    @Query("update RefreshToken t set t.revokedAt = :now, t.revocationReason = :reason "
            + "where t.user.id = :userId and t.revokedAt is null")
    int revokeAllActiveByUserId(@Param("userId") Long userId, @Param("now") Instant now,
                                @Param("reason") RevocationReason reason);

    /**
     * Enregistre la <b>première</b> détection de réutilisation d'un token consommé par rotation.
     * <p>
     * Renvoie 1 une seule fois par token. Renvoie 0 si la cause n'est pas {@code ROTATION} (logout, mot de passe,
     * etc.) ou si la réutilisation a déjà été détectée. L'UPDATE lit la dernière version validée de la ligne et la
     * verrouille (lecture courante InnoDB), y compris après un {@link #revokeIfActive} concurrent qui a renvoyé 0.
     */
    @Modifying(flushAutomatically = true)
    @Query("update RefreshToken t set t.reuseDetectedAt = :now where t.id = :id "
            + "and t.revocationReason = ma.moroccotravel.api.entity.RevocationReason.ROTATION "
            + "and t.reuseDetectedAt is null")
    int markReuseDetected(@Param("id") Long id, @Param("now") Instant now);
}
