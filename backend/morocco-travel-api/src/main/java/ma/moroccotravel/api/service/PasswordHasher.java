package ma.moroccotravel.api.service;

import ma.moroccotravel.api.exception.InvalidRequestException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

import java.nio.charset.StandardCharsets;

/** Hachage BCrypt des mots de passe, avec les garde-fous propres à BCrypt. */
@Component
public class PasswordHasher {

    /** BCrypt ignore tout au-delà de 72 octets : on refuse plutôt que de tronquer silencieusement. */
    static final int MAX_BYTES = 72;

    private final PasswordEncoder encoder;
    /** Hash factice : comparer même quand l'email est inconnu évite de révéler son existence par le temps de réponse. */
    private final String dummyHash;

    public PasswordHasher(PasswordEncoder encoder) {
        this.encoder = encoder;
        this.dummyHash = encoder.encode("timing-protection-only");
    }

    public String hash(String rawPassword) {
        if (rawPassword.getBytes(StandardCharsets.UTF_8).length > MAX_BYTES) {
            throw new InvalidRequestException("Le mot de passe ne doit pas dépasser " + MAX_BYTES + " octets");
        }
        return encoder.encode(rawPassword);
    }

    public boolean matches(String rawPassword, String hash) {
        return encoder.matches(rawPassword, hash);
    }

    public void simulateCheck(String rawPassword) {
        encoder.matches(rawPassword, dummyHash);
    }
}
