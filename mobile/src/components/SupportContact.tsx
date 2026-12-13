import { usePortalQuery as useQuery } from '@hooks/usePortalQuery';
import { Spacing, Typography } from '@theme/tokens';
import { Alert, Linking, Text } from 'react-native';

import { useAuth } from '@auth/AuthContext';
import { runtimeApi } from '@api/runtimeApi';
import { AppButton, AppCard } from './ui';
import { useBrandingColors } from '@theme/BrandingContext';
export function SupportContact() {
  const colors = useBrandingColors();
  const { session } = useAuth();
  const tenantId = session?.identity.tenantId;
  const { data } = useQuery({ queryKey: ['support', tenantId], queryFn: () => runtimeApi.getTenantBranding(tenantId!), enabled: !!tenantId, staleTime: 300000 });
  if (!data?.supportPhone && !data?.supportEmail) return null;
  const open = (url: string) => { void Linking.openURL(url).catch(() => Alert.alert('Unable to open contact', 'Use the contact details shown here.')); };
  return <AppCard style={{ gap: Spacing.sm }}><Text accessibilityRole="header" style={{ fontFamily: Typography.fontBodyMedium, fontSize: Typography.sizeMd, color: colors.textPrimary }}>Provider support</Text>
    {data.supportPhone ? <AppButton label={`Call ${data.supportPhone}`} leftIcon="phone-outline" variant="outlined" onPress={() => open(`tel:${data.supportPhone}`)} /> : null}
    {data.supportEmail ? <AppButton label={data.supportEmail} leftIcon="email-outline" variant="outlined" onPress={() => open(`mailto:${data.supportEmail}`)} /> : null}
  </AppCard>;
}
