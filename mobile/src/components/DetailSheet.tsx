import { useReducedMotion } from '@hooks/useReducedMotion';
import { FormScrollView } from '@components/FormScrollView';
import type { ReactNode } from 'react';
import { useThemedStyles } from '@theme/ThemeProvider';
import type { BrandColors } from '@theme/branding';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Spacing, Typography } from '@theme/tokens';
import { HeaderRibbon } from './HeaderRibbon';
import { useBrandingColors } from '@theme/BrandingContext';
export function DetailSheet({ visible, title, onClose, children, scrollable = true }: { visible: boolean; title: string; onClose: () => void; children: ReactNode; scrollable?: boolean }) {
  const reducedMotion = useReducedMotion();
  const styles = useThemedStyles(createStyles);
  const colors = useBrandingColors();
  return <Modal visible={visible} animationType={reducedMotion ? 'none' : 'slide'} onRequestClose={onClose} presentationStyle="pageSheet">
    <SafeAreaView style={styles.screen} edges={['top','left','right']}>
      <View style={styles.header}><Text accessibilityRole="header" style={styles.title}>{title}</Text><Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} style={styles.close}><Text style={styles.closeText}>Close</Text></Pressable></View>
      <HeaderRibbon />
      {scrollable ? <FormScrollView style={{ backgroundColor: colors.background }} contentContainerStyle={styles.content}>{children}</FormScrollView> : <View style={{ flex: 1, backgroundColor: colors.background }}>{children}</View>}
      <SafeAreaView edges={['bottom']} style={{ backgroundColor: colors.surface }} />
    </SafeAreaView>
  </Modal>;
}
const createStyles = (colors: BrandColors) => StyleSheet.create({ screen: { flex: 1, backgroundColor: colors.secondaryDark }, header: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: Spacing.md, padding: Spacing.lg, backgroundColor: colors.secondaryDark }, title: { flex: 1, minWidth: 120, fontFamily: Typography.fontHeading, color: colors.white, fontSize: Typography.sizeXl }, close: { minWidth: 48, minHeight: 48, justifyContent: 'center', alignItems: 'center' }, closeText: { fontFamily: Typography.fontBodyMedium, fontSize: Typography.sizeMd, color: colors.white }, content: { padding: Spacing.xl, gap: Spacing.lg } });
