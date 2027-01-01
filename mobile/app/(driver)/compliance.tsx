import { Disclosure } from '@components/Disclosure';
import { useSubmissionGuard } from '@hooks/useSubmissionGuard';
import { requestErrorMessage } from '@utils/requestError';
import { usePortalQuery as useQuery } from '@hooks/usePortalQuery';
import { SafeAreaView } from 'react-native-safe-area-context';
import { EmptyState } from '@components/EmptyState';
import { DetailRow } from '@components/DetailRow';
import { tripStatusLabel } from '@utils/tripPresentation';
import { screenPresentation } from '@theme/screenPresentation';
import { RefreshNotice } from '@components/RefreshNotice';
import { ScreenRefreshControl } from '@components/ScreenRefreshControl';
import { documentContentType } from '@utils/documentContentType';
import { useThemedStyles } from '@theme/ThemeProvider';
import type { BrandColors } from '@theme/branding';
import { DriverDocumentUploadForm, type DocumentMetadata } from '@components/DriverDocumentUploadForm';
import { RequestError } from '@components/RequestError';
import React, { useState } from 'react';
import { Alert, Modal, StyleSheet, ScrollView, View, Text, useWindowDimensions } from 'react-native';

import * as DocumentPicker from 'expo-document-picker';
import { driverPortalApi, type DriverPortalDocumentType } from '@api/driverPortalApi';
import { useAuth } from '@auth/AuthContext';
import { AppBadge, AppButton } from '@components/ui';
import { LoadingState } from '@components/LoadingState';
import { MetricTile } from '@components/MetricTile';
import { Radius, Spacing, Typography } from '@theme/tokens';
import { formatDate } from '@utils/formatDate';

export default function DriverCompliancePage() {
  const { hasPermission } = useAuth();
  const canViewCompliance = hasPermission('DRIVER_PORTAL_COMPLIANCE_VIEW');
  const styles = useThemedStyles(createStyles);
  const { width, fontScale } = useWindowDimensions();
  const isCompact = width < 380 || fontScale > 1.2;
  const [documentPickerOpen, setDocumentPickerOpen] = useState(false);
  const [submittedDocumentName, setSubmittedDocumentName] = useState<string | null>(null);
  const upload = useSubmissionGuard();
  const [draftDirty, setDraftDirty] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [draft, setDraft] = useState<{ documentType: DriverPortalDocumentType; file: DocumentPicker.DocumentPickerAsset } | null>(null);
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['driver-compliance'],
    queryFn: ({ signal }) => driverPortalApi.getComplianceSummary(signal),
    enabled: canViewCompliance,
  });

  if (isLoading) return <LoadingState />;
  if (isError && !data) return <RequestError error={error} onRetry={() => void refetch()} />;

  async function uploadDocument(documentType: DriverPortalDocumentType) {
    if (!hasPermission('DRIVER_PORTAL_COMPLIANCE_VIEW')) return;
    if (!upload.begin()) return;
    try {
      setUploading(true);
      const result = await DocumentPicker.getDocumentAsync({
        type: ['application/pdf', 'image/jpeg', 'image/png'],
        copyToCacheDirectory: true,
        multiple: false,
      });
      if (result.canceled) return;
      const file = result.assets[0];
      if (!file) { Alert.alert('No file selected', 'Choose a document to upload.'); return; }
      if (file.size && file.size > 10 * 1024 * 1024) {
        Alert.alert('File too large', 'Choose a PDF, JPEG, or PNG that is 10 MB or smaller.');
        return;
      }
      setDraftDirty(false);
      setDraft({ documentType, file });
    } catch (error) {
      Alert.alert('Upload failed', requestErrorMessage(error, 'The document could not be submitted. Try again.'));
    } finally {
      setUploading(false); upload.end();
    }
  }

  async function submitDocument(metadata: DocumentMetadata) {
    if (!hasPermission('DRIVER_PORTAL_COMPLIANCE_VIEW')) return;
    if (!draft || !upload.begin()) return;
    setUploading(true);
    try {
      await driverPortalApi.uploadDocument({ documentType: draft.documentType, ...metadata,
        uri: draft.file.uri, name: draft.file.name, contentType: documentContentType(draft.file.name, draft.file.mimeType) });
      setSubmittedDocumentName(draft.file.name);
      setDraft(null);
      await refetch();
    } catch (error) {
      Alert.alert('Upload failed', requestErrorMessage(error, 'The document could not be submitted. Try again.'));
    } finally { setUploading(false); upload.end(); }
  }

  function cancelDraft() {
    if (uploading) return;
    if (!draftDirty) { setDraft(null); return; }
    Alert.alert('Discard document details?', 'Your entered details have not been submitted.', [
      { text: 'Keep editing', style: 'cancel' },
      { text: 'Discard', style: 'destructive', onPress: () => { setDraft(null); setDraftDirty(false); } },
    ]);
  }

  function chooseDocumentType(documentType: DriverPortalDocumentType) {
    setDocumentPickerOpen(false);
    void uploadDocument(documentType);
  }

  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      style={styles.container}
      contentContainerStyle={[
        styles.content,
        {
          paddingHorizontal: isCompact ? Spacing.md : Spacing.lg,
          gap: isCompact ? Spacing.md : Spacing.lg,
        },
      ]}
      refreshControl={<ScreenRefreshControl onRefresh={refetch} />}
    >
      {isError ? <RefreshNotice onRetry={() => void refetch()} /> : null}

      <View style={styles.uploadCard}>
        <Text style={styles.uploadTitle}>Documents for review</Text>
        <Text style={styles.uploadText}>PDF, JPEG, or PNG · Up to 10 MB</Text>
        {canViewCompliance ? <AppButton label="Upload document" leftIcon="file-upload-outline" onPress={() => setDocumentPickerOpen(true)} loading={uploading} disabled={uploading} /> : null}
      </View>

      <View style={[styles.metricRow, isCompact && styles.metricRowCompact]}>
        <MetricTile
          icon="alert-circle-outline" label="Open issues"
          value={data?.unresolvedComplianceIssues ?? 0}
          warning={(data?.unresolvedComplianceIssues ?? 0) > 0}
        />
        <MetricTile
          icon="calendar-clock-outline" label="Expiring soon"
          value={data?.expiringDocumentsSoon ?? 0}
          warning={(data?.expiringDocumentsSoon ?? 0) > 0}
        />
      </View>

      {(data?.issues ?? []).length > 0 && (
        <>
          <Text accessibilityRole="header" style={styles.groupHeading}>Open issues</Text>
          {data?.issues.map((issue) => (
            <View key={issue.id} style={styles.issueCard}>
              <Text style={styles.summary}>{issue.summary}</Text>
              <View style={styles.row}>
                <AppBadge status={issue.issueStatus} />
                <AppBadge status={issue.severity} />
              </View>
              {issue.recommendedAction ? (
                <Text style={styles.action}>{issue.recommendedAction}</Text>
              ) : null}
              {issue.expiryDate ? (
                <Text style={styles.expiry}>Expires: {formatDate(issue.expiryDate)}</Text>
              ) : null}
            </View>
          ))}
        </>
      )}

      {(data?.documents ?? []).length > 0 && (
        <>
          <Text accessibilityRole="header" style={styles.groupHeading}>Documents</Text>
          {[...(data?.documents ?? [])].sort((a, b) => b.id - a.id).map((doc) => (
            <View key={doc.id} style={styles.docCard}>
              <View style={styles.row}>
                <Text style={styles.docType}>{tripStatusLabel(doc.documentType)}</Text>
                <AppBadge status={doc.verificationStatus} />
              </View>
              <Text style={styles.docName}>{doc.fileName}</Text>
              <Disclosure title="Document details" accessibilityLabel={`Details for ${tripStatusLabel(doc.documentType)} ${doc.fileName}`}>
              <DetailRow label="Document number" value={doc.documentNumber} />
              <DetailRow label="Issuing authority" value={doc.issuingAuthority} />
              <DetailRow label="Issued" value={formatDate(doc.issueDate)} />
              </Disclosure>
              {doc.expiryDate ? (
                <Text style={styles.expiry}>Expires: {formatDate(doc.expiryDate)}</Text>
              ) : null}
            </View>
          ))}
        </>
      )}
      {!data?.documents?.length ? <EmptyState icon="file-document-outline" title="No documents submitted" description="Upload a document to send it for review." /> : null}
      <Modal visible={draft !== null} animationType="slide" onRequestClose={cancelDraft}>
        {draft ? <DriverDocumentUploadForm fileName={draft.file.name} documentType={draft.documentType} uploading={uploading}
          onCancel={cancelDraft} onDirtyChange={setDraftDirty} onSubmit={submitDocument} /> : null}
      </Modal>
      <Modal transparent visible={documentPickerOpen} animationType="fade" onRequestClose={() => !uploading && setDocumentPickerOpen(false)}>
        <SafeAreaView style={styles.modalOverlay}>
          <ScrollView style={styles.modalScroller} contentContainerStyle={styles.modalContent} keyboardShouldPersistTaps="handled">
            <Text style={styles.uploadTitle}>Choose document type</Text>
            <View style={styles.documentOptions}>
              <AppButton label="Driver license" variant="outlined" onPress={() => chooseDocumentType('DRIVER_LICENSE')} disabled={uploading} />
              <AppButton label="Background check" variant="outlined" onPress={() => chooseDocumentType('BACKGROUND_CHECK')} disabled={uploading} />
              <AppButton label="Drug test" variant="outlined" onPress={() => chooseDocumentType('DRUG_TEST')} disabled={uploading} />
              <AppButton label="Contract agreement" variant="outlined" onPress={() => chooseDocumentType('CONTRACT_AGREEMENT')} disabled={uploading} />
              <AppButton label="Other document" variant="outlined" onPress={() => chooseDocumentType('OTHER')} disabled={uploading} />
              <AppButton label="Cancel" variant="ghost" onPress={() => setDocumentPickerOpen(false)} disabled={uploading} />
            </View>
          </ScrollView>
        </SafeAreaView>
      </Modal>
      <Modal transparent visible={submittedDocumentName !== null} animationType="fade" onRequestClose={() => setSubmittedDocumentName(null)}>
        <View style={styles.confirmationOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.confirmationTitle}>Document submitted</Text>
            <Text style={styles.confirmationText}>{submittedDocumentName} is pending compliance review.</Text>
            <AppButton label="Done" onPress={() => setSubmittedDocumentName(null)} />
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

const createStyles = (colors: BrandColors) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  content: { padding: Spacing.lg, paddingBottom: Spacing.xxxl, gap: Spacing.lg },
  metricRow: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm },
  metricRowCompact: { flexDirection: 'column' },
  uploadCard: { borderRadius: 12, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, padding: Spacing.md, gap: Spacing.sm },
  uploadTitle: { fontFamily: 'Manrope_700Bold', fontSize: Typography.sizeLg, color: colors.textPrimary },
  uploadText: { fontFamily: 'Inter_400Regular', fontSize: Typography.sizeSm, color: colors.textSecondary, lineHeight: 18 },
  modalOverlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: colors.scrim, padding: Spacing.md },
  confirmationOverlay: { flex: 1, justifyContent: 'center', backgroundColor: colors.scrim, padding: Spacing.lg },
  modalScroller: { maxHeight: '90%', flexGrow: 0, backgroundColor: colors.surface, borderRadius: Radius.lg },
  modalContent: { backgroundColor: colors.surface, borderRadius: Radius.lg, padding: Spacing.lg, gap: Spacing.md },
  documentOptions: { gap: Spacing.sm },
  confirmationTitle: { fontFamily: 'Manrope_700Bold', fontSize: Typography.sizeXl, color: colors.textPrimary },
  confirmationText: { fontFamily: 'Inter_400Regular', fontSize: Typography.sizeMd, color: colors.textSecondary, lineHeight: 20 },
  groupHeading: screenPresentation(colors).sectionTitle,
  issueCard: {
    backgroundColor: colors.surface, borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    padding: Spacing.lg,
    gap: Spacing.sm,
  },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: Spacing.sm },
  summary: { fontFamily: 'Inter_600SemiBold', fontSize: Typography.sizeMd, color: colors.textPrimary },
  action: { fontFamily: 'Inter_400Regular', fontSize: Typography.sizeSm, color: colors.textSecondary },
  expiry: { fontFamily: 'Inter_400Regular', fontSize: Typography.sizeSm, color: colors.warning },
  docCard: { backgroundColor: colors.surface, borderRadius: 12, borderWidth: 1, borderColor: colors.border, padding: Spacing.md, gap: Spacing.xs },
  docType: { minWidth: 120, fontFamily: 'Inter_700Bold', fontSize: Typography.sizeSm, color: colors.textPrimary, flex: 1 },
  docName: { fontFamily: 'Inter_400Regular', fontSize: Typography.sizeSm, color: colors.textSecondary },
});
