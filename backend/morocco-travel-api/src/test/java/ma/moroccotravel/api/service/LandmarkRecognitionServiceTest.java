package ma.moroccotravel.api.service;

import ma.moroccotravel.api.ai.LandmarkRecognizer;
import ma.moroccotravel.api.ai.LandmarkRecognizer.Candidate;
import ma.moroccotravel.api.ai.VisionProperties;
import ma.moroccotravel.api.dto.LandmarkRecognitionResponse.LandmarkCatalogMatch;
import ma.moroccotravel.api.exception.ExternalServiceException;
import ma.moroccotravel.api.exception.InvalidRequestException;
import ma.moroccotravel.api.exception.PayloadTooLargeException;
import ma.moroccotravel.api.exception.RateLimitExceededException;
import ma.moroccotravel.api.exception.UnsupportedFileTypeException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InOrder;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.junit.jupiter.MockitoSettings;
import org.mockito.quality.Strictness;
import org.springframework.mock.web.MockMultipartFile;

import java.time.Duration;
import java.util.Arrays;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

/** Reconnaissance de monuments : contrôles du fichier avant tout appel, quota, seuil de confiance, catalogue réel. */
@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
class LandmarkRecognitionServiceTest {

    @Mock
    private LandmarkRecognizer recognizer;
    @Mock
    private LandmarkCatalogMatcher matcher;
    @Mock
    private VisionRateLimiter rateLimiter;

    private LandmarkRecognitionService service;

    @BeforeEach
    void setUp() {
        service = new LandmarkRecognitionService(recognizer, matcher, rateLimiter,
                new VisionProperties(0.6, true, 20, Duration.ofHours(1)));
        when(recognizer.isConfigured()).thenReturn(true);
        when(recognizer.providerName()).thenReturn("Google Gemini");
        when(recognizer.model()).thenReturn("vision-model");
        when(matcher.match(anyString(), any())).thenReturn(Optional.empty());
    }

    private static MockMultipartFile file(byte[] content, String contentType) {
        return new MockMultipartFile("image", "photo.jpg", contentType, content);
    }

    private static MockMultipartFile jpeg() {
        return file(ImageFormatTest.JPEG, "image/jpeg");
    }

    private static Candidate candidate(String status, String name, boolean inMorocco, double confidence) {
        return new Candidate(status, name, "Marrakech", inMorocco, confidence, "Une description.");
    }

    @Test
    void recognized_withCatalogMatch() {
        when(recognizer.recognize(ImageFormatTest.JPEG, "image/jpeg"))
                .thenReturn(candidate("RECOGNIZED", " Mosquée Koutoubia ", true, 0.912));
        when(matcher.match("Mosquée Koutoubia", "Marrakech"))
                .thenReturn(Optional.of(new LandmarkCatalogMatch(10L, "Mosquée Koutoubia", 1L, "Marrakech")));

        var response = service.recognize(7L, jpeg());

        assertThat(response.status()).isEqualTo("RECOGNIZED");
        assertThat(response.name()).isEqualTo("Mosquée Koutoubia");
        assertThat(response.confidence()).isEqualTo(0.91);
        assertThat(response.catalogMatch().listingId()).isEqualTo(10L);
        assertThat(response.provider()).isEqualTo("Google Gemini");
        assertThat(response.model()).isEqualTo("vision-model");
    }

    @Test
    void recognized_withoutCatalogMatch_keepsAiAnswer_withoutLink() {
        when(recognizer.recognize(any(), anyString())).thenReturn(candidate("RECOGNIZED", "Kasbah des Oudayas", true, 0.8));

        var response = service.recognize(7L, jpeg());

        assertThat(response.status()).isEqualTo("RECOGNIZED");
        assertThat(response.catalogMatch()).isNull();
    }

    @Test
    void realMimeType_comesFromSignature_notFromClient() {
        when(recognizer.recognize(any(), anyString())).thenReturn(candidate("UNKNOWN", "", true, 0));

        service.recognize(7L, file(ImageFormatTest.PNG, "image/jpeg"));

        verify(recognizer).recognize(ImageFormatTest.PNG, "image/png");
    }

    @Test
    void lowConfidence_outsideMorocco_unknownStatus_orNoName_areUnknown_withoutCatalogLookup() {
        for (Candidate candidate : new Candidate[]{candidate("RECOGNIZED", "Koutoubia", true, 0.59),
                candidate("RECOGNIZED", "Tour Eiffel", false, 0.99), candidate("UNKNOWN", "Koutoubia", true, 0.9),
                candidate("RECOGNIZED", "  ", true, 0.9), candidate("RECOGNIZED", "Koutoubia", true, Double.NaN)}) {
            when(recognizer.recognize(any(), anyString())).thenReturn(candidate);

            var response = service.recognize(7L, jpeg());

            assertThat(response.status()).isEqualTo("UNKNOWN");
            assertThat(response.name()).isNull();
            assertThat(response.description()).isNull();
            assertThat(response.catalogMatch()).isNull();
        }
        verify(matcher, never()).match(anyString(), any());
    }

    @Test
    void emptyFile_isA400_withoutCall() {
        assertThatThrownBy(() -> service.recognize(7L, file(new byte[0], "image/jpeg")))
                .isInstanceOf(InvalidRequestException.class);
        assertThatThrownBy(() -> service.recognize(7L, null)).isInstanceOf(InvalidRequestException.class);
        verifyNoInteractions(rateLimiter);
        verify(recognizer, never()).recognize(any(), anyString());
    }

    @Test
    void tooLargeFile_isA413_withoutCallOrQuota() {
        byte[] big = Arrays.copyOf(ImageFormatTest.JPEG, (int) LandmarkRecognitionService.MAX_IMAGE_BYTES + 1);

        assertThatThrownBy(() -> service.recognize(7L, file(big, "image/jpeg"))).isInstanceOf(PayloadTooLargeException.class);
        verifyNoInteractions(rateLimiter);
    }

    @Test
    void exactlyFiveMegabytes_isAccepted() {
        byte[] max = Arrays.copyOf(ImageFormatTest.JPEG, (int) LandmarkRecognitionService.MAX_IMAGE_BYTES);
        when(recognizer.recognize(any(), anyString())).thenReturn(candidate("UNKNOWN", "", true, 0));

        assertThat(service.recognize(7L, file(max, "image/jpeg")).status()).isEqualTo("UNKNOWN");
    }

    @Test
    void fakeImage_isA415_whateverItsDeclaredType() {
        MockMultipartFile disguised = file("<?php echo 'x'; ?>".getBytes(), "image/jpeg");

        assertThatThrownBy(() -> service.recognize(7L, disguised))
                .isInstanceOf(UnsupportedFileTypeException.class)
                .hasMessageContaining("JPEG, PNG et WebP");
        verifyNoInteractions(rateLimiter);
    }

    @Test
    void notConfigured_isA503_withoutConsumingQuota() {
        when(recognizer.isConfigured()).thenReturn(false);

        assertThatThrownBy(() -> service.recognize(7L, jpeg()))
                .isInstanceOf(ExternalServiceException.class)
                .hasMessageContaining("GEMINI_API_KEY");
        verifyNoInteractions(rateLimiter);
    }

    @Test
    void quotaExceeded_isA429_withoutCallingProvider() {
        doThrow(new RateLimitExceededException("Limite", Duration.ofMinutes(5))).when(rateLimiter).acquire(7L);

        assertThatThrownBy(() -> service.recognize(7L, jpeg())).isInstanceOf(RateLimitExceededException.class);
        verify(recognizer, never()).recognize(any(), anyString());
    }

    @Test
    void quota_isCountedBeforeTheProviderCall() {
        when(recognizer.recognize(any(), anyString())).thenReturn(candidate("UNKNOWN", "", true, 0));

        service.recognize(7L, jpeg());

        InOrder order = inOrder(rateLimiter, recognizer);
        order.verify(rateLimiter).acquire(7L);
        order.verify(recognizer).recognize(any(), eq("image/jpeg"));
    }

    @Test
    void providerFailure_isPropagatedAs503() {
        when(recognizer.recognize(any(), anyString())).thenThrow(new ExternalServiceException("saturé"));

        assertThatThrownBy(() -> service.recognize(7L, jpeg())).isInstanceOf(ExternalServiceException.class);
    }

    @Test
    void longTexts_areTruncated() {
        when(recognizer.recognize(any(), anyString()))
                .thenReturn(new Candidate("recognized", "Koutoubia", "Marrakech", true, 1.7, "x".repeat(5_000)));

        var response = service.recognize(7L, jpeg());

        assertThat(response.status()).isEqualTo("RECOGNIZED");
        assertThat(response.confidence()).isEqualTo(1.0);
        assertThat(response.description()).hasSize(1_000);
    }
}
