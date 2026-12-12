import { SafeAreaView } from 'react-native-safe-area-context';
import { tripStatusLabel } from '@utils/tripPresentation';
import { FormScrollView } from '@components/FormScrollView';
import React, { useState } from 'react';
import { Platform, Text, View } from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { AppButton, AppInput } from './ui';
import { useBrandingColors } from '@theme/BrandingContext';
import { Spacing, Typography } from '@theme/tokens';

export interface DocumentMetadata {
  documentNumber: string;
  issuingAuthority: string;
  issueDate: string;
  expiryDate: string;
}
export function documentMetadataError(value: DocumentMetadata): string | null {
  if (!value.documentNumber.trim() || !value.issuingAuthority.trim() || !value.issueDate || !value.expiryDate) {
    return 'Enter the document number, issuing authority, issue date, and expiry date.';
  }
  for (const date of [value.issueDate, value.expiryDate]) {
    const parsed = new Date(`${date}T12:00:00Z`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) {
      return 'Enter valid dates in YYYY-MM-DD format.';
    }
  }
  if (value.expiryDate < value.issueDate) return 'Expiry date cannot be earlier than issue date.';
  return null;
}
function DateField({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  const colors = useBrandingColors();
  const [open, setOpen] = useState(false);
  const parsed = new Date(`${value}T12:00:00`);
  return <View style={{ gap: Spacing.xs }}>
    <AppInput label={label} value={value} onChangeText={onChange} placeholder="YYYY-MM-DD" maxLength={10} />
    <AppButton label={`Choose ${label.toLowerCase()}`} variant="outlined" onPress={() => setOpen(true)} />
    {open && Platform.OS !== 'web' ? <DateTimePicker textColor={colors.textPrimary} accentColor={colors.primary} display={Platform.OS === 'ios' ? 'spinner' : 'default'} mode="date" value={Number.isFinite(parsed.getTime()) ? parsed : new Date()}
      onChange={(event, date) => {
        if (Platform.OS === 'android') setOpen(false);
        if (event.type === 'set' && date) onChange(`${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`);
      }} /> : null}
    {open && Platform.OS === 'ios' ? <AppButton label="Done" variant="ghost" onPress={() => setOpen(false)} /> : null}
  </View>;
}
export function DriverDocumentUploadForm({ fileName, documentType, uploading, onCancel, onSubmit }: {
  fileName: string; documentType: string; uploading: boolean; onCancel: () => void;
  onSubmit: (metadata: DocumentMetadata) => Promise<void>;
}) {
  const colors = useBrandingColors();
  const [metadata, setMetadata] = useState<DocumentMetadata>({ documentNumber: '', issuingAuthority: '', issueDate: '', expiryDate: '' });
  const [error, setError] = useState<string | null>(null);
  const update = (field: keyof DocumentMetadata, value: string) => { setMetadata(previous => ({ ...previous, [field]: value })); setError(null); };
  async function submit() {
    const problem = documentMetadataError(metadata); setError(problem);
    if (!problem) await onSubmit(metadata);
  }
  return <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}><FormScrollView
    contentContainerStyle={{ padding: Spacing.lg, paddingBottom: Spacing.xxxl, gap: Spacing.md }}
    style={{ backgroundColor: colors.background }}>
    <Text accessibilityRole="header" style={{ fontSize: Typography.sizeXxl, fontFamily: Typography.fontHeading, color: colors.textPrimary }}>Document details</Text>
    <Text style={{ color: colors.textPrimary, fontFamily: Typography.fontBodyMedium, fontSize: Typography.sizeMd }}>{tripStatusLabel(documentType)}</Text>
    <Text style={{ color: colors.textSecondary, fontFamily: Typography.fontBody, fontSize: Typography.sizeSm }}>{fileName}</Text>
    <Text style={{ color: colors.textSecondary, fontFamily: Typography.fontBody, fontSize: Typography.sizeSm, lineHeight: 21 }}>Use the details printed on your document.</Text>
    <AppInput label="Document number" autoCorrect={false} value={metadata.documentNumber} onChangeText={v => update('documentNumber', v)} maxLength={120} />
    <AppInput label="Issuing authority" autoCapitalize="words" value={metadata.issuingAuthority} onChangeText={v => update('issuingAuthority', v)} maxLength={150} />
    <DateField label="Issue date" value={metadata.issueDate} onChange={v => update('issueDate', v)} />
    <DateField label="Expiry date" value={metadata.expiryDate} onChange={v => update('expiryDate', v)} />
    {error ? <Text accessibilityRole="alert" style={{ color: colors.error, fontFamily: Typography.fontBody, fontSize: Typography.sizeSm, lineHeight: 21 }}>{error}</Text> : null}
    <AppButton label="Submit for review" onPress={() => void submit()} loading={uploading} disabled={uploading} />
    <AppButton label="Cancel" variant="outlined" onPress={onCancel} disabled={uploading} />
  </FormScrollView></SafeAreaView>;
}
