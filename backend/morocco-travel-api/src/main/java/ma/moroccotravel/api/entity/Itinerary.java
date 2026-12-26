package ma.moroccotravel.api.entity;

import jakarta.persistence.CascadeType;
import jakarta.persistence.CollectionTable;
import jakarta.persistence.Column;
import jakarta.persistence.ElementCollection;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.OneToMany;
import jakarta.persistence.OrderBy;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.hibernate.annotations.CreationTimestamp;
import org.hibernate.annotations.UpdateTimestamp;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

/**
 * Itinéraire personnel : étapes ordonnées (positions 0..n-1 attribuées par le service ; la suppression en cascade d'une
 * destination peut y laisser des trous, sans changer l'ordre).
 */
@Entity
@Table(name = "itineraries")
@Getter
@Setter
@NoArgsConstructor
public class Itinerary {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "user_id", nullable = false, updatable = false)
    private User user;

    @Column(nullable = false, length = 150)
    private String title;

    @Column(length = 2000)
    private String description;

    @Column(name = "start_date")
    private LocalDate startDate;

    @Column(name = "end_date")
    private LocalDate endDate;

    @Enumerated(EnumType.STRING)
    @Column(name = "traveler_profile", length = 20)
    private TravelerProfile travelerProfile;

    /** 1 à 20 (contrainte CHECK en base). */
    @Column(name = "traveler_count")
    private Integer travelerCount;

    /** Budget total en MAD, pour tout le groupe. */
    @Column(precision = 12, scale = 2)
    private BigDecimal budget;

    /** Devise d'affichage (V12) ; NULL = MAD. Le budget reste en MAD. */
    @Enumerated(EnumType.STRING)
    @Column(length = 3)
    private CurrencyCode currency;

    /** Standing souhaité (V12) ; NULL = non précisé. */
    @Enumerated(EnumType.STRING)
    @Column(length = 20)
    private Standing standing;

    /** Thème du séjour (V12) ; NULL = non précisé. */
    @Enumerated(EnumType.STRING)
    @Column(length = 30)
    private TravelTheme theme;

    /** Instantané du taux de change (V12) : 1 MAD = exchangeRate devise ; renseigné par la conversion (phase ultérieure). */
    @Column(name = "exchange_rate", precision = 18, scale = 8)
    private BigDecimal exchangeRate;

    @Column(name = "exchange_rate_date")
    private LocalDate exchangeRateDate;

    @Column(name = "exchange_rate_source", length = 100)
    private String exchangeRateSource;

    /** Destination principale du séjour ; remise à NULL si la destination est supprimée. */
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "main_destination_id")
    private Destination mainDestination;

    /** Préférences touristiques : catégories d'activités du catalogue. */
    @ElementCollection
    @CollectionTable(name = "itinerary_preferences", joinColumns = @JoinColumn(name = "itinerary_id"))
    @Enumerated(EnumType.STRING)
    @Column(name = "preference", nullable = false, length = 20)
    private Set<ActivityCategory> preferences = new HashSet<>();

    @OneToMany(mappedBy = "itinerary", cascade = CascadeType.ALL, orphanRemoval = true)
    @OrderBy("position ASC, id ASC")
    private List<ItineraryItem> items = new ArrayList<>();

    /** Étapes facultatives (destinations secondaires), dans l'ordre des positions. */
    @OneToMany(mappedBy = "itinerary", cascade = CascadeType.ALL, orphanRemoval = true)
    @OrderBy("position ASC")
    private List<ItineraryStop> stops = new ArrayList<>();

    @CreationTimestamp
    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @UpdateTimestamp
    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;
}
