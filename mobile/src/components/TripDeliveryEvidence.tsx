import { usePortalQuery as useQuery } from '@hooks/usePortalQuery';
import { usePullToRefresh } from '@hooks/usePullToRefresh';
import { Typography } from '@theme/tokens';
import React from "react";
import { View, Text, Alert } from "react-native";
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { DeliverySignaturePad } from "./DeliverySignaturePad";
import { requestErrorMessage } from "@utils/requestError";
import { tripEvidenceApi, type DeliverySignature } from "@api/tripEvidenceApi";
import { AppButton } from "@components/ui";
import {
  useTripScreenVisible,
  foregroundTripRefreshOptions,
} from "@hooks/useTripScreenVisible";
import { useBrandingColors } from "@theme/BrandingContext";
import { useAuth } from "@auth/AuthContext";
import { mobileRoleGroup } from "@auth/access";
export function TripDeliveryEvidence({
  rideId,
  status,
  driver = false,
  destination,
  onReadinessChange,
}: {
  rideId: number;
  status: string;
  driver?: boolean;
  destination?: string;
  onReadinessChange?: (ready: boolean) => void;
}) {
  const [signature, setSignature] = React.useState<DeliverySignature>();
  const [signing, setSigning] = React.useState(false);
  React.useEffect(() => { setSignature(undefined); setSigning(false); }, [rideId]);
  const colors = useBrandingColors(),
    visible = useTripScreenVisible(),
    qc = useQueryClient();
  const { session, hasPermission } = useAuth();
  const group = mobileRoleGroup(session);
  const canView = driver ? hasPermission('DRIVER_PORTAL_ASSIGNMENT_VIEW')
    : group === '(guardian)' ? hasPermission('GUARDIAN_PORTAL_TRIP_VIEW')
      : group === '(rider)' && hasPermission('RIDER_PORTAL_TRIP_VIEW');
  const canConfirm = !driver && (group === '(guardian)' ? hasPermission('GUARDIAN_PORTAL_ARRIVAL_CONFIRM')
    : group === '(rider)' && hasPermission('RIDER_PORTAL_ARRIVAL_CONFIRM'));
  const query = useQuery({
    queryKey: ["trip-delivery-evidence", rideId, driver, status],
    queryFn: ({ signal }) => tripEvidenceApi.get(rideId, driver, signal),
    enabled: visible && canView && (driver || ["DROPPED_OFF", "COMPLETED"].includes(status)) && Number.isSafeInteger(rideId) && rideId > 0,
    ...foregroundTripRefreshOptions,
  });
  const refresh = usePullToRefresh(() => query.refetch());
  React.useEffect(() => {
    onReadinessChange?.(canView && !query.isError && query.data?.readyToComplete === true);
  }, [canView, query.isError, query.data?.readyToComplete, onReadinessChange]);
  const confirmation = useMutation({
    mutationFn: (id: number) => {
      if (!canConfirm) throw new Error('You no longer have permission to confirm this delivery.');
      return signature ? tripEvidenceApi.confirm(rideId, id, signature) : tripEvidenceApi.confirm(rideId, id);
    },
    onSuccess: () => {
      setSignature(undefined);
      setSigning(false);
      void query.refetch();
      void qc.invalidateQueries({ queryKey: ["driver-ride"] });
    },
    onError: (e: Error) => Alert.alert("Delivery not confirmed", requestErrorMessage(e)),
  });
  const evidence = query.data,
    dropoff = evidence?.milestones
      .filter((m) => m.milestone === "DROPPED_OFF" && m.consumedAt)
      .slice(-1)[0];
  React.useEffect(() => {
    setSignature(undefined);
    setSigning(false);
  }, [visible, dropoff?.id, evidence?.confirmation?.confirmedAt]);
  if (!canView || (!driver && !["DROPPED_OFF", "COMPLETED"].includes(status))) return null;
  return (
    <View
      style={{
        padding: 16,
        gap: 12,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 12,
        backgroundColor: colors.surface,
      }}
    >
      <Text
        accessibilityRole="header" style={{ fontSize: Typography.sizeLg, fontFamily: Typography.fontHeading, color: colors.textPrimary }}
      >
        Delivery confirmation
      </Text>
      {query.isPending ? (
        <Text style={{ color: colors.textPrimary, fontFamily: Typography.fontBody, fontSize: Typography.sizeMd, lineHeight: 23 }}>
          Loading delivery evidence…
        </Text>
      ) : query.isError ? (
        <Text style={{ color: colors.textPrimary, fontFamily: Typography.fontBody, fontSize: Typography.sizeMd, lineHeight: 23 }}>
          {requestErrorMessage(query.error, "Delivery details are unavailable. Refresh to try again.")}
        </Text>
      ) : (
        <>
          {driver && !evidence?.stops ? (
            <Text style={{ color: colors.textPrimary, fontFamily: Typography.fontBody, fontSize: Typography.sizeMd, lineHeight: 23 }}>
              Dispatch must verify pickup and drop-off map coordinates before
              departure.
            </Text>
          ) : null}
          {evidence?.confirmation ? (
            <Text style={{ color: colors.textPrimary, fontFamily: Typography.fontBody, fontSize: Typography.sizeMd, lineHeight: 23 }}>
              {evidence.confirmation.signed ? "Signed delivery confirmed by " : "Delivery confirmed by "} {evidence.confirmation.confirmerName} (
              {evidence.confirmation.subjectType.toLowerCase()}).
            </Text>
          ) : (
            <Text style={{ color: colors.textPrimary, fontFamily: Typography.fontBody, fontSize: Typography.sizeMd, lineHeight: 23 }}>
              {driver
                ? "Completion requires the rider or an authorized guardian to confirm delivery in their own app."
                : "Confirm only after the rider has arrived safely at the booked destination."}
            </Text>
          )}
          {destination ? (
            <Text style={{ color: colors.textPrimary, fontFamily: Typography.fontBody, fontSize: Typography.sizeMd, lineHeight: 23 }}>
              Booked destination: {destination}
            </Text>
          ) : null}
          {canConfirm && evidence?.canConfirm && dropoff && status === "DROPPED_OFF" ? (
            <View style={{ gap: 12 }}>
            <AppButton label={signature ? "Change signature" : "Add signature (optional)"} variant="ghost" disabled={confirmation.isPending} onPress={() => setSigning(true)} />
            {signature ? <AppButton label="Remove signature" variant="ghost" disabled={confirmation.isPending} onPress={() => setSignature(undefined)} /> : null}
            <AppButton
              label="Confirm rider was delivered"
              loading={confirmation.isPending}
              disabled={confirmation.isPending}
              onPress={() =>
                Alert.alert(
                  "Confirm delivery",
                  `Has the rider arrived safely at ${destination || "the booked destination"}? Confirm only if you know this delivery occurred.`,
                  [
                    { text: "Cancel", style: "cancel" },
                    {
                      text: "Yes, confirm delivery",
                      onPress: () => confirmation.mutate(dropoff.id),
                    },
                  ],
                )
              }
            />
            </View>
          ) : null}
          {driver && status === "DROPPED_OFF" && !evidence?.confirmation ? (
            <Text style={{ color: colors.textPrimary, fontFamily: Typography.fontBody, fontSize: Typography.sizeMd, lineHeight: 23 }}>
              Awaiting delivery confirmation. Ask the rider or guardian to open
              this trip, then refresh here.
            </Text>
          ) : null}
        </>
      )}
      {signing ? <DeliverySignaturePad onClose={() => setSigning(false)} onSave={value => { setSignature(value); setSigning(false); }} /> : null}
      <AppButton
        label="Refresh delivery evidence"
        variant="ghost"
        loading={refresh.refreshing}
        onPress={() => { void refresh.onRefresh().catch(() => undefined); }}
      />
    </View>
  );
}
