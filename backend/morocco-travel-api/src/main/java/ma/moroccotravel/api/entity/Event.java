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
import java.time.LocalDate;
import java.time.LocalTime;

/** Événement daté (festival, moussem, concert...) : dates locales du Maroc, heure de début facultative. */
@Entity
@Table(name = "events")
@PrimaryKeyJoinColumn(name = "id")
@Getter
@Setter
public class Event extends Listing {

    @Enumerated(EnumType.STRING)
    @Column(name = "event_category", nullable = false, length = 20)
    private EventCategory eventCategory;

    @Column(name = "start_date", nullable = false)
    private LocalDate startDate;

    @Column(name = "end_date", nullable = false)
    private LocalDate endDate;

    @Column(name = "start_time")
    private LocalTime startTime;

    @Column(precision = 10, scale = 2)
    private BigDecimal price;

    public Event() {
        super(ListingType.EVENT);
    }
}
