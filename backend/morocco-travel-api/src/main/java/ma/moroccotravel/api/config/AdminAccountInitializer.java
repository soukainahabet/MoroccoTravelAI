package ma.moroccotravel.api.config;

import ma.moroccotravel.api.service.UserService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.stereotype.Component;
import org.springframework.util.StringUtils;

/**
 * Crée au démarrage le premier compte administrateur si ADMIN_EMAIL et ADMIN_PASSWORD sont définies
 * et qu'aucun compte n'existe avec cet email. Ne modifie jamais un compte existant.
 */
@Component
public class AdminAccountInitializer implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(AdminAccountInitializer.class);

    private final UserService userService;
    private final String email;
    private final String password;

    public AdminAccountInitializer(UserService userService,
                                   @Value("${app.bootstrap.admin.email:}") String email,
                                   @Value("${app.bootstrap.admin.password:}") String password) {
        this.userService = userService;
        this.email = email;
        this.password = password;
    }

    @Override
    public void run(ApplicationArguments args) {
        if (!StringUtils.hasText(email) || !StringUtils.hasText(password)) {
            log.info("ADMIN_EMAIL / ADMIN_PASSWORD non définies : aucun compte administrateur initial créé");
            return;
        }
        if (userService.createAdminIfAbsent(email, password)) {
            log.info("Compte administrateur initial créé pour {}", email.trim().toLowerCase());
        } else {
            log.info("Un compte existe déjà pour {} : laissé inchangé", email.trim().toLowerCase());
        }
    }
}
