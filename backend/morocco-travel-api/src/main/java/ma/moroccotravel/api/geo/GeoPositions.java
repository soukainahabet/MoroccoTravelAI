package ma.moroccotravel.api.geo;

import ma.moroccotravel.api.exception.InvalidRequestException;

import java.math.BigDecimal;
import java.math.RoundingMode;

/**
 * Validation commune des positions envoyées par le navigateur (météo locale, lieux à proximité) : coordonnées
 * présentes, finies, arrondies puis contrôlées dans {@link MoroccoBounds}. Toute erreur → 400 (InvalidRequestException).
 * Les coordonnées ne sont ni stockées ni journalisées.
 */
public final class GeoPositions {

    private GeoPositions() {
    }

    /**
     * @param decimals       précision conservée (2 → ~1 km pour la météo, 3 → ~100 m pour les lieux à proximité)
     * @param outsideMessage message de la 400 renvoyée pour une position hors du Maroc
     */
    public static GeoPoint inMorocco(Double latitude, Double longitude, int decimals, String outsideMessage) {
        if (latitude == null || longitude == null) {
            throw new InvalidRequestException("Les paramètres 'latitude' et 'longitude' sont obligatoires");
        }
        if (!Double.isFinite(latitude) || !Double.isFinite(longitude)) {
            throw new InvalidRequestException(
                    "Coordonnées invalides : 'latitude' et 'longitude' doivent être des nombres finis");
        }
        double roundedLatitude = round(latitude, decimals);
        double roundedLongitude = round(longitude, decimals);
        if (!MoroccoBounds.contains(roundedLatitude, roundedLongitude)) {
            throw new InvalidRequestException(outsideMessage);
        }
        return new GeoPoint(roundedLatitude, roundedLongitude);
    }

    /** Arrondi décimal « au plus proche, moitié vers l'extérieur » (31,625 → 31,63 ; −7,985 → −7,99). */
    public static double round(double coordinate, int decimals) {
        return BigDecimal.valueOf(coordinate).setScale(decimals, RoundingMode.HALF_UP).doubleValue();
    }
}
