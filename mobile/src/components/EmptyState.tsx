import React from 'react';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { StyleSheet, View, Text } from 'react-native';
import { Spacing, Typography } from '@theme/tokens';
import { useThemedStyles } from '@theme/ThemeProvider';
import { useBrandingColors } from '@theme/BrandingContext';
import { AppButton } from './ui';

interface EmptyStateProps {
  icon?: React.ComponentProps<typeof MaterialCommunityIcons>['name'];
  title: string;
  description?: string;
  actionLabel?: string;
  onAction?: () => void;
}

export function EmptyState({ icon = 'inbox-outline', title, description, actionLabel, onAction }: EmptyStateProps) {
  const colors = useBrandingColors();
  const styles = useThemedStyles(React.useCallback(colors => StyleSheet.create({
    container: { alignItems: 'center', justifyContent: 'center', gap: Spacing.sm, paddingVertical: Spacing.lg, paddingHorizontal: Spacing.sm },
    icon: { width: 36, height: 36, borderRadius: 8, backgroundColor: colors.surfaceMuted, alignItems: 'center', justifyContent: 'center' }, title: { fontFamily: 'Manrope_700Bold', fontSize: Typography.sizeMd, color: colors.textPrimary, textAlign: 'center' },
    description: { fontFamily: 'Inter_400Regular', fontSize: Typography.sizeSm, lineHeight: 20, color: colors.textSecondary, textAlign: 'center', maxWidth: 280 },
  }), []));
  return (
    <View style={styles.container}>
      <View style={styles.icon} accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <MaterialCommunityIcons name={icon} size={20} color={colors.primary} />
      </View>
      <Text accessibilityRole="header" style={styles.title}>{title}</Text>
      {description ? <Text style={styles.description}>{description}</Text> : null}
      {actionLabel && onAction ? (
        <AppButton label={actionLabel} onPress={onAction} variant="outlined" size="sm" />
      ) : null}
    </View>
  );
}
