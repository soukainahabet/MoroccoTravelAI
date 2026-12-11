package ma.moroccotravel.api.dto;

/** Auteur d'une demande de réservation (visible par lui-même et par les administrateurs uniquement). */
public record RequesterSummary(Long id, String email, String firstName, String lastName) {
}
