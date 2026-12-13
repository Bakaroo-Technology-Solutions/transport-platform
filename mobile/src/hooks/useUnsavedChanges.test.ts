import { renderHook, act } from '@testing-library/react-native';
import { Alert } from 'react-native';
import { usePreventRemove } from 'expo-router/react-navigation';
import { useUnsavedChanges } from './useUnsavedChanges';
const mockDispatch = jest.fn();
jest.mock('expo-router/react-navigation', () => ({ usePreventRemove: jest.fn(), useNavigation: () => ({ dispatch: mockDispatch }) }));
afterEach(() => { jest.restoreAllMocks(); jest.clearAllMocks(); });
it('keeps the screen until the user explicitly discards the unsaved draft', () => {
  const alert = jest.spyOn(Alert, 'alert');
  renderHook(() => useUnsavedChanges(true));
  expect(jest.mocked(usePreventRemove).mock.calls[0][0]).toBe(true);
  const callback = jest.mocked(usePreventRemove).mock.calls[0][1];
  const action = { type: 'GO_BACK' };
  act(() => callback({ data: { action } } as never));
  expect(mockDispatch).not.toHaveBeenCalled();
  expect(alert).toHaveBeenCalledWith('Discard changes?', expect.any(String), expect.arrayContaining([expect.objectContaining({ text: 'Keep editing', style: 'cancel' })]));
  act(() => alert.mock.calls[0][2]?.find(button => button.text === 'Discard')?.onPress?.());
  expect(mockDispatch).toHaveBeenCalledWith(action);
});
it('does not guard a clean form', () => {
  renderHook(() => useUnsavedChanges(false));
  expect(jest.mocked(usePreventRemove).mock.calls[0][0]).toBe(false);
});
