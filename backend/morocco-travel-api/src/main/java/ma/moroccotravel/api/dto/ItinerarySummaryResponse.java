package ma.moroccotravel.api.dto;

import ma.moroccotravel.api.entity.CurrencyCode;
import ma.moroccotravel.api.entity.Standing;
import ma.moroccotravel.api.entity.TravelTheme;
import ma.moroccotravel.api.entity.TravelerProfile;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;

/** Itinéraire sans ses étapes (listes paginées) ; `travelerProfile` non nul = programme du planificateur. */
public record ItinerarySummaryResponse(
        Long id,
        String title,
        String description,
        LocalDate startDate,
        LocalDate endDate,
        TravelerProfile travelerProfile,
        Integer travelerCount,
        BigDecimal budget,
        Long mainDestinationId,
        CurrencyCode currency,
        Standing standing,
        TravelTheme theme,
        Instant createdAt,
        Instant updatedAt
) {
}
