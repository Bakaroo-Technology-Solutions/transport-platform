import { useBrandingColors } from '@theme/BrandingContext';
import { useThemedStyles } from '@theme/ThemeProvider';
import type { BrandColors } from '@theme/branding';
import React from 'react';
import { View, Image, Text, StyleSheet } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useTenantIdentity } from '@hooks/useTenantIdentity';
import { Spacing, Radius, Typography } from '@theme/tokens';

interface Props {
  tenantId: string | null | undefined;
  variant?: 'inline' | 'appHeader';
  pageTitle?: string;
}

export function TenantHeader({ tenantId, variant = 'inline', pageTitle }: Props) {
  const styles = useThemedStyles(createStyles);
  const colors = useBrandingColors();

  const effective = useTenantIdentity(tenantId);

  const name = effective?.displayName ?? null;
  const logo = effective?.logoUrl ?? null;

  if (variant === 'appHeader') {
    const businessName = name?.trim() || (tenantId ? 'Your transport provider' : 'Provider not assigned');
    const headerTitle = pageTitle ?? businessName;
    return <View style={[styles.appHeader, pageTitle ? styles.pageHeader : null]} accessible accessibilityRole="header" accessibilityLabel={pageTitle ? `${headerTitle}, ${businessName}` : headerTitle}>
      {logo ? <Image accessible={false} source={{ uri: logo }} style={styles.appHeaderLogo} resizeMode="contain" /> : <View style={[styles.appHeaderLogo, styles.appHeaderLogoFallback, { backgroundColor: colors.primarySoft }]}><MaterialCommunityIcons accessible={false} name="domain" size={17} color={colors.primary} /></View>}
      <View style={styles.appHeaderText}>
        <Text style={[styles.businessName, pageTitle ? styles.pageTitle : null]} numberOfLines={1} ellipsizeMode="tail">{headerTitle}</Text>
        {pageTitle ? <Text style={styles.providerCaption} numberOfLines={1} ellipsizeMode="tail">{businessName}</Text> : null}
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
  appHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', width: '100%', minHeight: 46, gap: Spacing.sm },
  pageHeader: { justifyContent: 'flex-start' },
  appHeaderLogo: { width: 30, height: 30, borderRadius: Radius.md, backgroundColor: colors.surface, flexShrink: 0 },
  appHeaderLogoFallback: { alignItems: 'center', justifyContent: 'center' },
  appHeaderText: { minWidth: 0, flexShrink: 1, alignItems: 'center' },
  businessName: { fontFamily: Typography.fontHeading, fontSize: 18, lineHeight: 22, color: colors.textPrimary, textAlign: 'center' },
  pageTitle: { textAlign: 'left', fontSize: 20, lineHeight: 23 },
  providerCaption: { alignSelf: 'flex-start', fontFamily: Typography.fontBody, fontSize: Typography.sizeXs, lineHeight: 15, color: colors.textSecondary },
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
