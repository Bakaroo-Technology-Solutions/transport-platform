import { StyleSheet, Text, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useBrandingColors } from '@theme/BrandingContext';
import { useThemedStyles } from '@theme/ThemeProvider';
import type { BrandColors } from '@theme/branding';
import { Spacing, Typography } from '@theme/tokens';

export function TripRoute({ pickup, dropoff }: { pickup?: string | null; dropoff?: string | null }) {
  const colors = useBrandingColors();
  const styles = useThemedStyles(createStyles);
  return <View style={styles.route}>
    {([{ label: 'Pickup', address: pickup, icon: 'circle-outline', color: colors.secondaryDark },
      { label: 'Drop-off', address: dropoff, icon: 'map-marker-outline', color: colors.accentForeground }] as const).map((stop, index) =>
      <View key={stop.label} style={styles.stop}>
        <View style={styles.rail} accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <MaterialCommunityIcons name={stop.icon} size={20} color={stop.color} />
          {index === 0 ? <View style={styles.line} /> : null}
        </View>
        <View style={styles.copy}><Text style={styles.label}>{stop.label}</Text><Text style={styles.address}>{stop.address?.trim() || 'Not provided'}</Text></View>
      </View>)}
  </View>;
}
const createStyles = (colors: BrandColors) => StyleSheet.create({
  route: { gap: Spacing.md },
  stop: { flexDirection: 'row', alignItems: 'stretch', gap: Spacing.sm },
  rail: { width: 24, alignItems: 'center', paddingTop: 1 },
  line: { width: 1, flex: 1, minHeight: 8, marginTop: Spacing.xs, marginBottom: -Spacing.sm, backgroundColor: colors.borderStrong },
  copy: { flex: 1, minWidth: 0, gap: 2 },
  label: { fontFamily: Typography.fontBodyMedium, fontSize: Typography.sizeXs, color: colors.textSecondary, lineHeight: 18 },
  address: { fontFamily: Typography.fontBody, fontSize: Typography.sizeMd, color: colors.textPrimary, lineHeight: 23 },
});
