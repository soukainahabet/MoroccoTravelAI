package ma.moroccotravel.api.entity;

/**
 * Devise d'affichage d'un itinéraire (colonne `itineraries.currency`, V12). Le budget reste stocké en MAD ;
 * une devise absente (NULL) signifie MAD.
 */
public enum CurrencyCode {
    MAD, EUR, USD, GBP, SAR, AED
}
