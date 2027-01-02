/** Validate consumed JSON at the API boundary; never invent records or discard bad rows. */
export type DataGuard = (value: unknown) => boolean;
export const object: DataGuard = value => value !== null && typeof value === 'object' && !Array.isArray(value);
export const text: DataGuard = value => typeof value === 'string';
export const number: DataGuard = value => typeof value === 'number' && Number.isFinite(value);
export const flag: DataGuard = value => typeof value === 'boolean';
export const id: DataGuard = value => Number.isSafeInteger(value) && Number(value) > 0;
export const optional = (guard: DataGuard): DataGuard => value => value == null || guard(value);
export const list = (guard: DataGuard): DataGuard => value => Array.isArray(value) && value.every(guard);
export const fields = (shape: Record<string, DataGuard>): DataGuard => value => object(value)
  && Object.entries(shape).every(([key, guard]) => guard((value as Record<string, unknown>)[key]));
const count: DataGuard = value => Number.isSafeInteger(value) && Number(value) >= 0;
export const page = (item: DataGuard): DataGuard => fields({ items: list(item), page: count, totalPages: count, totalElements: count, size: count });
const identified = { id, status: text };
export const trip = fields({ ...identified, rideNumber: text, scheduledPickupAt: text,
  riderName: optional(text), pickupAddress: optional(text), dropoffAddress: optional(text),
  driverName: optional(text), driverPhone: optional(text), riderPhone: optional(text), guardianName: optional(text), guardianPhone: optional(text) });
export const location = fields({ latitude: number, longitude: number, capturedAt: text,
  accuracyMeters: optional(number), speedMps: optional(number) });
export const profile = fields({ ...identified, firstName: optional(text), lastName: optional(text), email: optional(text), phone: optional(text) });
export const linkedRider = fields({ ...identified, riderDisplayName: text, riderCode: text, relationshipType: optional(text),
  primaryGuardian: optional(flag), authorizedForPickup: optional(flag), wheelchairRequired: optional(flag), escortRequired: optional(flag) });
export const route = fields({ ...identified, routeCode: text, routeName: text, routeDate: text, linkedRideCount: optional(count) });
export const routeDetail = (value: unknown) => route(value) && fields({ stops: list(fields({ ...identified, stopSequence: count,
  riderName: optional(text), pickupAddress: optional(text), dropoffAddress: optional(text) })) })(value);
export const vehicle = fields({ ...identified, vehicleCode: text, make: optional(text), model: optional(text), year: optional(number) });
export const document = fields({ id, documentType: text, verificationStatus: text, fileName: text,
  documentNumber: optional(text), issuingAuthority: optional(text), issueDate: optional(text), expiryDate: optional(text) });
export const compliance = fields({ issues: list(fields({ id, issueStatus: text, severity: text, summary: text,
  recommendedAction: optional(text), expiryDate: optional(text) })), documents: list(document),
  unresolvedComplianceIssues: count, expiringDocumentsSoon: count });
export const earnings = fields({ currency: text, earnedTotal: number, pendingTotal: number, pendingReviewTotal: number,
  entries: list(fields({ id, status: text, amount: optional(number), createdAt: text, rideNumber: optional(text), reason: optional(text) })) });
export const payouts = fields({ paidAmount: number, outstanding: number,
  payouts: list(fields({ id, amount: number, paidOn: text, reference: optional(text), reversed: flag })) });
export const invoice = fields({ ...identified, invoiceNumber: text, invoiceDate: text, currency: text, balanceDue: number });
export const invoiceDetail = (value: unknown) => invoice(value) && fields({ totalAmount: number, amountPaid: number,
  lines: list(fields({ description: text, quantity: number, unitPrice: number, amount: number })) })(value);
export const payment = fields({ ...identified, paymentNumber: text, paymentDate: text, amount: number, currency: optional(text), invoiceNumber: optional(text) });
export const paymentReceipt = fields({ paymentNumber: text, invoiceNumber: text, paymentDate: text, amount: number, currency: text, status: text, paymentMethod: text });
export const notification = fields({ id, title: optional(text), message: text, createdAt: text, notificationType: text, readStatus: value => value === 'READ' || value === 'UNREAD',
  relatedEntityId: optional(text), relatedEntityType: optional(text) });
export const evidence = fields({ milestones: list(fields({ id, milestone: text, consumedAt: optional(text) })), canConfirm: flag, readyToComplete: flag,
  stops: optional(fields({ pickupLatitude: number, pickupLongitude: number, dropoffLatitude: number, dropoffLongitude: number })),
  confirmation: optional(fields({ confirmerName: text, subjectType: text, confirmedAt: text, signed: optional(flag) })) });
export const tokens = fields({ accessToken: text, refreshToken: text, tokenType: text, expiresInSeconds: number,
  user: fields({ id, email: text, firstName: optional(text), lastName: optional(text), tenantId: optional(text), status: text,
    roles: list(text), effectivePermissions: list(text), mustChangePassword: flag, mfaEnrollmentRequired: optional(flag), subscriptionRecovery: optional(flag) }) });
export const rideActions: DataGuard = value => object(value) && Object.values(value as Record<string, unknown>).every(fields({
  action: value => typeof value === 'string' && ['driver-en-route', 'arrived', 'picked-up', 'dropped-off', 'complete', 'no-show', 'failed'].includes(value), label: text,
}));
