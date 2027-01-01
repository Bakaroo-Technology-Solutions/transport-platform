package com.transportplatform.tms.features.role.api;

import com.transportplatform.tms.common.response.ApiResponse;
import com.transportplatform.tms.features.role.api.request.BulkRoleAssignmentRequest;
import com.transportplatform.tms.features.role.api.request.RoleAssignmentCancellationRequest;
import com.transportplatform.tms.features.role.api.request.RoleAssignmentChangeRequest;
import com.transportplatform.tms.features.role.api.request.RoleAssignmentDecisionRequest;
import com.transportplatform.tms.features.role.api.response.EffectiveUserPermissionsResponse;
import com.transportplatform.tms.features.role.api.response.RoleAssignmentRequestResponse;
import com.transportplatform.tms.features.role.api.response.RoleAssignmentAuditResponse;
import com.transportplatform.tms.features.role.api.response.RoleAssignmentResultResponse;
import com.transportplatform.tms.features.role.api.response.PermissionCatalogItemResponse;
import com.transportplatform.tms.features.role.api.response.StaffRoleAssignmentUserResponse;
import com.transportplatform.tms.features.role.api.response.StaffRoleResponse;
import com.transportplatform.tms.features.role.application.StaffRbacService;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/platform/rbac")
public class PlatformStaffRbacController {

    private final StaffRbacService staffRbacService;

    public PlatformStaffRbacController(StaffRbacService staffRbacService) {
        this.staffRbacService = staffRbacService;
    }

    @GetMapping("/roles")
    @PreAuthorize("hasAuthority('PERMISSION_ROLE_VIEW')")
    public ApiResponse<List<StaffRoleResponse>> getPlatformRoles() {
        return ApiResponse.success(staffRbacService.listPlatformRoles());
    }

    @GetMapping("/permissions")
    @PreAuthorize("hasAuthority('PERMISSION_ROLE_VIEW')")
    public ApiResponse<List<PermissionCatalogItemResponse>> getPlatformPermissions() {
        return ApiResponse.success(staffRbacService.listPlatformPermissions());
    }

    @GetMapping("/roles/{roleId}")
    @PreAuthorize("hasAuthority('PERMISSION_ROLE_VIEW')")
    public ApiResponse<StaffRoleResponse> getPlatformRole(@PathVariable Long roleId) {
        return ApiResponse.success(staffRbacService.getPlatformRole(roleId));
    }

    @GetMapping("/roles/{roleId}/users")
    @PreAuthorize("hasAuthority('PERMISSION_ROLE_VIEW')")
    public ApiResponse<List<StaffRoleAssignmentUserResponse>> getPlatformRoleUsers(@PathVariable Long roleId) {
        return ApiResponse.success(staffRbacService.platformRoleUsers(roleId));
    }

    @GetMapping("/roles/{roleId}/audit")
    @PreAuthorize("hasAuthority('PERMISSION_AUDIT_LOG_VIEW')")
    public ApiResponse<List<RoleAssignmentAuditResponse>> getPlatformRoleHistory(@PathVariable Long roleId) {
        return ApiResponse.success(staffRbacService.platformRoleHistory(roleId));
    }

    @PostMapping("/roles/{roleId}/assignments/{userId}")
    @PreAuthorize("hasAuthority('PERMISSION_ROLE_ASSIGN')")
    public ApiResponse<RoleAssignmentResultResponse> assignPlatformRole(
            @PathVariable Long roleId,
            @PathVariable Long userId,
            @Valid @RequestBody RoleAssignmentChangeRequest request) {
        return ApiResponse.success(staffRbacService.assignPlatformRole(roleId, userId, request));
    }

    @PostMapping("/users/{userId}/roles")
    @PreAuthorize("hasAuthority('PERMISSION_ROLE_ASSIGN')")
    public ApiResponse<List<RoleAssignmentResultResponse>> assignPlatformRoles(
            @PathVariable Long userId,
            @Valid @RequestBody BulkRoleAssignmentRequest request) {
        return ApiResponse.success(staffRbacService.assignPlatformRoles(userId, request));
    }

    @PostMapping("/roles/{roleId}/revocations/{userId}")
    @PreAuthorize("hasAuthority('PERMISSION_ROLE_REVOKE')")
    public ApiResponse<RoleAssignmentResultResponse> revokePlatformRole(
            @PathVariable Long roleId,
            @PathVariable Long userId,
            @Valid @RequestBody RoleAssignmentChangeRequest request) {
        return ApiResponse.success(staffRbacService.revokePlatformRole(roleId, userId, request));
    }

    @GetMapping("/assignment-requests")
    @PreAuthorize("hasAuthority('PERMISSION_ROLE_APPROVE_ASSIGNMENT')")
    public ApiResponse<List<RoleAssignmentRequestResponse>> getPendingPlatformRequests() {
        return ApiResponse.success(staffRbacService.listPlatformPendingRequests());
    }

    @GetMapping("/users/{userId}/role-audit")
    @PreAuthorize("hasAuthority('PERMISSION_AUDIT_LOG_VIEW')")
    public ApiResponse<List<RoleAssignmentAuditResponse>> getPlatformRoleAudit(@PathVariable Long userId) {
        return ApiResponse.success(staffRbacService.platformAssignmentHistory(userId));
    }

    @GetMapping("/users/{userId}/effective-permissions")
    @PreAuthorize("hasAuthority('PERMISSION_ROLE_VIEW')")
    public ApiResponse<EffectiveUserPermissionsResponse> getPlatformEffectivePermissions(@PathVariable Long userId) {
        return ApiResponse.success(staffRbacService.platformEffectivePermissions(userId));
    }

    @GetMapping("/users/{userId}/roles")
    @PreAuthorize("hasAuthority('PERMISSION_ROLE_VIEW')")
    public ApiResponse<List<StaffRoleResponse>> getPlatformUserRoles(@PathVariable Long userId) {
        return ApiResponse.success(staffRbacService.platformUserRoles(userId));
    }

    @GetMapping("/users/{userId}/role-requests")
    @PreAuthorize("hasAuthority('PERMISSION_ROLE_VIEW')")
    public ApiResponse<List<RoleAssignmentRequestResponse>> getPlatformUserPendingRequests(
            @PathVariable Long userId) {
        return ApiResponse.success(staffRbacService.platformUserPendingRequests(userId));
    }

    @PostMapping("/assignment-requests/{requestKey}/approve")
    @PreAuthorize("hasAuthority('PERMISSION_ROLE_APPROVE_ASSIGNMENT')")
    public ApiResponse<RoleAssignmentRequestResponse> approvePlatformRequest(
            @PathVariable String requestKey,
            @Valid @RequestBody RoleAssignmentDecisionRequest decision) {
        return ApiResponse.success(staffRbacService.approveRequest(requestKey, decision));
    }

    @PostMapping("/assignment-requests/{requestKey}/reject")
    @PreAuthorize("hasAuthority('PERMISSION_ROLE_APPROVE_ASSIGNMENT')")
    public ApiResponse<RoleAssignmentRequestResponse> rejectPlatformRequest(
            @PathVariable String requestKey,
            @Valid @RequestBody RoleAssignmentDecisionRequest decision) {
        return ApiResponse.success(staffRbacService.rejectRequest(requestKey, decision));
    }

    @PostMapping("/assignment-requests/{requestKey}/cancel")
    @PreAuthorize("hasAnyAuthority('PERMISSION_ROLE_ASSIGN','PERMISSION_ROLE_REVOKE')")
    public ApiResponse<RoleAssignmentRequestResponse> cancelPlatformRequest(
            @PathVariable String requestKey,
            @Valid @RequestBody RoleAssignmentCancellationRequest cancellation) {
        return ApiResponse.success(staffRbacService.cancelRequest(requestKey, cancellation));
    }
}
