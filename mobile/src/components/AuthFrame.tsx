import { FormScrollView } from '@components/FormScrollView';
import { useCallback, type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Spacing, Typography } from '@theme/tokens';
import { useThemedStyles } from '@theme/ThemeProvider';
import { useBrandingColors } from '@theme/BrandingContext';
import { BrandWordmark } from './BrandWordmark';

export function AuthFrame({ title, description, titleAlign = 'left', children, footer, loginLayout = false, showNote = false }: { title: string; description?: string; titleAlign?: 'left' | 'center'; children: ReactNode; footer?: ReactNode; loginLayout?: boolean; showNote?: boolean }) {
  const styles = useThemedStyles(useCallback(createStyles, []));
  return <View style={styles.screen}>
    <FormScrollView contentContainerStyle={[styles.scroll, loginLayout && styles.loginScroll]}>
      <View style={styles.content}>
        {loginLayout ? <BrandWordmark large /> : null}
        <View style={styles.form}>
          <View style={styles.heading}><Text accessibilityRole="header" style={[styles.title, loginLayout && styles.loginTitle, { textAlign: titleAlign }]}>{title}</Text>{description ? <Text style={[styles.description, loginLayout && styles.loginDescription]}>{description}</Text> : null}</View>
          {children}
          {footer}
          {showNote ? <Text style={styles.note}>Your transport, connected.</Text> : null}
        </View>
      </View>
    </FormScrollView>
    <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[styles.waveArea, loginLayout && styles.loginWaveArea]}>
      <View style={styles.orangeWave} /><View style={styles.navyWave} />
    </View>
  </View>;
}
const createStyles = (colors: ReturnType<typeof useBrandingColors>) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  scroll: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: Spacing.xxl, paddingTop: Spacing.lg, paddingBottom: 72 },
  loginScroll: { paddingBottom: 112 },
  content: { width: '100%', maxWidth: 420, alignSelf: 'center', gap: Spacing.lg },
  form: { gap: Spacing.lg },
  heading: { gap: Spacing.xs },
  title: { fontFamily: Typography.fontHeading, fontSize: 26, letterSpacing: -0.8, color: colors.textPrimary },
  loginTitle: { fontFamily: Typography.fontHeading },
  description: { fontFamily: Typography.fontBody, fontSize: Typography.sizeMd, lineHeight: 23, color: colors.textPrimary },
  loginDescription: { color: colors.textSecondary, textAlign: 'center' },
  note: { fontFamily: Typography.fontBody, fontSize: Typography.sizeSm, color: colors.textSecondary, textAlign: 'center' },
  waveArea: { position: 'absolute', bottom: 0, left: 0, right: 0, height: 72, overflow: 'hidden' },
  loginWaveArea: { height: 50 },
  orangeWave: { position: 'absolute', height: 100, width: '150%', bottom: -65, left: '-15%', borderTopLeftRadius: 180, borderTopRightRadius: 100, backgroundColor: colors.accent, transform: [{ rotate: '-8deg' }] },
  navyWave: { position: 'absolute', height: 90, width: '150%', bottom: -76, left: '-15%', borderTopLeftRadius: 180, backgroundColor: colors.secondaryDark, transform: [{ rotate: '-8deg' }] },
});
