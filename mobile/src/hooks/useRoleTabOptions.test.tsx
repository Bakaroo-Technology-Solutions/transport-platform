import { renderHook } from '@testing-library/react-native';
import { useWindowDimensions } from 'react-native';
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({ __esModule: true, default: jest.fn() }));
import { useRoleTabOptions } from './useRoleTabOptions';
afterEach(() => jest.clearAllMocks());
it.each([[1, 70], [2, 86]])('supports text scale %s with a tab height of %s and accessible targets', (fontScale, height) => {
  jest.mocked(useWindowDimensions).mockReturnValue({ width: 320, height: 640, scale: 1, fontScale });
  const options = renderHook(useRoleTabOptions).result.current as NativeTabOptions;
  expect(options.tabBarStyle.height).toBe(height);
  expect(options.tabBarItemStyle.minHeight).toBeGreaterThanOrEqual(48);
  expect(options.tabBarAllowFontScaling).toBe(true);
});
type NativeTabOptions = { tabBarStyle: { height: number }; tabBarItemStyle: { minHeight: number }; tabBarAllowFontScaling: boolean };
