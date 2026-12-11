package ma.moroccotravel.api.service;

import ma.moroccotravel.api.dto.UserResponse;
import ma.moroccotravel.api.entity.Role;
import ma.moroccotravel.api.entity.RoleName;
import ma.moroccotravel.api.entity.User;
import org.springframework.stereotype.Component;

import java.util.EnumSet;
import java.util.Locale;
import java.util.stream.Collectors;

/** Conversion entre l'entité User et les DTO : le hash du mot de passe n'est jamais exposé. */
@Component
public class UserMapper {

    /** Email normalisé : identifiant unique, insensible à la casse et aux espaces. */
    public static String normalizeEmail(String email) {
        return email.trim().toLowerCase(Locale.ROOT);
    }

    public UserResponse toResponse(User user) {
        return new UserResponse(
                user.getId(),
                user.getEmail(),
                user.getFirstName(),
                user.getLastName(),
                user.getRoles().stream().map(Role::getName)
                        .collect(Collectors.toCollection(() -> EnumSet.noneOf(RoleName.class))),
                user.isEnabled(),
                user.getCreatedAt(),
                user.getUpdatedAt()
        );
    }
}
