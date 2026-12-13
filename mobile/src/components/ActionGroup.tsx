import { StyleSheet, View } from 'react-native';
import { useBrandingColors } from '@theme/BrandingContext';
import { Radius } from '@theme/tokens';
import { ActionRow, type ActionRowProps } from './ActionRow';

/** Related destinations share one surface instead of competing standalone cards. */
export function ActionGroup({ items }: { items: ActionRowProps[] }) {
  const colors = useBrandingColors();
  return <View style={{ backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: Radius.lg, overflow: 'hidden' }}>
    {items.map((item, index) => <View key={item.title} style={index ? { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border } : undefined}>
      <ActionRow {...item} grouped />
    </View>)}
  </View>;
}
