import { tokens as validTokens } from './responseValidation';
import { apiClient, unwrapResponse } from './client';
import type { AuthSession } from '@auth/types';

interface AuthTokensResponse {
  accessToken: string;
  refreshToken: string;
  tokenType: string;
  expiresInSeconds: number;
  user: {
    id: number;
    email: string;
    firstName: string | null;
    lastName: string | null;
    tenantId: string | null;
    status: string;
    mustChangePassword: boolean;
    mfaEnrollmentRequired?: boolean;
    roles: string[];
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
    const tokens = unwrapResponse<AuthTokensResponse>(response.data, validTokens);
    return {
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      tokenType: tokens.tokenType,
      expiresInSeconds: tokens.expiresInSeconds,
      identity: tokens.user,
    };
  },

  async refreshToken(token: string): Promise<AuthSession> {
    const response = await apiClient.post('/v1/auth/refresh', { refreshToken: token });
    const tokens = unwrapResponse<AuthTokensResponse>(response.data, validTokens);
    return {
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      tokenType: tokens.tokenType,
      expiresInSeconds: tokens.expiresInSeconds,
      identity: tokens.user,
    };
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
