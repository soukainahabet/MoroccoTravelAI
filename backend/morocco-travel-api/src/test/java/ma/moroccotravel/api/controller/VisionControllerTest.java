package ma.moroccotravel.api.controller;

import ma.moroccotravel.api.config.CorsConfig;
import ma.moroccotravel.api.config.SecurityConfig;
import ma.moroccotravel.api.dto.LandmarkRecognitionResponse;
import ma.moroccotravel.api.exception.ExternalServiceException;
import ma.moroccotravel.api.exception.PayloadTooLargeException;
import ma.moroccotravel.api.exception.RateLimitExceededException;
import ma.moroccotravel.api.exception.UnsupportedFileTypeException;
import ma.moroccotravel.api.security.JwtUserAuthenticationConverter;
import ma.moroccotravel.api.security.RestSecurityErrorHandler;
import ma.moroccotravel.api.service.LandmarkRecognitionService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.RequestPostProcessor;

import java.time.Duration;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Reconnaissance de monuments : utilisateur connecté, multipart, erreurs au format ApiError (413, 415, 429, 503). */
@WebMvcTest(VisionController.class)
@ActiveProfiles("test")
@Import({SecurityConfig.class, CorsConfig.class, RestSecurityErrorHandler.class})
class VisionControllerTest {

    private static final String URL = "/api/vision/landmarks";
    private static final MockMultipartFile IMAGE = new MockMultipartFile("image", "koutoubia.jpg", "image/jpeg",
            new byte[]{(byte) 0xFF, (byte) 0xD8, (byte) 0xFF, 0});

    @Autowired
    private MockMvc mockMvc;
    @MockitoBean
    private LandmarkRecognitionService service;
    @MockitoBean
    private JwtUserAuthenticationConverter jwtConverter;

    private static RequestPostProcessor user() {
        return jwt().jwt(token -> token.subject("7")).authorities(new SimpleGrantedAuthority("ROLE_USER"));
    }

    @Test
    void anonymous_isA401() throws Exception {
        mockMvc.perform(multipart(URL).file(IMAGE)).andExpect(status().isUnauthorized());
        verifyNoInteractions(service);
    }

    @Test
    void recognized_returnsResultWithCatalogMatch() throws Exception {
        when(service.recognize(eq(7L), any())).thenReturn(new LandmarkRecognitionResponse("RECOGNIZED",
                "Mosquée Koutoubia", "Marrakech", 0.92, "Grande mosquée.",
                new LandmarkRecognitionResponse.LandmarkCatalogMatch(10L, "Mosquée Koutoubia", 1L, "Marrakech"),
                "Google Gemini", "vision-model"));

        mockMvc.perform(multipart(URL).file(IMAGE).with(user()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("RECOGNIZED"))
                .andExpect(jsonPath("$.confidence").value(0.92))
                .andExpect(jsonPath("$.catalogMatch.listingId").value(10))
                .andExpect(jsonPath("$.provider").value("Google Gemini"));
        verify(service).recognize(eq(7L), any());
    }

    @Test
    void missingImagePart_isA400() throws Exception {
        MockMultipartFile other = new MockMultipartFile("photo", "x.jpg", "image/jpeg", new byte[]{1});

        mockMvc.perform(multipart(URL).file(other).with(user()))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("Fichier 'image' manquant dans la requête"));
        verifyNoInteractions(service);
    }

    @Test
    void jsonBody_isA415() throws Exception {
        mockMvc.perform(post(URL).with(user()).contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isUnsupportedMediaType());
        verifyNoInteractions(service);
    }

    @Test
    void serviceErrors_keepTheirStatus_inApiErrorFormat() throws Exception {
        when(service.recognize(eq(7L), any()))
                .thenThrow(new PayloadTooLargeException("Image trop volumineuse : 5 Mo au plus"))
                .thenThrow(new UnsupportedFileTypeException("Format d'image non pris en charge"))
                .thenThrow(new ExternalServiceException("Non configurée"));

        mockMvc.perform(multipart(URL).file(IMAGE).with(user()))
                .andExpect(status().isContentTooLarge())
                .andExpect(jsonPath("$.status").value(413))
                .andExpect(jsonPath("$.path").value(URL));
        mockMvc.perform(multipart(URL).file(IMAGE).with(user()))
                .andExpect(status().isUnsupportedMediaType())
                .andExpect(jsonPath("$.message").value("Format d'image non pris en charge"));
        mockMvc.perform(multipart(URL).file(IMAGE).with(user()))
                .andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.message").value("Non configurée"));
    }

    @Test
    void quotaExceeded_isA429_withRetryAfter() throws Exception {
        when(service.recognize(eq(7L), any())).thenThrow(new RateLimitExceededException("Limite", Duration.ofMinutes(3)));

        mockMvc.perform(multipart(URL).file(IMAGE).with(user()))
                .andExpect(status().isTooManyRequests())
                .andExpect(header().string("Retry-After", "180"));
    }
}
