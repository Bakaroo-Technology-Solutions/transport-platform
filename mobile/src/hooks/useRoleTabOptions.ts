import type { ComponentProps } from 'react';
import { useWindowDimensions } from 'react-native';
import { Tabs, useSegments } from 'expo-router';
import { useBrandingColors } from '@theme/BrandingContext';
import { Radius, Typography } from '@theme/tokens';

/** One tab treatment for every portal, with room for accessibility text sizes. */
export function useRoleTabOptions(): ComponentProps<typeof Tabs>['screenOptions'] {
  const segments = useSegments() as readonly string[];
  const focusedDetails = ['rides', 'routes'].includes(segments[1]) && !!segments[2] && segments[2] !== 'index';
  const colors = useBrandingColors();
  const { fontScale } = useWindowDimensions();
  return {
    headerShown: false,
    animation: 'none',
    sceneStyle: { backgroundColor: colors.background },
    tabBarHideOnKeyboard: true,
    tabBarAllowFontScaling: true,
    tabBarActiveTintColor: colors.accentForeground,
    tabBarActiveBackgroundColor: colors.warningSoft,
    tabBarItemStyle: { borderRadius: Radius.md, marginHorizontal: 3, minHeight: 48 },
    tabBarInactiveTintColor: colors.textSecondary,
    tabBarStyle: {
      ...(focusedDetails ? { display: 'none' as const } : {}),
      backgroundColor: colors.surface,
      borderTopColor: colors.border,
      borderTopWidth: 0.5,
      height: 70 + Math.ceil(Math.max(0, fontScale - 1) * 16),
      elevation: 0,
      shadowOpacity: 0,
      paddingTop: 7,
      paddingBottom: 7,
    },
    tabBarLabelStyle: { fontFamily: Typography.fontBodyMedium, fontSize: 11, marginTop: 1 },
    tabBarIconStyle: { marginBottom: 0 },
  };
}
