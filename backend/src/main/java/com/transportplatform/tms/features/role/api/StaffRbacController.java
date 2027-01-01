package com.transportplatform.tms.features.role.api;

import com.transportplatform.tms.common.response.ApiResponse;
import com.transportplatform.tms.features.role.api.request.CreateStaffRoleRequest;
import com.transportplatform.tms.features.role.api.request.BulkRoleAssignmentRequest;
import com.transportplatform.tms.features.role.api.request.RoleAssignmentCancellationRequest;
import com.transportplatform.tms.features.role.api.request.RoleAssignmentChangeRequest;
import com.transportplatform.tms.features.role.api.request.RoleAssignmentDecisionRequest;
import com.transportplatform.tms.features.role.api.request.StaffRoleActiveRequest;
import com.transportplatform.tms.features.role.api.request.UpdateStaffRoleRequest;
import com.transportplatform.tms.features.role.api.response.EffectiveUserPermissionsResponse;
import com.transportplatform.tms.features.role.api.response.PermissionCatalogItemResponse;
import com.transportplatform.tms.features.role.api.response.RoleAssignmentRequestResponse;
import com.transportplatform.tms.features.role.api.response.RoleAssignmentAuditResponse;
import com.transportplatform.tms.features.role.api.response.RoleAssignmentResultResponse;
import com.transportplatform.tms.features.role.api.response.StaffRoleAssignmentUserResponse;
import com.transportplatform.tms.features.role.api.response.StaffRoleResponse;
import com.transportplatform.tms.features.role.application.StaffRbacService;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/company/rbac")
public class StaffRbacController {

    private final StaffRbacService staffRbacService;

    public StaffRbacController(StaffRbacService staffRbacService) {
        this.staffRbacService = staffRbacService;
    }

    @GetMapping("/roles")
    @PreAuthorize("hasAuthority('PERMISSION_ROLE_VIEW')")
    public ApiResponse<List<StaffRoleResponse>> getTenantRoles() {
        return ApiResponse.success(staffRbacService.listTenantRoles());
    }

    @GetMapping("/permissions")
    @PreAuthorize("hasAuthority('PERMISSION_ROLE_VIEW')")
    public ApiResponse<List<PermissionCatalogItemResponse>> getTenantPermissions() {
        return ApiResponse.success(staffRbacService.listTenantPermissions());
    }

    @GetMapping("/roles/{roleId}")
    @PreAuthorize("hasAuthority('PERMISSION_ROLE_VIEW')")
    public ApiResponse<StaffRoleResponse> getTenantRole(@PathVariable Long roleId) {
        return ApiResponse.success(staffRbacService.getTenantRole(roleId));
    }

    @PostMapping("/roles")
    @PreAuthorize("hasAuthority('PERMISSION_ROLE_CREATE')")
    public ApiResponse<StaffRoleResponse> createTenantRole(
            @Valid @RequestBody CreateStaffRoleRequest request) {
        return ApiResponse.success(staffRbacService.createTenantRole(request));
    }

    @PutMapping("/roles/{roleId}")
    @PreAuthorize("hasAuthority('PERMISSION_ROLE_UPDATE')")
    public ApiResponse<StaffRoleResponse> updateTenantRole(
            @PathVariable Long roleId,
            @Valid @RequestBody UpdateStaffRoleRequest request) {
        return ApiResponse.success(staffRbacService.updateTenantRole(roleId, request));
    }

    @PatchMapping("/roles/{roleId}/active")
    @PreAuthorize("hasAnyAuthority('PERMISSION_ROLE_UPDATE','PERMISSION_ROLE_DEACTIVATE')")
    public ApiResponse<StaffRoleResponse> setTenantRoleActive(
            @PathVariable Long roleId,
            @Valid @RequestBody StaffRoleActiveRequest request) {
        return ApiResponse.success(staffRbacService.setTenantRoleActive(roleId, request));
    }

    @GetMapping("/roles/{roleId}/users")
    @PreAuthorize("hasAuthority('PERMISSION_ROLE_VIEW')")
    public ApiResponse<List<StaffRoleAssignmentUserResponse>> getTenantRoleUsers(@PathVariable Long roleId) {
        return ApiResponse.success(staffRbacService.tenantRoleUsers(roleId));
    }

    @GetMapping("/roles/{roleId}/audit")
    @PreAuthorize("hasAuthority('PERMISSION_AUDIT_LOG_VIEW')")
    public ApiResponse<List<RoleAssignmentAuditResponse>> getTenantRoleHistory(@PathVariable Long roleId) {
        return ApiResponse.success(staffRbacService.tenantRoleHistory(roleId));
    }

    @PostMapping("/users/{userId}/roles")
    @PreAuthorize("hasAuthority('PERMISSION_ROLE_ASSIGN')")
    public ApiResponse<List<RoleAssignmentResultResponse>> assignTenantRoles(
            @PathVariable Long userId,
            @Valid @RequestBody BulkRoleAssignmentRequest request) {
        return ApiResponse.success(staffRbacService.assignTenantRoles(userId, request));
    }

    @GetMapping("/users/{userId}/effective-permissions")
    @PreAuthorize("hasAuthority('PERMISSION_ROLE_VIEW')")
    public ApiResponse<EffectiveUserPermissionsResponse> getTenantEffectivePermissions(@PathVariable Long userId) {
        return ApiResponse.success(staffRbacService.tenantEffectivePermissions(userId));
    }

    @PostMapping("/roles/{roleId}/assignments/{userId}")
    @PreAuthorize("hasAuthority('PERMISSION_ROLE_REVOKE')")
    public ApiResponse<RoleAssignmentResultResponse> assignTenantRole(
            @PathVariable Long roleId,
            @PathVariable Long userId,
            @Valid @RequestBody RoleAssignmentChangeRequest request) {
        return ApiResponse.success(staffRbacService.assignTenantRole(roleId, userId, request));
    }

    @PostMapping("/roles/{roleId}/revocations/{userId}")
    @PreAuthorize("hasAuthority('PERMISSION_ROLE_ASSIGN')")
    public ApiResponse<RoleAssignmentResultResponse> revokeTenantRole(
            @PathVariable Long roleId,
            @PathVariable Long userId,
            @Valid @RequestBody RoleAssignmentChangeRequest request) {
        return ApiResponse.success(staffRbacService.revokeTenantRole(roleId, userId, request));
    }

    @GetMapping("/assignment-requests")
    @PreAuthorize("hasAuthority('PERMISSION_ROLE_APPROVE_ASSIGNMENT')")
    public ApiResponse<List<RoleAssignmentRequestResponse>> getPendingTenantRequests() {
        return ApiResponse.success(staffRbacService.listTenantPendingRequests());
    }

    @GetMapping("/users/{userId}/role-audit")
    @PreAuthorize("hasAuthority('PERMISSION_AUDIT_LOG_VIEW')")
    public ApiResponse<List<RoleAssignmentAuditResponse>> getTenantRoleAudit(@PathVariable Long userId) {
        return ApiResponse.success(staffRbacService.tenantAssignmentHistory(userId));
    }

    @GetMapping("/users/{userId}/roles")
    @PreAuthorize("hasAuthority('PERMISSION_ROLE_VIEW')")
    public ApiResponse<List<StaffRoleResponse>> getTenantUserRoles(@PathVariable Long userId) {
        return ApiResponse.success(staffRbacService.tenantUserRoles(userId));
    }

    @GetMapping("/users/{userId}/role-requests")
    @PreAuthorize("hasAuthority('PERMISSION_ROLE_VIEW')")
    public ApiResponse<List<RoleAssignmentRequestResponse>> getTenantUserPendingRequests(
            @PathVariable Long userId) {
        return ApiResponse.success(staffRbacService.tenantUserPendingRequests(userId));
    }

    @PostMapping("/assignment-requests/{requestKey}/approve")
    @PreAuthorize("hasAuthority('PERMISSION_ROLE_APPROVE_ASSIGNMENT')")
    public ApiResponse<RoleAssignmentRequestResponse> approveTenantRequest(
            @PathVariable String requestKey,
            @Valid @RequestBody RoleAssignmentDecisionRequest decision) {
        return ApiResponse.success(staffRbacService.approveRequest(requestKey, decision));
    }

    @PostMapping("/assignment-requests/{requestKey}/reject")
    @PreAuthorize("hasAuthority('PERMISSION_ROLE_APPROVE_ASSIGNMENT')")
    public ApiResponse<RoleAssignmentRequestResponse> rejectTenantRequest(
            @PathVariable String requestKey,
            @Valid @RequestBody RoleAssignmentDecisionRequest decision) {
        return ApiResponse.success(staffRbacService.rejectRequest(requestKey, decision));
    }

    @PostMapping("/assignment-requests/{requestKey}/cancel")
    @PreAuthorize("hasAnyAuthority('PERMISSION_ROLE_ASSIGN','PERMISSION_ROLE_REVOKE')")
    public ApiResponse<RoleAssignmentRequestResponse> cancelTenantRequest(
            @PathVariable String requestKey,
            @Valid @RequestBody RoleAssignmentCancellationRequest cancellation) {
        return ApiResponse.success(staffRbacService.cancelRequest(requestKey, cancellation));
    }
}
