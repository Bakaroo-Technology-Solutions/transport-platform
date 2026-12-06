import { Text, View } from 'react-native';
import { useBrandingColors } from '@theme/BrandingContext';
import { Spacing, Typography } from '@theme/tokens';
import { AppButton } from './ui';

export function RefreshNotice({ onRetry }: { onRetry: () => void }) {
  const colors = useBrandingColors();
  return <View style={{ padding: Spacing.md, gap: Spacing.sm }}>
    <Text accessibilityRole="alert" style={{ fontFamily: Typography.fontBody, color: colors.textSecondary, lineHeight: 23 }}>
      Updates are unavailable. Showing the last loaded information.
    </Text>
    <AppButton label="Retry updates" variant="ghost" onPress={onRetry} />
  </View>;
}
