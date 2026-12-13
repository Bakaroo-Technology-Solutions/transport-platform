import { useSubmissionGuard } from '@hooks/useSubmissionGuard';
import { requestErrorMessage } from '@utils/requestError';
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

export function documentMetadataErrors(value: DocumentMetadata): Partial<Record<keyof DocumentMetadata, string>> {
  const errors: Partial<Record<keyof DocumentMetadata, string>> = {};
  if (!value.documentNumber.trim()) errors.documentNumber = 'Enter the document number.';
  if (!value.issuingAuthority.trim()) errors.issuingAuthority = 'Enter the issuing authority.';
  for (const field of ['issueDate', 'expiryDate'] as const) {
    const date = value[field];
    const parsed = new Date(`${date}T12:00:00Z`);
    if (!date) errors[field] = field === 'issueDate' ? 'Enter the issue date.' : 'Enter the expiry date.';
    else if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) errors[field] = 'Use a valid date in YYYY-MM-DD format.';
  }
  if (!errors.issueDate && !errors.expiryDate && value.expiryDate < value.issueDate) errors.expiryDate = 'Expiry date cannot be earlier than issue date.';
  return errors;
}

function DateField({ label, value, onChange, error, disabled }: { label: string; value: string; onChange: (value: string) => void; error?: string; disabled: boolean }) {
  const colors = useBrandingColors();
  const [open, setOpen] = useState(false);
  const parsed = new Date(`${value}T12:00:00`);
  return <View style={{ gap: Spacing.xs }}>
    <AppInput label={label} error={error} editable={!disabled} value={value} onChangeText={onChange} placeholder="YYYY-MM-DD" maxLength={10} />
    <AppButton label={`Choose ${label.toLowerCase()}`} disabled={disabled} variant="outlined" onPress={() => setOpen(true)} />
    {open && Platform.OS !== 'web' ? <DateTimePicker textColor={colors.textPrimary} accentColor={colors.primary} display={Platform.OS === 'ios' ? 'spinner' : 'default'} mode="date" value={Number.isFinite(parsed.getTime()) ? parsed : new Date()}
      onChange={(event, date) => {
        if (Platform.OS === 'android') setOpen(false);
        if (event.type === 'set' && date) onChange(`${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`);
      }} /> : null}
    {open && Platform.OS === 'ios' ? <AppButton label="Done" variant="ghost" onPress={() => setOpen(false)} /> : null}
  </View>;
}
export function DriverDocumentUploadForm({ fileName, documentType, uploading, onCancel, onSubmit, onDirtyChange }: {
  onDirtyChange?: (dirty: boolean) => void;
  fileName: string; documentType: string; uploading: boolean; onCancel: () => void;
  onSubmit: (metadata: DocumentMetadata) => Promise<void>;
}) {
  const colors = useBrandingColors();
  const [metadata, setMetadata] = useState<DocumentMetadata>({ documentNumber: '', issuingAuthority: '', issueDate: '', expiryDate: '' });
  const submission = useSubmissionGuard();
  React.useEffect(() => { onDirtyChange?.(Object.values(metadata).some(value => value.length > 0)); }, [metadata, onDirtyChange]);
  const [errors, setErrors] = useState<Partial<Record<keyof DocumentMetadata, string>>>({});
  const [error, setError] = useState<string | null>(null);
  const update = (field: keyof DocumentMetadata, value: string) => { setMetadata(previous => ({ ...previous, [field]: value })); setError(null); setErrors(previous => ({ ...previous, [field]: undefined })); };
  async function submit() {
    const problems = documentMetadataErrors(metadata); setErrors(problems); setError(null);
    if (Object.keys(problems).length || !submission.begin()) return;
    try { await onSubmit(metadata); }
    catch (cause) { setError(requestErrorMessage(cause, 'Document not submitted. Try again.')); }
    finally { submission.end(); }
  }
  return <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}><FormScrollView
    contentContainerStyle={{ padding: Spacing.lg, paddingBottom: Spacing.xxxl, gap: Spacing.md }}
    style={{ backgroundColor: colors.background }}>
    <Text accessibilityRole="header" style={{ fontSize: Typography.sizeXxl, fontFamily: Typography.fontHeading, color: colors.textPrimary }}>Document details</Text>
    <Text style={{ color: colors.textPrimary, fontFamily: Typography.fontBodyMedium, fontSize: Typography.sizeMd }}>{tripStatusLabel(documentType)}</Text>
    <Text style={{ color: colors.textSecondary, fontFamily: Typography.fontBody, fontSize: Typography.sizeSm }}>{fileName}</Text>
    <Text style={{ color: colors.textSecondary, fontFamily: Typography.fontBody, fontSize: Typography.sizeSm, lineHeight: 21 }}>All fields are required.</Text>
    <AppInput label="Document number" error={errors.documentNumber} editable={!uploading} autoCorrect={false} value={metadata.documentNumber} onChangeText={v => update('documentNumber', v)} maxLength={120} />
    <AppInput label="Issuing authority" error={errors.issuingAuthority} editable={!uploading} autoCapitalize="words" value={metadata.issuingAuthority} onChangeText={v => update('issuingAuthority', v)} maxLength={150} />
    <DateField error={errors.issueDate} disabled={uploading} label="Issue date" value={metadata.issueDate} onChange={v => update('issueDate', v)} />
    <DateField error={errors.expiryDate} disabled={uploading} label="Expiry date" value={metadata.expiryDate} onChange={v => update('expiryDate', v)} />
    {error ? <Text accessibilityRole="alert" style={{ color: colors.error, fontFamily: Typography.fontBody, fontSize: Typography.sizeSm, lineHeight: 21 }}>{error}</Text> : null}
    <AppButton label="Submit for review" onPress={() => void submit()} loading={uploading} disabled={uploading} />
    <AppButton label="Cancel" variant="outlined" onPress={onCancel} disabled={uploading} />
  </FormScrollView></SafeAreaView>;
}
