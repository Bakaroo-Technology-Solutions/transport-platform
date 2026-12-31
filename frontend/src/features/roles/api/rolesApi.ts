import { apiClient, unwrapResponse } from "../../../shared/api/client";

export interface RoleCatalogItem {
  name: string;
  displayName: string;
  description: string;
  scope: string;
  assignable: boolean;
  userCount: number;
  permissions: string[];
}

export interface PermissionCatalogItem {
  name: string;
  domain: string;
  operation: string;
  description: string;
  sensitivities: string[];
}

export type RoleScope = "PLATFORM" | "TENANT";

export type RoleAssignmentReason =
  | "NEW_EMPLOYEE"
  | "JOB_ROLE_CHANGE"
  | "TEMPORARY_ACCESS"
  | "RESPONSIBILITY_CHANGE"
  | "ACCESS_CORRECTION"
  | "SECURITY_REMEDIATION"
  | "OFFBOARDING"
  | "OTHER";

export interface ManagedRole {
  id: number;
  roleKey: string;
  templateKey: string | null;
  tenantId: string | null;
  scope: RoleScope;
  name: string;
  description: string;
  systemRole: boolean;
  active: boolean;
  assignable: boolean;
  permissionKeys: string[];
  activeAssignmentCount: number;
  version: number;
}

export interface RoleAssignmentResult {
  userId: number;
  roleId: number;
  assignmentStatus: "ACTIVE" | "INACTIVE" | null;
  requestKey: string | null;
  approvalRequired: boolean;
}

export interface RoleAssignmentRequest {
  id: number;
  requestKey: string;
  tenantId: string | null;
  scope: RoleScope;
  roleId: number;
  targetUserId: number;
  requesterUserId: number;
  reviewerUserId: number | null;
  action: "ASSIGN" | "REVOKE";
  status: "PENDING" | "APPROVED" | "REJECTED" | "CANCELLED";
  reason: RoleAssignmentReason;
  reasonText: string | null;
  requestedAt: string;
  reviewedAt: string | null;
}

export interface RoleAssignmentAudit {
  id: number;
  tenantId: string | null;
  roleId: number;
  roleName: string;
  targetUserId: number;
  actorUserId: number;
  requestKey: string | null;
  event: string;
  previousStatus: "ACTIVE" | "INACTIVE" | null;
  resultingStatus: "ACTIVE" | "INACTIVE" | null;
  reason: RoleAssignmentReason | null;
  reasonText: string | null;
  changeSummary: string | null;
  occurredAt: string;
}

const rbacPath = (scope: "platform" | "company") => `/${scope}/rbac`;

export const rolesApi = {
  async list(scope: "platform" | "company") {
    const response = await apiClient.get(`/${scope}/roles`);
    return unwrapResponse<RoleCatalogItem[]>(response.data);
  },
  async listPermissions(scope: "platform" | "company") {
    const response = await apiClient.get(`/${scope}/permissions`);
    return unwrapResponse<PermissionCatalogItem[]>(response.data);
  },
  async listManaged(scope: "platform" | "company") {
    const response = await apiClient.get(`${rbacPath(scope)}/roles`);
    return unwrapResponse<ManagedRole[]>(response.data);
  },
  async listManagedPermissions(scope: "platform" | "company") {
    const response = await apiClient.get(`${rbacPath(scope)}/permissions`);
    return unwrapResponse<PermissionCatalogItem[]>(response.data);
  },
  async getManagedRole(scope: "platform" | "company", roleId: number) {
    const response = await apiClient.get(`${rbacPath(scope)}/roles/${roleId}`);
    return unwrapResponse<ManagedRole>(response.data);
  },
  async createTenantRole(payload: {
    name: string;
    description: string;
    permissionKeys: string[];
  }) {
    const response = await apiClient.post("/company/rbac/roles", payload);
    return unwrapResponse<ManagedRole>(response.data);
  },
  async updateTenantRole(
    roleId: number,
    payload: {
      name: string;
      description: string;
      permissionKeys: string[];
      expectedVersion: number;
    },
  ) {
    const response = await apiClient.put(`/company/rbac/roles/${roleId}`, payload);
    return unwrapResponse<ManagedRole>(response.data);
  },
  async setTenantRoleActive(
    roleId: number,
    payload: {
      active: boolean;
      reason: RoleAssignmentReason;
      reasonText?: string;
    },
  ) {
    const response = await apiClient.patch(`/company/rbac/roles/${roleId}/active`, payload);
    return unwrapResponse<ManagedRole>(response.data);
  },
  async listRoleUsers(scope: "platform" | "company", roleId: number) {
    const response = await apiClient.get(`${rbacPath(scope)}/roles/${roleId}/users`);
    return unwrapResponse<Array<{
      userId: number;
      email: string;
      firstName: string;
      lastName: string;
      status: "ACTIVE" | "INACTIVE";
      reason: RoleAssignmentReason;
      reasonText: string | null;
      assignedAt: string;
      assignedByUserId: number;
    }>>(response.data);
  },
  async getRoleHistory(scope: "platform" | "company", roleId: number) {
    const response = await apiClient.get(`${rbacPath(scope)}/roles/${roleId}/audit`);
    return unwrapResponse<RoleAssignmentAudit[]>(response.data);
  },
  async listUserRoles(scope: "platform" | "company", userId: number) {
    const response = await apiClient.get(`${rbacPath(scope)}/users/${userId}/roles`);
    return unwrapResponse<ManagedRole[]>(response.data);
  },
  async getUserPendingRequests(scope: "platform" | "company", userId: number) {
    const response = await apiClient.get(`${rbacPath(scope)}/users/${userId}/role-requests`);
    return unwrapResponse<RoleAssignmentRequest[]>(response.data);
  },
  async getUserEffectivePermissions(scope: "platform" | "company", userId: number) {
    const response = await apiClient.get(
      `${rbacPath(scope)}/users/${userId}/effective-permissions`,
    );
    return unwrapResponse<{ userId: number; tenantId: string | null; permissionKeys: string[] }>(
      response.data,
    );
  },
  async getUserHistory(scope: "platform" | "company", userId: number) {
    const response = await apiClient.get(`${rbacPath(scope)}/users/${userId}/role-audit`);
    return unwrapResponse<RoleAssignmentAudit[]>(response.data);
  },
  async assignRoles(
    scope: "platform" | "company",
    userId: number,
    payload: { roleIds: number[]; reason: RoleAssignmentReason; reasonText?: string },
  ) {
    const response = await apiClient.post(
      `${rbacPath(scope)}/users/${userId}/roles`,
      payload,
    );
    return unwrapResponse<RoleAssignmentResult[]>(response.data);
  },
  async revokeRole(
    scope: "platform" | "company",
    roleId: number,
    userId: number,
    payload: { reason: RoleAssignmentReason; reasonText?: string },
  ) {
    const response = await apiClient.post(
      `${rbacPath(scope)}/roles/${roleId}/revocations/${userId}`,
      payload,
    );
    return unwrapResponse<RoleAssignmentResult>(response.data);
  },
  async listPendingRequests(scope: "platform" | "company") {
    const response = await apiClient.get(`${rbacPath(scope)}/assignment-requests`);
    return unwrapResponse<RoleAssignmentRequest[]>(response.data);
  },
  async approveRequest(scope: "platform" | "company", requestKey: string, reason: string) {
    const response = await apiClient.post(
      `${rbacPath(scope)}/assignment-requests/${requestKey}/approve`,
      { reason },
    );
    return unwrapResponse<RoleAssignmentRequest>(response.data);
  },
  async rejectRequest(scope: "platform" | "company", requestKey: string, reason: string) {
    const response = await apiClient.post(
      `${rbacPath(scope)}/assignment-requests/${requestKey}/reject`,
      { reason },
    );
    return unwrapResponse<RoleAssignmentRequest>(response.data);
  },
};