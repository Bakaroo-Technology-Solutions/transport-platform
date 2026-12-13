import { useBrandingColors } from '@theme/BrandingContext';
import { Stack } from 'expo-router';

export default function AuthLayout() {
  const colors = useBrandingColors();
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }} />;
}

export { ScreenErrorBoundary as ErrorBoundary } from '@components/ScreenErrorBoundary';
