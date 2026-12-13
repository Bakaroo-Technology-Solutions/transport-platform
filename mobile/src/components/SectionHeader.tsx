import React from 'react';
import { StyleSheet, View, Text } from 'react-native';
import { useThemedStyles } from '@theme/ThemeProvider';
import { Spacing, Typography } from '@theme/tokens';

interface SectionHeaderProps {
  title: string;
  subtitle?: string;
}

export function SectionHeader({ title, subtitle }: SectionHeaderProps) {
  const styles = useThemedStyles(React.useCallback(colors => StyleSheet.create({
    container: { gap: Spacing.xs, marginTop: Spacing.sm, marginBottom: Spacing.xs },
    headingRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
    title: { fontFamily: 'Manrope_700Bold', fontSize: Typography.sizeXxl, color: colors.textPrimary, letterSpacing: -0.4 },
    subtitle: { fontFamily: 'Inter_400Regular', fontSize: Typography.sizeMd, color: colors.textSecondary, lineHeight: 22 },
  }), []));

  return (
    <View style={styles.container}>
      <View style={styles.headingRow}>
        <Text accessibilityRole="header" style={[
          styles.title,
          { flex: 1, fontSize: Typography.sizeLg },
        ]}>
          {title}
        </Text>
      </View>
      {subtitle ? (
        <Text
          style={[
            styles.subtitle,
            { fontSize: Typography.sizeSm },
          ]}
        >
          {subtitle}
        </Text>
      ) : null}
    </View>
  );
}
