import React from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Density, Radius, Shadow, Spacing, Typography } from '@theme/tokens';
import { useBrandingColors } from '@theme/BrandingContext';
import { useThemedStyles } from '@theme/ThemeProvider';

export type ActionRowProps = {
  icon: React.ComponentProps<typeof MaterialCommunityIcons>['name'];
  title: string;
  description?: string;
  onPress: () => void;
  tone?: 'primary' | 'secondary';
  density?: 'compact' | 'comfortable';
  disabled?: boolean;
  grouped?: boolean;
};

export function ActionRow({ icon, title, description, onPress, tone = 'primary', density = 'comfortable', disabled = false, grouped = false }: ActionRowProps) {
  const { width } = useWindowDimensions();
  const colors = useBrandingColors();
  const styles = useThemedStyles(React.useCallback(colors => StyleSheet.create({
    row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md, backgroundColor: colors.surface, borderRadius: Radius.lg, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border, ...Shadow.card },
    pressed: { opacity: .8 }, disabled: { opacity: 0.55 },
    icon: { width: 44, height: 44, borderRadius: Radius.md, alignItems: 'center', justifyContent: 'center' }, iconCompact: { width: 40, height: 40 },
    copy: { flex: 1, minWidth: 0, gap: Spacing.xs }, title: { fontFamily: Typography.fontBodyBold, fontSize: Typography.sizeMd, color: colors.textPrimary, lineHeight: 23 },
    description: { fontFamily: Typography.fontBody, fontSize: Typography.sizeSm, color: colors.textSecondary, lineHeight: 20 },
  }), []));
  const isCompact = width < 380;
  const color = tone === 'primary' ? colors.primary : colors.secondary;
  const effectiveDensity = isCompact ? 'compact' : density;
  const spacing = effectiveDensity === 'compact' ? Density.compact : Density.comfortable;
  const iconSize = isCompact ? 19 : 22;

  return <Pressable
    onPress={onPress}
    disabled={disabled}
    style={({ pressed }) => [
      styles.row,
      grouped && { borderWidth: 0, borderRadius: 0 },
      {
        padding: spacing.contentPadding,
        minHeight: spacing.rowMinHeight,
      },
      pressed && !disabled && styles.pressed,
      disabled && styles.disabled,
    ]}
    android_ripple={{ color: 'rgba(0,0,0,0.08)' }}
    hitSlop={4}
    accessibilityRole="button"
    accessibilityLabel={title}
    accessibilityHint={description}
    accessibilityState={{ disabled }}
  >
    <View style={[styles.icon, effectiveDensity === 'compact' && styles.iconCompact, { backgroundColor: grouped ? 'transparent' : colors.surfaceMuted }]}><MaterialCommunityIcons accessible={false} name={icon} size={iconSize} color={color} /></View>
    <View style={styles.copy}>
      <Text style={[styles.title, { fontSize: Typography.sizeMd }]}>{title}</Text>
      {description ? <Text style={[styles.description, { fontSize: Typography.sizeSm }]}>{description}</Text> : null}
    </View>
    <MaterialCommunityIcons accessible={false} name="chevron-right" size={24} color={colors.textSecondary} />
  </Pressable>;
}
