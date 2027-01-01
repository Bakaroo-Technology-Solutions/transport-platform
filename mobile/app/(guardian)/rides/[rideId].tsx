import { usePortalQuery as useQuery } from '@hooks/usePortalQuery';
import { canShowCachedResource } from '@utils/requestError';
import { RefreshNotice } from '@components/RefreshNotice';
import { TripRoute } from '@components/TripRoute';
import { DetailRow } from '@components/DetailRow';
import { LiveTripLayout } from '@components/LiveTripLayout';
import { screenPresentation } from '@theme/screenPresentation';
import { ScreenRefreshControl } from '@components/ScreenRefreshControl';
import { TripContactCard } from '@components/TripContactCard';
import {TripDeliveryEvidence} from '@components/TripDeliveryEvidence';
import { useTripScreenVisible, foregroundTripRefreshOptions } from '@hooks/useTripScreenVisible';
import { isTrackableTrip } from '@utils/tripPresentation';
import { useThemedStyles } from '@theme/ThemeProvider';
import type { BrandColors } from '@theme/branding';
import { SupportContact } from '@components/SupportContact';
import { RequestError } from '@components/RequestError';
import React from 'react';
import { StyleSheet, ScrollView, View, Text } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';

import { riderPortalApi } from '@api/riderPortalApi';
import { useAuth } from '@auth/AuthContext';
import { TripTrackingCard } from '@components/TripTrackingCard';
import { AppBadge, AppButton, AppCard } from '@components/ui';
import { LoadingState } from '@components/LoadingState';
import { Spacing, Typography } from '@theme/tokens';
import { formatShortDateTime } from '@utils/formatDate';

export default function GuardianRideDetailPage() {
  const styles = useThemedStyles(createStyles);
  const { hasPermission } = useAuth();
  const canViewTrips = hasPermission('GUARDIAN_PORTAL_TRIP_VIEW');
  const canViewLinkedRiders = hasPermission('GUARDIAN_PORTAL_LINKED_RIDER_VIEW');
  const screenVisible = useTripScreenVisible();
	const router = useRouter();
	const { rideId, track } = useLocalSearchParams<{ rideId: string; track?: string }>();
  const validRideId = typeof rideId === 'string' && /^[1-9]\d*$/.test(rideId) && Number.isSafeInteger(Number(rideId));
  const [trackingRideId, setTrackingRideId] = React.useState<string | null>(null);
  const trackingRequested = track === '1' || trackingRideId === rideId;

	const { data: ride, isPending: isLoading, isError, error, refetch, isRefetching } = useQuery({
		queryKey: ['guardian-ride-detail', rideId],
    ...foregroundTripRefreshOptions,
		queryFn: ({ signal }) => riderPortalApi.getRide(Number(rideId), signal),
		enabled: screenVisible && validRideId && canViewTrips,
	});

  const trackingActive = !!ride && isTrackableTrip(ride.status) && trackingRequested;

	const {
		data: locationSnapshot,
		refetch: refetchLocationSnapshot,
		isRefetching: locationRefreshing,
    isError: locationError,
	} = useQuery({
		queryKey: ['guardian-ride-location', rideId],
		queryFn: ({ signal }) => riderPortalApi.getRideLocationSnapshot(Number(rideId), signal),
		enabled: screenVisible && canViewTrips && trackingActive && !isError,
    ...foregroundTripRefreshOptions,
	});

  const { data: locationHistory, refetch: refetchHistory, isFetching: historyRefreshing, isError: historyError } = useQuery({
    queryKey: ['guardian-ride-location-history', rideId],
    queryFn: ({ signal }) => riderPortalApi.getRideLocationHistory(Number(rideId), signal),
    enabled: screenVisible && canViewTrips && trackingActive && !isError,
    ...foregroundTripRefreshOptions,
  });

  async function refreshTrip() {
    if (!screenVisible) return;
    const result = await refetch();
    if (!result.isError && result.data && isTrackableTrip(result.data.status) && trackingRequested) {
      await Promise.all([refetchLocationSnapshot(), refetchHistory()]);
    }
  }

  if (!validRideId) return <RequestError message="This trip link is invalid. Open a trip from your list." retryLabel="Back to trips" onRetry={() => router.replace("/(guardian)/rides")} />;
	if (isLoading) return <LoadingState />;
  if (!ride || (isError && !canShowCachedResource(error))) return <RequestError error={error} onRetry={() => void refetch()} />;

	const details = (
		<ScrollView
			style={styles.container}
			contentContainerStyle={styles.content}
			refreshControl={<ScreenRefreshControl onRefresh={refreshTrip} />}
		>
			{isError ? <RefreshNotice onRetry={() => void refetch()} /> : null}
      <View style={styles.heroCard}>
				<Text style={styles.heroTitle}>Trip details</Text>
				<Text style={styles.heroRide}>{ride.rideNumber}</Text>
        {ride.linkedRideId ? <AppButton label={`View ${ride.journeyLeg === 'RETURN' ? 'outbound' : 'return'} journey`} variant="outlined" onPress={() => router.push(`/(guardian)/rides/${ride.linkedRideId}` as never)} /> : null}
				<View style={styles.heroMetaRow}>
					<Text style={styles.heroTime}>{formatShortDateTime(ride.scheduledPickupAt)}</Text>
					<AppBadge status={ride.status} />
				</View>
			</View>

      <TripContactCard title="Driver" name={ride.driverName} phone={ride.driverPhone} callLabel="Call driver" emptyLabel="Driver details not available yet" />
      <TripDeliveryEvidence rideId={ride.id} status={ride.status} destination={ride.dropoffAddress ?? undefined} />
      {!trackingActive && isTrackableTrip(ride.status) ? <AppButton
        label="Track"
        leftIcon="map-marker-radius-outline"
        accessibilityHint="Shows the assigned driver's location on an embedded map"
        onPress={() => setTrackingRideId(rideId)}
      /> : null}

			<AppCard style={styles.personCard}>
				<Text accessibilityRole="header" style={styles.personTitle}>Rider & guardian</Text>
				<DetailRow label="Rider" value={ride.riderName} />
				<DetailRow label="Guardian" value={ride.guardianName} />
			</AppCard>

			<AppCard style={styles.routeCard}>
				<Text accessibilityRole="header" style={styles.sectionTitle}>Route</Text>
				<TripRoute pickup={ride.pickupAddress} dropoff={ride.dropoffAddress} />
			</AppCard>


			<View style={styles.actionRow}>
				<View style={styles.actionSlot}>
					<AppButton label="Refresh" variant="outlined" onPress={() => void refreshTrip()} fullWidth />
				</View>
				<View style={styles.actionSlot}>
					{canViewLinkedRiders ? <AppButton label="Riders" onPress={() => router.push('/(guardian)/riders')} fullWidth /> : null}
				</View>
			</View>
            <Text style={styles.personText}>To change or cancel an assigned trip, contact your transport provider.</Text>
            <SupportContact />
		</ScrollView>
	);
  return trackingActive ? <LiveTripLayout key={ride.id} ride={ride} map={<TripTrackingCard
    mapOnly autoShowMap rideStatus={ride.status} snapshot={locationSnapshot ?? null}
    history={locationHistory ?? []} historyError={historyError} error={locationError || isError}
    onRefresh={refreshTrip} refreshing={locationRefreshing || historyRefreshing || isRefetching}
  />}>{details}</LiveTripLayout> : details;

}

const createStyles = (colors: BrandColors) => StyleSheet.create({
	container: { flex: 1, backgroundColor: colors.background },
	content: { padding: Spacing.lg, paddingBottom: Spacing.xxxl, gap: Spacing.lg },
	heroCard: screenPresentation(colors).summary,
	heroTitle: { fontFamily: 'Inter_700Bold', fontSize: Typography.sizeSm, color: colors.textPrimary },
	heroRide: { fontFamily: 'Manrope_700Bold', fontSize: Typography.sizeXl, color: colors.textPrimary },
	heroMetaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm, justifyContent: 'space-between', alignItems: 'center' },
	heroTime: { fontFamily: 'Inter_600SemiBold', fontSize: Typography.sizeSm, color: colors.textPrimary },
	personCard: { gap: Spacing.sm },
	personTitle: { fontFamily: 'Inter_700Bold', fontSize: Typography.sizeLg, color: colors.textPrimary },
	personText: { fontFamily: 'Inter_400Regular', fontSize: Typography.sizeSm, color: colors.textPrimary },
	routeCard: { gap: Spacing.md },
	sectionTitle: screenPresentation(colors).sectionTitle,
	actionRow: { flexWrap: 'wrap', flexDirection: 'row', gap: Spacing.sm },
	actionSlot: { flex: 1, minWidth: 120 },
});
