package com.transportplatform.tms.features.auth.application;

import java.time.Clock;
import java.util.Locale;
import java.util.Set;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

import com.transportplatform.tms.features.auth.domain.AppUser;
import com.transportplatform.tms.features.auth.domain.AppUserRepository;
import com.transportplatform.tms.features.auth.domain.RoleName;
import com.transportplatform.tms.features.auth.domain.UserStatus;

@Component
public class PlatformAdminBootstrapRunner implements ApplicationRunner {
    private static final Logger LOGGER = LoggerFactory.getLogger(PlatformAdminBootstrapRunner.class);

    private final PlatformAdminBootstrapProperties properties;
    private final AppUserRepository appUserRepository;
    private final PasswordEncoder passwordEncoder;
    private final Clock clock;

    public PlatformAdminBootstrapRunner(PlatformAdminBootstrapProperties properties,
            AppUserRepository appUserRepository,
            PasswordEncoder passwordEncoder,
            Clock clock) {
        this.properties = properties;
        this.appUserRepository = appUserRepository;
        this.passwordEncoder = passwordEncoder;
        this.clock = clock;
    }

    @Override
    public void run(ApplicationArguments args) {
        if (properties.isEnabled() && properties.isEmailEnabled()) {
            throw new IllegalStateException("Enable only one platform administrator bootstrap mode.");
        }
        if (!properties.isEnabled()) {
            LOGGER.info("Platform admin bootstrap is disabled in configuration");
            return;
        }

        String email = properties.getEmail() == null ? "" : properties.getEmail().trim().toLowerCase(Locale.ROOT);
        if (email.isBlank()) {
            throw new IllegalStateException(
                    "app.bootstrap.platform-admin.email must be configured when bootstrap is enabled.");
        }

        AppUser user = appUserRepository.findForAuthenticationByEmail(email).orElse(null);
        if (user == null) {
            validateCreationPassword();
            user = new AppUser();
            user.setEmail(email);
            user.setFirstName("Platform");
            user.setLastName("Administrator");
            user.setMustChangePassword(true);
            user.setPasswordHash(com.transportplatform.tms.common.security.PasswordEncoding.encode(passwordEncoder, properties.getPassword()));
            user.setTemporaryPasswordExpiresAt(clock.instant().plusSeconds(86400));
            user.setStatus(UserStatus.ACTIVE);
            user.setRoles(Set.of(RoleName.ROLE_PLATFORM_ADMIN));
            appUserRepository.save(user);

            LOGGER.info("Bootstrapped platform administrator account");
            return;
        }

        LOGGER.info("Configured platform administrator account already exists; bootstrap left it unchanged");
    }

    private void validateCreationPassword() {
        String password = properties.getPassword();
        if (password == null || password.isBlank()) {
            throw new IllegalStateException(
                    "A bootstrap platform admin password is required when the platform admin account does not exist.");
        }
    }
}
