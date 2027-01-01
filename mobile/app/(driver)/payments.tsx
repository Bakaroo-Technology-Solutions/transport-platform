import { usePortalQuery as useQuery } from '@hooks/usePortalQuery';
import { formatMoney } from '@utils/formatMoney';
import { DetailRow } from '@components/DetailRow';
import { tripStatusLabel } from '@utils/tripPresentation';
import { RefreshNotice } from '@components/RefreshNotice';
import { ScreenRefreshControl } from '@components/ScreenRefreshControl';
import { formatDate } from '../../src/utils/formatDate';
import React from 'react';
import { ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import { driverPortalApi } from '@api/driverPortalApi';
import { AppCard } from '@components/ui';
import { EmptyState } from '@components/EmptyState';
import { LoadingState } from '@components/LoadingState';
import { RequestError } from '@components/RequestError';
import { Spacing, Typography } from '@theme/tokens';
import { useThemedStyles } from '@theme/ThemeProvider';
import { useAuth } from '@auth/AuthContext';

function statusLabel(status: string) {
  if (status === 'PENDING_CALCULATION') return 'Awaiting calculation';
  if (status === 'PENDING_REVIEW') return 'Awaiting approval';
  return tripStatusLabel(status);
}

export default function DriverPaymentsPage() {
  const { hasPermission } = useAuth();
  const canViewEarnings = hasPermission('DRIVER_EARNINGS_VIEW_OWN');
  const canViewPayouts = hasPermission('DRIVER_PAYOUT_VIEW_OWN');
  const { width, fontScale } = useWindowDimensions();
  const stacked = width < 430 || fontScale > 1.2;
  const styles = useThemedStyles(React.useCallback(colors => StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.background },
    content: { padding: Spacing.lg, gap: Spacing.lg, paddingBottom: Spacing.xxxl },
    summary: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.md },
    summaryCard: { flexGrow: 1, flexBasis: '45%', gap: Spacing.xs },
    label: { fontFamily: Typography.fontBody, color: colors.textSecondary, fontSize: Typography.sizeSm },
    amount: { fontFamily: Typography.fontHeading, color: colors.textPrimary, fontSize: 24 },
    item: { gap: Spacing.sm, paddingVertical: Spacing.md },
    itemRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: Spacing.md },
    itemTitle: { flex: 1, fontFamily: Typography.fontBody, color: colors.textPrimary, fontSize: Typography.sizeMd },
    itemAmount: { fontFamily: Typography.fontHeading, color: colors.textPrimary, fontSize: Typography.sizeMd },
    itemDetail: { fontFamily: Typography.fontBody, color: colors.textSecondary, fontSize: Typography.sizeSm, lineHeight: 20 },
    divider: { height: 1, backgroundColor: colors.border },
  }), []));
  const payouts = useQuery({ queryKey: ['driver-payouts'], queryFn: ({ signal }) => driverPortalApi.getPayouts(signal), enabled: canViewPayouts });
  const payments = useQuery({ queryKey: ['driver-payments'], queryFn: ({ signal }) => driverPortalApi.getPayments(signal), enabled: canViewEarnings });

  if ((canViewEarnings && payments.isLoading) || (canViewPayouts && payouts.isLoading)) return <LoadingState />;
  if (!canViewEarnings && !canViewPayouts) return <EmptyState title="Earnings unavailable" description="Your account does not have access to earnings or payout details." />;

  const currency = payments.data?.currency;
  const amount = (value: number) => currency ? formatMoney(value, currency) : value.toLocaleString();
  return <ScrollView
    style={styles.screen}
    contentContainerStyle={styles.content}
    refreshControl={<ScreenRefreshControl onRefresh={() => Promise.allSettled([payments.refetch(), payouts.refetch()])} />}
  >
    {canViewEarnings && payments.isError && payments.data ? <RefreshNotice onRetry={() => void payments.refetch()} /> : null}
    {canViewEarnings && !payments.data && payments.isError ? <RequestError error={payments.error} onRetry={() => void payments.refetch()} /> : null}
    {canViewEarnings && payments.data ? <>
    <View style={styles.summary}>
      <AppCard style={{ ...styles.summaryCard, ...(stacked ? { flexBasis: '100%' } : {}) }}>
        <Text style={styles.label}>Approved earnings</Text>
        <Text style={styles.amount}>{amount(payments.data.earnedTotal)}</Text>
      </AppCard>
      <AppCard style={{ ...styles.summaryCard, ...(stacked ? { flexBasis: '100%' } : {}) }}>
        <Text style={styles.label}>Awaiting approval</Text>
        <Text style={styles.amount}>{amount(payments.data.pendingReviewTotal)}</Text>
      </AppCard>
      <AppCard style={{ ...styles.summaryCard, ...(stacked ? { flexBasis: '100%' } : {}) }}>
        <Text style={styles.label}>Awaiting calculation</Text>
        <Text style={styles.amount}>{payments.data.pendingTotal}</Text>
      </AppCard>
    </View>
    </> : null}
    {canViewPayouts && payouts.isError ? payouts.data
      ? <RefreshNotice onRetry={() => void payouts.refetch()} />
      : <RequestError error={payouts.error} onRetry={() => void payouts.refetch()} />
      : null}
    {canViewPayouts && payouts.data && <AppCard style={{ gap: Spacing.sm }}>
      <Text accessibilityRole="header" style={styles.itemTitle}>Payouts</Text>
      <DetailRow label="Paid" value={amount(payouts.data.paidAmount)} />
      <DetailRow label="Outstanding" value={amount(payouts.data.outstanding)} />
      {payouts.data.payouts.map(p => <View key={p.id} style={styles.item}>
        <Text style={styles.itemTitle}>{amount(p.amount)} · {p.reversed ? 'Reversed' : 'Paid'}</Text>
        <Text style={styles.itemDetail}>{formatDate(p.paidOn)}{p.reference ? ` · ${p.reference}` : ''}</Text>
      </View>)}
      {!payouts.data.payouts.length && <Text style={styles.itemDetail}>No payouts recorded.</Text>}
    </AppCard>}
    {canViewEarnings && payments.data ? <AppCard style={{ gap: Spacing.sm }}>
      <Text accessibilityRole="header" style={styles.itemTitle}>Trip earnings</Text>
      {payments.data.entries.length === 0 ? <EmptyState title="No payment records yet" description="Completed-trip earnings will appear here." /> : payments.data.entries.map((entry, index) => (
        <React.Fragment key={entry.id}>
          {index > 0 ? <View style={styles.divider} /> : null}
          <View style={styles.item}>
            <View style={styles.itemRow}>
              <Text style={styles.itemTitle}>
                {entry.rideNumber ?? (entry.rideId ? `Trip #${entry.rideId}` : 'Earnings adjustment')}
              </Text>
              <Text style={styles.itemAmount}>
                {entry.amount == null ? 'Pending'                 : amount(entry.amount)}
              </Text>
            </View>
            <Text style={styles.itemDetail}>{statusLabel(entry.status)}</Text>
            {entry.reason ? <Text style={styles.itemDetail}>{entry.reason}</Text> : null}
            <Text style={styles.itemDetail}>{formatDate(entry.createdAt)}</Text>
          </View>
        </React.Fragment>
      ))}
    </AppCard>
    : null}
  </ScrollView>;
}
