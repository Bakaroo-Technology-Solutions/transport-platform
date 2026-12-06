import { act, renderHook } from '@testing-library/react-native';
import { usePullToRefresh } from './usePullToRefresh';

it('shows the indicator only for an explicit refresh and coalesces repeated gestures', async () => {
  let finish!: () => void;
  const refresh = jest.fn(() => new Promise<void>(resolve => { finish = resolve; }));
  const { result, rerender } = renderHook(() => usePullToRefresh(refresh));
  expect(result.current.refreshing).toBe(false);
  rerender({});
  expect(result.current.refreshing).toBe(false);
  let pending!: Promise<void>;
  act(() => { pending = result.current.onRefresh(); });
  expect(result.current.refreshing).toBe(true);
  await act(async () => { await result.current.onRefresh(); });
  expect(refresh).toHaveBeenCalledTimes(1);
  await act(async () => { finish(); await pending; });
  expect(result.current.refreshing).toBe(false);
});

it('clears the indicator when refresh fails', async () => {
  const refresh = jest.fn().mockRejectedValue(new Error('Offline'));
  const { result } = renderHook(() => usePullToRefresh(refresh));
  await act(async () => { await expect(result.current.onRefresh()).rejects.toThrow('Offline'); });
  expect(result.current.refreshing).toBe(false);
});
