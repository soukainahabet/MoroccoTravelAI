package ma.moroccotravel.api.dto;

/** Expressions régulières partagées par les DTO (constantes utilisables dans les annotations). */
public final class ValidationPatterns {

    /** URL web uniquement : refuse file:, ftp:, javascript:... (affichées telles quelles par le frontend). */
    public static final String HTTP_URL = "^(?i)https?://\\S+$";

    private ValidationPatterns() {
    }
}
