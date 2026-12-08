import React from 'react';
import { StyleSheet, View, Text, useWindowDimensions } from 'react-native';
import { useThemedStyles } from '@theme/ThemeProvider';
import { Spacing, Typography } from '@theme/tokens';

interface SectionHeaderProps {
  title: string;
  subtitle?: string;
}

export function SectionHeader({ title, subtitle }: SectionHeaderProps) {
  const { width } = useWindowDimensions();
  const styles = useThemedStyles(React.useCallback(colors => StyleSheet.create({
    container: { gap: Spacing.xs, marginTop: Spacing.sm, marginBottom: Spacing.xs },
    headingRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
    accent: { width: 3, height: 18, borderRadius: 2, backgroundColor: colors.accent },
    title: { fontFamily: 'Manrope_700Bold', fontSize: Typography.sizeXxl, color: colors.textPrimary, letterSpacing: -0.4 },
    subtitle: { fontFamily: 'Inter_400Regular', fontSize: Typography.sizeMd, color: colors.textSecondary, lineHeight: 22 },
  }), []));
  const isCompact = width < 380;

  return (
    <View style={styles.container}>
      <View style={styles.headingRow}>
        <View accessible={false} style={styles.accent} />
        <Text accessibilityRole="header" style={[
          styles.title,
          { flex: 1, fontSize: isCompact ? Typography.sizeLg : Typography.sizeXl },
        ]}>
          {title}
        </Text>
      </View>
      {subtitle ? (
        <Text
          style={[
            styles.subtitle,
            { fontSize: isCompact ? Typography.sizeSm : Typography.sizeMd },
          ]}
        >
          {subtitle}
        </Text>
      ) : null}
    </View>
  );
}
