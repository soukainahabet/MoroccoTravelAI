package ma.moroccotravel.api.entity;

/**
 * Cause de la révocation d'un refresh token (colonne {@code refresh_tokens.revocation_reason}, migration V10).
 * <p>
 * Seule {@link #ROTATION} rend suspecte la présentation ultérieure du token : un token déjà échangé contre une
 * nouvelle paire ne doit plus jamais revenir (vol probable). Les autres causes produisent une simple 401.
 */
public enum RevocationReason {
    /** Consommé par une rotation normale (échangé contre une nouvelle paire de tokens). */
    ROTATION,
    /** Déconnexion demandée avec ce token. */
    LOGOUT,
    /** Changement de mot de passe : toutes les sessions sont fermées. */
    PASSWORD_CHANGE,
    /** Modification des rôles par un administrateur. */
    ROLE_CHANGE,
    /** Compte désactivé. */
    ACCOUNT_DISABLED,
    /** Session active révoquée par la détection d'une réutilisation d'un autre token. */
    REUSE_DETECTED,
    /** Révocation antérieure à V10 : cause inconnue, traitée comme non suspecte. */
    LEGACY_UNKNOWN
}
