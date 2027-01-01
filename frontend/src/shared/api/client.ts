import { withSessionCookieLock } from './sessionLock';
import axios from 'axios';
import { env } from '../config/env';
import { AUTH_SESSION_INVALIDATED_EVENT } from '../config/storage';
import { persistAuthNotice } from '../../features/auth/utils/authNotices';
import type { ApiResponse } from './types';
import { normalizeBusinessError } from './businessError';
import { logClientEvent } from '../observability/clientTelemetry';
import {
  buildCorrelationId,
  getCorrelationHeaderName,
} from '../observability/correlationId';
import type { AuthIdentity } from '../../features/auth/types';

type ClientSession = {
  accessToken?: string;
  identity?: Partial<Pick<AuthIdentity, "id" | "tenantId" | "roles" |
    "effectivePermissions" | "mustChangePassword" | "mfaEnrollmentRequired" |
    "subscriptionRecovery">>;
};
let currentSession: ClientSession | null = null;
let sessionGeneration = 0;
let permissionRefreshRequestedToken: string | null = null;
export const SESSION_REFRESHED_EVENT = "transport.session-refreshed";
export const LEGAL_CONSENT_REQUIRED_EVENT = "transport.legal-consent-required";

const RETRYABLE_METHODS = new Set(['get', 'head', 'options']);
const MAX_RETRY_ATTEMPTS = 2;

function sessionScope(session: ClientSession | null) {
  return JSON.stringify([session?.identity?.tenantId, session?.identity?.id,
    session?.identity?.roles?.slice().sort(), session?.identity?.effectivePermissions?.slice().sort(),
    session?.identity?.mustChangePassword, session?.identity?.mfaEnrollmentRequired,
    session?.identity?.subscriptionRecovery]);
}
export function setApiSession(session: ClientSession | null) {
  if (!session || !currentSession || sessionScope(session) !== sessionScope(currentSession)) sessionGeneration++;
  if (!session || session.accessToken !== currentSession?.accessToken) {
    permissionRefreshRequestedToken = null;
  }
  currentSession = session;
}

// Capture before asynchronous request preparation; the interceptor rejects account switches.
export function captureTenantRequestScope() {
  const identity = currentSession?.identity;
  if (!currentSession?.accessToken || identity?.id == null || !identity.tenantId) {
    throw new axios.CanceledError('An authenticated company account is required.');
  }
  return {
    key: JSON.stringify([identity.tenantId, identity.id]),
    config: { _sessionGeneration: sessionGeneration } as import('axios').AxiosRequestConfig,
  };
}

export function captureAuthenticatedRequestScope() {
  const identity = currentSession?.identity;
  if (!currentSession?.accessToken || identity?.id == null) throw new axios.CanceledError('Sign in before making a financial request.');
  return { key: JSON.stringify([identity.tenantId ?? 'platform', identity.id]), config: { _sessionGeneration: sessionGeneration } as import('axios').AxiosRequestConfig };
}

function readSession() { return currentSession; }

let refreshPromise: Promise<string | null> | null = null;

async function refreshAccessToken() {
  const generation = sessionGeneration;
  const response = await withSessionCookieLock(() => axios.post(`${env.apiBaseUrl}/v1/auth/refresh`, undefined, {
    withCredentials: true,
    timeout: 10000,
  }));
  const tokens = unwrapResponse<{
    accessToken: string;
    refreshToken: string | null;
    tokenType: string;
    expiresInSeconds: number;
    user: AuthIdentity;
  }>(response.data);
  if (generation !== sessionGeneration) return null;
  setApiSession({ accessToken: tokens.accessToken, identity: tokens.user });
  window.dispatchEvent(new CustomEvent(SESSION_REFRESHED_EVENT, { detail: {
    accessToken: tokens.accessToken, tokenType: tokens.tokenType, expiresInSeconds: tokens.expiresInSeconds, identity: tokens.user,
  } }));
  return tokens.accessToken;
}

export const apiClient = axios.create({
  baseURL: env.apiBaseUrl,
  timeout: 10000,
  withCredentials: true,
});

function shouldRetryTransientError(status: number | undefined, method: string | undefined) {
  const normalizedMethod = (method ?? 'get').toLowerCase();
  if (!RETRYABLE_METHODS.has(normalizedMethod)) {
    return false;
  }
  if (!status) {
    return true;
  }
  return status === 408 || status === 425 || status === 429 || status >= 500;
}

function backoffDelayMs(attempt: number) {
  const jitter = Math.floor(Math.random() * 80);
  return 200 * Math.pow(2, attempt) + jitter;
}

export function retryAfterDelay(value: unknown, now = Date.now()): number | null {
  if (typeof value !== 'string' && typeof value !== 'number') return null;
  const text = String(value).trim();
  if (/^-\d/.test(text)) return null;
  const seconds = /^\d+$/.test(text) ? Number(text) : NaN;
  const milliseconds = Number.isFinite(seconds) ? seconds * 1000 : Date.parse(text) - now;
  return Number.isFinite(milliseconds) ? Math.max(0, milliseconds) : null;
}

function invalidateCurrentSession(
  status: number,
  authAction?: string,
  originalRequest?: { url?: string },
) {
  if (!readSession()?.accessToken) return;
  logClientEvent('warn', 'auth.session.invalidated', {
    path: String(originalRequest?.url ?? ''),
    status,
    correlationId: undefined,
  });
  setApiSession(null);
  persistAuthNotice({
    reason: 'session-expired',
    message: authAction === 'ENROLL_MFA'
      ? 'Authenticator setup is required. Sign in again to set up your account.'
      : authAction === 'CHANGE_PASSWORD'
        ? 'A password change is required. Sign in again to continue.'
        : 'Your session expired or is no longer valid. Sign in again to continue.',
  });
  window.dispatchEvent(
    new CustomEvent(AUTH_SESSION_INVALIDATED_EVENT, { detail: { status } }),
  );
}

async function delay(ms: number) {
  await new Promise((resolve) => window.setTimeout(resolve, ms));
}

apiClient.interceptors.request.use((config) => {
  // Let the browser supply the multipart boundary instead of serializing files as JSON.
  if (typeof FormData !== 'undefined' && config.data instanceof FormData) {
    config.headers.delete('Content-Type');
  }
  const request = config as typeof config & { _sessionGeneration?: number };
  request._sessionGeneration ??= sessionGeneration;
  if (request._sessionGeneration !== sessionGeneration) throw new axios.CanceledError('The account changed.');
  const correlationHeaderName = getCorrelationHeaderName();
  if (!config.headers[correlationHeaderName]) {
    config.headers[correlationHeaderName] = buildCorrelationId();
  }

  const requestUrl = String(config.url ?? '');
  const isPublicAuthRequest = ['/v1/auth/refresh', '/v1/auth/logout', '/v1/auth/login', '/v1/auth/verify-email', '/v1/auth/resend-verification',
    '/v1/auth/verify-application-email', '/v1/auth/resend-application-verification']
    .some(path => requestUrl.includes(path));
  if (isPublicAuthRequest) {
    delete config.headers.Authorization;
    delete config.headers['X-Tenant-Id'];
    return config;
  }

  const session = readSession();
  if (session?.accessToken) {
    config.headers.Authorization = `Bearer ${session.accessToken}`;
  }
  if (session?.identity?.tenantId) {
    config.headers['X-Tenant-Id'] = session.identity.tenantId;
  }
  return config;
});

apiClient.interceptors.response.use(
  (response) => {
    if ((response.config as typeof response.config & { _sessionGeneration?: number })._sessionGeneration !== sessionGeneration) {
      throw new axios.CanceledError('The account changed.');
    }
    return response;
  },
  async (error) => {
    const status = error?.response?.status;
    const originalRequest = error?.config as
      | (typeof error.config & { _authRetry?: boolean; _retryAttempt?: number; _sessionGeneration?: number })
      | undefined;
    if (axios.isCancel(error) || (originalRequest && originalRequest._sessionGeneration !== sessionGeneration)) return Promise.reject(error);

    if (originalRequest && shouldRetryTransientError(status, originalRequest.method)) {
      const retryAttempt = originalRequest._retryAttempt ?? 0;
      const retryAfter = retryAfterDelay(error?.response?.headers?.get?.('Retry-After') ?? error?.response?.headers?.['retry-after'] ?? error?.response?.headers?.['Retry-After']);
      if (retryAttempt < MAX_RETRY_ATTEMPTS && (retryAfter == null || retryAfter <= 60_000)) {
        originalRequest._retryAttempt = retryAttempt + 1;
        await delay(Math.max(backoffDelayMs(retryAttempt), retryAfter ?? 0));
        return apiClient(originalRequest);
      }

      logClientEvent('warn', 'api.retry.exhausted', {
        method: originalRequest.method,
        path: String(originalRequest.url ?? ''),
        status,
        attempts: retryAttempt,
        correlationId:
          originalRequest.headers?.[getCorrelationHeaderName()] ??
          error?.response?.headers?.[getCorrelationHeaderName().toLowerCase()],
      });
    }

    if (
      status === 401 &&
      originalRequest &&
      !originalRequest._authRetry &&
      !String(originalRequest.url ?? '').includes('/v1/auth/')
    ) {
      originalRequest._authRetry = true;
      try {
        refreshPromise ??= refreshAccessToken().finally(() => {
          refreshPromise = null;
        });
        const accessToken = await refreshPromise;
        if (accessToken) {
          originalRequest.headers.Authorization = `Bearer ${accessToken}`;
          originalRequest._sessionGeneration = sessionGeneration;
          return apiClient(originalRequest);
        }
      } catch {
        // Fall through to the canonical session-invalidated flow.
      }
    }

    if (originalRequest && originalRequest._sessionGeneration !== sessionGeneration) return Promise.reject(new axios.CanceledError('The account changed.'));

    const isLoginRequest = String(originalRequest?.url ?? '').includes('/v1/auth/login');
    const authAction = error?.response?.data?.error?.details?.authAction;
    if (status === 403 && authAction === 'ACCEPT_LEGAL_TERMS') {
      window.dispatchEvent(new Event(LEGAL_CONSENT_REQUIRED_EVENT));
    }
    if (status === 403 && authAction === 'SUBSCRIPTION_RECOVERY' && originalRequest && !originalRequest._authRetry) {
      originalRequest._authRetry = true;
      try {
        refreshPromise ??= refreshAccessToken().finally(() => { refreshPromise = null; });
        await refreshPromise;
      } catch { /* Retain the billing recovery explanation; the next authenticated request can retry restoration. */ }
    }
    if (
      status === 403 &&
      !authAction &&
      originalRequest &&
      !String(originalRequest.url ?? '').includes('/v1/auth/') &&
      readSession()?.accessToken &&
      permissionRefreshRequestedToken !== readSession()?.accessToken
    ) {
      permissionRefreshRequestedToken = readSession()?.accessToken ?? null;
      try {
        refreshPromise ??= refreshAccessToken().finally(() => {
          refreshPromise = null;
        });
        await refreshPromise;
      } catch (refreshError) {
        const refreshStatus = (refreshError as { response?: { status?: number } })?.response?.status;
        logClientEvent('warn', 'auth.permission.refresh.failed', {
          path: String(originalRequest.url ?? ''),
          status: refreshStatus,
        });
        if (refreshStatus === 401 || refreshStatus === 403) {
          invalidateCurrentSession(refreshStatus, undefined, originalRequest);
        }
      }
    }
    const setupRequired = status === 403 && ['ENROLL_MFA', 'CHANGE_PASSWORD'].includes(authAction);
    if ((status === 401 || setupRequired) && !isLoginRequest && readSession()?.accessToken) {
      invalidateCurrentSession(status, authAction, originalRequest);
    }
    return Promise.reject(error);
  },
);

export function unwrapResponse<T>(response: ApiResponse<T>): T {
  if (!response.success) {
    throw new Error(response.error?.message ?? 'Request failed.');
  }

  return response.data;
}

export function getApiErrorMessage(error: unknown, fallback: string) {
  return normalizeBusinessError(error, fallback).message;
}
