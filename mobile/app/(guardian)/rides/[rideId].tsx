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
import { useQuery } from '@tanstack/react-query';
import { riderPortalApi } from '@api/riderPortalApi';
import { TripTrackingCard } from '@components/TripTrackingCard';
import { AppBadge, AppButton, AppCard } from '@components/ui';
import { LoadingState } from '@components/LoadingState';
import { Spacing, Typography } from '@theme/tokens';
import { formatShortDateTime } from '@utils/formatDate';

export default function GuardianRideDetailPage() {
  const styles = useThemedStyles(createStyles);
  const screenVisible = useTripScreenVisible();
	const router = useRouter();
	const { rideId, track } = useLocalSearchParams<{ rideId: string; track?: string }>();
  const validRideId = typeof rideId === 'string' && /^[1-9]\d*$/.test(rideId) && Number.isSafeInteger(Number(rideId));
  const [trackingRideId, setTrackingRideId] = React.useState<string | null>(null);
  const trackingRequested = track === '1' || trackingRideId === rideId;

	const { data: ride, isPending: isLoading, isError, error, refetch, isRefetching } = useQuery({
		queryKey: ['guardian-ride-detail', rideId],
    ...foregroundTripRefreshOptions,
		queryFn: () => riderPortalApi.getRide(Number(rideId)),
		enabled: screenVisible && validRideId,
	});

  const trackingActive = !!ride && !isError && isTrackableTrip(ride.status) && trackingRequested;

	const {
		data: locationSnapshot,
		refetch: refetchLocationSnapshot,
		isRefetching: locationRefreshing,
    isError: locationError,
	} = useQuery({
		queryKey: ['guardian-ride-location', rideId],
		queryFn: () => riderPortalApi.getRideLocationSnapshot(Number(rideId)),
		enabled: screenVisible && trackingActive,
    ...foregroundTripRefreshOptions,
	});

  const { data: locationHistory, refetch: refetchHistory, isFetching: historyRefreshing, isError: historyError } = useQuery({
    queryKey: ['guardian-ride-location-history', rideId],
    queryFn: () => riderPortalApi.getRideLocationHistory(Number(rideId)),
    enabled: screenVisible && trackingActive,
    ...foregroundTripRefreshOptions,
  });

  async function refreshTrip() {
    if (!screenVisible) return;
    const result = await refetch();
    if (result.data && isTrackableTrip(result.data.status) && trackingRequested) {
      await Promise.all([refetchLocationSnapshot(), refetchHistory()]);
    }
  }

  if (!validRideId) return <RequestError message="This trip link is invalid. Open a trip from your list." retryLabel="Back to trips" onRetry={() => router.replace("/(guardian)/rides")} />;
	if (isLoading) return <LoadingState />;
  if (isError || !ride) return <RequestError error={error} onRetry={() => void refetch()} />;

	return (
		<ScrollView
			style={styles.container}
			contentContainerStyle={styles.content}
			refreshControl={<ScreenRefreshControl onRefresh={refreshTrip} />}
		>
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
      {trackingActive ? <TripTrackingCard
        title="Driver location"
        history={locationHistory ?? []}
        historyError={historyError}
        snapshot={locationSnapshot ?? null}
        autoShowMap
        rideStatus={ride.status}
        error={locationError}
        pickupAddress={ride.pickupAddress}
        dropoffAddress={ride.dropoffAddress}
        onRefresh={refreshTrip}
        refreshing={locationRefreshing || historyRefreshing || isRefetching}
      /> : isTrackableTrip(ride.status) ? <AppButton
        label="Track"
        leftIcon="map-marker-radius-outline"
        accessibilityHint="Shows the assigned driver's location on an embedded map"
        onPress={() => setTrackingRideId(rideId)}
      /> : null}

			<AppCard style={styles.personCard}>
				<Text style={styles.personTitle}>Rider & guardian</Text>
				<Text style={styles.personText}>Rider: {ride.riderName ?? '—'}</Text>
				<Text style={styles.personText}>Guardian Contact: {ride.guardianName ?? 'Not provided'}</Text>
			</AppCard>

			<AppCard style={styles.routeCard}>
				<Text style={styles.sectionTitle}>Route</Text>
				<Text style={styles.routeText}>{ride.pickupAddress ?? 'Pickup TBD'}</Text>
				<Text style={styles.routeText}>{ride.dropoffAddress ?? 'Drop-off TBD'}</Text>
			</AppCard>


			<View style={styles.actionRow}>
				<View style={styles.actionSlot}>
					<AppButton label="Refresh" variant="outlined" onPress={() => void refreshTrip()} fullWidth />
				</View>
				<View style={styles.actionSlot}>
					<AppButton label="Riders" onPress={() => router.push('/(guardian)/riders')} fullWidth />
				</View>
			</View>
            <Text style={styles.personText}>To change or cancel an assigned trip, contact your transport provider.</Text>
            <SupportContact />
		</ScrollView>
	);
}

const createStyles = (colors: BrandColors) => StyleSheet.create({
	container: { flex: 1, backgroundColor: colors.background },
	content: { padding: Spacing.lg, gap: Spacing.lg },
	heroCard: {
		backgroundColor: colors.surface,
    borderWidth: 0, borderColor: colors.border,
		borderRadius: 14,
		padding: Spacing.lg,
		gap: Spacing.xs,
	},
	heroTitle: { fontFamily: 'Inter_700Bold', fontSize: Typography.sizeSm, color: colors.textPrimary },
	heroRide: { fontFamily: 'Manrope_700Bold', fontSize: Typography.sizeXl, color: colors.textPrimary },
	heroMetaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm, justifyContent: 'space-between', alignItems: 'center' },
	heroTime: { fontFamily: 'Inter_600SemiBold', fontSize: Typography.sizeSm, color: colors.textPrimary },
	back: { fontFamily: 'Inter_700Bold', fontSize: Typography.sizeSm, color: colors.primary },
	personCard: { gap: Spacing.xs },
	personTitle: { fontFamily: 'Inter_700Bold', fontSize: Typography.sizeSm, color: colors.textSecondary, textTransform: 'uppercase' },
	personText: { fontFamily: 'Inter_400Regular', fontSize: Typography.sizeSm, color: colors.textPrimary },
	routeCard: { gap: Spacing.xs },
	sectionTitle: { fontFamily: 'Inter_700Bold', fontSize: Typography.sizeSm, color: colors.textSecondary, textTransform: 'uppercase' },
	routeText: { fontFamily: 'Inter_400Regular', fontSize: Typography.sizeSm, color: colors.textPrimary },
	actionRow: { flexDirection: 'row', gap: Spacing.sm },
	actionSlot: { flex: 1 },
});
