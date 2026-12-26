package ma.moroccotravel.api.controller;

import ma.moroccotravel.api.config.CorsConfig;
import ma.moroccotravel.api.config.SecurityConfig;
import ma.moroccotravel.api.dto.NearbyPlaceResponse;
import ma.moroccotravel.api.dto.NearbyPlaceType;
import ma.moroccotravel.api.dto.NearbyResponse;
import ma.moroccotravel.api.exception.InvalidRequestException;
import ma.moroccotravel.api.security.JwtUserAuthenticationConverter;
import ma.moroccotravel.api.security.RestSecurityErrorHandler;
import ma.moroccotravel.api.service.NearbyService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** GET /api/nearby : public en lecture seule, paramètres validés, erreurs JSON. */
@WebMvcTest(NearbyController.class)
@ActiveProfiles("test")
@Import({SecurityConfig.class, CorsConfig.class, RestSecurityErrorHandler.class})
class NearbyControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private NearbyService nearbyService;
    /** Requis par SecurityConfig ; aucune requête de ce test n'envoie de token. */
    @MockitoBean
    private JwtUserAuthenticationConverter jwtConverter;

    private static NearbyResponse response() {
        return new NearbyResponse(31.626, -7.989, 10, 20, false, List.of(
                new NearbyPlaceResponse(NearbyPlaceType.RESTAURANT, 10L, "Café", null, "Marocaine", "Marrakech",
                        "Marrakech-Safi", 31.6259, -7.9892, 22, null, null, null, new BigDecimal("120.00")),
                new NearbyPlaceResponse(NearbyPlaceType.EVENT, 13L, "Festival", "FESTIVAL", null, "Marrakech",
                        "Marrakech-Safi", 31.6262, -7.9895, 52, "https://img.example.com/f.jpg",
                        LocalDate.of(2026, 12, 20), LocalDate.of(2026, 12, 24), null)));
    }

    @Test
    void anonymous_getsTheNearbyPlaces() throws Exception {
        when(nearbyService.search(eq(31.6258), eq(-7.9891), isNull(), isNull(), isNull())).thenReturn(response());

        mockMvc.perform(get("/api/nearby").param("latitude", "31.6258").param("longitude", "-7.9891"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.latitude").value(31.626))
                .andExpect(jsonPath("$.radiusKm").value(10))
                .andExpect(jsonPath("$.truncated").value(false))
                .andExpect(jsonPath("$.places.length()").value(2))
                .andExpect(jsonPath("$.places[0].type").value("RESTAURANT"))
                .andExpect(jsonPath("$.places[0].distanceMeters").value(22))
                .andExpect(jsonPath("$.places[0].price").value(120.0))
                .andExpect(jsonPath("$.places[1].price").doesNotExist())
                .andExpect(jsonPath("$.places[0].cuisine").value("Marocaine"))
                .andExpect(jsonPath("$.places[1].startDate").value("2026-12-20"));
    }

    @Test
    void parameters_arePassedToTheService() throws Exception {
        when(nearbyService.search(eq(31.63), eq(-7.99), eq(5), eq(3),
                eq(List.of(NearbyPlaceType.RESTAURANT, NearbyPlaceType.EVENT)))).thenReturn(response());

        mockMvc.perform(get("/api/nearby").param("latitude", "31.63").param("longitude", "-7.99")
                        .param("radiusKm", "5").param("limit", "3").param("types", "RESTAURANT,EVENT"))
                .andExpect(status().isOk());
    }

    @Test
    void missingCoordinate_returns400Json() throws Exception {
        mockMvc.perform(get("/api/nearby").param("latitude", "31.63"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("Paramètre obligatoire manquant : 'longitude'"));
        verify(nearbyService, never()).search(any(), any(), any(), any(), any());
    }

    @Test
    void invalidValues_return400Json() throws Exception {
        mockMvc.perform(get("/api/nearby").param("latitude", "nord").param("longitude", "-7.99"))
                .andExpect(status().isBadRequest());
        mockMvc.perform(get("/api/nearby").param("latitude", "31.63").param("longitude", "-7.99")
                        .param("radiusKm", "2.5"))
                .andExpect(status().isBadRequest());
        mockMvc.perform(get("/api/nearby").param("latitude", "31.63").param("longitude", "-7.99")
                        .param("types", "TAXI"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400));
        verify(nearbyService, never()).search(any(), any(), any(), any(), any());
    }

    @Test
    void serviceValidationErrors_return400Json() throws Exception {
        when(nearbyService.search(any(), any(), eq(51), any(), any()))
                .thenThrow(new InvalidRequestException("Le rayon doit être compris entre 1 et 50 km"));
        when(nearbyService.search(eq(48.86), any(), any(), any(), any()))
                .thenThrow(new InvalidRequestException(
                        "Exploration à proximité disponible uniquement pour une position au Maroc"));

        mockMvc.perform(get("/api/nearby").param("latitude", "31.63").param("longitude", "-7.99")
                        .param("radiusKm", "51"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("Le rayon doit être compris entre 1 et 50 km"));
        mockMvc.perform(get("/api/nearby").param("latitude", "48.86").param("longitude", "2.35"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message")
                        .value("Exploration à proximité disponible uniquement pour une position au Maroc"));
    }

    @Test
    void publicRule_coversOnlyGetOnTheExactPath() throws Exception {
        mockMvc.perform(post("/api/nearby").param("latitude", "31.63").param("longitude", "-7.99"))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(delete("/api/nearby")).andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/nearby/details")).andExpect(status().isUnauthorized());
        verify(nearbyService, never()).search(any(), any(), any(), any(), any());
    }
}
