import { usePortalQuery as useQuery } from '@hooks/usePortalQuery';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useBrandingColors } from '@theme/BrandingContext';
import { RefreshNotice } from '@components/RefreshNotice';
import { ScreenRefreshControl } from '@components/ScreenRefreshControl';
import { RequestError } from '@components/RequestError';
import { useThemedStyles } from '@theme/ThemeProvider';
import type { BrandColors } from '@theme/branding';
import React from 'react';
import { StyleSheet, FlatList, View, Text, TouchableOpacity } from 'react-native';

import { useRouter } from 'expo-router';
import { driverPortalApi } from '@api/driverPortalApi';
import { AppBadge } from '@components/ui';
import { LoadingState } from '@components/LoadingState';
import { EmptyState } from '@components/EmptyState';
import { Spacing, Typography } from '@theme/tokens';
import { formatDate } from '@utils/formatDate';
import { useAuth } from '@auth/AuthContext';

export default function DriverRoutesPage() {
  const { hasPermission } = useAuth();
  const canViewAssignments = hasPermission('DRIVER_PORTAL_ASSIGNMENT_VIEW');
  const styles = useThemedStyles(createStyles);
  const colors = useBrandingColors();
  const router = useRouter();
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['driver-routes'],
    queryFn: ({ signal }) => driverPortalApi.searchRoutes({ size: 50, sortBy: 'routeDate', sortDirection: 'ASC' }, signal),
    enabled: canViewAssignments,
  });

  const routes = data?.items ?? [];

  if (isLoading) return <LoadingState />;
  if (isError && !data) return <RequestError error={error} onRetry={() => void refetch()} />;

  return (
    <View style={styles.container}>
      <FlatList
        ListHeaderComponent={isError ? <RefreshNotice onRetry={() => void refetch()} /> : null}
        data={routes}
        keyExtractor={(r) => String(r.id)}
        renderItem={({ item }) => (
          <TouchableOpacity
            accessibilityRole="button" accessibilityLabel={`View route ${item.routeCode}`} accessibilityHint="Opens the route’s stops and manifest"
            style={styles.card}
            onPress={() => router.push(`/(driver)/routes/${item.id}`)}
            activeOpacity={0.85}
          >
            <View style={styles.row}>
              <Text style={styles.code}>{item.routeCode}</Text>
              <AppBadge status={item.status} />
            </View>
            <Text style={styles.name}>{item.routeName}</Text>
            <Text style={styles.meta}>
              {formatDate(item.routeDate)}{Number.isInteger(item.linkedRideCount) ? ` · ${item.linkedRideCount} ${item.linkedRideCount === 1 ? 'trip' : 'trips'}` : ''}
            </Text>
            <View style={{ alignItems: 'flex-end' }}><MaterialCommunityIcons accessible={false} name="chevron-right" size={22} color={colors.primary} /></View>
          </TouchableOpacity>
        )}
        ItemSeparatorComponent={() => <View style={styles.sep} />}
        ListEmptyComponent={
          <EmptyState icon="map-outline" title="No assigned routes" />
        }
        refreshControl={<ScreenRefreshControl onRefresh={refetch} />}
        contentContainerStyle={[{ padding: Spacing.lg, gap: Spacing.sm }, routes.length === 0 && styles.emptyContent]}
      />
    </View>
  );
}

const createStyles = (colors: BrandColors) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  card: { padding: Spacing.lg, gap: Spacing.sm, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 12 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm, justifyContent: 'space-between', alignItems: 'center' },
  code: { flexShrink: 1, fontFamily: 'Manrope_700Bold', fontSize: Typography.sizeMd, color: colors.primary },
  name: { fontFamily: 'Inter_600SemiBold', fontSize: Typography.sizeLg, color: colors.textPrimary },
  meta: { fontFamily: 'Inter_400Regular', fontSize: Typography.sizeSm, color: colors.textSecondary, lineHeight: 21 },
  sep: { height: Spacing.xs },
  emptyContent: { flexGrow: 1 },
});
