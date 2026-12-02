import { apiClient, unwrapResponse } from './client';
import type { RuntimeTenantCapabilitiesResponse } from './generated/contracts';

type RuntimeOperationalSettings = NonNullable<
  RuntimeTenantCapabilitiesResponse['operationalSettings']
> & {
  timezone: string;
  currency: string;
};

type RuntimeTenantCapabilities = Omit<
  RuntimeTenantCapabilitiesResponse,
  'operationalSettings' | 'serviceProfile'
> & {
  operationalSettings: RuntimeOperationalSettings;
  serviceProfile: NonNullable<RuntimeTenantCapabilitiesResponse['serviceProfile']>;
};

export interface TenantBrandingRecord {
  tenantId: string;
  displayName: string;
  primaryColor: string | null;
  secondaryColor: string | null;
  accentColor: string | null;
  logoUrl: string | null;
  supportEmail: string | null;
  supportPhone: string | null;
  customFooterText: string | null;
}

export const runtimeApi = {
  async capabilities() {
    return unwrapResponse<RuntimeTenantCapabilities>(
      (await apiClient.get('/runtime/tenant-capabilities')).data,
    );
  },
  async getTenantBranding(tenantId: string) {
    const r = await apiClient.get('/runtime/tenant-branding', {
      params: { tenantId },
    });
    return unwrapResponse<TenantBrandingRecord>(r.data);
  },
};
