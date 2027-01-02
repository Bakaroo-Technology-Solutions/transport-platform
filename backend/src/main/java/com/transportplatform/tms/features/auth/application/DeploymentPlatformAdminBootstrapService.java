package com.transportplatform.tms.features.auth.application;

import com.transportplatform.tms.features.auth.domain.*;
import com.transportplatform.tms.features.notification.application.NotificationEmailSender;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Clock;
import java.time.Duration;
import java.util.Base64;
import java.util.Locale;
import java.util.Set;
import java.util.regex.Pattern;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Each new identity and its synchronous email are handled in one database transaction. */
@Service
public class DeploymentPlatformAdminBootstrapService {
    private static final Pattern EMAIL = Pattern.compile("^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$");
    private static final String CONSONANTS = "bcdfghjkmnprstvwz";
    private static final String VOWELS = "aeiou";
    private final SecureRandom random = new SecureRandom();
    private final AppUserRepository users;
    private final PasswordEncoder encoder;
    private final NotificationEmailSender mail;
    private final Clock clock;
    private final boolean emailEnabled;
    private final String provider;
    private final String setupBaseUrl;

    public DeploymentPlatformAdminBootstrapService(AppUserRepository users, PasswordEncoder encoder,
            NotificationEmailSender mail, Clock clock,
            @Value("${app.email.enabled:false}") boolean emailEnabled,
            @Value("${app.email.provider:logging}") String provider,
            @Value("${app.auth.password-reset-base-url:http://localhost:3008/reset-password}") String resetUrl) {
        this.users = users; this.encoder = encoder; this.mail = mail; this.clock = clock;
        this.emailEnabled = emailEnabled; this.provider = provider;
        this.setupBaseUrl = resetUrl;
    }

    @Transactional
    public boolean bootstrap(String rawEmail) {
        String email = normalizeEmail(rawEmail);
        // Never promote, reactivate, reset, or resend an existing identity.
        if (users.findForAuthenticationByEmail(email).isPresent()) return false;
        if (!emailEnabled || !("graph".equals(provider) || "microsoft-graph".equals(provider))) {
            throw new IllegalStateException("Administrator email bootstrap requires enabled Microsoft Graph email delivery.");
        }
        String rawToken = generateSetupToken();
        AppUser admin = new AppUser();
        admin.setEmail(email);
        admin.setFirstName("System");
        admin.setLastName("Administrator");
        admin.setPasswordHash(encoder.encode(generatePassword()));
        admin.setTenantId(null);
        admin.setStatus(UserStatus.INVITED);
        admin.setRoles(Set.of(RoleName.ROLE_PLATFORM_ADMIN));
        admin.setMustChangePassword(false);
        admin.setPasswordResetTokenHash(hashToken(rawToken));
        admin.setPasswordResetRequestedAt(clock.instant());
        admin.setPasswordResetTokenExpiresAt(clock.instant().plus(Duration.ofHours(24)));
        users.saveAndFlush(admin);
        try {
            var result = mail.send(new NotificationEmailSender.NotificationEmailCommand(email,
                    "Your Transport system administrator account", "System administrator access",
                    String.join("\n", "You have been invited to administer Transport.",
                            "Set your password within 24 hours: " + setupLink(rawToken),
                            "This one-time link expires after it is used.")));
            if (result == null || !result.sent()) throw deliveryFailure();
        } catch (RuntimeException ignored) {
            // Never retain the provider exception: its text may include the invitation token.
            throw deliveryFailure();
        }
        return true;
    }

    static String normalizeEmail(String value) {
        String email = value == null ? "" : value.trim().toLowerCase(Locale.ROOT);
        if (email.length() > 150 || !EMAIL.matcher(email).matches()) {
            throw new IllegalArgumentException("Administrator bootstrap requires valid email addresses.");
        }
        return email;
    }

    String generatePassword() {
        StringBuilder password = new StringBuilder();
        for (int group = 0; group < 6; group++) {
            if (group > 0) password.append('-');
            for (int syllable = 0; syllable < 2; syllable++) {
                char consonant = CONSONANTS.charAt(random.nextInt(CONSONANTS.length()));
                password.append(syllable == 0 ? Character.toUpperCase(consonant) : consonant);
                password.append(VOWELS.charAt(random.nextInt(VOWELS.length())));
            }
        }
        password.append('-');
        for (int digit = 0; digit < 4; digit++) password.append(random.nextInt(8) + 2);
        return password.toString();
    }

    private String generateSetupToken() {
        byte[] bytes = new byte[32];
        random.nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    private static String hashToken(String token) {
        try {
            return Base64.getEncoder().encodeToString(MessageDigest.getInstance("SHA-256")
                    .digest(token.getBytes(java.nio.charset.StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException exception) {
            throw new IllegalStateException("SHA-256 is unavailable.", exception);
        }
    }

    private String setupLink(String token) {
        String encodedToken = java.net.URLEncoder.encode(token, java.nio.charset.StandardCharsets.UTF_8);
        return setupBaseUrl + (setupBaseUrl.contains("#") ? "&token=" : "#token=") + encodedToken;
    }

    private IllegalStateException deliveryFailure() {
        return new IllegalStateException("Administrator email delivery failed; account creation rolled back. Check email provider configuration.");
    }
}
