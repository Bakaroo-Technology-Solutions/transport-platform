import { usePortalInfiniteQuery as useInfiniteQuery } from '@hooks/usePortalQuery';
import { ScreenRefreshControl } from '@components/ScreenRefreshControl';
import { useRouter } from 'expo-router';
import { useAuth } from '@auth/AuthContext';
import { mobileRoleGroup } from '@auth/access';
import { Alert, FlatList, StyleSheet, Text, View } from 'react-native';
import { useThemedStyles } from '@theme/ThemeProvider';
import type { BrandColors } from '@theme/branding';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { notificationsApi } from '@api/notificationsApi';
import { AppBadge, AppButton, AppCard } from '@components/ui';
import { EmptyState } from '@components/EmptyState';
import { LoadingState } from '@components/LoadingState';
import { RequestError } from '@components/RequestError';
import { Spacing, Typography } from '@theme/tokens';
import { formatShortDateTime } from '@utils/formatDate';
export default function NotificationsScreen() {
  const styles = useThemedStyles(createStyles);
  const client = useQueryClient();
  const router = useRouter();
  const { session, hasPermission } = useAuth();
  const group = mobileRoleGroup(session);
  const canView = hasPermission('NOTIFICATION_VIEW');
  const query = useInfiniteQuery({ queryKey: ['notifications'], initialPageParam: 0,
    queryFn: ({ pageParam , signal}) => notificationsApi.search({ page: pageParam, size: 20 }, signal),
    enabled: canView,
    getNextPageParam: last => last.page+1 < last.totalPages ? last.page+1 : undefined });
  const mark = useMutation({ mutationFn: (id: number | null) => {
    if (!hasPermission('NOTIFICATION_VIEW')) throw new Error('You no longer have permission to update alerts.');
    return id == null ? notificationsApi.markAllRead() : notificationsApi.markRead(id);
  },
    onSuccess: () => client.invalidateQueries(),
    onError: () => Alert.alert('Couldn’t update alerts', 'Check your connection and try again.') });
  if (query.isLoading) return <LoadingState />;
  if (query.isError && !query.data) return <RequestError error={query.error} onRetry={() => void query.refetch()} />;
  const items = query.data?.pages.flatMap(page => page.items) ?? [];
  return <View style={styles.screen}>
    {canView && items.some(item => item.readStatus === 'UNREAD') && <View style={styles.header}>
      <AppButton label="Mark all read" variant="ghost" loading={mark.isPending} onPress={() => mark.mutate(null)} />
    </View>}
    <FlatList data={items} keyExtractor={item => String(item.id)} refreshControl={<ScreenRefreshControl onRefresh={() => query.refetch()} />}
      contentContainerStyle={styles.list} ItemSeparatorComponent={() => <View style={{ height: Spacing.md }} />}
      renderItem={({ item }) => <AppCard style={item.readStatus === 'UNREAD' ? styles.unread : styles.item}>
        <View style={styles.metaRow}><Text style={styles.type}>{item.notificationType === 'RIDE_UPDATED' ? 'Trip update' : item.notificationType.toLowerCase().replace(/_/g, ' ').replace(/^./, letter => letter.toUpperCase())}</Text>{item.readStatus === 'UNREAD' ? <AppBadge status="UNREAD" label="New" /> : null}<Text style={styles.date}>{formatShortDateTime(item.sentAt ?? item.createdAt)}</Text></View>
        {!!item.title && <Text style={styles.subject}>{item.title}</Text>}
        <Text style={styles.body}>{item.message}</Text>
        {group && hasPermission(group === '(driver)' ? 'DRIVER_PORTAL_ASSIGNMENT_VIEW' : group === '(guardian)' ? 'GUARDIAN_PORTAL_TRIP_VIEW' : 'RIDER_PORTAL_TRIP_VIEW')
          && item.relatedEntityType === 'RIDE' && Number.isSafeInteger(Number(item.relatedEntityId)) && Number(item.relatedEntityId) > 0
          ? <AppButton label="View trip" variant="outlined" onPress={() => router.push(`/${group}/rides/${Number(item.relatedEntityId)}` as never)} /> : null}
        {item.readStatus === 'UNREAD' && <AppButton label="Mark as read" accessibilityLabel={`Mark ${item.title || 'alert'} as read`} variant="ghost" size="sm" disabled={mark.isPending} onPress={() => mark.mutate(item.id)} />}
      </AppCard>}
      ListEmptyComponent={<EmptyState icon="bell-outline" title="No alerts" description="Trip alerts and provider updates appear here." />}
      onEndReached={() => { if (query.hasNextPage && !query.isFetchingNextPage) void query.fetchNextPage(); }}
      onEndReachedThreshold={0.3}
      ListFooterComponent={query.hasNextPage ? <AppButton label="Load more alerts" variant="outlined" loading={query.isFetchingNextPage} onPress={() => void query.fetchNextPage()} /> : null}
    />
  </View>;
}
const createStyles = (colors: BrandColors) => StyleSheet.create({ screen: { flex: 1, backgroundColor: colors.background }, header: { padding: Spacing.xl, gap: Spacing.md }, list: { flexGrow: 1, paddingTop: Spacing.md, paddingHorizontal: Spacing.xl, paddingBottom: Spacing.xxl }, item: { gap: Spacing.md }, unread: { gap: Spacing.md, borderLeftWidth: 3, borderLeftColor: colors.primary, backgroundColor: colors.surface }, metaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm, alignItems: 'center', justifyContent: 'space-between' }, type: { flexShrink: 1, fontFamily: Typography.fontBodyMedium, fontSize: Typography.sizeSm, color: colors.textSecondary }, date: { fontFamily: Typography.fontBody, fontSize: Typography.sizeXs, color: colors.textSecondary }, subject: { fontFamily: Typography.fontBodyBold, fontSize: Typography.sizeMd, color: colors.textPrimary }, body: { fontFamily: Typography.fontBody, fontSize: Typography.sizeMd, color: colors.textPrimary, lineHeight: 23 } });
