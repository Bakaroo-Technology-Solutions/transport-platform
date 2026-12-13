import { StyleSheet, Text, View } from 'react-native';
import { useThemedStyles } from '@theme/ThemeProvider';
import type { BrandColors } from '@theme/branding';
import { AppButton } from './ui';
import { Spacing, Typography } from '@theme/tokens';
export function Pagination({ page, pages, onChange, label }: { page: number; pages: number; onChange: (page: number) => void; label: string }) {
  const styles = useThemedStyles(createStyles);
  if (pages <= 1) return null;
  return <View style={styles.section}>
    <Text style={styles.caption}>{label} · Page {page+1} of {pages}</Text><View style={styles.row}>
      <AppButton label="Previous" accessibilityHint={`Shows the previous page of ${label.toLowerCase()}`} leftIcon="chevron-left" variant="outlined" style={styles.button} disabled={page===0} onPress={() => onChange(page-1)} />
      <AppButton label="Next" accessibilityHint={`Shows the next page of ${label.toLowerCase()}`} rightIcon="chevron-right" variant="outlined" style={styles.button} disabled={page+1>=pages} onPress={() => onChange(page+1)} />
    </View>
  </View>;
}
const createStyles = (colors: BrandColors) => StyleSheet.create({ section: { gap: Spacing.sm }, row: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.md }, button: { flex: 1, minWidth: 110 }, caption: { fontFamily: Typography.fontBody, color: colors.textSecondary, fontSize: Typography.sizeSm } });
