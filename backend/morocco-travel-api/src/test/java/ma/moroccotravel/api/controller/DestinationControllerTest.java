package ma.moroccotravel.api.controller;

import ma.moroccotravel.api.config.CorsConfig;
import ma.moroccotravel.api.config.SecurityConfig;
import ma.moroccotravel.api.dto.CreateDestinationRequest;
import ma.moroccotravel.api.dto.DestinationResponse;
import ma.moroccotravel.api.dto.PageResponse;
import ma.moroccotravel.api.dto.UpdateDestinationRequest;
import ma.moroccotravel.api.entity.DestinationCategory;
import ma.moroccotravel.api.exception.InvalidRequestException;
import ma.moroccotravel.api.exception.ResourceNotFoundException;
import ma.moroccotravel.api.security.JwtUserAuthenticationConverter;
import ma.moroccotravel.api.security.RestSecurityErrorHandler;
import ma.moroccotravel.api.service.DestinationService;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.http.MediaType;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import java.time.Instant;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Teste la couche web seule (routing, validation, sérialisation JSON, codes HTTP).
 * Le service est simulé : aucune base de données n'est sollicitée.
 * La vraie configuration de sécurité est importée pour vérifier les règles d'accès.
 */
@WebMvcTest(DestinationController.class)
@ActiveProfiles("test")
@Import({SecurityConfig.class, CorsConfig.class, RestSecurityErrorHandler.class})
class DestinationControllerTest {

    private static final String VALID_BODY = """
            {
              "name": "Jemaa el-Fna",
              "description": "Place mythique de la médina",
              "city": "Marrakech",
              "region": "Marrakech-Safi",
              "category": "MEDINA",
              "imageUrl": "https://img.example.com/jemaa.jpg",
              "latitude": 31.6258,
              "longitude": -7.9891
            }
            """;

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private DestinationService destinationService;

    /** Requis par SecurityConfig ; jamais sollicité ici (pas de vrai JWT dans ces tests). */
    @MockitoBean
    private JwtUserAuthenticationConverter jwtConverter;

    @Test
    @WithMockUser(roles = "ADMIN")
    void create_returns201WithLocationHeader() throws Exception {
        when(destinationService.create(any(CreateDestinationRequest.class))).thenReturn(response(1L));

        mockMvc.perform(post("/api/destinations")
                        .contentType(MediaType.APPLICATION_JSON).content(VALID_BODY))
                .andExpect(status().isCreated())
                .andExpect(header().string("Location", "http://localhost/api/destinations/1"))
                .andExpect(jsonPath("$.id").value(1))
                .andExpect(jsonPath("$.name").value("Jemaa el-Fna"))
                .andExpect(jsonPath("$.category").value("MEDINA"));
    }

    @Test
    @WithMockUser(roles = "ADMIN")
    void create_returns400WithFieldErrorsWhenInvalid() throws Exception {
        String invalidBody = """
                { "name": "", "city": "Marrakech", "region": "Marrakech-Safi", "latitude": 120 }
                """;

        mockMvc.perform(post("/api/destinations")
                        .contentType(MediaType.APPLICATION_JSON).content(invalidBody))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400))
                .andExpect(jsonPath("$.fieldErrors.name").exists())
                .andExpect(jsonPath("$.fieldErrors.description").exists())
                .andExpect(jsonPath("$.fieldErrors.category").exists())
                .andExpect(jsonPath("$.fieldErrors.latitude").exists());
        verify(destinationService, never()).create(any());
    }

    @Test
    @WithMockUser(roles = "ADMIN")
    void create_returns400WhenCategoryUnknown() throws Exception {
        mockMvc.perform(post("/api/destinations")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(VALID_BODY.replace("MEDINA", "VOLCANO")))
                .andExpect(status().isBadRequest());
    }

    // ---------- Pagination ----------

    @Test
    void findAll_returnsPageWithMetadata() throws Exception {
        when(destinationService.findAll(any(Pageable.class)))
                .thenReturn(new PageResponse<>(List.of(response(1L), response(2L)), 0, 10, 12, 2, true, false));

        mockMvc.perform(get("/api/destinations"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content.length()").value(2))
                .andExpect(jsonPath("$.content[0].id").value(1))
                .andExpect(jsonPath("$.number").value(0))
                .andExpect(jsonPath("$.size").value(10))
                .andExpect(jsonPath("$.totalElements").value(12))
                .andExpect(jsonPath("$.totalPages").value(2))
                .andExpect(jsonPath("$.first").value(true))
                .andExpect(jsonPath("$.last").value(false));
    }

    @Test
    void findAll_usesDefaultPaginationWhenNoParams() throws Exception {
        when(destinationService.findAll(any(Pageable.class))).thenReturn(emptyPage());

        mockMvc.perform(get("/api/destinations")).andExpect(status().isOk());

        Pageable pageable = capturePageable();
        assertThat(pageable.getPageNumber()).isZero();
        assertThat(pageable.getPageSize()).isEqualTo(10);
        assertThat(pageable.getSort().isUnsorted()).isTrue();
    }

    @Test
    void findAll_bindsPageSizeAndSortParams() throws Exception {
        when(destinationService.findAll(any(Pageable.class))).thenReturn(emptyPage());

        mockMvc.perform(get("/api/destinations")
                        .param("page", "2").param("size", "5")
                        .param("sort", "city,desc").param("sort", "name"))
                .andExpect(status().isOk());

        Pageable pageable = capturePageable();
        assertThat(pageable.getPageNumber()).isEqualTo(2);
        assertThat(pageable.getPageSize()).isEqualTo(5);
        assertThat(pageable.getSort()).isEqualTo(Sort.by(Sort.Order.desc("city"), Sort.Order.asc("name")));
    }

    @Test
    void findAll_capsPageSizeAtConfiguredMaximum() throws Exception {
        when(destinationService.findAll(any(Pageable.class))).thenReturn(emptyPage());

        mockMvc.perform(get("/api/destinations").param("size", "500")).andExpect(status().isOk());

        assertThat(capturePageable().getPageSize()).isEqualTo(100);
    }

    @Test
    void findAll_returnsEmptyPage() throws Exception {
        when(destinationService.findAll(any(Pageable.class))).thenReturn(emptyPage());

        mockMvc.perform(get("/api/destinations").param("page", "3"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content").isEmpty())
                .andExpect(jsonPath("$.totalElements").value(0))
                .andExpect(jsonPath("$.totalPages").value(0))
                .andExpect(jsonPath("$.first").value(true))
                .andExpect(jsonPath("$.last").value(true));
    }

    @Test
    void findAll_returns400OnUnknownSortField() throws Exception {
        when(destinationService.findAll(any(Pageable.class)))
                .thenThrow(new InvalidRequestException("Tri impossible sur le champ 'foo'"));

        mockMvc.perform(get("/api/destinations").param("sort", "foo"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400))
                .andExpect(jsonPath("$.message").value("Tri impossible sur le champ 'foo'"));
    }

    @Test
    void findById_returns200() throws Exception {
        when(destinationService.findById(1L)).thenReturn(response(1L));

        mockMvc.perform(get("/api/destinations/1"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.city").value("Marrakech"));
    }

    @Test
    void findById_returns404WhenNotFound() throws Exception {
        when(destinationService.findById(99L)).thenThrow(new ResourceNotFoundException("Destination", 99L));

        mockMvc.perform(get("/api/destinations/99"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.status").value(404))
                .andExpect(jsonPath("$.message").value("Destination introuvable avec l'id 99"))
                .andExpect(jsonPath("$.path").value("/api/destinations/99"));
    }

    @Test
    void findAll_fallsBackToDefaultsOnUnparsablePageParams() throws Exception {
        when(destinationService.findAll(any(Pageable.class))).thenReturn(emptyPage());

        mockMvc.perform(get("/api/destinations").param("page", "-1").param("size", "abc"))
                .andExpect(status().isOk());

        Pageable pageable = capturePageable();
        assertThat(pageable.getPageNumber()).isZero();
        assertThat(pageable.getPageSize()).isEqualTo(10);
    }

    // ---------- Recherche paginée ----------

    @Test
    void search_combinesFiltersAndPagination() throws Exception {
        when(destinationService.search(any(), any(), any(), any(), any(Pageable.class)))
                .thenReturn(new PageResponse<>(List.of(response(1L)), 1, 5, 6, 2, false, true));

        mockMvc.perform(get("/api/destinations/search")
                        .param("name", "jemaa").param("city", "Marrakech").param("region", "Marrakech-Safi")
                        .param("category", "MEDINA")
                        .param("page", "1").param("size", "5").param("sort", "name,desc"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content.length()").value(1))
                .andExpect(jsonPath("$.content[0].id").value(1))
                .andExpect(jsonPath("$.number").value(1))
                .andExpect(jsonPath("$.size").value(5))
                .andExpect(jsonPath("$.totalElements").value(6))
                .andExpect(jsonPath("$.totalPages").value(2))
                .andExpect(jsonPath("$.first").value(false))
                .andExpect(jsonPath("$.last").value(true));

        ArgumentCaptor<Pageable> captor = ArgumentCaptor.forClass(Pageable.class);
        verify(destinationService).search(eq("jemaa"), eq("Marrakech"), eq("Marrakech-Safi"),
                eq(DestinationCategory.MEDINA), captor.capture());
        assertThat(captor.getValue().getPageNumber()).isEqualTo(1);
        assertThat(captor.getValue().getPageSize()).isEqualTo(5);
        assertThat(captor.getValue().getSort()).isEqualTo(Sort.by(Sort.Order.desc("name")));
    }

    @Test
    void search_usesDefaultPaginationWhenNoParams() throws Exception {
        when(destinationService.search(any(), any(), any(), any(), any(Pageable.class))).thenReturn(emptyPage());

        mockMvc.perform(get("/api/destinations/search")).andExpect(status().isOk());

        Pageable pageable = captureSearchPageable();
        assertThat(pageable.getPageNumber()).isZero();
        assertThat(pageable.getPageSize()).isEqualTo(10);
        assertThat(pageable.getSort().isUnsorted()).isTrue();
    }

    @Test
    void search_bindsAscendingSort() throws Exception {
        when(destinationService.search(any(), any(), any(), any(), any(Pageable.class))).thenReturn(emptyPage());

        mockMvc.perform(get("/api/destinations/search").param("city", "Fès").param("sort", "createdAt,asc"))
                .andExpect(status().isOk());

        assertThat(captureSearchPageable().getSort()).isEqualTo(Sort.by(Sort.Order.asc("createdAt")));
    }

    @Test
    void search_capsPageSizeAtConfiguredMaximum() throws Exception {
        when(destinationService.search(any(), any(), any(), any(), any(Pageable.class))).thenReturn(emptyPage());

        mockMvc.perform(get("/api/destinations/search").param("size", "1000")).andExpect(status().isOk());

        assertThat(captureSearchPageable().getPageSize()).isEqualTo(100);
    }

    @Test
    void search_returnsEmptyPage() throws Exception {
        when(destinationService.search(any(), any(), any(), any(), any(Pageable.class))).thenReturn(emptyPage());

        mockMvc.perform(get("/api/destinations/search").param("city", "Atlantis"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content").isEmpty())
                .andExpect(jsonPath("$.totalElements").value(0))
                .andExpect(jsonPath("$.totalPages").value(0))
                .andExpect(jsonPath("$.first").value(true))
                .andExpect(jsonPath("$.last").value(true));
    }

    @Test
    void search_returns400OnUnknownSortField() throws Exception {
        when(destinationService.search(any(), any(), any(), any(), any(Pageable.class)))
                .thenThrow(new InvalidRequestException("Tri impossible sur le champ 'foo'"));

        mockMvc.perform(get("/api/destinations/search").param("city", "Fès").param("sort", "foo"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("Tri impossible sur le champ 'foo'"));
    }

    @Test
    void search_returns400OnUnknownCategory() throws Exception {
        mockMvc.perform(get("/api/destinations/search").param("category", "VOLCANO"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400))
                .andExpect(jsonPath("$.message").value("Valeur invalide 'VOLCANO' pour le paramètre 'category'"));
        verify(destinationService, never()).search(any(), any(), any(), any(), any());
    }

    @Test
    void search_passesNullForMissingCriteria() throws Exception {
        when(destinationService.search(any(), any(), any(), any(), any(Pageable.class))).thenReturn(emptyPage());

        mockMvc.perform(get("/api/destinations/search").param("region", "Souss-Massa")).andExpect(status().isOk());

        verify(destinationService).search(isNull(), isNull(), eq("Souss-Massa"), isNull(), any(Pageable.class));
    }

    @Test
    @WithMockUser(roles = "ADMIN")
    void update_returns200() throws Exception {
        when(destinationService.update(eq(1L), any(UpdateDestinationRequest.class))).thenReturn(response(1L));

        mockMvc.perform(put("/api/destinations/1")
                        .contentType(MediaType.APPLICATION_JSON).content(VALID_BODY))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(1));
    }

    @Test
    @WithMockUser(roles = "ADMIN")
    void update_returns404WhenNotFound() throws Exception {
        when(destinationService.update(eq(99L), any(UpdateDestinationRequest.class)))
                .thenThrow(new ResourceNotFoundException("Destination", 99L));

        mockMvc.perform(put("/api/destinations/99")
                        .contentType(MediaType.APPLICATION_JSON).content(VALID_BODY))
                .andExpect(status().isNotFound());
    }

    @Test
    @WithMockUser(roles = "ADMIN")
    void delete_returns204() throws Exception {
        mockMvc.perform(delete("/api/destinations/1"))
                .andExpect(status().isNoContent());
        verify(destinationService).delete(1L);
    }

    @Test
    @WithMockUser(roles = "ADMIN")
    void delete_returns404WhenNotFound() throws Exception {
        doThrow(new ResourceNotFoundException("Destination", 99L)).when(destinationService).delete(99L);

        mockMvc.perform(delete("/api/destinations/99"))
                .andExpect(status().isNotFound());
    }

    @Test
    @WithMockUser(roles = "ADMIN")
    void delete_refusedBecauseOfAttachedServices_returns422WithTheMessage() throws Exception {
        String message = "Impossible de supprimer cette destination : des services (hébergements, restaurants, activités ou événements) y sont encore rattachés. Supprimez-les ou rattachez-les à une autre destination d'abord.";
        doThrow(new ma.moroccotravel.api.exception.OperationNotAllowedException(message)).when(destinationService).delete(5L);

        mockMvc.perform(delete("/api/destinations/5"))
                .andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.message").value(message));
    }

    // ---------- Règles de sécurité ----------

    @Test
    void get_isPublic_withoutAuthentication() throws Exception {
        when(destinationService.findAll(any(Pageable.class))).thenReturn(emptyPage());

        mockMvc.perform(get("/api/destinations"))
                .andExpect(status().isOk());
    }

    @Test
    void create_returns401WhenAnonymous() throws Exception {
        mockMvc.perform(post("/api/destinations")
                        .contentType(MediaType.APPLICATION_JSON).content(VALID_BODY))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.status").value(401))
                .andExpect(jsonPath("$.path").value("/api/destinations"));
        verify(destinationService, never()).create(any());
    }

    @Test
    @WithMockUser(roles = "USER")
    void create_returns403WhenNotAdmin() throws Exception {
        mockMvc.perform(post("/api/destinations")
                        .contentType(MediaType.APPLICATION_JSON).content(VALID_BODY))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.status").value(403));
        verify(destinationService, never()).create(any());
    }

    @Test
    void delete_returns401WhenAnonymous() throws Exception {
        mockMvc.perform(delete("/api/destinations/1"))
                .andExpect(status().isUnauthorized());
        verify(destinationService, never()).delete(any());
    }

    private Pageable capturePageable() {
        ArgumentCaptor<Pageable> captor = ArgumentCaptor.forClass(Pageable.class);
        verify(destinationService).findAll(captor.capture());
        return captor.getValue();
    }

    private Pageable captureSearchPageable() {
        ArgumentCaptor<Pageable> captor = ArgumentCaptor.forClass(Pageable.class);
        verify(destinationService).search(any(), any(), any(), any(), captor.capture());
        return captor.getValue();
    }

    private static PageResponse<DestinationResponse> emptyPage() {
        return new PageResponse<>(List.of(), 0, 10, 0, 0, true, true);
    }

    private static DestinationResponse response(Long id) {
        return new DestinationResponse(id, "Jemaa el-Fna", "Place mythique de la médina", "Marrakech",
                "Marrakech-Safi", DestinationCategory.MEDINA, "https://img.example.com/jemaa.jpg",
                31.6258, -7.9891, Instant.parse("2026-01-01T10:00:00Z"), Instant.parse("2026-01-01T10:00:00Z"));
    }
}
