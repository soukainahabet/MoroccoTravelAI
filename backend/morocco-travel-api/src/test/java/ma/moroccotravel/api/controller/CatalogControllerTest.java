package ma.moroccotravel.api.controller;

import java.time.LocalDate;

import ma.moroccotravel.api.exception.InvalidRequestException;

import ma.moroccotravel.api.dto.WeatherResponse;

import ma.moroccotravel.api.config.CorsConfig;
import ma.moroccotravel.api.config.SecurityConfig;
import ma.moroccotravel.api.dto.AccommodationRequest;
import ma.moroccotravel.api.dto.AccommodationResponse;
import ma.moroccotravel.api.dto.DestinationSummary;
import ma.moroccotravel.api.dto.ListingSummaryResponse;
import ma.moroccotravel.api.dto.PageResponse;
import ma.moroccotravel.api.entity.AccommodationType;
import ma.moroccotravel.api.entity.ListingStatus;
import ma.moroccotravel.api.entity.ListingType;
import ma.moroccotravel.api.exception.ExternalServiceException;
import ma.moroccotravel.api.security.JwtUserAuthenticationConverter;
import ma.moroccotravel.api.security.RestSecurityErrorHandler;
import ma.moroccotravel.api.service.AccommodationService;
import ma.moroccotravel.api.service.ActivityService;
import ma.moroccotravel.api.service.EventService;
import ma.moroccotravel.api.service.ListingAdminService;
import ma.moroccotravel.api.service.MediaService;
import ma.moroccotravel.api.service.RestaurantService;
import ma.moroccotravel.api.service.WeatherService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.RequestPostProcessor;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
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

/** Catalogue, médias et météo : lecture publique, écriture ADMIN, validation, erreurs JSON. */
@WebMvcTest({AccommodationController.class, RestaurantController.class, ActivityController.class,
        EventController.class, AdminListingController.class, MediaController.class, WeatherController.class})
@ActiveProfiles("test")
@Import({SecurityConfig.class, CorsConfig.class, RestSecurityErrorHandler.class})
class CatalogControllerTest {

    private static final String VALID_ACCOMMODATION = """
            {
              "destinationId": 1,
              "name": "Riad Yasmine",
              "description": "Riad au coeur de la médina",
              "imageUrl": "https://img.example.com/riad.jpg",
              "accommodationType": "RIAD",
              "starRating": 4,
              "pricePerNight": 850.00,
              "checkInTime": "14:00",
              "checkOutTime": "11:30"
            }
            """;

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private AccommodationService accommodationService;
    @MockitoBean
    private RestaurantService restaurantService;
    @MockitoBean
    private ActivityService activityService;
    @MockitoBean
    private EventService eventService;
    @MockitoBean
    private ListingAdminService listingAdminService;
    @MockitoBean
    private MediaService mediaService;
    @MockitoBean
    private WeatherService weatherService;
    /** Requis par SecurityConfig ; contourné par le post-processeur jwt() de spring-security-test. */
    @MockitoBean
    private JwtUserAuthenticationConverter jwtConverter;

    private static RequestPostProcessor user() {
        return jwt().jwt(token -> token.subject("7")).authorities(new SimpleGrantedAuthority("ROLE_USER"));
    }

    private static RequestPostProcessor admin() {
        return jwt().jwt(token -> token.subject("1")).authorities(new SimpleGrantedAuthority("ROLE_USER"),
                new SimpleGrantedAuthority("ROLE_ADMIN"));
    }

    private static AccommodationResponse accommodation(Long id) {
        Instant now = Instant.parse("2026-12-10T10:00:00Z");
        return new AccommodationResponse(id, new DestinationSummary(1L, "Médina", "Marrakech", "Marrakech-Safi"),
                "Riad Yasmine", "Riad", null, null, null, null, ListingStatus.ACTIVE, AccommodationType.RIAD, 4,
                new BigDecimal("850.00"), null, null, now, now);
    }

    @Test
    void publicSearch_anonymous_seesActiveOnly() throws Exception {
        when(accommodationService.search(any(), any(), any(), any(), eq(false), any()))
                .thenReturn(new PageResponse<>(List.of(accommodation(5L)), 0, 10, 1, 1, true, true));

        mockMvc.perform(get("/api/accommodations").param("city", "Marrakech").param("maxPrice", "900"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].destination.city").value("Marrakech"))
                .andExpect(jsonPath("$.content[0].pricePerNight").value(850.0));
        verify(accommodationService).search(any(), isNull(), isNull(), eq(new BigDecimal("900")), eq(false), any());
    }

    @Test
    void publicSearch_admin_isFlaggedAsAdmin() throws Exception {
        mockMvc.perform(get("/api/accommodations").param("status", "INACTIVE").with(admin()))
                .andExpect(status().isOk());
        verify(accommodationService).search(any(), isNull(), isNull(), isNull(), eq(true), any());
    }

    @Test
    void create_anonymous_is401_user_is403() throws Exception {
        mockMvc.perform(post("/api/accommodations").contentType(MediaType.APPLICATION_JSON).content(VALID_ACCOMMODATION))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.status").value(401));
        mockMvc.perform(post("/api/accommodations").with(user())
                        .contentType(MediaType.APPLICATION_JSON).content(VALID_ACCOMMODATION))
                .andExpect(status().isForbidden());
        verify(accommodationService, never()).create(any());
    }

    @Test
    void create_admin_returns201WithLocation() throws Exception {
        when(accommodationService.create(any(AccommodationRequest.class))).thenReturn(accommodation(5L));

        mockMvc.perform(post("/api/accommodations").with(admin())
                        .contentType(MediaType.APPLICATION_JSON).content(VALID_ACCOMMODATION))
                .andExpect(status().isCreated())
                .andExpect(header().string("Location", "http://localhost/api/accommodations/5"))
                .andExpect(jsonPath("$.accommodationType").value("RIAD"));
    }

    @Test
    void create_invalidBody_returns400WithFrenchFieldErrors() throws Exception {
        String invalid = """
                { "name": "", "imageUrl": "ftp://img.example.com/a.jpg", "starRating": 6, "pricePerNight": -1 }
                """;

        mockMvc.perform(post("/api/accommodations").with(admin())
                        .contentType(MediaType.APPLICATION_JSON).content(invalid))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors.destinationId").value("La destination est obligatoire"))
                .andExpect(jsonPath("$.fieldErrors.name").exists())
                .andExpect(jsonPath("$.fieldErrors.description").exists())
                .andExpect(jsonPath("$.fieldErrors.imageUrl").exists())
                .andExpect(jsonPath("$.fieldErrors.accommodationType").exists())
                .andExpect(jsonPath("$.fieldErrors.starRating").exists())
                .andExpect(jsonPath("$.fieldErrors.pricePerNight").exists());
        verify(accommodationService, never()).create(any());
    }

    @Test
    void eventSearch_invalidDate_returns400() throws Exception {
        mockMvc.perform(get("/api/events").param("from", "10/01/2027"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("Valeur invalide '10/01/2027' pour le paramètre 'from'"));
    }

    @Test
    void adminListings_requireAdminRole() throws Exception {
        String body = "{\"status\":\"INACTIVE\"}";
        mockMvc.perform(put("/api/admin/listings/5/status").with(user())
                        .contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isForbidden());

        when(listingAdminService.updateStatus(5L, ListingStatus.INACTIVE)).thenReturn(new ListingSummaryResponse(
                5L, ListingType.ACCOMMODATION, "Riad", null, null, ListingStatus.INACTIVE, null, null));
        mockMvc.perform(put("/api/admin/listings/5/status").with(admin())
                        .contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("INACTIVE"));
    }

    @Test
    void media_publicRead_adminWrite() throws Exception {
        when(mediaService.findByListing(3L, false)).thenReturn(List.of());
        mockMvc.perform(get("/api/listings/3/media")).andExpect(status().isOk());

        String body = "{\"mediaType\":\"IMAGE\",\"url\":\"https://img.example.com/a.jpg\"}";
        mockMvc.perform(post("/api/destinations/1/media").with(user())
                        .contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isForbidden());
        mockMvc.perform(delete("/api/media/9")).andExpect(status().isUnauthorized());
        verify(mediaService, never()).addToDestination(any(), any());
        verify(mediaService, never()).delete(any());
    }

    @Test
    void weather_providerDown_returns503Json() throws Exception {
        when(weatherService.forDestination(1L))
                .thenThrow(new ExternalServiceException("Service météo momentanément indisponible"));

        mockMvc.perform(get("/api/destinations/1/weather"))
                .andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.status").value(503))
                .andExpect(jsonPath("$.message").value("Service météo momentanément indisponible"));
    }

    // ---------- Météo par position : GET /api/weather (public) ----------

    private static WeatherResponse positionWeather() {
        return new WeatherResponse(null, null, 31.63, -7.99, "Africa/Casablanca",
                new WeatherResponse.Current("2026-12-20T13:00", 19.5, 12.0, 1),
                List.of(new WeatherResponse.Daily(LocalDate.of(2026, 12, 20), 21.0, 9.0, 0, 1)),
                "Open-Meteo", Instant.parse("2026-12-20T12:00:00Z"));
    }

    @Test
    void positionWeather_anonymous_returns200_withNullDestination() throws Exception {
        when(weatherService.forPosition(31.6258, -7.9891)).thenReturn(positionWeather());

        mockMvc.perform(get("/api/weather").param("latitude", "31.6258").param("longitude", "-7.9891"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.destinationId").isEmpty())
                .andExpect(jsonPath("$.destinationName").isEmpty())
                .andExpect(jsonPath("$.latitude").value(31.63))
                .andExpect(jsonPath("$.longitude").value(-7.99))
                .andExpect(jsonPath("$.current.temperature").value(19.5))
                .andExpect(jsonPath("$.source").value("Open-Meteo"));
    }

    @Test
    void positionWeather_missingParameter_returns400Json() throws Exception {
        mockMvc.perform(get("/api/weather").param("latitude", "31.63"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400))
                .andExpect(jsonPath("$.message").value("Paramètre obligatoire manquant : 'longitude'"));
        mockMvc.perform(get("/api/weather").param("latitude", "").param("longitude", "-7.99"))
                .andExpect(status().isBadRequest());
        verify(weatherService, never()).forPosition(any(), any());
    }

    @Test
    void positionWeather_nonNumericParameter_returns400Json() throws Exception {
        mockMvc.perform(get("/api/weather").param("latitude", "nord").param("longitude", "-7.99"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400));
        verify(weatherService, never()).forPosition(any(), any());
    }

    @Test
    void positionWeather_outsideMorocco_returns400Json() throws Exception {
        when(weatherService.forPosition(48.86, 2.35))
                .thenThrow(new InvalidRequestException("Météo locale disponible uniquement pour une position au Maroc"));

        mockMvc.perform(get("/api/weather").param("latitude", "48.86").param("longitude", "2.35"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("Météo locale disponible uniquement pour une position au Maroc"));
    }

    @Test
    void positionWeather_providerDown_returns503Json() throws Exception {
        when(weatherService.forPosition(31.63, -7.99))
                .thenThrow(new ExternalServiceException("Service météo momentanément indisponible"));

        mockMvc.perform(get("/api/weather").param("latitude", "31.63").param("longitude", "-7.99"))
                .andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.status").value(503));
    }

    @Test
    void positionWeather_publicRuleCoversOnlyGetOnTheExactPath() throws Exception {
        mockMvc.perform(post("/api/weather").param("latitude", "31.63").param("longitude", "-7.99"))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/weather/details")).andExpect(status().isUnauthorized());
        verify(weatherService, never()).forPosition(any(), any());
    }

    @Test
    void destinationWeather_isUnchanged_andStillPublic() throws Exception {
        when(weatherService.forDestination(1L)).thenReturn(new WeatherResponse(1L, "Marrakech", 31.6258, -7.9891,
                "Africa/Casablanca", null, List.of(), "Open-Meteo", Instant.parse("2026-12-20T12:00:00Z")));

        mockMvc.perform(get("/api/destinations/1/weather"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.destinationId").value(1))
                .andExpect(jsonPath("$.destinationName").value("Marrakech"))
                .andExpect(jsonPath("$.latitude").value(31.6258));
    }
}
