package ma.moroccotravel.api.dto;

/** Règles de composition des mots de passe, partagées par l'inscription et le changement de mot de passe. */
public final class PasswordRules {

    /** Au moins une lettre et un chiffre. */
    public static final String REGEX = "^(?=.*\\p{L})(?=.*\\d).+$";
    public static final String MESSAGE = "Le mot de passe doit contenir au moins une lettre et un chiffre";

    private PasswordRules() {
    }
}
