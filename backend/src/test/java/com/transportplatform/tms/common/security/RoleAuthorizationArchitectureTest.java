package com.transportplatform.tms.common.security;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Collectors;
import org.junit.jupiter.api.Test;

class RoleAuthorizationArchitectureTest {

    private static final Path FEATURES_ROOT =
            Path.of("src", "main", "java", "com", "transportplatform", "tms", "features");
    private static final Pattern PREAUTHORIZE_PATTERN =
            Pattern.compile("@PreAuthorize\\(\"([^\"]+)\"\\)");
    private static final Set<String> ROLE_EXPRESSION_ALLOWLIST = Set.of(
            "driverportal/api/DriverPortalController.java",
            "driverportal/api/DriverPortalVehicleController.java",
            "notification/api/PortalPushDeviceTokenController.java",
            "organizationportal/api/OrganizationPortalController.java",
            "riderguardianportal/api/PortalBillingDetailsController.java",
            "riderguardianportal/api/RiderGuardianPortalController.java",
            "tripevidence/api/TripEvidenceController.java");

    @Test
    void roleBasedPreAuthorizeExpressionsAreLimitedToPortalIdentityControllers() throws IOException {
        List<Path> controllerFiles;
        try (var files = Files.walk(FEATURES_ROOT)) {
            controllerFiles = files
                    .filter(Files::isRegularFile)
                    .filter(path -> path.getFileName().toString().endsWith("Controller.java"))
                    .filter(path -> normalized(path).contains("/api/"))
                    .collect(Collectors.toList());
        }

        assertThat(controllerFiles).isNotEmpty();
        List<String> violations = new ArrayList<>();

        for (Path controllerFile : controllerFiles) {
            String source = Files.readString(controllerFile);
            Matcher matcher = PREAUTHORIZE_PATTERN.matcher(source);
            String relative = normalized(FEATURES_ROOT.relativize(controllerFile));
            boolean allowRoleExpressions = ROLE_EXPRESSION_ALLOWLIST.contains(relative);

            while (matcher.find()) {
                String expression = matcher.group(1);
                boolean usesRoleExpression =
                        expression.contains("hasRole(") || expression.contains("hasAnyRole(");
                if (usesRoleExpression && !allowRoleExpressions) {
                    violations.add(relative + " -> " + expression);
                }
            }
        }

        assertThat(violations)
                .as("Controllers must authorize business operations with permission authorities.")
                .isEmpty();
    }

    private static String normalized(Path path) {
        return path.toString().replace('\\', '/');
    }
}
