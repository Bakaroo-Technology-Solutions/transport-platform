import { AppButton, AppCard } from "@components/ui";
import { AuthFrame } from "@components/AuthFrame";
import { useSafeSignOut } from "@hooks/useSafeSignOut";
import { useThemedStyles } from "@theme/ThemeProvider";
import { Spacing, Typography } from "@theme/tokens";
import { StyleSheet, Text } from "react-native";
import { useBrandingColors } from "@theme/BrandingContext";

export default function MfaRequiredScreen() {
  const styles = useThemedStyles(createStyles);
  const safeSignOut = useSafeSignOut();
  return (
    <AuthFrame
      title="Authenticator setup required"
      description="This account must finish authenticator setup before it can continue in the mobile app."
    >
      <AppCard variant="subtle">
        <Text style={styles.message}>
          Sign out and complete setup through your organization's administrator, then sign in again.
        </Text>
      </AppCard>
      <AppButton label="Sign out" variant="secondary" onPress={safeSignOut} />
    </AuthFrame>
  );
}

const createStyles = (colors: ReturnType<typeof useBrandingColors>) => StyleSheet.create({
  message: {
    fontFamily: Typography.fontBody,
    fontSize: Typography.sizeSm,
    lineHeight: 21,
    color: colors.textSecondary,
    margin: Spacing.md,
  },
});
