import { StyleSheet, Text, View } from 'react-native';
import React from 'react';
import { useThemedStyles } from '@theme/ThemeProvider';
import { Spacing, Typography } from '@theme/tokens';

export function DashboardHeader({ name, subtitle }: { name: string; subtitle?: string }) {
  const styles = useThemedStyles(React.useCallback(colors => StyleSheet.create({
    header: { paddingVertical: Spacing.sm, minHeight: 52, justifyContent: 'center' },
    subtitle: { fontFamily: Typography.fontBody, fontSize: Typography.sizeMd, lineHeight: 22, color: colors.textSecondary },
    copy: { zIndex: 1, gap: 4 },
    title: { fontFamily: Typography.fontHeading, fontSize: Typography.sizeXxl, letterSpacing: -.6, color: colors.textPrimary },
  }), []));
  return <View style={styles.header}>
    <View style={styles.copy}>
      <Text accessibilityRole="header" style={styles.title}>{name ? `Hello, ${name}` : 'Welcome'}</Text>
      {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
    </View>
  </View>;
}
