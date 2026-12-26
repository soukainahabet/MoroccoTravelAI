package ma.moroccotravel.api.geo;

/** Position validée et arrondie (jamais la valeur exacte reçue) ; jamais stockée ni journalisée. */
public record GeoPoint(double latitude, double longitude) {
}
