package ma.moroccotravel.api.dto;

/**
 * Durée d'un voyage, partagée par les itinéraires ({@code ItineraryService}) et l'assistant IA : constantes de
 * compilation, utilisables dans les annotations de validation.
 */
public final class TripLimits {

    /** Nombre maximal de jours d'un voyage, arrivée et départ inclus. */
    public static final int MAX_DAYS = 14;

    /** Message de validation de la durée. */
    public static final String DURATION_MESSAGE = "La durée doit être comprise entre 1 et " + MAX_DAYS + " jours";

    private TripLimits() {
    }
}
