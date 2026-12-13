import { renderHook } from '@testing-library/react-native';
import { useSubmissionGuard } from './useSubmissionGuard';
it('blocks same-frame repeat submissions and allows retry only after settlement', () => {
  const { result } = renderHook(useSubmissionGuard);
  expect(result.current.begin()).toBe(true);
  expect(result.current.begin()).toBe(false);
  result.current.end();
  expect(result.current.begin()).toBe(true);
});
