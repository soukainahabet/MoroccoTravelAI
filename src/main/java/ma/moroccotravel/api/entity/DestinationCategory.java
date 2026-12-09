package ma.moroccotravel.api.entity;

/**
 * Catégories de destinations touristiques.
 * Stockées en base sous forme de texte (EnumType.STRING) pour rester lisibles et robustes à l'ajout de valeurs.
 */
public enum DestinationCategory {
    BEACH,
    DESERT,
    MOUNTAIN,
    MEDINA,
    HISTORICAL_SITE,
    CULTURAL,
    NATURE,
    CITY,
    OTHER
}
