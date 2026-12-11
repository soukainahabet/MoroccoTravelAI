package ma.moroccotravel.api.dto;

import ma.moroccotravel.api.entity.RoleName;

import java.time.Instant;
import java.util.Set;

/** Profil utilisateur exposé par l'API : jamais de mot de passe ni de token. */
public record UserResponse(
        Long id,
        String email,
        String firstName,
        String lastName,
        Set<RoleName> roles,
        boolean enabled,
        Instant createdAt,
        Instant updatedAt
) {
}
