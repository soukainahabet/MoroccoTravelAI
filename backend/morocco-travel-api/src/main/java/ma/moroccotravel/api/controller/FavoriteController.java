package ma.moroccotravel.api.controller;

import ma.moroccotravel.api.dto.FavoriteRequest;
import ma.moroccotravel.api.dto.FavoriteResponse;
import ma.moroccotravel.api.dto.PageResponse;
import ma.moroccotravel.api.service.FavoriteService;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** Favoris de l'utilisateur connecté. */
@RestController
@RequestMapping("/api/users/me/favorites")
public class FavoriteController {

    private final FavoriteService service;

    public FavoriteController(FavoriteService service) {
        this.service = service;
    }

    @GetMapping
    public PageResponse<FavoriteResponse> findMine(@AuthenticationPrincipal Jwt jwt,
                                                   @PageableDefault(size = PageDefaults.SIZE) Pageable pageable) {
        return service.findMine(CurrentUser.id(jwt), pageable);
    }

    /** Corps : {"destinationId": 1} OU {"listingId": 5}. */
    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public FavoriteResponse add(@AuthenticationPrincipal Jwt jwt, @RequestBody FavoriteRequest request) {
        return service.add(CurrentUser.id(jwt), request);
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> remove(@AuthenticationPrincipal Jwt jwt, @PathVariable Long id) {
        service.remove(CurrentUser.id(jwt), id);
        return ResponseEntity.noContent().build();
    }
}
