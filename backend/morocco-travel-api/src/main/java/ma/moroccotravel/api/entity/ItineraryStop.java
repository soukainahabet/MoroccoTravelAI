package ma.moroccotravel.api.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/**
 * Étape facultative d'un itinéraire : destination secondaire du séjour (V12). Positions uniques par itinéraire,
 * attribuées 0..n-1 quand la liste est remplacée (suppression puis insertion, voir `ItineraryService`) ; la suppression
 * d'une destination (FK `ON DELETE CASCADE`) peut laisser des trous, l'ordre restant celui des positions. La réponse
 * de l'API renvoie le rang (0..n-1).
 */
@Entity
@Table(name = "itinerary_stops")
@Getter
@Setter
@NoArgsConstructor
public class ItineraryStop {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "itinerary_id", nullable = false, updatable = false)
    private Itinerary itinerary;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "destination_id", nullable = false)
    private Destination destination;

    @Column(nullable = false)
    private int position;
}
