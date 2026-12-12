import { fireEvent, render, screen } from '@testing-library/react-native';
import { ScreenErrorBoundary } from '../ScreenErrorBoundary';
import { logClientEvent } from '@utils/clientTelemetry';
jest.mock('@utils/clientTelemetry', () => ({ logClientEvent: jest.fn() }));
it('offers recovery without providers, hides internal errors and warns against repeating uncertain trip writes', () => {
  const retry = jest.fn();
  render(<ScreenErrorBoundary retry={retry} error={new Error('private rider address and native stack')} />);
  expect(screen.queryByText(/private rider/)).toBeNull();
  expect(screen.getByText(/confirm the result before submitting again/)).toBeTruthy();
  fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
  expect(retry).toHaveBeenCalledTimes(1);
  expect(logClientEvent).toHaveBeenCalledWith('error', 'ui.render.failed', expect.objectContaining({ fingerprint: expect.any(String) }));
  expect(JSON.stringify(jest.mocked(logClientEvent).mock.calls)).not.toContain('private rider');
});
