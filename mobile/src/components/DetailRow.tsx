import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useThemedStyles } from '@theme/ThemeProvider';
import type { BrandColors } from '@theme/branding';
import { Spacing, Typography } from '@theme/tokens';

/** Keeps long values readable with narrow layouts and larger system text. */
export function DetailRow({ label, value }: { label: string; value?: string | number | null }) {
  const { width, fontScale } = useWindowDimensions();
  const stacked = width < 380 || fontScale > 1.2;
  const styles = useThemedStyles(createStyles);
  return <View style={[styles.row, stacked && styles.stacked]}>
    <Text style={[styles.label, stacked && styles.stackedText]}>{label}</Text>
    <Text selectable style={[styles.value, stacked && styles.stackedText]}>{value == null || value === '' ? 'Not provided' : value}</Text>
  </View>;
}
const createStyles = (colors: BrandColors) => StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.md, paddingVertical: Spacing.xs },
  stacked: { flexDirection: 'column', gap: Spacing.xs },
  label: { flex: 1, minWidth: 0, fontFamily: Typography.fontBody, fontSize: Typography.sizeSm, color: colors.textSecondary, lineHeight: 21 },
  value: { flex: 1.6, minWidth: 0, textAlign: 'right', fontFamily: Typography.fontBodyMedium, fontSize: Typography.sizeMd, color: colors.textPrimary, lineHeight: 23 },
  stackedText: { flex: undefined, width: '100%', textAlign: 'left' },
});
