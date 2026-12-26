package ma.moroccotravel.api.controller;

import ma.moroccotravel.api.dto.LandmarkRecognitionResponse;
import ma.moroccotravel.api.service.LandmarkRecognitionService;
import org.springframework.http.MediaType;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

/**
 * Reconnaissance de monuments (utilisateur connecté). Image en multipart (champ {@code image}) : JPEG, PNG ou WebP,
 * 5 Mo au plus ; 413, 415, 429 (quota) ou 503 (IA non configurée ou indisponible) sinon.
 */
@RestController
@RequestMapping("/api/vision")
public class VisionController {

    private final LandmarkRecognitionService service;

    public VisionController(LandmarkRecognitionService service) {
        this.service = service;
    }

    @PostMapping(path = "/landmarks", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public LandmarkRecognitionResponse recognize(@AuthenticationPrincipal Jwt jwt,
                                                 @RequestPart("image") MultipartFile image) {
        return service.recognize(CurrentUser.id(jwt), image);
    }
}
