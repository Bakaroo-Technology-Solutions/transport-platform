import { useEffect } from 'react';
import { View, Text, Button } from 'react-native';
import { useBrandingColors } from '@theme/BrandingContext';
import { Spacing, Typography } from '@theme/tokens';
import { crashDetails } from '@utils/crashDetails';
import { logClientEvent } from '@utils/clientTelemetry';

/** Works even if the root providers fail; never show the exception message. */
export function ScreenErrorBoundary({ retry, error }: { retry: () => void; error: Error }) {
  const colors = useBrandingColors();
  useEffect(() => { logClientEvent('error', 'ui.render.failed', crashDetails(error)); }, [error]);
  return <View accessibilityRole="alert" style={{ flex: 1, padding: Spacing.xxl, justifyContent: 'center', gap: Spacing.lg, backgroundColor: colors.surface }}>
    <Text accessibilityRole="header" style={{ fontSize: Typography.sizeXxl, color: colors.textPrimary }}>This screen could not open</Text>
    <Text style={{ fontSize: Typography.sizeMd, color: colors.textPrimary }}>If you were updating a trip, refresh it to confirm the result before submitting again.</Text>
    <Button title="Try again" color={colors.primary} onPress={retry} />
  </View>;
}
