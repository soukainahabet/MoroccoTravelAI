package ma.moroccotravel.api.entity;

import jakarta.persistence.CollectionTable;
import jakarta.persistence.Column;
import jakarta.persistence.ElementCollection;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.PrimaryKeyJoinColumn;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.Setter;
import org.hibernate.annotations.BatchSize;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;

/** Restaurant : cuisine, gamme et prix moyen indicatifs (dirhams), horaires d'ouverture hebdomadaires. */
@Entity
@Table(name = "restaurants")
@PrimaryKeyJoinColumn(name = "id")
@Getter
@Setter
public class Restaurant extends Listing {

    @Column(length = 100)
    private String cuisine;

    @Enumerated(EnumType.STRING)
    @Column(name = "price_range", length = 20)
    private PriceRange priceRange;

    @Column(name = "average_price", precision = 10, scale = 2)
    private BigDecimal averagePrice;

    @ElementCollection
    @CollectionTable(name = "restaurant_opening_hours", joinColumns = @JoinColumn(name = "restaurant_id"))
    @BatchSize(size = 50)
    private List<OpeningHours> openingHours = new ArrayList<>();

    public Restaurant() {
        super(ListingType.RESTAURANT);
    }
}
