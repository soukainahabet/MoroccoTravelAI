package ma.moroccotravel.api.controller;

import ma.moroccotravel.api.config.CorsConfig;
import ma.moroccotravel.api.config.SecurityConfig;
import ma.moroccotravel.api.dto.CreateReviewRequest;
import ma.moroccotravel.api.dto.ItineraryItemRequest;
import ma.moroccotravel.api.dto.ItineraryRequest;
import ma.moroccotravel.api.dto.ItineraryResponse;
import ma.moroccotravel.api.dto.PageResponse;
import ma.moroccotravel.api.dto.ReorderItemsRequest;
import ma.moroccotravel.api.dto.RequesterSummary;
import ma.moroccotravel.api.dto.ReservationRequest;
import ma.moroccotravel.api.dto.ReservationResponse;
import ma.moroccotravel.api.dto.ReviewResponse;
import ma.moroccotravel.api.dto.TargetQuery;
import ma.moroccotravel.api.dto.TargetSummary;
import ma.moroccotravel.api.dto.TargetType;
import ma.moroccotravel.api.dto.UnreadCountResponse;
import ma.moroccotravel.api.entity.ActivityCategory;
import ma.moroccotravel.api.entity.MealType;
import ma.moroccotravel.api.entity.ReservationStatus;
import ma.moroccotravel.api.entity.ReviewStatus;
import ma.moroccotravel.api.entity.TravelerProfile;
import ma.moroccotravel.api.exception.OperationNotAllowedException;
import ma.moroccotravel.api.security.JwtUserAuthenticationConverter;
import ma.moroccotravel.api.security.RestSecurityErrorHandler;
import ma.moroccotravel.api.service.FavoriteService;
import ma.moroccotravel.api.service.ItineraryService;
import ma.moroccotravel.api.service.NotificationService;
import ma.moroccotravel.api.service.ReservationService;
import ma.moroccotravel.api.service.ReviewService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.RequestPostProcessor;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;
import java.util.Set;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Avis, favoris, itinéraires, réservations, notifications : identité tirée du token (claim sub),
 * jamais du corps de la requête ; endpoints d'administration réservés au rôle ADMIN.
 */
@WebMvcTest({ReviewController.class, AdminReviewController.class, FavoriteController.class,
        ItineraryController.class, ReservationController.class, AdminReservationController.class,
        NotificationController.class})
@ActiveProfiles("test")
@Import({SecurityConfig.class, CorsConfig.class, RestSecurityErrorHandler.class})
class UserFeaturesControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private ReviewService reviewService;
    @MockitoBean
    private FavoriteService favoriteService;
    @MockitoBean
    private ItineraryService itineraryService;
    @MockitoBean
    private ReservationService reservationService;
    @MockitoBean
    private NotificationService notificationService;
    @MockitoBean
    private JwtUserAuthenticationConverter jwtConverter;

    private static RequestPostProcessor user(String id) {
        return jwt().jwt(token -> token.subject(id)).authorities(new SimpleGrantedAuthority("ROLE_USER"));
    }

    private static RequestPostProcessor admin() {
        return jwt().jwt(token -> token.subject("1")).authorities(new SimpleGrantedAuthority("ROLE_USER"),
                new SimpleGrantedAuthority("ROLE_ADMIN"));
    }

    private static final TargetSummary RIAD = new TargetSummary(TargetType.ACCOMMODATION, 5L, "Riad", "Marrakech",
            "Marrakech-Safi", null, 1L, null, null, null, null);

    private static ReservationResponse reservation(ReservationStatus status) {
        Instant now = Instant.parse("2026-12-10T10:00:00Z");
        return new ReservationResponse(30L, status, RIAD, new RequesterSummary(7L, "u@example.ma", "Amina", "B"),
                LocalDate.of(2027, 1, 10), LocalDate.of(2027, 1, 12), 2, null, null, null, now, now);
    }

    // ---------- Avis ----------

    @Test
    void reviews_publicRead_passesViewerWhenTokenPresent() throws Exception {
        when(reviewService.findVisible(any(), any(), any())).thenReturn(new PageResponse<>(List.of(), 0, 10, 0, 0, true, true));

        mockMvc.perform(get("/api/reviews").param("destinationId", "1")).andExpect(status().isOk());
        verify(reviewService).findVisible(eq(new TargetQuery(1L, null)), isNull(), any());

        mockMvc.perform(get("/api/reviews").param("destinationId", "1").with(user("7"))).andExpect(status().isOk());
        verify(reviewService).findVisible(eq(new TargetQuery(1L, null)), eq(7L), any());
    }

    @Test
    void reviews_write_requiresAuthentication_andValidRating() throws Exception {
        String invalid = "{\"destinationId\": 1, \"rating\": 6}";
        mockMvc.perform(post("/api/reviews").contentType(MediaType.APPLICATION_JSON).content(invalid))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(post("/api/reviews").with(user("7")).contentType(MediaType.APPLICATION_JSON).content(invalid))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors.rating").value("La note doit être comprise entre 1 et 5"));
        verify(reviewService, never()).create(any(), any());
    }

    @Test
    void reviews_create_usesTokenSubjectAsAuthor() throws Exception {
        Instant now = Instant.parse("2026-12-10T10:00:00Z");
        when(reviewService.create(eq(7L), any(CreateReviewRequest.class))).thenReturn(new ReviewResponse(3L, RIAD,
                "Amina B.", 5, "Parfait", ReviewStatus.VISIBLE, true, now, now));

        mockMvc.perform(post("/api/reviews").with(user("7")).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"listingId\": 5, \"rating\": 5, \"comment\": \"Parfait\"}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.authorName").value("Amina B."))
                .andExpect(jsonPath("$.mine").value(true));
    }

    @Test
    void reviewModeration_requiresAdmin() throws Exception {
        mockMvc.perform(put("/api/admin/reviews/3/status").with(user("7"))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"status\":\"HIDDEN\"}"))
                .andExpect(status().isForbidden());
        verify(reviewService, never()).updateStatus(any(), any());
    }

    @Test
    void reviews_authorDeletingHiddenReview_isA422_inApiErrorFormat() throws Exception {
        String message = "Cet avis a été masqué par la modération : il ne peut pas être supprimé par son auteur";
        doThrow(new OperationNotAllowedException(message)).when(reviewService).delete(7L, 3L);

        mockMvc.perform(delete("/api/reviews/3").with(user("7")))
                .andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.status").value(422))
                .andExpect(jsonPath("$.message").value(message))
                .andExpect(jsonPath("$.path").value("/api/reviews/3"))
                .andExpect(jsonPath("$.timestamp").exists());
    }

    @Test
    void reviews_adminCanStillDeleteAnyReview() throws Exception {
        mockMvc.perform(delete("/api/admin/reviews/3").with(admin())).andExpect(status().isNoContent());
        verify(reviewService).deleteAsAdmin(3L);

        mockMvc.perform(delete("/api/admin/reviews/3").with(user("7"))).andExpect(status().isForbidden());
    }

    @Test
    void notAcceptableMediaType_isA406_notA500() throws Exception {
        when(reviewService.findVisible(any(), any(), any())).thenReturn(new PageResponse<>(List.of(), 0, 10, 0, 0, true, true));

        mockMvc.perform(get("/api/reviews").param("destinationId", "1").header(HttpHeaders.ACCEPT, "application/xml"))
                .andExpect(status().isNotAcceptable());
    }

    // ---------- Favoris, itinéraires, notifications ----------

    @Test
    void favorites_requireAuthentication() throws Exception {
        mockMvc.perform(get("/api/users/me/favorites")).andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/users/me/favorites").with(user("7"))).andExpect(status().isOk());
        verify(favoriteService).findMine(eq(7L), any());
    }

    @Test
    void itineraryReorder_isRoutedToReorder_notToItemUpdate() throws Exception {
        mockMvc.perform(put("/api/itineraries/10/items/order").with(user("7"))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"itemIds\": [12, 10, 11]}"))
                .andExpect(status().isOk());
        verify(itineraryService).reorderItems(7L, 10L, new ReorderItemsRequest(List.of(12L, 10L, 11L)));
        verify(itineraryService, never()).updateItem(any(), any(), any(), any());
    }

    @Test
    void itineraryPlannerFields_areBoundFromJson() throws Exception {
        mockMvc.perform(post("/api/itineraries/10/items").with(user("7")).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"listingId\": 40, \"startTime\": \"12:30\", \"mealType\": \"LUNCH\"}"))
                .andExpect(status().isOk());
        verify(itineraryService).addItem(7L, 10L,
                new ItineraryItemRequest(null, 40L, null, LocalTime.of(12, 30), null, MealType.LUNCH, null));

        when(itineraryService.create(eq(7L), any(ItineraryRequest.class))).thenReturn(new ItineraryResponse(11L,
                "Séjour", null, null, null, TravelerProfile.FAMILY, 4, new BigDecimal("6000.5"), null,
                List.of(ActivityCategory.NATURE), List.of(), null, null));
        mockMvc.perform(post("/api/itineraries").with(user("7")).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"title\": \"Séjour\", \"travelerProfile\": \"FAMILY\", \"travelerCount\": 4,"
                                + " \"budget\": 6000.5, \"mainDestinationId\": 3, \"preferences\": [\"NATURE\"]}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.travelerProfile").value("FAMILY"))
                .andExpect(jsonPath("$.preferences[0]").value("NATURE"));
        verify(itineraryService).create(7L, new ItineraryRequest("Séjour", null, null, null, TravelerProfile.FAMILY, 4,
                new BigDecimal("6000.5"), 3L, Set.of(ActivityCategory.NATURE)));
    }

    @Test
    void itineraryPlannerFields_areValidated() throws Exception {
        mockMvc.perform(post("/api/itineraries").with(user("7")).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"title\": \"Groupe\", \"travelerCount\": 25, \"budget\": -1}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors.travelerCount").exists())
                .andExpect(jsonPath("$.fieldErrors.budget").exists());
        verify(itineraryService, never()).create(any(), any());
    }

    @Test
    void notifications_unreadCount_forCurrentUser() throws Exception {
        when(notificationService.unreadCount(7L)).thenReturn(new UnreadCountResponse(3));

        mockMvc.perform(get("/api/users/me/notifications/unread-count").with(user("7")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.unread").value(3));
    }

    // ---------- Réservations ----------

    @Test
    void reservation_create_returns201WithLocation_forTokenSubject() throws Exception {
        when(reservationService.create(eq(7L), any(ReservationRequest.class)))
                .thenReturn(reservation(ReservationStatus.PENDING));

        mockMvc.perform(post("/api/reservations").with(user("7")).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"listingId\":5,\"startDate\":\"2027-01-10\",\"endDate\":\"2027-01-12\",\"guests\":2}"))
                .andExpect(status().isCreated())
                .andExpect(header().string("Location", "http://localhost/api/reservations/30"))
                .andExpect(jsonPath("$.status").value("PENDING"));
    }

    @Test
    void reservation_create_missingGuests_returns400() throws Exception {
        mockMvc.perform(post("/api/reservations").with(user("7")).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"listingId\":5,\"startDate\":\"2027-01-10\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors.guests").exists());
        verify(reservationService, never()).create(any(), any());
    }

    @Test
    void reservationDecision_requiresAdmin_andBodyIsOptional() throws Exception {
        mockMvc.perform(get("/api/admin/reservations").with(user("7"))).andExpect(status().isForbidden());

        when(reservationService.confirm(30L, null)).thenReturn(reservation(ReservationStatus.CONFIRMED));
        mockMvc.perform(post("/api/admin/reservations/30/confirm").with(admin()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("CONFIRMED"));
    }
}
