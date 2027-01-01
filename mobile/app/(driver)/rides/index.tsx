import { usePortalInfiniteQuery as useInfiniteQuery } from '@hooks/usePortalQuery';
import { RefreshNotice } from '@components/RefreshNotice';
import { ScreenRefreshControl } from '@components/ScreenRefreshControl';
import { RequestError } from '@components/RequestError';
import { useThemedStyles } from '@theme/ThemeProvider';
import type { BrandColors } from '@theme/branding';
import React from 'react';
import { StyleSheet, FlatList, View, useWindowDimensions } from 'react-native';

import { useRouter } from 'expo-router';
import { driverPortalApi } from '@api/driverPortalApi';
import { LoadingState } from '@components/LoadingState';
import { EmptyState } from '@components/EmptyState';
import { RideCard } from '@components/RideCard';
import { ScreenTabs } from '@components/ScreenTabs';
import { AppButton } from '@components/ui';
import { Spacing } from '@theme/tokens';
import { useAuth } from '@auth/AuthContext';

const PAGE_SIZE = 20;
type DispatchSegment = 'assigned' | 'completed' | 'cancelled';

const STATUS_SEGMENTS: Record<DispatchSegment, string[]> = {
  assigned: ['ASSIGNED', 'DRIVER_EN_ROUTE', 'ARRIVED', 'PICKED_UP', 'DROPPED_OFF'],
  completed: ['COMPLETED'],
  cancelled: ['CANCELLED', 'MISSED', 'FAILED', 'RIDER_NO_SHOW'],
};

export default function DriverRidesPage() {
  const { hasPermission } = useAuth();
  const canViewAssignments = hasPermission('DRIVER_PORTAL_ASSIGNMENT_VIEW');
  const styles = useThemedStyles(createStyles);
  const router = useRouter();
  const { width } = useWindowDimensions();
  const isCompact = width < 380;
  const [segment, setSegment] = React.useState<DispatchSegment>('assigned');

  const { data, isPending: isLoading, isError, hasNextPage, isFetchingNextPage, fetchNextPage, refetch } =
    useInfiniteQuery({
      queryKey: ['driver-rides'],
      queryFn: ({ pageParam = 0 , signal}) =>
        driverPortalApi.searchRides({ page: pageParam, size: PAGE_SIZE, sortBy: 'scheduledPickupAt', sortDirection: 'ASC' }, signal),
      getNextPageParam: (last, pages) =>
        last.page + 1 < last.totalPages ? pages.length : undefined,
      initialPageParam: 0,
      enabled: canViewAssignments,
    });

  const rides = data?.pages.flatMap((p) => p.items) ?? [];
  const filteredRides = rides.filter((ride) => STATUS_SEGMENTS[segment].includes(ride.status));


  return (
    <View style={styles.container}>
      <View style={styles.headerShell}>
        <ScreenTabs options={[{ value: 'assigned', label: 'Assigned' }, { value: 'completed', label: 'Completed' }, { value: 'cancelled', label: 'Cancelled' }]} value={segment} onChange={setSegment} />
      </View>
      <FlatList
        ListHeaderComponent={isError && data ? <RefreshNotice onRetry={() => void refetch()} /> : null}
        data={filteredRides}
        keyExtractor={(r) => String(r.id)}
        renderItem={({ item }) => <RideCard ride={item} showStatus={item.status !== 'COMPLETED'} onPress={() => router.push(`/(driver)/rides/${item.id}`)} />}
        ItemSeparatorComponent={() => <View style={styles.sep} />}
        ListEmptyComponent={isLoading ? <LoadingState message="Loading trips…" /> : isError ? <RequestError onRetry={() => void refetch()} /> :
          <EmptyState icon="car-outline" title="No matching trips" description="Load more trips or pull down to refresh." />
        }
        onEndReached={() => { if (hasNextPage && !isFetchingNextPage && !isError) void fetchNextPage(); }}
        onEndReachedThreshold={0.3}
        ListFooterComponent={hasNextPage ? <AppButton label="Load more trips" variant="outlined" loading={isFetchingNextPage} onPress={() => void fetchNextPage()} /> : null}
        refreshControl={<ScreenRefreshControl onRefresh={refetch} />}
        contentContainerStyle={[
          filteredRides.length === 0 ? styles.emptyContent : styles.listContent,
          {
            paddingHorizontal: isCompact ? Spacing.md : Spacing.lg,
            paddingBottom: Spacing.xxxl,
          },
        ]}
      />
    </View>
  );
}

const createStyles = (colors: BrandColors) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  headerShell: { paddingHorizontal: Spacing.lg, paddingTop: Spacing.lg, paddingBottom: Spacing.sm },
  sep: { height: Spacing.md },
  listContent: { paddingTop: Spacing.sm },
  emptyContent: { flexGrow: 1, paddingTop: Spacing.sm },
});
