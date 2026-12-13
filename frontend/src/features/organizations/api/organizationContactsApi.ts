import { apiClient, unwrapResponse } from "../../../shared/api/client";
import type { OrganizationContactResponse } from "../../../shared/api/generated/contracts";

export type OrganizationContactUpsertRequest = {
  firstName: string;
  lastName: string;
  title?: string;
  department?: string;
  email?: string;
  phone?: string;
  alternatePhone?: string;
  preferredCommunicationMethod?: "PHONE" | "SMS" | "EMAIL";
  primary: boolean;
  notes?: string;
};

export const organizationContactsApi = {
  async list(organizationId: number) {
    return unwrapResponse<OrganizationContactResponse[]>(
      (await apiClient.get(`/company/organizations/${organizationId}/contacts`)).data,
    );
  },
  async create(organizationId: number, payload: OrganizationContactUpsertRequest) {
    return unwrapResponse<OrganizationContactResponse>(
      (await apiClient.post(`/company/organizations/${organizationId}/contacts`, payload)).data,
    );
  },
  async update(id: number, payload: OrganizationContactUpsertRequest) {
    return unwrapResponse<OrganizationContactResponse>(
      (await apiClient.put(`/company/organization-contacts/${id}`, payload)).data,
    );
  },
  async activate(id: number) {
    return unwrapResponse<OrganizationContactResponse>((await apiClient.post(`/company/organization-contacts/${id}/activate`)).data);
  },
  async deactivate(id: number) {
    return unwrapResponse<OrganizationContactResponse>((await apiClient.post(`/company/organization-contacts/${id}/deactivate`)).data);
  },
  async makePrimary(id: number) {
    return unwrapResponse<OrganizationContactResponse>((await apiClient.post(`/company/organization-contacts/${id}/primary`)).data);
  },
};
