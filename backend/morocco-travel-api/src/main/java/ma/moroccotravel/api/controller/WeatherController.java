package ma.moroccotravel.api.controller;

import ma.moroccotravel.api.dto.WeatherResponse;
import ma.moroccotravel.api.service.WeatherService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * Météo d'une destination ou d'une position au Maroc (lecture publique). 503 si le fournisseur est indisponible.
 */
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

    /**
     * Météo autour d'une position au Maroc (public, lecture seule). Coordonnées arrondies à 0,01° par le service ;
     * absentes ou non numériques → 400 (gestionnaire global), hors Maroc ou non finies → 400, fournisseur → 503.
     */
    @GetMapping("/api/weather")
    public WeatherResponse forPosition(@RequestParam Double latitude, @RequestParam Double longitude) {
        return service.forPosition(latitude, longitude);
    }
}
