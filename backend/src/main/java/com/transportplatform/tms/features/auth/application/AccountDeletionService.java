package com.transportplatform.tms.features.auth.application;

import com.transportplatform.tms.common.exception.ApiException;
import com.transportplatform.tms.common.exception.ErrorCode;
import com.transportplatform.tms.common.security.AuthenticatedUser;
import com.transportplatform.tms.common.security.CurrentAuthenticatedUserService;
import com.transportplatform.tms.features.audit.application.AuditLogCommand;
import com.transportplatform.tms.features.audit.application.AuditLogService;
import com.transportplatform.tms.features.auth.domain.UserStatus;
import java.time.Clock;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AccountDeletionService {
    private static final Set<String> MOBILE_ROLES = Set.of("ROLE_DRIVER", "ROLE_RIDER", "ROLE_GUARDIAN");

    private final JdbcTemplate db;
    private final CurrentAuthenticatedUserService users;
    private final PasswordEncoder passwordEncoder;
    private final AuditLogService audit;
    private final Clock clock;

    public AccountDeletionService(
            JdbcTemplate db,
            CurrentAuthenticatedUserService users,
            PasswordEncoder passwordEncoder,
            AuditLogService audit,
            Clock clock) {
        this.db = db;
        this.users = users;
        this.passwordEncoder = passwordEncoder;
        this.audit = audit;
        this.clock = clock;
    }

    @Transactional
    public void deleteCurrentAccount() {
        AuthenticatedUser current = users.requireCurrentUser();
        Map<String, Object> account = db.queryForMap(
                "SELECT tenant_id,status FROM app_users WHERE id=? FOR UPDATE", current.id());
        List<String> roles = db.queryForList(
                "SELECT role_name FROM user_roles WHERE user_id=? ORDER BY role_name FOR UPDATE",
                String.class,
                current.id());
        Object tenantValue = account.get("tenant_id");
        Object statusValue = account.get("status");
        String tenantId = tenantValue == null ? null : tenantValue.toString();
        if (tenantId == null || tenantId.isBlank()
                || !UserStatus.ACTIVE.name().equals(statusValue)
                || roles.size() != 1
                || !MOBILE_ROLES.contains(roles.getFirst())) {
            throw new ApiException(
                    ErrorCode.FORBIDDEN,
                    HttpStatus.FORBIDDEN,
                    "Only an active driver, rider, or guardian account can be deleted in the mobile app.");
        }

        Long userId = current.id();
        db.update(
                "DELETE FROM push_delivery_jobs WHERE notification_id IN"
                        + " (SELECT id FROM notifications WHERE recipient_user_id=?)",
                userId);
        db.update("DELETE FROM notifications WHERE recipient_user_id=?", userId);
        db.update("DELETE FROM portal_push_device_tokens WHERE app_user_id=?", userId);
        db.update("DELETE FROM portal_user_scopes WHERE app_user_id=?", userId);
        db.update("DELETE FROM recovery_email_jobs WHERE user_id=?", userId);
        db.update("DELETE FROM auth_refresh_sessions WHERE user_id=?", userId);
        db.update("DELETE FROM user_roles WHERE user_id=?", userId);

        String anonymizedEmail = "deleted-" + userId + "-" + UUID.randomUUID() + "@deleted.invalid";
        String unusablePasswordHash = passwordEncoder.encode(UUID.randomUUID().toString());
        LocalDateTime now = LocalDateTime.ofInstant(clock.instant(), ZoneOffset.UTC);
        db.update(
                "UPDATE app_users SET email=?,email_verified_at=NULL,email_verification_email=NULL,"
                        + "email_verification_token_hash=NULL,email_verification_expires_at=NULL,"
                        + "email_verification_requested_at=NULL,first_name=NULL,last_name=NULL,password_hash=?,"
                        + "mfa_secret=NULL,mfa_pending_secret=NULL,mfa_pending_expires_at=NULL,mfa_last_counter=-1,"
                        + "mfa_recovery_hashes=NULL,must_change_password=FALSE,temporary_password_expires_at=NULL,"
                        + "password_changed_at=NULL,password_reset_token_hash=NULL,password_reset_token_expires_at=NULL,"
                        + "password_reset_requested_at=NULL,status='DEACTIVATED',last_login_at=NULL,enabled=FALSE,"
                        + "locked=FALSE,security_version=security_version+1,created_by='user-requested-deletion',"
                        + "updated_by='user-requested-deletion',"
                        + "updated_at=? WHERE id=?",
                anonymizedEmail,
                unusablePasswordHash,
                now,
                userId);

        audit.record(new AuditLogCommand(
                null,
                tenantId,
                "PRIVACY",
                "ACCOUNT_DELETED",
                "USER",
                Long.toString(userId),
                "User deleted their mobile account.",
                null,
                Map.of("userId", userId)));
    }

}
