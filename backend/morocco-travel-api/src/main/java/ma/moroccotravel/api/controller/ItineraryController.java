package ma.moroccotravel.api.controller;

import jakarta.validation.Valid;
import ma.moroccotravel.api.dto.ItineraryItemRequest;
import ma.moroccotravel.api.dto.ItineraryRequest;
import ma.moroccotravel.api.dto.ItineraryResponse;
import ma.moroccotravel.api.dto.ItinerarySummaryResponse;
import ma.moroccotravel.api.dto.PageResponse;
import ma.moroccotravel.api.dto.ReorderItemsRequest;
import ma.moroccotravel.api.service.ItineraryCommandService;
import ma.moroccotravel.api.service.ItineraryService;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.support.ServletUriComponentsBuilder;

import java.net.URI;

/** Itinéraires de l'utilisateur connecté (ceux des autres utilisateurs répondent 404). */
@RestController
@RequestMapping("/api/itineraries")
public class ItineraryController {

    private final ItineraryService service;
    /** Création et modification : taux de change éventuel obtenu hors transaction. */
    private final ItineraryCommandService commands;

    public ItineraryController(ItineraryService service, ItineraryCommandService commands) {
        this.service = service;
        this.commands = commands;
    }

    @GetMapping
    public PageResponse<ItinerarySummaryResponse> findMine(@AuthenticationPrincipal Jwt jwt,
                                                           @PageableDefault(size = PageDefaults.SIZE) Pageable pageable) {
        return service.findMine(CurrentUser.id(jwt), pageable);
    }

    @GetMapping("/{id}")
    public ItineraryResponse findById(@AuthenticationPrincipal Jwt jwt, @PathVariable Long id) {
        return service.findMine(CurrentUser.id(jwt), id);
    }

    @PostMapping
    public ResponseEntity<ItineraryResponse> create(@AuthenticationPrincipal Jwt jwt,
                                                    @Valid @RequestBody ItineraryRequest request) {
        ItineraryResponse created = commands.create(CurrentUser.id(jwt), request);
        URI location = ServletUriComponentsBuilder.fromCurrentRequest()
                .path("/{id}").buildAndExpand(created.id()).toUri();
        return ResponseEntity.created(location).body(created);
    }

    @PutMapping("/{id}")
    public ItineraryResponse update(@AuthenticationPrincipal Jwt jwt, @PathVariable Long id,
                                    @Valid @RequestBody ItineraryRequest request) {
        return commands.update(CurrentUser.id(jwt), id, request);
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(@AuthenticationPrincipal Jwt jwt, @PathVariable Long id) {
        service.delete(CurrentUser.id(jwt), id);
        return ResponseEntity.noContent().build();
    }

    /** Ajoute une étape en fin d'itinéraire ; renvoie l'itinéraire complet. */
    @PostMapping("/{id}/items")
    public ItineraryResponse addItem(@AuthenticationPrincipal Jwt jwt, @PathVariable Long id,
                                     @Valid @RequestBody ItineraryItemRequest request) {
        return service.addItem(CurrentUser.id(jwt), id, request);
    }

    @PutMapping("/{id}/items/{itemId}")
    public ItineraryResponse updateItem(@AuthenticationPrincipal Jwt jwt, @PathVariable Long id,
                                        @PathVariable Long itemId, @Valid @RequestBody ItineraryItemRequest request) {
        return service.updateItem(CurrentUser.id(jwt), id, itemId, request);
    }

    @DeleteMapping("/{id}/items/{itemId}")
    public ItineraryResponse removeItem(@AuthenticationPrincipal Jwt jwt, @PathVariable Long id,
                                        @PathVariable Long itemId) {
        return service.removeItem(CurrentUser.id(jwt), id, itemId);
    }

    /** Corps : {"itemIds": [12, 10, 11]} = nouvel ordre complet. */
    @PutMapping("/{id}/items/order")
    public ItineraryResponse reorderItems(@AuthenticationPrincipal Jwt jwt, @PathVariable Long id,
                                          @Valid @RequestBody ReorderItemsRequest request) {
        return service.reorderItems(CurrentUser.id(jwt), id, request);
    }
}
