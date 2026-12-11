package ma.moroccotravel.api.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.PrimaryKeyJoinColumn;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.Setter;

import java.math.BigDecimal;
import java.time.LocalTime;

/** Hébergement (hôtel, riad, maison d'hôtes...). Prix indicatif par nuit, en dirhams. */
@Entity
@Table(name = "accommodations")
@PrimaryKeyJoinColumn(name = "id")
@Getter
@Setter
public class Accommodation extends Listing {

    @Enumerated(EnumType.STRING)
    @Column(name = "accommodation_type", nullable = false, length = 20)
    private AccommodationType accommodationType;

    @Column(name = "star_rating")
    private Integer starRating;

    @Column(name = "price_per_night", precision = 10, scale = 2)
    private BigDecimal pricePerNight;

    @Column(name = "check_in_time")
    private LocalTime checkInTime;

    @Column(name = "check_out_time")
    private LocalTime checkOutTime;

    public Accommodation() {
        super(ListingType.ACCOMMODATION);
    }
}
