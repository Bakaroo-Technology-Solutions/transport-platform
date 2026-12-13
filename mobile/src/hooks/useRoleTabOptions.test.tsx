jest.mock('expo-router', () => ({ useSegments: jest.fn((): string[] => ['(driver)', 'index']), Tabs: {} }));
import { useSegments } from 'expo-router';
import { renderHook } from '@testing-library/react-native';
import { useWindowDimensions } from 'react-native';
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({ __esModule: true, default: jest.fn() }));
import { useRoleTabOptions } from './useRoleTabOptions';
const setSegments = (segments: string[]) => (useSegments as unknown as { mockReturnValue(value: string[]): void }).mockReturnValue(segments);
afterEach(() => jest.clearAllMocks());
it.each([[1, 70], [2, 86]])('supports text scale %s with a tab height of %s and accessible targets', (fontScale, height) => {
  jest.mocked(useWindowDimensions).mockReturnValue({ width: 320, height: 640, scale: 1, fontScale });
  const options = renderHook(useRoleTabOptions).result.current as NativeTabOptions;
  expect(options.tabBarStyle.height).toBe(height);
  expect(options.tabBarItemStyle.minHeight).toBeGreaterThanOrEqual(48);
  expect(options.tabBarAllowFontScaling).toBe(true);
});
type NativeTabOptions = { tabBarStyle: { height: number }; tabBarItemStyle: { minHeight: number }; tabBarAllowFontScaling: boolean };

it('hides tabs in a trip detail and restores them on the list', () => {
  jest.mocked(useWindowDimensions).mockReturnValue({ width: 320, height: 640, scale: 1, fontScale: 1 });
  setSegments(['(driver)', 'rides', '[rideId]']);
  const { result, rerender } = renderHook(useRoleTabOptions);
  expect((result.current as { tabBarStyle: { display?: string } }).tabBarStyle.display).toBe('none');
  setSegments(['(driver)', 'rides']);
  rerender({});
  expect((result.current as { tabBarStyle: { display?: string } }).tabBarStyle.display).toBeUndefined();
});
