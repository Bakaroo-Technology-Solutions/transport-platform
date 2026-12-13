import { evidence } from './responseValidation';
import { apiClient, unwrapResponse } from "./client";
export interface DeliverySignature { strokes: { x: number; y: number }[][] }
export interface TripEvidenceSummary {
  stops: {
    pickupLatitude: number;
    pickupLongitude: number;
    dropoffLatitude: number;
    dropoffLongitude: number;
  } | null;
  milestones: {
    id: number;
    milestone: string;
    distanceMeters: number;
    accuracyMeters: number;
    odometerMiles: number | null;
    recordedAt: string;
    consumedAt: string | null;
  }[];
  confirmation: {
    confirmerName: string;
    subjectType: string;
    confirmedAt: string;
    signed?: boolean;
  } | null;
  canConfirm: boolean;
  readyToComplete: boolean;
}
const path = (rideId: number, driver: boolean) =>
  `/portal/${driver ? "driver" : "rider"}/rides/${rideId}/delivery-evidence`;
export const tripEvidenceApi = {
  async get(rideId: number, driver: boolean, signal?: AbortSignal) {
    return unwrapResponse<TripEvidenceSummary>(
      (await apiClient.get(path(rideId, driver), { signal })).data, evidence,
    );
  },
  async capture(
    rideId: number,
    milestone: string,
    odometerMiles: number | undefined,
    mockedLocation: boolean,
  ) {
    return unwrapResponse<TripEvidenceSummary>(
      (
        await apiClient.post(`${path(rideId, true)}/milestones`, {
          milestone,
          odometerMiles,
          mockedLocation,
        })
      ).data, evidence,
    );
  },
  async confirm(rideId: number, dropoffEvidenceId: number, signature?: DeliverySignature) {
    return unwrapResponse<TripEvidenceSummary>(
      (
        await apiClient.post(`${path(rideId, false)}/confirm`, {
          dropoffEvidenceId,
          delivered: true,
          ...(signature ? { signature } : {}),
        })
      ).data, evidence,
    );
  },
};
