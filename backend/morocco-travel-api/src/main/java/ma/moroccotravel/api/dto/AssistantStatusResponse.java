package ma.moroccotravel.api.dto;

/** État de l'assistant IA (sans jamais exposer de clé). */
public record AssistantStatusResponse(boolean available, String provider, String model, String message) {
}
