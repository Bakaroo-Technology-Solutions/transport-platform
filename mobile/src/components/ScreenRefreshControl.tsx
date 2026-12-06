import { RefreshControl, type RefreshControlProps } from 'react-native';
import { usePullToRefresh } from '@hooks/usePullToRefresh';
import { useBrandingColors } from '@theme/BrandingContext';

type Props = Omit<RefreshControlProps, 'refreshing' | 'onRefresh'> & {
  onRefresh: () => Promise<unknown>;
};

/** Keep polling and query invalidation silent; show progress only after a pull. */
export function ScreenRefreshControl({ onRefresh, ...props }: Props) {
  const colors = useBrandingColors();
  const refresh = usePullToRefresh(onRefresh);
  return <RefreshControl {...props} refreshing={refresh.refreshing}
    tintColor={colors.primary} colors={[colors.primary]}
    onRefresh={() => { void refresh.onRefresh().catch(() => undefined); }} />;
}
