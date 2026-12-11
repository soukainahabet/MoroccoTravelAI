package ma.moroccotravel.api.entity;

/**
 * Rôles applicatifs. Stockés en base (table {@code roles}, EnumType.STRING) ;
 * exposés à Spring Security sous la forme {@code ROLE_<nom>}.
 * Ajouter un rôle exige une migration Flyway (valeur de l'ENUM + ligne dans {@code roles}).
 */
public enum RoleName {
    USER,
    ADMIN
}
