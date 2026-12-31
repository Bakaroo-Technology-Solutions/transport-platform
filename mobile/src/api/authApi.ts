import { tokens as validTokens } from './responseValidation';
import type { AuthTokensResponse as ContractAuthTokensResponse } from './generated/contracts';
import { apiClient, unwrapResponse } from './client';
import type { AuthSession } from '@auth/types';

function toSession(tokens: ContractAuthTokensResponse): AuthSession {
  const user = tokens.user!;
  return {
    accessToken: tokens.accessToken!,
    refreshToken: tokens.refreshToken!,
    tokenType: tokens.tokenType!,
    expiresInSeconds: tokens.expiresInSeconds!,
    identity: {
      id: user.id!,
      email: user.email!,
      firstName: user.firstName ?? null,
      lastName: user.lastName ?? null,
      tenantId: user.tenantId ?? null,
      status: user.status!,
      mustChangePassword: user.mustChangePassword!,
      mfaEnrollmentRequired: user.mfaEnrollmentRequired ?? false,
      subscriptionRecovery: user.subscriptionRecovery ?? false,
      roles: [...(user.roles ?? [])],
      effectivePermissions: [...(user.effectivePermissions ?? [])],
    },
  };
}

export interface LoginPayload {
  email: string;
  password: string;
  mfaCode?: string;
  tenantId?: string | null;
}

export interface ChangePasswordPayload {
  currentPassword: string;
  newPassword: string;
}

export const authApi = {
  async requestPasswordReset(email: string) {
    return unwrapResponse<string>((await apiClient.post("/v1/auth/forgot-password", { email })).data);
  },
  async resetPassword(token: string, password: string) {
    return unwrapResponse<string>((await apiClient.post("/v1/auth/reset-password", { token, password })).data);
  },
  async signIn(payload: LoginPayload): Promise<AuthSession> {
    const response = await apiClient.post('/v1/auth/login', payload);
    const tokens = unwrapResponse<ContractAuthTokensResponse>(response.data, validTokens);
    return toSession(tokens);
  },

  async refreshToken(token: string): Promise<AuthSession> {
    const response = await apiClient.post('/v1/auth/refresh', { refreshToken: token });
    const tokens = unwrapResponse<ContractAuthTokensResponse>(response.data, validTokens);
    return toSession(tokens);
  },

  async signOut(refreshToken: string) {
    await apiClient.post('/v1/auth/logout', { refreshToken });
  },

  async deleteAccount() {
    await apiClient.delete('/v1/auth/account');
  },

  async changePassword(payload: ChangePasswordPayload) {
    const response = await apiClient.post('/v1/auth/change-password', payload);
    return unwrapResponse<string>(response.data);
  },
};
