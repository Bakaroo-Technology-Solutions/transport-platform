import { RefreshNotice } from '@components/RefreshNotice';
import { AppCard } from '@components/ui';
import { SectionHeader } from '@components/SectionHeader';
import { ScreenRefreshControl } from '@components/ScreenRefreshControl';
import { EmptyState } from '@components/EmptyState';
import { useThemedStyles } from '@theme/ThemeProvider';
import type { BrandColors } from '@theme/branding';
import { RequestError } from '@components/RequestError';
import React from 'react';
import { StyleSheet, ScrollView, View, Text } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { driverPortalApi } from '@api/driverPortalApi';
import { AppBadge } from '@components/ui';
import { RouteStopCard } from '@components/RouteStopCard';
import { LoadingState } from '@components/LoadingState';
import { Spacing, Typography } from '@theme/tokens';
import { formatDate } from '@utils/formatDate';

export default function DriverRouteDetailPage() {
  const styles = useThemedStyles(createStyles);
  const { routeId } = useLocalSearchParams<{ routeId: string }>();
  const router = useRouter();
  const validRouteId = typeof routeId === 'string' && /^[1-9]\d*$/.test(routeId) && Number.isSafeInteger(Number(routeId));

  const { data: route, isPending: isLoading, isError, error, refetch } = useQuery({
    queryKey: ['driver-route', routeId],
    queryFn: () => driverPortalApi.getRoute(Number(routeId)),
    enabled: validRouteId,
  });

  if (!validRouteId) return <RequestError message="This route link is invalid. Open a route from your list." retryLabel="Back to routes" onRetry={() => router.replace("/(driver)/routes")} />;
  if (isLoading) return <LoadingState />;
  if (!route) return <RequestError error={error} onRetry={() => void refetch()} />;

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={<ScreenRefreshControl onRefresh={refetch} />}
    >

      {isError ? <RefreshNotice onRetry={() => void refetch()} /> : null}
      <AppCard style={{ gap: Spacing.sm }}>
      <View style={styles.headerRow}>
        <Text style={styles.code}>{route.routeCode}</Text>
        <AppBadge status={route.status} />
      </View>
      <Text style={styles.name}>{route.routeName}</Text>
      <Text style={styles.meta}>{formatDate(route.routeDate)} · {route.linkedRideCount} {route.linkedRideCount === 1 ? 'trip' : 'trips'}</Text>
      </AppCard>

      {route.manifestNotes ? (
        <View style={styles.notes}>
          <Text accessibilityRole="header" style={styles.notesLabel}>Manifest notes</Text>
          <Text style={styles.notesText}>{route.manifestNotes}</Text>
        </View>
      ) : null}

      <SectionHeader title="Stops" />
      {route.stops.length === 0 && <EmptyState title="No stops listed" description="Contact dispatch if your manifest is incomplete." />}
      {route.stops.map((stop, i) => (
        <RouteStopCard key={stop.id} stop={stop} isLast={i === route.stops.length - 1} />
      ))}
    </ScrollView>
  );
}

const createStyles = (colors: BrandColors) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  content: { padding: Spacing.lg, paddingBottom: Spacing.xxxl, gap: Spacing.lg },
  headerRow: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm, justifyContent: 'space-between', alignItems: 'center' },
  code: { fontFamily: 'Manrope_700Bold', fontSize: Typography.sizeXxl, color: colors.textPrimary },
  name: { fontFamily: 'Inter_600SemiBold', fontSize: Typography.sizeLg, color: colors.textPrimary },
  meta: { fontFamily: 'Inter_400Regular', fontSize: Typography.sizeSm, color: colors.textSecondary },
  notes: { borderWidth: 1, borderRadius: 12, backgroundColor: colors.surface, borderColor: colors.border, padding: Spacing.lg, gap: Spacing.sm },
  notesLabel: { fontFamily: 'Inter_700Bold', fontSize: Typography.sizeLg, color: colors.textPrimary, lineHeight: 20 },
  notesText: { fontFamily: 'Inter_400Regular', fontSize: Typography.sizeMd, color: colors.textPrimary },
});
