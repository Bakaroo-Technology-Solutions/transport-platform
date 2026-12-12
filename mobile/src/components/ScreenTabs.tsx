import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useThemedStyles } from '@theme/ThemeProvider';
import type { BrandColors } from '@theme/branding';
import { Radius, Spacing, Typography } from '@theme/tokens';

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
  tabs: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm },
  tab: { flexGrow: 1, flexBasis: 88, minHeight: 48, padding: Spacing.sm, alignItems: 'center', justifyContent: 'center', borderRadius: Radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  stacked: { flexBasis: '100%' },
  selected: { backgroundColor: colors.primarySoft, borderColor: colors.primary },
  label: { fontFamily: Typography.fontBodyMedium, fontSize: Typography.sizeMd, color: colors.textSecondary, textAlign: 'center' },
  selectedLabel: { color: colors.primary },
  pressed: { opacity: 0.75 },
});
