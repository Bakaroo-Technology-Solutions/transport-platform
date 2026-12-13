import { useCallback, useState, type ReactNode } from 'react';
import { useFocusEffect } from 'expo-router';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useThemedStyles } from '@theme/ThemeProvider';
import { Spacing, Typography } from '@theme/tokens';
import { AppBadge, AppButton } from './ui';
import { DetailSheet } from './DetailSheet';

interface Props {
  ride: { rideNumber: string; riderName?: string | null; driverName?: string | null; status: string };
  map: ReactNode;
  children: ReactNode;
}

export function LiveTripLayout({ ride, map, children }: Props) {
  const [detailsOpen, setDetailsOpen] = useState(false);
  useFocusEffect(useCallback(() => () => setDetailsOpen(false), []));
  const styles = useThemedStyles(colors => StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.background },
    map: { flex: 1, minHeight: 160 },
    summary: { flexGrow: 0, flexShrink: 1, maxHeight: '45%', borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: colors.surface },
    actions: { paddingHorizontal: Spacing.md, paddingBottom: Spacing.md },
    content: { padding: Spacing.md, gap: Spacing.sm },
    meta: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: Spacing.sm },
    trip: { flex: 1, minWidth: 120, fontFamily: Typography.fontBodyBold, fontSize: Typography.sizeMd, color: colors.textPrimary },
    person: { fontFamily: Typography.fontBody, fontSize: Typography.sizeSm, color: colors.textSecondary, lineHeight: 20 },
  }));
  return <View style={styles.screen}>
    <View style={styles.map}>{map}</View>
    <View style={styles.summary}>
    <ScrollView style={{ flexShrink: 1 }} contentContainerStyle={styles.content}>
      <View style={styles.meta}><Text accessibilityRole="header" style={styles.trip}>{ride.rideNumber}</Text><AppBadge status={ride.status} /></View>
      <Text style={styles.person}>Rider: {ride.riderName || 'Not provided'} · Driver: {ride.driverName || 'Not assigned'}</Text>
    </ScrollView>
    <View style={styles.actions}><AppButton label="View trip details" fullWidth onPress={() => setDetailsOpen(true)} /></View>
    </View>
    {detailsOpen ? <DetailSheet visible title="Trip details" scrollable={false} onClose={() => setDetailsOpen(false)}>{children}</DetailSheet> : null}
  </View>;
}
