package ma.moroccotravel.api.controller;

import jakarta.validation.Valid;
import ma.moroccotravel.api.dto.AssistantPlanRequest;
import ma.moroccotravel.api.dto.AssistantPlanResponse;
import ma.moroccotravel.api.dto.AssistantSaveRequest;
import ma.moroccotravel.api.dto.AssistantStatusResponse;
import ma.moroccotravel.api.dto.ItineraryResponse;
import ma.moroccotravel.api.service.AssistantService;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.net.URI;

/** Assistant de voyage IA (utilisateur connecté). 503 explicite si le fournisseur n'est pas configuré ou indisponible. */
@RestController
@RequestMapping("/api/assistant")
public class AssistantController {

    private final AssistantService service;

    public AssistantController(AssistantService service) {
        this.service = service;
    }

    @GetMapping("/status")
    public AssistantStatusResponse status() {
        return service.status();
    }

    @PostMapping("/plan")
    public AssistantPlanResponse plan(@Valid @RequestBody AssistantPlanRequest request) {
        return service.plan(request);
    }

    /** Enregistre un plan (relu et éventuellement modifié) comme itinéraire de l'utilisateur. */
    @PostMapping("/itineraries")
    public ResponseEntity<ItineraryResponse> save(@AuthenticationPrincipal Jwt jwt,
                                                  @Valid @RequestBody AssistantSaveRequest request) {
        ItineraryResponse created = service.save(CurrentUser.id(jwt), request);
        return ResponseEntity.created(URI.create("/api/itineraries/" + created.id())).body(created);
    }
}
