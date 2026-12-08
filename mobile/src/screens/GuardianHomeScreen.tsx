import { nextTripsPage, passengerNextStatuses } from '@api/nextTrips';
import React from 'react';
import { usePullToRefresh } from '@hooks/usePullToRefresh';
import { RefreshControl, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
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
  const { session } = useAuth();
  const router = useRouter();
  const visible = useTripScreenVisible();
  const styles = useThemedStyles(createStyles);
  const { width, fontScale } = useWindowDimensions();
  const stacked = width < 360 || fontScale > 1.3;
  const active = useInfiniteQuery({
    queryKey: [`${role}-active-rides`],
    queryFn: ({ pageParam }) => guardianActiveRidesPage(pageParam),
    initialPageParam: 0,
    getNextPageParam: last => last.page + 1 < last.totalPages ? last.page + 1 : undefined,
    enabled: visible,
    ...foregroundTripRefreshOptions,
    staleTime: 0,
  });
  const trips = useQuery({
    queryKey: [`${role}-next-rides`],
    queryFn: () => nextTripsPage(riderPortalApi.searchRides, passengerNextStatuses),
    enabled: visible,
    ...foregroundTripRefreshOptions,
  });
  const activeRides = [...new Map((active.data?.pages.flatMap(page => page.items) ?? [])
    .filter(ride => isTrackableTrip(ride.status)).map(ride => [ride.id, ride])).values()];
  const next = trips.data?.items.find(ride => ride.status === 'DROPPED_OFF') ??
    trips.data?.items.find(ride => !isFinishedTrip(ride.status) && !isTrackableTrip(ride.status));
  const refresh = usePullToRefresh(() => Promise.allSettled([active.refetch(), trips.refetch()]));
  return <ScrollView style={styles.screen} contentContainerStyle={styles.content}
    refreshControl={<RefreshControl refreshing={refresh.refreshing} onRefresh={refresh.onRefresh} />}>
    <DashboardHeader name={session?.identity.firstName?.trim() || ''} subtitle={role === 'guardian' ? 'Your riders’ trips at a glance' : 'Your trips at a glance'} />
    <SectionHeader title="Active rides" />
    {active.isError && active.data ? <Text accessibilityRole="alert" style={styles.body}>Live updates are unavailable. Showing the last loaded rides. Pull down to retry.</Text> : null}
    {active.isPending ? <AppCard style={styles.activePlaceholder}><Text accessibilityLiveRegion="polite" style={styles.body}>Loading active rides…</Text></AppCard> : active.isError && !active.data ?
      <AppCard style={styles.card}><Text accessibilityRole="alert" style={styles.body}>{requestErrorMessage(active.error, 'Active rides couldn’t be loaded. Try again.')}</Text><AppButton label="Retry active rides" onPress={() => void active.refetch()} /></AppCard> : activeRides.length ?
      activeRides.map(ride => <AppCard key={ride.id} style={styles.card}>
        <View style={[styles.row, stacked && styles.stacked]}>
          <View style={styles.rider}><Text style={styles.name}>{ride.riderName || 'Rider'}</Text><Text style={styles.status}>{tripStatusLabel(ride.status)}</Text></View>
          <AppButton label={role === 'guardian' ? 'Track' : 'View trip details'} accessibilityLabel={role === 'guardian' ? `Track ${ride.riderName || 'rider'} trip ${ride.rideNumber}` : `View trip details ${ride.rideNumber}`} accessibilityHint={role === 'guardian' ? 'Opens the trip’s live map' : 'Opens the trip’s status, schedule, route, and driver details'} leftIcon={role === 'guardian' ? 'map-marker-radius-outline' : 'text-box-outline'} fullWidth={stacked}
            onPress={() => router.push(`/(${role})/rides/${ride.id}${role === 'guardian' ? '?track=1' : ''}` as never)} />
        </View>
      </AppCard>) : <AppCard><Text style={styles.body}>No active rides right now.</Text></AppCard>}
    {active.hasNextPage && !active.isError ? <AppButton label="Load more active rides" variant="ghost" loading={active.isFetchingNextPage} onPress={() => { if (!active.isFetchingNextPage) void active.fetchNextPage(); }} /> : null}
    <SectionHeader title={next?.status === 'DROPPED_OFF' ? 'Confirm arrival' : 'Next trip'} />
    {trips.isError && trips.data ? <Text accessibilityRole="alert" style={styles.body}>Trips couldn’t be refreshed. Showing the last loaded information.</Text> : null}
    <AppCard style={styles.nextCard}>
      {trips.isPending ? <Text style={styles.body}>Loading your trips…</Text> : trips.isError && !trips.data ? <><Text accessibilityRole="alert" style={styles.body}>{requestErrorMessage(trips.error, 'Upcoming trips couldn’t be loaded.')}</Text><AppButton label="Retry trips" variant="ghost" onPress={() => void trips.refetch()} /></> : next ? <>
        <Text style={styles.name}>{next.riderName}</Text><AppBadge status={next.status} />
        <Text style={styles.body}>{formatShortDateTime(next.scheduledPickupAt)}</Text>
        <AppButton label={next.status === 'DROPPED_OFF' ? 'Review delivery' : 'View trip details'} variant="ghost" onPress={() => router.push(`/(${role})/rides/${next.id}` as never)} />
      </> : <Text style={styles.body}>No upcoming trips.</Text>}
    </AppCard>
    <SectionHeader title="Manage" />
    <ActionGroup items={[
      { icon: 'car-outline', title: 'All trips', onPress: () => router.push(`/(${role})/rides` as never) },
      ...(role === 'guardian' ? [{ icon: 'account-group-outline' as const, title: 'Linked riders', onPress: () => router.push('/(guardian)/riders') }] : []),
      { icon: 'receipt-text-outline', title: 'Invoices & payments', onPress: () => router.push(`/(${role})/billing` as never) },
    ]} />
  </ScrollView>;
}
const createStyles = (colors: BrandColors) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: Spacing.lg, gap: Spacing.md, paddingBottom: Spacing.xxxl },
  card: { gap: Spacing.md },
  activePlaceholder: { minHeight: 112, justifyContent: 'center' },
  nextCard: { minHeight: 196, gap: Spacing.md, justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  stacked: { flexDirection: 'column', alignItems: 'stretch' },
  rider: { flex: 1, minWidth: 0, gap: Spacing.xs },
  name: { fontFamily: Typography.fontBodyBold, fontSize: Typography.sizeXl, color: colors.textPrimary },
  body: { fontFamily: Typography.fontBody, fontSize: Typography.sizeMd, color: colors.textPrimary, lineHeight: 23 },
  status: { fontFamily: Typography.fontBody, fontSize: Typography.sizeMd, color: colors.textSecondary, lineHeight: 23 },
});
