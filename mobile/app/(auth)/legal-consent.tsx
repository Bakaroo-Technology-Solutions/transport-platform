import { useSubmissionGuard } from '@hooks/useSubmissionGuard';
import { AppButton, AppCard } from "@components/ui";
import { AuthFrame } from "@components/AuthFrame";
import { useAuth } from "@auth/AuthContext";
import { useSafeSignOut } from "@hooks/useSafeSignOut";
import { legalApi, type LegalDocument } from "@api/legalApi";
import { requestErrorMessage } from "@utils/requestError";
import { useBrandingColors } from "@theme/BrandingContext";
import { useThemedStyles } from "@theme/ThemeProvider";
import { Spacing, Typography } from "@theme/tokens";
import { useCallback, useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

function LegalDocumentContent({ document }: { document: LegalDocument }) {
  const colors = useBrandingColors();
  const styles = useThemedStyles(createStyles);
  return (
    <View style={styles.document}>
      <Text accessibilityRole="header" style={[styles.documentTitle, { color: colors.textPrimary }]}>{document.title}</Text>
      <Text style={styles.version}>Version {document.version} · {document.effectiveDate}</Text>
      {document.sections.map(section => (
        <View key={section.heading} style={styles.section}>
          <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>{section.heading}</Text>
          {section.paragraphs.map((paragraph, index) => (
            <Text key={`${section.heading}-${index}`} style={styles.paragraph}>{paragraph}</Text>
          ))}
        </View>
      ))}
    </View>
  );
}

function ConsentCheckbox({
  checked,
  label,
  onPress,
}: {
  checked: boolean;
  label: string;
  onPress: () => void;
}) {
  const colors = useBrandingColors();
  const styles = useThemedStyles(createStyles);
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      accessibilityLabel={label}
      onPress={onPress}
      style={styles.checkboxRow}
    >
      <View style={[styles.checkbox, { borderColor: checked ? colors.primary : colors.border, backgroundColor: checked ? colors.primary : "transparent" }]}>
        {checked ? <Text style={styles.checkmark}>✓</Text> : null}
      </View>
      <Text style={styles.checkboxLabel}>{label}</Text>
    </Pressable>
  );
}

export default function LegalConsentScreen() {
  const submission = useSubmissionGuard();
  const colors = useBrandingColors();
  const styles = useThemedStyles(createStyles);
  const { legalConsentError, legalConsentStatus, refreshLegalConsent } = useAuth();
  const safeSignOut = useSafeSignOut();
  const [documents, setDocuments] = useState<LegalDocument[] | null>(null);
  const [privacyAccepted, setPrivacyAccepted] = useState(false);
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const loadDocuments = useCallback(async () => {
    setLoading(true);
    setError("");
    setPrivacyAccepted(false);
    setTermsAccepted(false);
    try {
      setDocuments(await legalApi.currentDocuments());
    } catch (caughtError) {
      setError(requestErrorMessage(caughtError, "The current legal documents could not be loaded."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDocuments();
  }, [loadDocuments]);

  const privacy = documents?.find(document => document.id === "PRIVACY_POLICY");
  const terms = documents?.find(document => document.id === "TERMS_OF_USE");
  const versionsMatch = Boolean(
    privacy &&
      terms &&
      legalConsentStatus &&
      privacy.version === legalConsentStatus.privacyVersion &&
      terms.version === legalConsentStatus.termsVersion,
  );

  async function accept() {
    if (!privacy || !terms || !versionsMatch || !privacyAccepted || !termsAccepted) return;
    if (!submission.begin()) return;
    setSaving(true);
    setError("");
    try {
      await legalApi.acceptCurrentDocuments({
        privacyVersion: privacy.version,
        termsVersion: terms.version,
        privacyAccepted: true,
        termsAccepted: true,
      });
      await refreshLegalConsent();
    } catch (caughtError) {
      setError(requestErrorMessage(caughtError, "Your acceptance could not be saved. Please try again."));
      await loadDocuments();
      await refreshLegalConsent();
    } finally {
      setSaving(false); submission.end();
    }
  }

  if (loading && !documents) {
    return (
      <AuthFrame title="Loading documents" description="The current Privacy Policy and Terms of Use are being retrieved.">
        <Text style={styles.paragraph}>Please wait.</Text>
      </AuthFrame>
    );
  }

  return (
    <AuthFrame title="Review and accept" description="Read and accept both documents to continue.">
      {privacy?.draft || terms?.draft ? (
        <AppCard variant="subtle">
          <Text style={[styles.notice, { color: colors.warning }]}>
            {privacy?.draftNotice ?? terms?.draftNotice}
          </Text>
        </AppCard>
      ) : null}
      {error || legalConsentError ? (
        <Text accessibilityRole="alert" style={[styles.notice, { color: colors.error }]}>
          {error || "Your current legal acceptance status could not be checked. Retry before continuing."}
        </Text>
      ) : null}
      {!versionsMatch && documents && !error ? (
        <Text style={styles.notice}>The current document versions are being refreshed. Use Retry if this message remains.</Text>
      ) : null}
      {privacy ? (
        <>
          <AppCard><LegalDocumentContent document={privacy} /></AppCard>
          <ConsentCheckbox
            checked={privacyAccepted}
            label="I have read and agree to the Privacy Policy."
            onPress={() => setPrivacyAccepted(value => !value)}
          />
        </>
      ) : null}
      {terms ? (
        <>
          <AppCard><LegalDocumentContent document={terms} /></AppCard>
          <ConsentCheckbox
            checked={termsAccepted}
            label="I have read and agree to the Terms of Use."
            onPress={() => setTermsAccepted(value => !value)}
          />
        </>
      ) : null}
      {(error || legalConsentError || !versionsMatch) ? (
        <AppButton label="Retry" variant="secondary" onPress={() => { void loadDocuments(); void refreshLegalConsent(); }} disabled={loading} />
      ) : null}
      <AppButton
        label="Accept both and continue"
        onPress={() => void accept()}
        loading={saving}
        disabled={saving || loading || !versionsMatch || !privacyAccepted || !termsAccepted}
      />
      <AppButton label="Sign out" variant="ghost" onPress={safeSignOut} disabled={saving} />
    </AuthFrame>
  );
}

const createStyles = (colors: ReturnType<typeof useBrandingColors>) => StyleSheet.create({
  document: { gap: Spacing.md },
  documentTitle: { fontFamily: Typography.fontHeading, fontSize: Typography.sizeLg, color: colors.textPrimary },
  version: { fontFamily: Typography.fontBody, fontSize: Typography.sizeSm, color: colors.textSecondary },
  section: { gap: Spacing.xs },
  sectionTitle: { fontFamily: Typography.fontHeading, fontSize: Typography.sizeMd, color: colors.textPrimary },
  paragraph: { fontFamily: Typography.fontBody, fontSize: Typography.sizeSm, lineHeight: 21, color: colors.textSecondary },
  notice: { fontFamily: Typography.fontBody, fontSize: Typography.sizeSm, lineHeight: 21 },
  checkboxRow: { flexDirection: "row", alignItems: "flex-start", gap: Spacing.md, paddingVertical: Spacing.md, minHeight: 48 },
  checkbox: { width: 24, height: 24, borderWidth: 2, borderRadius: 4, alignItems: "center", justifyContent: "center" },
  checkmark: { color: colors.onPrimary, fontSize: 16, fontWeight: "700" },
  checkboxLabel: { flex: 1, fontFamily: Typography.fontBody, color: colors.textPrimary, fontSize: Typography.sizeMd, lineHeight: 22 },
});
