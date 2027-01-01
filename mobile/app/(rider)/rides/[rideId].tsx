import { usePortalQuery as useQuery } from '@hooks/usePortalQuery';
import { useUnsavedChanges } from '@hooks/useUnsavedChanges';
import { canShowCachedResource } from '@utils/requestError';
import { LiveTripLayout } from '@components/LiveTripLayout';
import { TripTrackingCard } from '@components/TripTrackingCard';
import { isTrackableTrip } from '@utils/tripPresentation';
import { RefreshNotice } from '@components/RefreshNotice';
import { DetailRow as Row } from '@components/DetailRow';
import { TripRoute } from '@components/TripRoute';
import { screenPresentation } from '@theme/screenPresentation';
import { ScreenRefreshControl } from '@components/ScreenRefreshControl';
import { TripContactCard } from '@components/TripContactCard';
import { requestErrorMessage } from '@utils/requestError';
import {TripDeliveryEvidence} from '@components/TripDeliveryEvidence';
import { useTripScreenVisible, foregroundTripRefreshOptions } from '@hooks/useTripScreenVisible';
import { FormScrollView } from '@components/FormScrollView';
import { useThemedStyles } from '@theme/ThemeProvider';
import type { BrandColors } from '@theme/branding';
import { SupportContact } from '@components/SupportContact';
import { RequestError } from '@components/RequestError';
import React from 'react';
import { StyleSheet, View, Text, Alert } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { riderPortalApi } from '@api/riderPortalApi';
import { useAuth } from '@auth/AuthContext';
import { AppBadge, AppButton, AppInput } from '@components/ui';
import { LoadingState } from '@components/LoadingState';
import { Spacing, Typography } from '@theme/tokens';
import { formatShortDateTime } from '@utils/formatDate';

const CANCELLABLE = new Set(['REQUESTED', 'PENDING_REVIEW', 'SCHEDULED', 'ASSIGNED']);

export default function RiderRideDetailPage() {
  const styles = useThemedStyles(createStyles);
  const screenVisible = useTripScreenVisible();
  const { rideId, track } = useLocalSearchParams<{ rideId: string; track?: string }>();
  const [trackingRideId, setTrackingRideId] = React.useState<string | null>(null);
  const trackingRequested = track === '1' || trackingRideId === rideId;
  const validRideId = typeof rideId === 'string' && /^[1-9]\d*$/.test(rideId) && Number.isSafeInteger(Number(rideId));
  const router = useRouter();
  const qc = useQueryClient();
  const { hasPermission } = useAuth();
  const canViewTrips = hasPermission('RIDER_PORTAL_TRIP_VIEW');
  const canCancelRide = hasPermission('RIDER_PORTAL_BOOKING_CANCEL');
  const [reason, setReason] = React.useState('');
  useUnsavedChanges(Boolean(reason.trim()));

  const { data: ride, isPending: isLoading, isError, error, refetch, isRefetching } = useQuery({
    queryKey: ['rider-ride', rideId],
    ...foregroundTripRefreshOptions,
    queryFn: ({ signal }) => riderPortalApi.getRide(Number(rideId), signal),
    enabled: screenVisible && validRideId && canViewTrips,
  });

  const trackingActive = !!ride && isTrackableTrip(ride.status) && trackingRequested;
  const location = useQuery({
    queryKey: ['rider-ride-location', rideId],
    queryFn: ({ signal }) => riderPortalApi.getRideLocationSnapshot(Number(rideId), signal),
    enabled: screenVisible && canViewTrips && trackingActive && !isError,
    ...foregroundTripRefreshOptions,
  });
  const history = useQuery({
    queryKey: ['rider-ride-location-history', rideId],
    queryFn: ({ signal }) => riderPortalApi.getRideLocationHistory(Number(rideId), signal),
    enabled: screenVisible && canViewTrips && trackingActive && !isError,
    ...foregroundTripRefreshOptions,
  });

  async function refreshTrip() {
    if (!screenVisible) return;
    const result = await refetch();
    if (!result.isError && result.data && isTrackableTrip(result.data.status) && trackingRequested) {
      await Promise.allSettled([location.refetch(), history.refetch()]);
    }
  }

  const { mutate: cancel, isPending } = useMutation({
    mutationFn: () => {
      if (!hasPermission('RIDER_PORTAL_BOOKING_CANCEL')) throw new Error('You no longer have permission to cancel this trip.');
      return riderPortalApi.cancelRide(Number(rideId), reason.trim());
    },
    onSuccess: () => {
      setReason('');
      void qc.invalidateQueries();
    },
    onError: (err: Error) => Alert.alert('Couldn’t cancel trip', requestErrorMessage(err)),
  });

  function handleCancel() {
    if (!reason.trim()) { Alert.alert('Reason required', 'Enter a cancellation reason.'); return; }
    Alert.alert('Cancel trip?', 'This will cancel your assigned trip.', [
      { text: 'Keep trip', style: 'cancel' },
      { text: 'Cancel trip', style: 'destructive', onPress: () => cancel() },
    ]);
  }

  if (!validRideId) return <RequestError message="This trip link is invalid. Open a trip from your list." retryLabel="Back to trips" onRetry={() => router.replace("/(rider)/rides")} />;
  if (isLoading) return <LoadingState />;
  if (!ride || (isError && !canShowCachedResource(error))) return <RequestError error={error} onRetry={() => void refetch()} />;

  const canCancel = canCancelRide && CANCELLABLE.has(ride.status);

  const details = (
    <FormScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={<ScreenRefreshControl onRefresh={refreshTrip} />}
    >
      {isError ? <RefreshNotice onRetry={() => void refetch()} /> : null}
      <View style={styles.heroCard}>
        <Text style={styles.heroTitle}>Trip summary</Text>
        <Text style={styles.heroRide}>{ride.rideNumber}</Text>
        {ride.linkedRideId ? <AppButton label={`View ${ride.journeyLeg === 'RETURN' ? 'outbound' : 'return'} journey`} variant="outlined" onPress={() => router.push(`/(rider)/rides/${ride.linkedRideId}` as never)} /> : null}
        <View style={styles.heroMetaRow}>
          <Text style={styles.heroTime}>{formatShortDateTime(ride.scheduledPickupAt)}</Text>
          <AppBadge status={ride.status} />
        </View>
      </View>


      {!trackingActive && isTrackableTrip(ride.status) ? <AppButton label="Track" leftIcon="map-marker-radius-outline" onPress={() => setTrackingRideId(rideId)} /> : null}
      <View style={styles.section}>
        <Text accessibilityRole="header" style={styles.sectionTitle}>Schedule</Text>
        <Row label="Pickup" value={formatShortDateTime(ride.scheduledPickupAt)} />
        {ride.scheduledDropoffAt ? (
          <Row label="Drop-off" value={formatShortDateTime(ride.scheduledDropoffAt)} />
        ) : null}
      </View>

      <View style={styles.section}>
        <Text accessibilityRole="header" style={styles.sectionTitle}>Route</Text>
        <TripRoute pickup={ride.pickupAddress} dropoff={ride.dropoffAddress} />
      </View>

      <TripContactCard title="Driver" name={ride.driverName} phone={ride.driverPhone} callLabel="Call driver" emptyLabel="Driver details not available yet" />
      <TripDeliveryEvidence rideId={ride.id} status={ride.status} destination={ride.dropoffAddress ?? undefined} />


      {ride.guardianName ? (
        <View style={styles.section}>
          <Text accessibilityRole="header" style={styles.sectionTitle}>Guardian</Text>
          <Row label="Name" value={ride.guardianName} />
        </View>
      ) : null}

      {canCancel ? <AppInput label="Cancellation reason" multiline numberOfLines={3} value={reason} onChangeText={setReason} maxLength={1000} /> : null}
      {canCancel && (
        <View style={styles.actionRow}>
          <View style={styles.actionSlot}>
            <AppButton
              label="Cancel trip"
              variant="destructive"
              onPress={handleCancel}
              loading={isPending}
              fullWidth
              size="lg"
            />
          </View>
        </View>
      )}
      <SupportContact />
    </FormScrollView>
  );
  return trackingActive ? <LiveTripLayout key={ride.id} ride={ride} map={<TripTrackingCard
    mapOnly autoShowMap rideStatus={ride.status} snapshot={location.data ?? null} history={history.data ?? []}
    error={location.isError || isError} historyError={history.isError} onRefresh={refreshTrip}
    refreshing={location.isFetching || history.isFetching || isRefetching}
  />}>{details}</LiveTripLayout> : details;

}

const createStyles = (colors: BrandColors) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  content: { padding: Spacing.lg, paddingBottom: Spacing.xxxl, gap: Spacing.lg },
  heroCard: screenPresentation(colors).summary,
  heroTitle: {
    fontFamily: 'Inter_700Bold',
    fontSize: Typography.sizeSm,
    color: colors.textPrimary,
  },
  heroRide: {
    fontFamily: 'Manrope_700Bold',
    fontSize: Typography.sizeXl,
    color: colors.textPrimary,
  },
  heroMetaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  heroTime: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: Typography.sizeSm,
    color: colors.textPrimary,
  },
  section: { borderWidth: 1, borderColor: colors.border, borderRadius: 12, padding: Spacing.lg, gap: Spacing.sm, backgroundColor: colors.surface },
  sectionTitle: screenPresentation(colors).sectionTitle,
  actionRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  actionSlot: {
    flex: 1,
  },
});
