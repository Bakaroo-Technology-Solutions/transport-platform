import { useBrandingColors } from '@theme/BrandingContext';
import { Stack } from 'expo-router';

export default function RidesLayout() {
  const colors = useBrandingColors();
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }} />;
}
