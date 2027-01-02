import { usePortalQuery as useQuery } from '@hooks/usePortalQuery';
import { nextTripsPage, driverNextStatuses } from '@api/nextTrips';
import { useTripScreenVisible, foregroundTripRefreshOptions } from '@hooks/useTripScreenVisible';
import React from 'react';
import { ScrollView, StyleSheet, Text, RefreshControl } from 'react-native';

import { useRouter } from 'expo-router';
import { driverPortalApi } from '@api/driverPortalApi';
import { useAuth } from '@auth/AuthContext';
import { DashboardHeader } from '@components/DashboardHeader';
import { StatsGrid } from '@components/StatsGrid';
import { usePullToRefresh } from '@hooks/usePullToRefresh';
import { RideCard } from '@components/RideCard';
import { EmptyState } from '@components/EmptyState';
import { ActionGroup } from '@components/ActionGroup';
import { SectionHeader } from '@components/SectionHeader';
import { AppButton, AppCard } from '@components/ui';
import { Spacing, Typography } from '@theme/tokens';
import { useThemedStyles } from '@theme/ThemeProvider';
export default function DriverDashboard() {
  const { session, hasPermission } = useAuth(); const router = useRouter();
  const canViewAssignments = hasPermission('DRIVER_PORTAL_ASSIGNMENT_VIEW');
  const canViewVehicle = hasPermission('DRIVER_PORTAL_VEHICLE_VIEW');
  const canViewCompliance = hasPermission('DRIVER_PORTAL_COMPLIANCE_VIEW');
  const canViewRoutes = canViewAssignments;
  const styles = useThemedStyles(React.useCallback(colors => StyleSheet.create({ screen: { flex: 1, backgroundColor: colors.background }, content: { padding: Spacing.lg, gap: Spacing.lg, paddingBottom: Spacing.xxxl }, copy: { fontFamily: Typography.fontBody, color: colors.textSecondary, lineHeight: 23 } }), []));
  const visible = useTripScreenVisible();
  const dashboard = useQuery({ queryKey: ['driver-dashboard'], queryFn: ({ signal }) => driverPortalApi.getDashboard(signal), enabled: visible && canViewAssignments, ...foregroundTripRefreshOptions });
  const trips = useQuery({ queryKey: ['driver-rides-next-assigned'], queryFn: ({ signal }) => nextTripsPage(driverPortalApi.searchRides, driverNextStatuses, signal), enabled: visible && canViewAssignments, ...foregroundTripRefreshOptions });
  const upcoming = (trips.data?.items ?? []).filter(ride => ['ASSIGNED','DRIVER_EN_ROUTE','ARRIVED','PICKED_UP','DROPPED_OFF'].includes(ride.status));
  const data = dashboard.data;
  const refresh = usePullToRefresh(() => Promise.allSettled([dashboard.refetch(), trips.refetch()]));
  return <ScrollView style={styles.screen} contentContainerStyle={styles.content} refreshControl={<RefreshControl refreshing={refresh.refreshing} onRefresh={refresh.onRefresh} />}>
    <DashboardHeader name={session?.identity.firstName?.trim() || ''} subtitle={`${new Intl.DateTimeFormat('en-US', { weekday: 'long', month: 'short', day: 'numeric' }).format(new Date())} · Trips assigned by dispatch`} />
    {dashboard.isError ? <AppCard><Text accessibilityRole="alert" style={styles.copy}>{data ? "Summary couldn’t be refreshed. Showing the last loaded information." : "Your summary couldn’t be loaded."}</Text><AppButton label="Retry summary" variant="ghost" onPress={() => void dashboard.refetch()} /></AppCard> : null}
    {canViewCompliance && (data?.unresolvedComplianceIssues ?? 0) > 0 ? <AppCard variant="subtle">
      <Text style={styles.copy}>Compliance requires attention · {data!.unresolvedComplianceIssues} {data!.unresolvedComplianceIssues === 1 ? 'item' : 'items'} to review.</Text>
      <AppButton label="Review compliance" variant="ghost" rightIcon="chevron-right" onPress={() => router.push('/(driver)/compliance')} />
    </AppCard> : null}
    {canViewAssignments ? <SectionHeader title="Next pickup" subtitle="Your upcoming assignment from dispatch" /> : null}
    {canViewAssignments ? <>
    {trips.isError && trips.data ? <Text accessibilityRole="alert" style={styles.copy}>Assignments couldn’t refresh. Pull down to retry.</Text> : null}
    {trips.isPending ? <AppCard><Text style={styles.copy}>Loading your assignments…</Text></AppCard> : trips.isError && !trips.data ? <AppCard><Text style={styles.copy}>Assignments couldn’t be loaded.</Text><AppButton label="Retry assignments" variant="outlined" onPress={() => void trips.refetch()} /></AppCard> : upcoming.length ? <RideCard ride={upcoming[0]} onPress={() => router.push(`/(driver)/rides/${upcoming[0].id}`)} /> : <AppCard><EmptyState title="No upcoming assignments" description="Dispatch will assign your trips here." /></AppCard>}
    <StatsGrid items={[
      { label: 'Trips today', value: data?.ridesToday ?? '—' },
      { label: 'Assigned trips', value: data?.assignedRides ?? '—' },
      { label: 'Active routes', value: data?.activeRoutesToday ?? '—' },
      { label: 'Compliance issues', value: data?.unresolvedComplianceIssues ?? '—', warning: (data?.unresolvedComplianceIssues ?? 0)>0 },
    ]} />
    {upcoming.length > 1 ? <>
      <SectionHeader title="Rest of today" />
      {upcoming.slice(1,3).map(ride => <RideCard key={ride.id} ride={ride} onPress={() => router.push(`/(driver)/rides/${ride.id}`)} />)}
    </> : null}
    <AppButton label="View all trips" variant="outlined" fullWidth rightIcon="chevron-right" onPress={() => router.push('/(driver)/rides')} />
    </> : null}
    <SectionHeader title="Manage" />
    <ActionGroup items={[
      ...(canViewVehicle ? [{ icon: 'car-outline' as const, title: 'My vehicles', onPress: () => router.push('/(driver)/vehicle') }] : []),
      ...(canViewRoutes ? [{ icon: 'map-marker-path' as const, title: 'Route manifests', onPress: () => router.push('/(driver)/routes') }] : []),
      ...(canViewCompliance ? [{ icon: 'file-document-outline' as const, title: 'Documents & compliance', onPress: () => router.push('/(driver)/compliance') }] : []),
    ]} />
  </ScrollView>;
}
