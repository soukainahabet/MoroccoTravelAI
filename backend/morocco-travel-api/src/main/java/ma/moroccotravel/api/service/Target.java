package ma.moroccotravel.api.service;

import ma.moroccotravel.api.entity.Destination;
import ma.moroccotravel.api.entity.Listing;

/** Cible résolue d'un avis, d'un favori ou d'une étape : exactement un des deux champs est renseigné. */
record Target(Destination destination, Listing listing) {

    boolean isDestination() {
        return destination != null;
    }
}
