import React from 'react';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useBrandingColors } from '@theme/BrandingContext';
import { useThemedStyles } from '@theme/ThemeProvider';
import { Radius, Shadow, Spacing, Typography } from '@theme/tokens';
export function StatsGrid({ items }: { items: { label: string; value: number | string; warning?: boolean }[] }) {
  const { fontScale } = useWindowDimensions();
  const colors = useBrandingColors();
  const styles = useThemedStyles(React.useCallback(colors => StyleSheet.create({
    grid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm },
    tile: { flexBasis: '45%', flexGrow: 1, minWidth: 120, backgroundColor: colors.surface, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border, borderRadius: Radius.lg, paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm, gap: Spacing.xs, ...Shadow.card },
    value: { fontFamily: Typography.fontHeading, fontSize: Typography.sizeXxl, color: colors.textPrimary },
    label: { fontFamily: Typography.fontBody, fontSize: Typography.sizeSm, color: colors.textSecondary, lineHeight: 20 },
  }), []));
  return <View style={styles.grid}>{items.map(item => <View key={item.label} style={[styles.tile, fontScale > 1.3 && { flexBasis: '100%' }]}>
    <Text style={[styles.value, item.warning && { color: colors.warning }]}>{item.value}</Text><Text style={styles.label}>{item.label}</Text>
  </View>)}</View>;
}
