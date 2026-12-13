import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useBrandingColors } from '@theme/BrandingContext';
import { useThemedStyles } from '@theme/ThemeProvider';
import { Spacing, Typography } from '@theme/tokens';
import type { BrandColors } from '@theme/branding';

export function Disclosure({ title, accessibilityLabel, children, defaultOpen = false }: {
  title: string; accessibilityLabel?: string; children: ReactNode; defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const colors = useBrandingColors();
  const styles = useThemedStyles(createStyles);
  return <View>
    <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel ?? title} accessibilityState={{ expanded: open }}
      onPress={() => setOpen(value => !value)} style={({ pressed }) => [styles.toggle, pressed && { opacity: 0.75 }]}>
      <Text style={styles.title}>{title}</Text>
      <MaterialCommunityIcons accessible={false} name={open ? 'chevron-up' : 'chevron-down'} size={22} color={colors.textSecondary} />
    </Pressable>
    {/* Keep expanded form state alive while collapsed; exclude hidden controls from focus. */}
    <View style={!open ? styles.hidden : styles.content} accessibilityElementsHidden={!open} importantForAccessibility={open ? 'auto' : 'no-hide-descendants'}>{children}</View>
  </View>;
}
const createStyles = (colors: BrandColors) => StyleSheet.create({
  toggle: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, minHeight: 48, paddingVertical: Spacing.sm },
  title: { flex: 1, fontFamily: Typography.fontBodyMedium, fontSize: Typography.sizeMd, color: colors.textPrimary, lineHeight: 23 },
  content: { paddingTop: Spacing.sm, gap: Spacing.md },
  hidden: { display: 'none' },
});
