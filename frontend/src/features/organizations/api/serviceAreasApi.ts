import { apiClient, unwrapResponse } from "../../../shared/api/client";
import type { ServiceAreaResponse, ServiceAreaUpsertRequest } from "../../../shared/api/generated/contracts";
import type { PageResponse } from "../../../shared/api/types";

export const serviceAreasApi = {
  async search(params: { keyword: string; status: string; coverageType: string; page: number; size: number }) {
    return unwrapResponse<PageResponse<ServiceAreaResponse>>((await apiClient.get("/company/service-areas", { params: {
      keyword: params.keyword || undefined,
      status: params.status || undefined,
      coverageType: params.coverageType || undefined,
      page: params.page,
      size: params.size,
      sortBy: "updatedAt",
      sortDirection: "DESC",
    } })).data);
  },
  async create(payload: ServiceAreaUpsertRequest) { return unwrapResponse<ServiceAreaResponse>((await apiClient.post("/company/service-areas", payload)).data); },
  async update(id: number, payload: ServiceAreaUpsertRequest) { return unwrapResponse<ServiceAreaResponse>((await apiClient.put(`/company/service-areas/${id}`, payload)).data); },
  async activate(id: number) { return unwrapResponse<ServiceAreaResponse>((await apiClient.post(`/company/service-areas/${id}/activate`)).data); },
  async deactivate(id: number) { return unwrapResponse<ServiceAreaResponse>((await apiClient.post(`/company/service-areas/${id}/deactivate`)).data); },
};
