import { usePortalInfiniteQuery as useInfiniteQuery } from '@hooks/usePortalQuery';
import { RefreshNotice } from '@components/RefreshNotice';
import { TripRoute } from '@components/TripRoute';
import { ScreenTabs } from '@components/ScreenTabs';
import { foregroundTripRefreshOptions, useTripScreenVisible } from '@hooks/useTripScreenVisible';
import { isFinishedTrip, isTrackableTrip, tripStatusLabel } from '@utils/tripPresentation';
import { useThemedStyles } from '@theme/ThemeProvider';
import type { BrandColors } from '@theme/branding';
import { RequestError } from '@components/RequestError';
import React from 'react';
import { usePullToRefresh } from '@hooks/usePullToRefresh';
import { StyleSheet, FlatList, View, Text, TouchableOpacity, RefreshControl, useWindowDimensions } from 'react-native';

import { useRouter } from 'expo-router';
import { riderPortalApi } from '@api/riderPortalApi';
import type { RiderPortalRideRecord } from '@api/riderPortalApi';
import { useAuth } from '@auth/AuthContext';
import { AppBadge, AppCard, AppButton } from '@components/ui';
import { LoadingState } from '@components/LoadingState';
import { EmptyState } from '@components/EmptyState';
import { Spacing, Typography } from '@theme/tokens';
import { formatShortDateTime } from '@utils/formatDate';

type RideSegment = 'today' | 'history';

export function PassengerTripsScreen({ role }: { role: 'rider' | 'guardian' }) {
  const { hasPermission } = useAuth();
  const canViewTrips = hasPermission(role === 'guardian' ? 'GUARDIAN_PORTAL_TRIP_VIEW' : 'RIDER_PORTAL_TRIP_VIEW');
  const visible = useTripScreenVisible();
  const styles = useThemedStyles(createStyles);
	const router = useRouter();
	const { width } = useWindowDimensions();
	const isCompact = width < 380;
	const [segment, setSegment] = React.useState<RideSegment>('today');
	const { data, isPending: isLoading, isError, error, fetchNextPage, hasNextPage, isFetchingNextPage, refetch } = useInfiniteQuery({
		queryKey: [`${role}-rides`, segment],
    enabled: visible && canViewTrips,
    ...foregroundTripRefreshOptions,
    refetchInterval: segment === 'history' ? false : foregroundTripRefreshOptions.refetchInterval,
		initialPageParam: 0,
		queryFn: ({ pageParam , signal}) =>
			riderPortalApi.searchRides({
				page: pageParam,
				size: 20,
        view: segment === 'history' ? 'HISTORY' : 'UPCOMING',
				sortBy: 'scheduledPickupAt', sortDirection: segment === 'history' ? 'DESC' : 'ASC',
			}, signal),
		getNextPageParam: (last) => (last.page + 1 < last.totalPages ? last.page + 1 : undefined),
	});

  const refresh = usePullToRefresh(() => refetch());

	const rides = [...new Map((data?.pages.flatMap(p => p.items) ?? []).map(ride => [ride.id, ride])).values()];
	const filtered = rides.filter(ride => segment === 'today' ? !isFinishedTrip(ride.status) : isFinishedTrip(ride.status));

	return (
		<View style={styles.container}>
      <View style={styles.headerCard}>
        <ScreenTabs options={[{ value: 'today', label: 'Upcoming' }, { value: 'history', label: 'History' }]} value={segment} onChange={setSegment} />
      </View>

			<FlatList
        ListHeaderComponent={isError && data ? <RefreshNotice onRetry={() => void refetch()} /> : null}
				data={filtered}
				keyExtractor={(r) => String(r.id)}
				renderItem={({ item }) => <RideCard item={item} onPress={() => router.push(`/(${role})/rides/${item.id}`)} onTrack={() => router.push(`/(${role})/rides/${item.id}?track=1` as never)} />}
				ItemSeparatorComponent={() => <View style={styles.sep} />}
				ListEmptyComponent={isLoading ? <LoadingState message="Loading trips…" /> : isError ? <RequestError error={error} onRetry={() => void refetch()} /> : <EmptyState icon="car-outline"
          title={hasNextPage ? segment === 'today' ? 'No upcoming trips on this page' : 'No finished trips on this page' : segment === 'today' ? 'No upcoming trips' : 'No past trips'}
          description={hasNextPage ? segment === 'today' ? 'Load more trips to check for assigned trips.' : 'Load more trips to view earlier trip history.' : role === 'guardian' ? 'No trips for your linked riders in this view. Pull down to refresh.' : 'Trips assigned by your transport provider will appear here.'} />}
				onEndReached={() => (hasNextPage && !isFetchingNextPage && !isError ? fetchNextPage() : undefined)}
				onEndReachedThreshold={0.3}
        ListFooterComponent={hasNextPage && !isError ? <AppButton label="Load more trips" variant="outlined" loading={isFetchingNextPage} onPress={() => void fetchNextPage()} /> : null}
				refreshControl={<RefreshControl refreshing={refresh.refreshing} onRefresh={refresh.onRefresh} />}
				contentContainerStyle={[
					filtered.length === 0 ? styles.emptyContent : styles.listContent,
					{
						paddingHorizontal: isCompact ? Spacing.md : Spacing.lg,
						paddingBottom: Spacing.xxxl,
					},
				]}
			/>
		</View>
	);
}

function RideCard({ item, onPress, onTrack }: { item: RiderPortalRideRecord; onPress: () => void; onTrack: () => void }) {
  const styles = useThemedStyles(createStyles);
	return (
		<AppCard style={styles.card}>
      <TouchableOpacity accessibilityRole="button" accessibilityLabel={`${item.rideNumber}. ${item.riderName || 'Rider'}. ${tripStatusLabel(item.status)}. ${formatShortDateTime(item.scheduledPickupAt)}. Pickup: ${item.pickupAddress || 'Not provided'}. Drop-off: ${item.dropoffAddress || 'Not provided'}.`} accessibilityHint="Opens trip details" onPress={onPress} activeOpacity={0.85} style={{ gap: Spacing.md }}>
				<View style={styles.row}>
					<Text style={styles.rideNumber}>{item.rideNumber}</Text>
					<AppBadge status={item.status} />
				</View>
				<Text style={styles.meta}>{formatShortDateTime(item.scheduledPickupAt)}</Text>
        <TripRoute pickup={item.pickupAddress} dropoff={item.dropoffAddress} />
				{item.riderName ? <Text style={styles.rider}>Rider: {item.riderName}</Text> : null}
			</TouchableOpacity>
      {isTrackableTrip(item.status) ? <AppButton label="Track" accessibilityLabel={`Track trip ${item.rideNumber}`} leftIcon="map-marker-radius-outline" onPress={onTrack} /> : null}
    </AppCard>
	);
}

const createStyles = (colors: BrandColors) => StyleSheet.create({
	container: { flex: 1, backgroundColor: colors.background },
	headerCard: { paddingHorizontal: Spacing.lg, paddingTop: Spacing.lg, paddingBottom: Spacing.sm, gap: Spacing.sm },
	listContent: { paddingTop: Spacing.sm },
	card: { gap: Spacing.md },
	row: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm, justifyContent: 'space-between', alignItems: 'center' },
	rideNumber: { fontFamily: 'Manrope_700Bold', fontSize: Typography.sizeMd, color: colors.textPrimary },
	meta: { fontFamily: 'Inter_400Regular', fontSize: Typography.sizeSm, color: colors.textSecondary },
	rider: { fontFamily: 'Inter_600SemiBold', fontSize: Typography.sizeSm, color: colors.primary },
	sep: { height: Spacing.sm },
	emptyContent: { flexGrow: 1 },
});
