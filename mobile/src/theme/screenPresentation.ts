import { StyleSheet } from 'react-native';
import type { BrandColors } from './branding';
import { Radius, Spacing, Typography } from './tokens';

/** Shared presentation for signed-in screens; login retains its own composition. */
export function screenPresentation(colors: BrandColors) {
  return StyleSheet.create({
    summary: {
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: Radius.lg,
      padding: Spacing.lg,
      gap: Spacing.sm,
    },
    sectionTitle: {
      fontFamily: Typography.fontHeading,
      fontSize: Typography.sizeLg,
      color: colors.textPrimary,
    },
  });
}
