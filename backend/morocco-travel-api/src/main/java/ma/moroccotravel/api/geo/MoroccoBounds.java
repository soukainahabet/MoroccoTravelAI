package ma.moroccotravel.api.geo;

/**
 * Emprise géographique acceptée pour les fonctionnalités par position (« Maroc uniquement ») : météo, lieux à proximité.
 * <p>
 * Rectangle englobant, bornes incluses : latitude 20,5 à 36,0 ; longitude −17,5 à −0,9. Il couvre le territoire
 * marocain, provinces du Sud comprises (Dakhla, Lagouira ≈ 20,8° N / −17,1°), jusqu'à Tanger et Cap Spartel au nord
 * (≈ 35,8° N) et Figuig à l'est (≈ −1,0°), avec une marge d'environ 0,1° à 0,3°.
 * <p>
 * Limite connue : un rectangle n'épouse pas les frontières. Il inclut aussi des zones frontalières voisines
 * (ouest de l'Algérie, nord de la Mauritanie), Ceuta et Melilla, l'est des Canaries et une partie de l'océan.
 * Il exclut en revanche toute position nettement hors du pays (Europe, reste de l'Afrique…).
 */
public final class MoroccoBounds {

    public static final double MIN_LATITUDE = 20.5;
    public static final double MAX_LATITUDE = 36.0;
    public static final double MIN_LONGITUDE = -17.5;
    public static final double MAX_LONGITUDE = -0.9;

    private MoroccoBounds() {
    }

    public static boolean contains(double latitude, double longitude) {
        return latitude >= MIN_LATITUDE && latitude <= MAX_LATITUDE
                && longitude >= MIN_LONGITUDE && longitude <= MAX_LONGITUDE;
    }
}
