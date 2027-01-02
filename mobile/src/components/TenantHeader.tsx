import { useBrandingColors } from '@theme/BrandingContext';
import { useThemedStyles } from '@theme/ThemeProvider';
import type { BrandColors } from '@theme/branding';
import React from 'react';
import { View, Image, Text, StyleSheet } from 'react-native';
import { useTenantIdentity } from '@hooks/useTenantIdentity';
import { Spacing, Radius, Typography } from '@theme/tokens';

interface Props {
  tenantId: string | null | undefined;
  variant?: 'inline' | 'appHeader';
  pageTitle?: string;
  inverse?: boolean;
}

export function TenantHeader({ tenantId, variant = 'inline', pageTitle, inverse = false }: Props) {
  const styles = useThemedStyles(createStyles);
  const colors = useBrandingColors();

  const effective = useTenantIdentity(tenantId);

  const name = effective?.displayName ?? null;
  const logo = effective?.logoUrl ?? null;

  if (variant === 'appHeader') {
    const businessName = name?.trim() || (tenantId ? 'Your transport provider' : 'Provider not assigned');
    const headerTitle = pageTitle ?? businessName;
    return <View style={[styles.appHeader, pageTitle ? styles.pageHeader : null]} accessible accessibilityRole="header" accessibilityLabel={pageTitle ? `${headerTitle}, ${businessName}` : headerTitle}>
      <View style={styles.appHeaderText}>
        {pageTitle ? <><Text style={[styles.providerCaption, inverse && styles.inverseCaption]} numberOfLines={1} ellipsizeMode="tail">{businessName}</Text><Text style={[styles.businessName, styles.pageTitle, inverse && styles.inverseTitle]} numberOfLines={1} ellipsizeMode="tail">{pageTitle}</Text></> : <Text style={[styles.businessName, inverse && styles.inverseTitle]} numberOfLines={1} ellipsizeMode="tail">{headerTitle}</Text>}
      </View>
    </View>;
  }

  // If tenantId is explicitly null -> show fallback text
  if (!tenantId) {
    return (
      <View style={styles.container} accessible accessibilityRole="header" accessibilityLabel="Provider not assigned">
        <View style={[styles.fallbackLogo, { backgroundColor: colors.primary }]} />
        <Text style={styles.name}>Provider not assigned</Text>
      </View>
    );
  }

  if (!name && !logo) return null;

  return (
    <View style={styles.container} accessible accessibilityRole="header" accessibilityLabel={name ?? 'Transport provider'}>
      {logo ? (
        <Image source={{ uri: logo }} style={styles.logo} resizeMode="contain" />
      ) : (
        <View style={[styles.fallbackLogo, { backgroundColor: colors.primary }]} />
      )}
      <Text style={styles.name} numberOfLines={1} ellipsizeMode="tail">
        {name}
      </Text>
    </View>
  );
}

const createStyles = (colors: BrandColors) => StyleSheet.create({
  appHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-start', width: '100%', minHeight: 46 },
  pageHeader: { justifyContent: 'flex-start' },
  appHeaderText: { minWidth: 0, flexShrink: 1, alignItems: 'flex-start' },
  businessName: { fontFamily: Typography.fontHeading, fontSize: 14, lineHeight: 19, color: colors.textPrimary, textAlign: 'left' },
  pageTitle: { textAlign: 'left', fontSize: 20, lineHeight: 24 },
  providerCaption: { alignSelf: 'flex-start', fontFamily: Typography.fontBodyBold, fontSize: 10, lineHeight: 14, letterSpacing: 1.2, textTransform: 'uppercase', color: colors.primary },
  inverseTitle: { color: colors.textInverse },
  inverseCaption: { color: '#F5A25C' },
  container: {
    marginTop: Spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  logo: {
    width: 18,
    height: 18,
    borderRadius: Radius.full ?? 18,
    backgroundColor: colors.primarySoft,
  },
  fallbackLogo: {
    width: 18,
    height: 18,
    borderRadius: 8,
    backgroundColor: colors.primarySoft,
  },
  name: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: Typography.sizeXs,
    color: colors.textSecondary,
    flexShrink: 1,
  },
});

export default TenantHeader;
