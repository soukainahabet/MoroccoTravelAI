package ma.moroccotravel.api.exception;

public class ResourceNotFoundException extends BusinessException {

    public ResourceNotFoundException(String resource, Object id) {
        super("%s introuvable avec l'id %s".formatted(resource, id));
    }
}
