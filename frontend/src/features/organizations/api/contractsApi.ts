import { apiClient, unwrapResponse } from "../../../shared/api/client";
import type { ContractResponse, ContractUpsertRequest } from "../../../shared/api/generated/contracts";
import type { PageResponse } from "../../../shared/api/types";

export const contractsApi = {
  async search(params: { keyword: string; status: string; contractType: string; billingModel: string; page: number; size: number }) {
    return unwrapResponse<PageResponse<ContractResponse>>((await apiClient.get("/company/contracts", { params: {
      keyword: params.keyword || undefined,
      status: params.status || undefined,
      contractType: params.contractType || undefined,
      billingModel: params.billingModel || undefined,
      page: params.page,
      size: params.size,
      sortBy: "updatedAt",
      sortDirection: "DESC",
    } })).data);
  },
  async create(payload: ContractUpsertRequest) {
    return unwrapResponse<ContractResponse>((await apiClient.post("/company/contracts", payload)).data);
  },
  async update(id: number, payload: ContractUpsertRequest) {
    return unwrapResponse<ContractResponse>((await apiClient.put(`/company/contracts/${id}`, payload)).data);
  },
  async activate(id: number) { return unwrapResponse<ContractResponse>((await apiClient.post(`/company/contracts/${id}/activate`)).data); },
  async suspend(id: number) { return unwrapResponse<ContractResponse>((await apiClient.post(`/company/contracts/${id}/suspend`)).data); },
  async terminate(id: number) { return unwrapResponse<ContractResponse>((await apiClient.post(`/company/contracts/${id}/terminate`)).data); },
  async deactivate(id: number) { return unwrapResponse<ContractResponse>((await apiClient.post(`/company/contracts/${id}/deactivate`)).data); },
};
