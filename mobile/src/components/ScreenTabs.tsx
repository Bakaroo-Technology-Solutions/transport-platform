import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useThemedStyles } from '@theme/ThemeProvider';
import type { BrandColors } from '@theme/branding';
import { Spacing, Typography } from '@theme/tokens';

export function ScreenTabs<T extends string>({ options, value, onChange }: {
  options: readonly { label: string; value: T }[]; value: T; onChange: (value: T) => void;
}) {
  const styles = useThemedStyles(createStyles);
  const { fontScale } = useWindowDimensions();
  return <View style={styles.tabs} accessibilityRole="tablist">
    {options.map(option => <Pressable key={option.value} accessibilityRole="tab" accessibilityLabel={option.label}
      accessibilityState={{ selected: option.value === value }} onPress={() => onChange(option.value)}
      style={({ pressed }) => [styles.tab, fontScale > 1.3 && styles.stacked, option.value === value && styles.selected, pressed && styles.pressed]}>
      <Text style={[styles.label, option.value === value && styles.selectedLabel]}>{option.label}</Text>
    </Pressable>)}
  </View>;
}
const createStyles = (colors: BrandColors) => StyleSheet.create({
  tabs: { flexDirection: 'row', flexWrap: 'nowrap', gap: 3, padding: 3, borderRadius: 11, backgroundColor: colors.surfaceMuted },
  tab: { flex: 1, minWidth: 0, minHeight: 48, paddingHorizontal: Spacing.xs, paddingVertical: Spacing.sm, alignItems: 'center', justifyContent: 'center', borderRadius: 8 },
  stacked: { flexBasis: '100%' },
  selected: { backgroundColor: colors.surface },
  label: { fontFamily: Typography.fontBodyMedium, fontSize: Typography.sizeMd, color: colors.textSecondary, textAlign: 'center' },
  selectedLabel: { color: colors.primaryDark },
  pressed: { opacity: 0.75 },
});
