import { usePortalQuery as useQuery } from '@hooks/usePortalQuery';
import { tripStatusLabel } from '@utils/tripPresentation';
import { RefreshNotice } from '@components/RefreshNotice';
import { ScreenRefreshControl } from '@components/ScreenRefreshControl';
import { RequestError } from '@components/RequestError';
import { useThemedStyles } from '@theme/ThemeProvider';
import type { BrandColors } from '@theme/branding';
import React from 'react';
import { StyleSheet, FlatList, View, Text, useWindowDimensions } from 'react-native';

import { riderPortalApi } from '@api/riderPortalApi';
import { useAuth } from '@auth/AuthContext';
import { AppBadge, AppCard } from '@components/ui';
import { LoadingState } from '@components/LoadingState';
import { EmptyState } from '@components/EmptyState';
import { Spacing, Typography } from '@theme/tokens';

export default function GuardianRidersPage() {
  const { hasPermission } = useAuth();
  const canViewLinkedRiders = hasPermission('GUARDIAN_PORTAL_LINKED_RIDER_VIEW');
  const styles = useThemedStyles(createStyles);
  const { width } = useWindowDimensions();
  const isCompact = width < 380;
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['guardian-linked-riders'],
    queryFn: ({ signal }) => riderPortalApi.getLinkedRiders(signal),
    enabled: canViewLinkedRiders,
  });

  if (isLoading) return <LoadingState />;
  if (isError && !data) return <RequestError error={error} onRetry={() => void refetch()} />;

  const riders = data ?? [];

  return (
    <View style={styles.container}>
      <FlatList
        ListHeaderComponent={isError ? <RefreshNotice onRetry={() => void refetch()} /> : null}
        data={riders}
        keyExtractor={(r) => String(r.id)}
        renderItem={({ item }) => (
          <AppCard style={styles.card}>
            <View style={styles.row}>
              <Text style={styles.name}>{item.riderDisplayName}</Text>
              <AppBadge status={item.status} />
            </View>
            <Text style={styles.code}>{item.riderCode}</Text>
            {item.relationshipType ? (
              <Text style={styles.meta}>Relationship: {tripStatusLabel(item.relationshipType)}</Text>
            ) : null}
            <View style={styles.tags}>
              {item.primaryGuardian && <Tag label="Primary guardian" />}
              {item.authorizedForPickup && <Tag label="Authorized pickup" />}
              {item.wheelchairRequired && <Tag label="Wheelchair required" />}
              {item.escortRequired && <Tag label="Escort required" />}
            </View>
          </AppCard>
        )}
        ItemSeparatorComponent={() => <View style={styles.sep} />}
        ListEmptyComponent={<EmptyState title="No linked riders" icon="account-group-outline" description="Contact your provider to link a rider." />}
        refreshControl={<ScreenRefreshControl onRefresh={refetch} />}
        contentContainerStyle={[
          riders.length === 0 ? styles.emptyContent : styles.listContent,
          {
            paddingHorizontal: isCompact ? Spacing.md : Spacing.lg,
            paddingBottom: Spacing.xxxl,
          },
        ]}
      />
    </View>
  );
}

function Tag({ label }: { label: string }) {
  const tagStyles = useThemedStyles(createTagStyles);
  return (
    <View style={tagStyles.tag}>
      <Text style={tagStyles.text}>{label}</Text>
    </View>
  );
}

const createStyles = (colors: BrandColors) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  listContent: { paddingTop: Spacing.md },
  card: { gap: Spacing.sm },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm, justifyContent: 'space-between', alignItems: 'center' },
  name: { flexShrink: 1, fontFamily: 'Inter_600SemiBold', fontSize: Typography.sizeLg, color: colors.textPrimary },
  code: { fontFamily: 'Manrope_500Medium', fontSize: Typography.sizeSm, color: colors.primary },
  meta: { fontFamily: 'Inter_400Regular', fontSize: Typography.sizeSm, color: colors.textSecondary },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.xs, marginTop: Spacing.xs },
  sep: { height: Spacing.sm },
  emptyContent: { flexGrow: 1 },
});

const createTagStyles = (colors: BrandColors) => StyleSheet.create({
  tag: { maxWidth: '100%', borderRadius: 8, backgroundColor: colors.surfaceMuted, paddingHorizontal: Spacing.sm, paddingVertical: Spacing.xs },
  text: { fontFamily: 'Inter_600SemiBold', fontSize: Typography.sizeXs, color: colors.textSecondary, lineHeight: 18 },
});
