package ma.moroccotravel.api.controller;

import ma.moroccotravel.api.dto.WeatherResponse;
import ma.moroccotravel.api.service.WeatherService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;

/** Météo d'une destination (lecture publique, comme les destinations). 503 si le fournisseur est indisponible. */
@RestController
public class WeatherController {

    private final WeatherService service;

    public WeatherController(WeatherService service) {
        this.service = service;
    }

    @GetMapping("/api/destinations/{destinationId}/weather")
    public WeatherResponse forDestination(@PathVariable Long destinationId) {
        return service.forDestination(destinationId);
    }
}
