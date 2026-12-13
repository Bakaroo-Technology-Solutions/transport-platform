import { rideActions, payouts } from './responseValidation';
import { compliance, document, earnings, fields, list, location, number, optional, page, profile, route, routeDetail, trip, vehicle } from './responseValidation';
import { apiClient, unwrapResponse } from './client';
import type { PageResponse } from './types';

export type DriverPortalRideStatus =
  | 'DRAFT' | 'REQUESTED' | 'PENDING_REVIEW' | 'SCHEDULED' | 'ASSIGNED'
  | 'DRIVER_EN_ROUTE' | 'ARRIVED' | 'RIDER_NO_SHOW' | 'PICKED_UP'
  | 'DROPPED_OFF' | 'COMPLETED' | 'CANCELLED' | 'MISSED' | 'FAILED';

export type DriverRideAction =
  | 'driver-en-route'
  | 'arrived'
  | 'picked-up'
  | 'dropped-off'
  | 'complete'
  | 'no-show'
  | 'failed';

export interface DriverLocationSnapshotPayload {
  latitude: number;
  longitude: number;
  accuracyMeters?: number | null;
  speedMps?: number | null;
  headingDegrees?: number | null;
  capturedAt?: string | null;
}

export interface DriverRideLocationSnapshotRecord extends DriverLocationSnapshotPayload {
  id: number;
  rideId: number;
  driverId: number;
  vehicleId: number | null;
  capturedAt: string;
  createdAt: string;
  createdBy: string;
}

export interface DriverPortalDashboardRecord {
  ridesToday: number;
  assignedRides: number;
  activeRoutesToday: number;
  unresolvedComplianceIssues: number;
  expiringDocumentsSoon: number;
  unreadNotifications: number;
}

export interface DriverEarningsEntryRecord {
  id: number;
  driverId: number;
  driverName: string | null;
  rideId: number | null;
  rideNumber: string | null;
  entryType: string;
  status: 'APPROVED' | 'PENDING_REVIEW' | 'PENDING_CALCULATION';
  amount: number | null;
  currency: string;
  billableAmount: number | null;
  earningsRate: number | null;
  reason: string | null;
  createdAt: string;
}

export interface DriverEarningsSummaryRecord {
  earnedTotal: number;
  pendingTotal: number;
  pendingReviewTotal: number;
  currency: string;
  entries: DriverEarningsEntryRecord[];
}

export interface DriverPortalProfileRecord {
  id: number;
  driverCode: string;
  firstName: string;
  lastName: string;
  email: string | null;
  phone: string;
  alternatePhone: string | null;
  addressLine1: string | null;
  addressLine2: string | null;
  city: string | null;
  state: string | null;
  zipCode: string | null;
  country: string | null;
  availabilitySummary: string | null;
  emergencyContactName: string | null;
  emergencyContactPhone: string | null;
  emergencyContactRelationship: string | null;
  notes: string | null;
  status: string;
  licenseExpiryDate: string | null;
  backgroundCheckExpiryDate: string | null;
  drugTestExpiryDate: string | null;
  trainingCompletionDate: string | null;
  updatedAt: string | null;
}

export interface DriverPortalProfilePayload {
  phone: string;
  alternatePhone?: string | null;
  addressLine1?: string | null;
  city?: string | null;
  state?: string | null;
  zipCode?: string | null;
  country?: string | null;
  availabilitySummary?: string | null;
  emergencyContactName?: string | null;
  emergencyContactPhone?: string | null;
  notes?: string | null;
}

export interface DriverPortalComplianceIssueRecord {
  id: number;
  issueType: string;
  severity: string;
  issueStatus: string;
  summary: string;
  recommendedAction: string | null;
  relatedDocumentType: string | null;
  expiryDate: string | null;
  updatedAt: string | null;
}

export interface DriverPortalDocumentRecord {
  id: number;
  documentType: string;
  fileName: string;
  documentNumber: string | null;
  issuingAuthority: string | null;
  issueDate: string | null;
  expiryDate: string | null;
  verificationStatus: string;
  status: string;
  notes: string | null;
}

export type DriverPortalDocumentType =
  | 'DRIVER_LICENSE'
  | 'BACKGROUND_CHECK'
  | 'DRUG_TEST'
  | 'CONTRACT_AGREEMENT'
  | 'CPR_FIRST_AID'
  | 'NEMT_CERTIFICATION'
  | 'SCHOOL_TRANSPORT_PERMIT'
  | 'INSURANCE_PROOF'
  | 'OTHER';

export interface DriverPortalDocumentUploadPayload {
  documentType: DriverPortalDocumentType;
  documentNumber: string;
  issuingAuthority: string;
  issueDate: string;
  expiryDate: string;
  uri: string;
  name: string;
  contentType: string;
}

export interface DriverPortalComplianceSummaryRecord {
  unresolvedComplianceIssues: number;
  expiringDocumentsSoon: number;
  issues: DriverPortalComplianceIssueRecord[];
  documents: DriverPortalDocumentRecord[];
}

export interface DriverPortalRideSummaryRecord {
  linkedRideId?: number | null;
  journeyLeg?: string | null;
  id: number;
  rideNumber: string;
  status: DriverPortalRideStatus;
  serviceType: string;
  tripType: string;
  scheduledPickupAt: string;
  scheduledDropoffAt: string | null;
  riderName: string;
  guardianName: string | null;
  organizationName: string | null;
  pickupAddress: string | null;
  dropoffAddress: string | null;
  routeId: number | null;
}

export interface DriverPortalRideDetailRecord extends DriverPortalRideSummaryRecord {
  riderPhone?: string | null;
  guardianPhone?: string | null;
  returnPickupAt: string | null;
  returnDropoffAt: string | null;
  wheelchairRequired: boolean;
  escortRequired: boolean;
  companionCount: number;
  specialInstructions: string | null;
  operationalNotes: string | null;
}

export interface DriverPortalRouteStopRecord {
  id: number;
  stopSequence: number;
  status: string;
  rideId: number;
  rideNumber: string;
  riderName: string;
  plannedPickupAt: string | null;
  plannedDropoffAt: string | null;
  pickupAddress: string | null;
  dropoffAddress: string | null;
}

export interface DriverPortalRouteSummaryRecord {
  id: number;
  routeCode: string;
  routeName: string;
  routeDate: string;
  serviceType: string;
  status: string;
  startTime: string | null;
  endTime: string | null;
  linkedRideCount: number;
}

export interface DriverPortalRouteDetailRecord extends DriverPortalRouteSummaryRecord {
  manifestNotes: string | null;
  notes: string | null;
  stops: DriverPortalRouteStopRecord[];
}

const base = '/portal/driver';

export interface DriverPortalVehicleRecord {
  id: number; vehicleCode: string; ownershipType: 'COMPANY_OWNED' | 'DRIVER_OWNED' | 'LEASED';
  ownedByCurrentDriver: boolean; assignedToCurrentDriver: boolean;
  make: string; model: string; year: number; color: string | null; plateNumber: string; plateState: string;
  capacity: number; wheelchairCapacity: number | null; fuelType: string | null; status: string;
  insuranceExpiryDate: string | null; registrationExpiryDate: string | null; inspectionExpiryDate: string | null;
}

export const driverPortalApi = {
  async getVehicles(signal?: AbortSignal) {
    const response = await apiClient.get('/portal/driver/vehicles', { signal });
    return unwrapResponse<DriverPortalVehicleRecord[]>(response.data, list(vehicle));
  },
  async getRideActions(signal?: AbortSignal) {
    return unwrapResponse<Record<string, { action: DriverRideAction; label: string }>>((await apiClient.get('/runtime/ride-actions', { signal })).data, rideActions);
  },
  async getDashboard(signal?: AbortSignal) {
    const r = await apiClient.get(`${base}/dashboard`, { signal });
    return unwrapResponse<DriverPortalDashboardRecord>(r.data, fields({ ridesToday: number, assignedRides: number, activeRoutesToday: number, unresolvedComplianceIssues: number }));
  },
  async getPayouts(signal?: AbortSignal) {
    return unwrapResponse<{ approvedEarnings: number; paidAmount: number; outstanding: number; currency: string;
      payouts: { id: number; amount: number; paidOn: string; reference: string; reversed: boolean }[] }>((await apiClient.get('/portal/driver/payouts', { signal })).data, payouts);
  },
  async getPayments(signal?: AbortSignal) {
    const r = await apiClient.get(`${base}/payments`, { signal });
    return unwrapResponse<DriverEarningsSummaryRecord>(r.data, earnings);
  },
  async getProfile(signal?: AbortSignal) {
    const r = await apiClient.get(`${base}/profile`, { signal });
    return unwrapResponse<DriverPortalProfileRecord>(r.data, profile);
  },
  async updateProfile(payload: DriverPortalProfilePayload) {
    const r = await apiClient.put(`${base}/profile`, payload);
    return unwrapResponse<DriverPortalProfileRecord>(r.data, profile);
  },
  async getComplianceSummary(signal?: AbortSignal) {
    const r = await apiClient.get(`${base}/compliance`, { signal });
    return unwrapResponse<DriverPortalComplianceSummaryRecord>(r.data, compliance);
  },
  async uploadDocument(payload: DriverPortalDocumentUploadPayload) {
    const formData = new FormData();
    formData.append('documentType', payload.documentType);
    formData.append('documentNumber', payload.documentNumber.trim());
    formData.append('issuingAuthority', payload.issuingAuthority.trim());
    formData.append('issueDate', payload.issueDate);
    formData.append('expiryDate', payload.expiryDate);
    formData.append('file', {
      uri: payload.uri,
      name: payload.name,
      type: payload.contentType,
    } as never);
    const r = await apiClient.post(`${base}/documents`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return unwrapResponse<DriverPortalDocumentRecord>(r.data, document);
  },
  async searchRides(params?: Record<string, unknown>, signal?: AbortSignal) {
    const r = await apiClient.get(`${base}/rides`, { params , signal});
    return unwrapResponse<PageResponse<DriverPortalRideSummaryRecord>>(r.data, page(trip));
  },
  async getRide(rideId: number, signal?: AbortSignal) {
    const r = await apiClient.get(`${base}/rides/${rideId}`, { signal });
    return unwrapResponse<DriverPortalRideDetailRecord>(r.data, trip);
  },
  async getRideLocationHistory(rideId: number, signal?: AbortSignal) {
    const r = await apiClient.get(`${base}/rides/${rideId}/location-history`, { signal });
    return unwrapResponse<DriverRideLocationSnapshotRecord[]>(r.data, list(location));
  },
  async getRideLocationSnapshot(rideId: number, signal?: AbortSignal) {
    const r = await apiClient.get(`${base}/rides/${rideId}/location-snapshot`, { signal });
    return unwrapResponse<DriverRideLocationSnapshotRecord | null>(r.data, optional(location));
  },
  async postRideAction(rideId: number, action: DriverRideAction, idempotencyKey: string, expectedStatus?: string, occurredAt?: string) {
    const r = await apiClient.post(`${base}/rides/${rideId}/actions/${action}`, undefined, {
      headers: { ...(idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {}), ...(expectedStatus ? { 'X-Expected-Ride-Status': expectedStatus } : {}), ...(occurredAt ? { 'X-Occurred-At': occurredAt } : {}) },
    });
    return unwrapResponse<DriverPortalRideDetailRecord>(r.data, trip);
  },
  async captureRideLocationSnapshot(rideId: number, payload: DriverLocationSnapshotPayload) {
    const r = await apiClient.post(`${base}/rides/${rideId}/location-snapshots`, payload);
    return unwrapResponse(r.data);
  },
  async addRideNote(rideId: number, note: string) {
    const r = await apiClient.post(`${base}/rides/${rideId}/notes`, { note });
    return unwrapResponse<DriverPortalRideDetailRecord>(r.data, trip);
  },
  async searchRoutes(params?: Record<string, unknown>, signal?: AbortSignal) {
    const r = await apiClient.get(`${base}/routes`, { params , signal});
    return unwrapResponse<PageResponse<DriverPortalRouteSummaryRecord>>(r.data, page(route));
  },
  async getRoute(routeId: number, signal?: AbortSignal) {
    const r = await apiClient.get(`${base}/routes/${routeId}`, { signal });
    return unwrapResponse<DriverPortalRouteDetailRecord>(r.data, routeDetail);
  },
  async getDocuments(signal?: AbortSignal) {
    const r = await apiClient.get(`${base}/documents`, { signal });
    return unwrapResponse<DriverPortalDocumentRecord[]>(r.data, list(document));
  },
};
