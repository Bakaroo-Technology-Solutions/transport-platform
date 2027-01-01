import { usePortalQuery as useQuery } from '@hooks/usePortalQuery';
import { formatMoney as money } from '@utils/formatMoney';
import { DetailRow } from '@components/DetailRow';
import { screenPresentation } from '@theme/screenPresentation';
import { RefreshNotice } from '@components/RefreshNotice';
import { ScreenRefreshControl } from '@components/ScreenRefreshControl';
import { DetailSheet } from '@components/DetailSheet';
import { useThemedStyles } from '@theme/ThemeProvider';
import type { BrandColors } from '@theme/branding';
import { Pagination } from '@components/Pagination';
import { RequestError } from '@components/RequestError';
import { SupportContact } from '@components/SupportContact';
import React from 'react';
import { Alert, StyleSheet, Share, ScrollView, View, Text, useWindowDimensions } from 'react-native';

import { riderPortalApi } from '@api/riderPortalApi';
import { useAuth } from '@auth/AuthContext';
import { AppBadge, AppCard, AppButton } from '@components/ui';
import { LoadingState } from '@components/LoadingState';
import { EmptyState } from '@components/EmptyState';
import { SectionHeader } from '@components/SectionHeader';
import { Spacing, Typography } from '@theme/tokens';
import { formatDate } from '@utils/formatDate';

export default function RiderBillingPage() {
  const styles = useThemedStyles(createStyles);
  const { hasPermission } = useAuth();
  const canViewBilling = hasPermission('RIDER_PORTAL_BILLING_VIEW');
  const [selectedInvoice, setSelectedInvoice] = React.useState<number | null>(null);
  const [selectedPayment, setSelectedPayment] = React.useState<number | null>(null);
  const detail = useQuery({ queryKey: ['invoice-detail', selectedInvoice], queryFn: ({ signal }) => riderPortalApi.invoiceDetail(selectedInvoice!, signal), enabled: canViewBilling && selectedInvoice != null });
  const receipt = useQuery({ queryKey: ['payment-receipt', selectedPayment], queryFn: ({ signal }) => riderPortalApi.paymentReceipt(selectedPayment!, signal), enabled: canViewBilling && selectedPayment != null });
  const [invoicePage, setInvoicePage] = React.useState(0);
  const [paymentPage, setPaymentPage] = React.useState(0);
  const { width } = useWindowDimensions();
  const isCompact = width < 380;
  const { data: inv, isLoading: invLoading, isError: invError, refetch: refetchInv } =
    useQuery({
      queryKey: ['rider-invoices', invoicePage],
      queryFn: ({ signal }) => riderPortalApi.searchInvoices({ size: 20, page: invoicePage }, signal),
      enabled: canViewBilling,
    });

  const { data: pay, isLoading: payLoading, isError: payError, refetch: refetchPay } = useQuery({
    queryKey: ['rider-payments', paymentPage],
    queryFn: ({ signal }) => riderPortalApi.searchPayments({ size: 20, page: paymentPage }, signal),
    enabled: canViewBilling,
  });



  const invoices = inv?.items ?? [];
  const payments = pay?.items ?? [];

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={[
        styles.content,
        {
          paddingHorizontal: isCompact ? Spacing.md : Spacing.lg,
        },
      ]}
      refreshControl={
        <ScreenRefreshControl
          onRefresh={() => Promise.allSettled([refetchInv(), refetchPay()])}
        />
      }
    >
      <DetailSheet visible={selectedInvoice != null || selectedPayment != null} title={selectedInvoice != null ? 'Invoice details' : 'Payment record'} onClose={() => { setSelectedInvoice(null); setSelectedPayment(null); }}>
          {(selectedInvoice != null ? detail.isLoading : receipt.isLoading) ? <LoadingState /> : null}
          {(selectedInvoice != null ? detail.isError : receipt.isError) ? <AppButton label="Retry billing details" onPress={() => { if (selectedInvoice != null) void detail.refetch(); else void receipt.refetch(); }} /> : null}
          {selectedInvoice != null && detail.data ? <>
            <AppCard style={styles.detailCard}><Text style={styles.detailTitle}>{detail.data.invoiceNumber}</Text><AppBadge status={detail.data.status} /><Text style={styles.detailText}>Due {detail.data.dueDate ? formatDate(detail.data.dueDate) : 'Not specified'}</Text></AppCard>
            <SectionHeader title="Invoice items" />
            {detail.data.lines.map((line, index) => <AppCard key={index} style={styles.detailCard}><Text style={styles.detailText}>{line.description}</Text><Text style={styles.meta}>{line.quantity} × {money(line.unitPrice, detail.data!.currency)}</Text><Text style={styles.amount}>{money(line.amount, detail.data!.currency)}</Text></AppCard>)}
            <AppCard style={styles.detailCard}><DetailRow label="Total" value={money(detail.data.totalAmount, detail.data.currency)} /><DetailRow label="Paid" value={money(detail.data.amountPaid, detail.data.currency)} /><DetailRow label="Balance due" value={money(detail.data.balanceDue, detail.data.currency)} /></AppCard>
          </> : null}
          {selectedPayment != null && receipt.data ? <>
            <AppCard style={styles.detailCard}><Text style={styles.detailTitle}>{receipt.data.paymentNumber}</Text><AppBadge status={receipt.data.status} /><Text style={styles.amount}>{money(receipt.data.amount, receipt.data.currency)}</Text><DetailRow label="Invoice" value={receipt.data.invoiceNumber} /><DetailRow label="Date" value={formatDate(receipt.data.paymentDate)} /><DetailRow label="Method" value={receipt.data.paymentMethod.replace(/_/g, ' ')} /></AppCard>
            <AppButton label="Share payment record" leftIcon="share-variant-outline" onPress={() => { const value = receipt.data!; void Share.share({ message: `Payment record ${value.paymentNumber}\nInvoice ${value.invoiceNumber}\n${value.paymentDate}\n${money(value.amount, value.currency)}\nStatus: ${value.status}` }).catch(() => Alert.alert('Couldn’t share record', 'Try again or contact your transport provider.')); }} />
          </> : null}
          <SupportContact />
      </DetailSheet>

      {((invError && !!inv) || (payError && !!pay)) ? <RefreshNotice onRetry={() => { void refetchInv(); void refetchPay(); }} /> : null}
      <Text accessibilityRole="header" style={styles.groupHeading}>Invoices</Text>
      {invLoading ? <AppCard><Text style={styles.meta}>Loading invoices…</Text></AppCard> : invError && !inv ? <RequestError message="Invoices couldn’t be loaded." onRetry={() => void refetchInv()} /> : invoices.length === 0 ? (
        <EmptyState title="No invoices" />
      ) : (
        invoices.map((inv) => (
          <AppCard key={inv.id} style={styles.detailCard}>
            <View style={styles.recordHeader}><Text style={styles.num}>{inv.invoiceNumber}</Text><AppBadge status={inv.status} /></View>
            <Text style={styles.meta}>{formatDate(inv.invoiceDate)}</Text>
            <DetailRow label="Balance due" value={money(inv.balanceDue, inv.currency)} />
            <AppButton label="View invoice" accessibilityLabel={`View invoice ${inv.invoiceNumber}`} variant="outlined" fullWidth onPress={() => setSelectedInvoice(inv.id)} />
          </AppCard>
        ))
      )}

      <Pagination label="Invoices" page={invoicePage} pages={inv?.totalPages ?? 0} onChange={setInvoicePage} />
      <Text accessibilityRole="header" style={styles.groupHeading}>Payments</Text>
      {payLoading ? <AppCard><Text style={styles.meta}>Loading payments…</Text></AppCard> : payError && !pay ? <RequestError message="Payments couldn’t be loaded." onRetry={() => void refetchPay()} /> : payments.length === 0 ? (
        <EmptyState title="No payments" />
      ) : (
        payments.map((pay) => (
          <AppCard key={pay.id} style={styles.detailCard}>
            <View style={styles.recordHeader}><Text style={styles.num}>{pay.paymentNumber}</Text><AppBadge status={pay.status} /></View>
            {pay.invoiceNumber ? <Text style={styles.meta}>Invoice {pay.invoiceNumber}</Text> : null}
            <Text style={styles.meta}>{formatDate(pay.paymentDate)}</Text>
            <DetailRow label="Amount" value={money(pay.amount, pay.currency)} />
            <AppButton label="Payment record" accessibilityLabel={`Payment record ${pay.paymentNumber}`} variant="outlined" fullWidth onPress={() => setSelectedPayment(pay.id)} />
          </AppCard>
        ))
      )}
      <Pagination label="Payments" page={paymentPage} pages={pay?.totalPages ?? 0} onChange={setPaymentPage} />
      <SupportContact />
    </ScrollView>
  );
}

const createStyles = (colors: BrandColors) => StyleSheet.create({
  detailCard: { gap: Spacing.md },
  detailTitle: { fontFamily: Typography.fontHeading, fontSize: Typography.sizeXxl, color: colors.textPrimary },
  detailText: { fontFamily: Typography.fontBody, fontSize: Typography.sizeMd, color: colors.textPrimary, lineHeight: 23 },
  container: { flex: 1, backgroundColor: colors.background },
  content: { padding: Spacing.lg, paddingBottom: Spacing.xxxl, gap: Spacing.md },
  recordHeader: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm, alignItems: 'center', justifyContent: 'space-between' },
  groupHeading: screenPresentation(colors).sectionTitle,
  num: { fontFamily: 'Inter_600SemiBold', fontSize: Typography.sizeMd, color: colors.textPrimary, flexShrink: 1 },
  meta: { fontFamily: 'Inter_400Regular', fontSize: Typography.sizeSm, color: colors.textSecondary },
  amount: { fontFamily: 'Manrope_700Bold', fontSize: Typography.sizeLg, color: colors.textPrimary },
});
