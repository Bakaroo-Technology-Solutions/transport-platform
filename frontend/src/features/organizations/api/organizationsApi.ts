import { apiClient, unwrapResponse } from "../../../shared/api/client";
import type { PageResponse } from "../../../shared/api/types";
import type {
  OrganizationResponse,
  OrganizationUpsertRequest,
} from "../../../shared/api/generated/contracts";

export type OrganizationSearchParams = {
  keyword: string;
  status: string;
  organizationType: string;
  page: number;
  size: number;
};

export const organizationsApi = {
  async search(params: OrganizationSearchParams) {
    const response = await apiClient.get("/company/organizations", { params: {
      keyword: params.keyword || undefined,
      status: params.status || undefined,
      organizationType: params.organizationType || undefined,
      page: params.page,
      size: params.size,
      sortBy: "updatedAt",
      sortDirection: "DESC",
    } });
    return unwrapResponse<PageResponse<OrganizationResponse>>(response.data);
  },
  async getById(id: number) {
    return unwrapResponse<OrganizationResponse>((await apiClient.get(`/company/organizations/${id}`)).data);
  },
  async create(payload: OrganizationUpsertRequest) {
    return unwrapResponse<OrganizationResponse>((await apiClient.post("/company/organizations", payload)).data);
  },
  async update(id: number, payload: OrganizationUpsertRequest) {
    return unwrapResponse<OrganizationResponse>((await apiClient.put(`/company/organizations/${id}`, payload)).data);
  },
  async activate(id: number) {
    return unwrapResponse<OrganizationResponse>((await apiClient.post(`/company/organizations/${id}/activate`)).data);
  },
  async suspend(id: number) {
    return unwrapResponse<OrganizationResponse>((await apiClient.post(`/company/organizations/${id}/suspend`)).data);
  },
  async deactivate(id: number) {
    return unwrapResponse<OrganizationResponse>((await apiClient.post(`/company/organizations/${id}/deactivate`)).data);
  },
};
