import React from 'react';
import { Alert } from 'react-native';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { AccountActions } from '../AccountActions';

const mockDeleteAccount = jest.fn();
const mockSignOut = jest.fn();
const mockSafeSignOut = jest.fn();

jest.mock('@api/authApi', () => ({ authApi: { deleteAccount: (...args: unknown[]) => mockDeleteAccount(...args) } }));
jest.mock('@auth/AuthContext', () => ({ useAuth: () => ({ signOut: mockSignOut }) }));
jest.mock('@hooks/useSafeSignOut', () => ({ useSafeSignOut: () => mockSafeSignOut }));
jest.mock('../SupportContact', () => ({ SupportContact: () => null }));
jest.mock('@expo/vector-icons', () => ({ MaterialCommunityIcons: 'Icon' }));

beforeEach(() => {
  jest.clearAllMocks();
  mockDeleteAccount.mockResolvedValue(undefined);
  mockSignOut.mockResolvedValue(undefined);
});

it('requires confirmation, deletes the server account, and signs out locally', async () => {
  const alert = jest.spyOn(Alert, 'alert');
  render(<AccountActions />);

  fireEvent.press(screen.getByRole('button', { name: 'Delete account' }));
  expect(alert).toHaveBeenCalledWith(
    'Delete account permanently?',
    expect.stringContaining('cannot be undone'),
    expect.any(Array),
  );
  const buttons = alert.mock.calls[0][2];
  await act(async () => { buttons?.[1].onPress?.(); });

  await waitFor(() => expect(mockDeleteAccount).toHaveBeenCalledTimes(1));
  expect(mockSignOut).toHaveBeenCalledTimes(1);
});

it('keeps the user signed in when account deletion fails', async () => {
  const alert = jest.spyOn(Alert, 'alert');
  mockDeleteAccount.mockRejectedValueOnce(new Error('Unavailable'));
  render(<AccountActions />);

  fireEvent.press(screen.getByRole('button', { name: 'Delete account' }));
  const buttons = alert.mock.calls[0][2];
  await act(async () => { buttons?.[1].onPress?.(); });

  await waitFor(() => expect(alert).toHaveBeenLastCalledWith(
    'Account not deleted',
    expect.stringMatching(/try again/i),
  ));
  expect(mockSignOut).not.toHaveBeenCalled();
});
