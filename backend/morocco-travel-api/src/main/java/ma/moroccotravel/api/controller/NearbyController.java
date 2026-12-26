package ma.moroccotravel.api.controller;

import ma.moroccotravel.api.dto.NearbyPlaceType;
import ma.moroccotravel.api.dto.NearbyResponse;
import ma.moroccotravel.api.service.NearbyService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/**
 * Lieux du catalogue autour d'une position au Maroc (public, lecture seule). Paramètres : {@code latitude},
 * {@code longitude} (obligatoires), {@code radiusKm} (1–50, défaut 10), {@code limit} (1–50, défaut 20),
 * {@code types} (liste séparée par des virgules, défaut : tous). Erreurs de paramètres → 400.
 */
@RestController
public class NearbyController {

    private final NearbyService service;

    public NearbyController(NearbyService service) {
        this.service = service;
    }

    @GetMapping("/api/nearby")
    public NearbyResponse nearby(@RequestParam Double latitude, @RequestParam Double longitude,
                                 @RequestParam(required = false) Integer radiusKm,
                                 @RequestParam(required = false) Integer limit,
                                 @RequestParam(required = false) List<NearbyPlaceType> types) {
        return service.search(latitude, longitude, radiusKm, limit, types);
    }
}
