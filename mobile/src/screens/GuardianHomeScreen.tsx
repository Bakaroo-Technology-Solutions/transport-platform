import { usePortalInfiniteQuery as useInfiniteQuery, usePortalQuery as useQuery } from '@hooks/usePortalQuery';
import { TripRoute } from '@components/TripRoute';
import { nextTripsPage, passengerNextStatuses } from '@api/nextTrips';
import React from 'react';
import { usePullToRefresh } from '@hooks/usePullToRefresh';
import { RefreshControl, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import { useRouter } from 'expo-router';
import { guardianActiveRidesPage } from '@api/guardianHomeApi';
import { riderPortalApi } from '@api/riderPortalApi';
import { useAuth } from '@auth/AuthContext';
import { ActionGroup } from '@components/ActionGroup';
import { DashboardHeader } from '@components/DashboardHeader';
import { SectionHeader } from '@components/SectionHeader';
import { AppBadge, AppButton, AppCard } from '@components/ui';
import { foregroundTripRefreshOptions, useTripScreenVisible } from '@hooks/useTripScreenVisible';
import { useThemedStyles } from '@theme/ThemeProvider';
import { Spacing, Typography } from '@theme/tokens';
import { formatShortDateTime } from '@utils/formatDate';
import { requestErrorMessage } from '@utils/requestError';
import { isFinishedTrip, isTrackableTrip, tripStatusLabel } from '@utils/tripPresentation';
import type { BrandColors } from '@theme/branding';

export function GuardianHomeScreen() { return <PassengerTripHomeScreen role="guardian" />; }

export function PassengerTripHomeScreen({ role }: { role: 'rider' | 'guardian' }) {
  const { session, hasPermission } = useAuth();
  const tripPermission = role === 'guardian' ? 'GUARDIAN_PORTAL_TRIP_VIEW' : 'RIDER_PORTAL_TRIP_VIEW';
  const canViewTrips = hasPermission(tripPermission);
  const canViewLinkedRiders = role === 'guardian' && hasPermission('GUARDIAN_PORTAL_LINKED_RIDER_VIEW');
  const canViewBilling = hasPermission(role === 'guardian' ? 'GUARDIAN_PORTAL_BILLING_VIEW' : 'RIDER_PORTAL_BILLING_VIEW');
  const router = useRouter();
  const visible = useTripScreenVisible();
  const styles = useThemedStyles(createStyles);
  const { width, fontScale } = useWindowDimensions();
  const stacked = width < (role === 'rider' ? 480 : 380) || fontScale > 1.2;
  const active = useInfiniteQuery({
    queryKey: [`${role}-active-rides`],
    queryFn: ({ pageParam, signal }) => guardianActiveRidesPage(pageParam, signal),
    initialPageParam: 0,
    getNextPageParam: last => last.page + 1 < last.totalPages ? last.page + 1 : undefined,
    enabled: visible && canViewTrips,
    ...foregroundTripRefreshOptions,
    staleTime: 0,
  });
  const trips = useQuery({
    queryKey: [`${role}-next-rides`],
    queryFn: ({ signal }) => nextTripsPage(riderPortalApi.searchRides, passengerNextStatuses, signal),
    enabled: visible && canViewTrips,
    ...foregroundTripRefreshOptions,
  });
  const activeRides = [...new Map((active.data?.pages.flatMap(page => page.items) ?? [])
    .filter(ride => isTrackableTrip(ride.status)).map(ride => [ride.id, ride])).values()];
  const next = trips.data?.items.find(ride => ride.status === 'DROPPED_OFF') ??
    trips.data?.items.find(ride => !isFinishedTrip(ride.status) && !isTrackableTrip(ride.status));
  const refresh = usePullToRefresh(() => Promise.allSettled([active.refetch(), trips.refetch()]));
  return <ScrollView style={styles.screen} contentContainerStyle={styles.content}
    refreshControl={<RefreshControl refreshing={refresh.refreshing} onRefresh={refresh.onRefresh} />}>
    <DashboardHeader name={session?.identity.firstName?.trim() || ''} subtitle={role === 'guardian' ? 'Trips for riders you are authorized for' : 'Your scheduled trips'} />
    {canViewTrips ? <SectionHeader title={role === 'guardian' ? 'Active rides' : 'Your next trip'} /> : null}
    {canViewTrips ? <>
    {active.isError && active.data ? <Text accessibilityRole="alert" style={styles.body}>Live updates unavailable. Pull down to retry.</Text> : null}
    {active.isPending ? <AppCard style={styles.activePlaceholder}><Text accessibilityLiveRegion="polite" style={styles.body}>Loading active rides…</Text></AppCard> : active.isError && !active.data ?
      <AppCard style={styles.card}><Text accessibilityRole="alert" style={styles.body}>{requestErrorMessage(active.error, 'Active rides couldn’t be loaded. Try again.')}</Text><AppButton label="Retry active rides" onPress={() => void active.refetch()} /></AppCard> : activeRides.length ?
      activeRides.map(ride => <AppCard key={ride.id} style={styles.card}>
        <View style={[styles.row, stacked && styles.stacked]}>
          <View style={styles.rider}><Text style={styles.name}>{ride.riderName || 'Rider'}</Text><Text style={styles.status}>{tripStatusLabel(ride.status)}</Text><Text style={styles.status}>{ride.rideNumber}</Text></View>
          <AppButton label={role === 'guardian' ? 'Track' : 'View trip details'} accessibilityLabel={role === 'guardian' ? `Track ${ride.riderName || 'rider'} trip ${ride.rideNumber}` : `View trip details ${ride.rideNumber}`} accessibilityHint={role === 'guardian' ? 'Opens the trip’s live map' : 'Opens the trip’s status, schedule, route, and driver details'} leftIcon={role === 'guardian' ? 'map-marker-radius-outline' : 'text-box-outline'} fullWidth={stacked}
            onPress={() => router.push(`/(${role})/rides/${ride.id}${role === 'guardian' ? '?track=1' : ''}` as never)} />
        </View>
        <TripRoute pickup={ride.pickupAddress} dropoff={ride.dropoffAddress} />
      </AppCard>) : <AppCard><Text style={styles.body}>No active rides right now.</Text></AppCard>}
    {active.hasNextPage && !active.isError ? <AppButton label="Load more active rides" variant="ghost" loading={active.isFetchingNextPage} onPress={() => { if (!active.isFetchingNextPage) void active.fetchNextPage(); }} /> : null}
    <SectionHeader title={next?.status === 'DROPPED_OFF' ? 'Confirm arrival' : 'Next trip'} />
    {trips.isError && trips.data ? <Text accessibilityRole="alert" style={styles.body}>Trips couldn’t refresh. Pull down to retry.</Text> : null}
    <AppCard style={styles.nextCard}>
      {trips.isPending ? <Text style={styles.body}>Loading your trips…</Text> : trips.isError && !trips.data ? <><Text accessibilityRole="alert" style={styles.body}>{requestErrorMessage(trips.error, 'Upcoming trips couldn’t be loaded.')}</Text><AppButton label="Retry trips" variant="ghost" onPress={() => void trips.refetch()} /></> : next ? <>
        <View style={styles.tripHeading}><Text style={styles.name}>{next.riderName || 'Rider'}</Text><AppBadge status={next.status} /></View>
        <TripRoute pickup={next.pickupAddress} dropoff={next.dropoffAddress} />
        <Text style={styles.body}>{formatShortDateTime(next.scheduledPickupAt)}</Text>
        <AppButton label={next.status === 'DROPPED_OFF' ? 'Review delivery' : 'View trip details'} variant="ghost" onPress={() => router.push(`/(${role})/rides/${next.id}` as never)} />
      </> : <Text style={styles.body}>No upcoming trips.</Text>}
    </AppCard>
    </> : null}
    {(canViewTrips || canViewLinkedRiders || canViewBilling) ? <SectionHeader title="Manage" /> : null}
    <ActionGroup items={[
      ...(canViewTrips ? [{ icon: 'car-outline' as const, title: 'All trips', onPress: () => router.push(`/(${role})/rides` as never) }] : []),
      ...(canViewLinkedRiders ? [{ icon: 'account-group-outline' as const, title: 'Linked riders', onPress: () => router.push('/(guardian)/riders') }] : []),
      ...(canViewBilling ? [{ icon: 'receipt-text-outline' as const, title: 'Invoices & payments', onPress: () => router.push(`/(${role})/billing` as never) }] : []),
    ]} />
  </ScrollView>;
}
const createStyles = (colors: BrandColors) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: Spacing.lg, gap: Spacing.md, paddingBottom: Spacing.xxxl },
  card: { minHeight: 112, gap: Spacing.md },
  tripHeading: { gap: Spacing.sm, alignItems: 'flex-start' },
  activePlaceholder: { minHeight: 112, justifyContent: 'center' },
  nextCard: { minHeight: 196, gap: Spacing.md, justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  stacked: { flexDirection: 'column', alignItems: 'stretch' },
  rider: { flex: 1, minWidth: 0, gap: Spacing.xs },
  name: { fontFamily: Typography.fontBodyBold, fontSize: Typography.sizeXl, color: colors.textPrimary },
  body: { fontFamily: Typography.fontBody, fontSize: Typography.sizeMd, color: colors.textPrimary, lineHeight: 23 },
  status: { fontFamily: Typography.fontBody, fontSize: Typography.sizeMd, color: colors.textSecondary, lineHeight: 23 },
});
