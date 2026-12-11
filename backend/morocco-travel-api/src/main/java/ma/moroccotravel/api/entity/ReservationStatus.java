package ma.moroccotravel.api.entity;

/** Cycle de vie d'une demande de réservation (sans paiement). */
public enum ReservationStatus {
    PENDING, CONFIRMED, REJECTED, CANCELLED
}
