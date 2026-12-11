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

/** Activité ou attraction (excursion, visite guidée, monument, musée...) : durée et prix indicatifs. */
@Entity
@Table(name = "activities")
@PrimaryKeyJoinColumn(name = "id")
@Getter
@Setter
public class Activity extends Listing {

    @Enumerated(EnumType.STRING)
    @Column(name = "activity_category", nullable = false, length = 20)
    private ActivityCategory activityCategory;

    @Column(name = "duration_minutes")
    private Integer durationMinutes;

    @Column(precision = 10, scale = 2)
    private BigDecimal price;

    public Activity() {
        super(ListingType.ACTIVITY);
    }
}
