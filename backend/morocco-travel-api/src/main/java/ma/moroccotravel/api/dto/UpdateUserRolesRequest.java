package ma.moroccotravel.api.dto;

import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import ma.moroccotravel.api.entity.RoleName;

import java.util.Set;

/** Administration : remplace l'ensemble des rôles d'un utilisateur. */
public record UpdateUserRolesRequest(
        @NotEmpty(message = "Au moins un rôle est obligatoire")
        Set<@NotNull(message = "Rôle invalide") RoleName> roles
) {
}
