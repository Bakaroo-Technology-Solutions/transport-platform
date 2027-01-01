import React from 'react';
import { TextInput } from 'react-native';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import type { PropsWithChildren, ReactNode, Ref } from 'react';
import type { AuthSession } from './types';
import LoginPage from '../../app/(auth)/login';

const mockSignIn = jest.fn();
const mockReplace = jest.fn();

jest.mock('@auth/AuthContext', () => ({
  useAuth: () => ({ signIn: mockSignIn }),
}));
jest.mock('@auth/access', () => ({
  mobileDefaultRoute: () => '/(driver)',
}));
jest.mock('expo-router', () => ({
  useRouter: () => ({ replace: mockReplace, push: jest.fn() }),
}));
jest.mock('@theme/ThemeProvider', () => ({
  useThemedStyles: (createStyles: (colors: { error: string }) => unknown) =>
    createStyles({ error: 'red' }),
}));
jest.mock('@components/AuthFrame', () => ({
  AuthFrame: ({ children, footer, title, description }: PropsWithChildren<{ footer?: ReactNode; title: string; description?: string }>) => {
    const react = jest.requireActual<typeof import('react')>('react');
    const { Text: NativeText } = jest.requireActual('react-native');
    return react.createElement(react.Fragment, null,
      react.createElement(NativeText, { accessibilityRole: 'header' }, title),
      description ? react.createElement(NativeText, null, description) : null,
      children,
      footer,
    );
  },
}));
jest.mock('@components/ui', () => {
  const react = jest.requireActual<typeof import('react')>('react');
  const { Pressable: NativePressable, Text: NativeText, TextInput: NativeTextInput } =
    jest.requireActual('react-native');
  return {
    AppInput: react.forwardRef(
      ({ label, hideLabel, leftIcon, ...props }: {
        label: string;
        hideLabel?: boolean;
        leftIcon?: string;
        value: string;
        onChangeText: (value: string) => void;
      }, ref: Ref<TextInput>) => react.createElement(react.Fragment, null,
        !hideLabel ? react.createElement(NativeText, null, label) : null,
        react.createElement(NativeTextInput, {
          ...props,
          ref,
          accessibilityLabel: label,
          testID: leftIcon ? `login-input-${leftIcon}` : undefined,
        }),
      ),
    ),
    AppButton: ({ label, onPress }: { label: string; onPress: () => void }) =>
      react.createElement(
        NativePressable,
        { accessibilityRole: 'button', accessibilityLabel: label, onPress },
        react.createElement(NativeText, null, label),
      ),
  };
});

beforeEach(() => jest.clearAllMocks());

const signedInSession: AuthSession = {
  accessToken: 'access',
  refreshToken: 'refresh',
  tokenType: 'Bearer',
  expiresInSeconds: 900,
  identity: {
    id: 1,
    email: 'driver@example.test',
    firstName: 'Taylor',
    lastName: 'Reed',
    tenantId: 'tenant-a',
    status: 'ACTIVE',
    mustChangePassword: false,
    roles: ['ROLE_DRIVER'],
    effectivePermissions: ['DRIVER_PORTAL_ASSIGNMENT_VIEW'],
  },
};

function enterCredentials() {
  fireEvent.changeText(screen.getByLabelText('Email address'), 'driver@example.test');
  fireEvent.changeText(screen.getByLabelText('Password'), 'correct-password');
}

it('reveals the authenticator/recovery field only after MFA is confirmed', async () => {
  mockSignIn
    .mockRejectedValueOnce({
      response: { data: { error: { details: { authAction: 'MFA_REQUIRED' } } } },
    })
    .mockResolvedValueOnce(signedInSession);
  render(<LoginPage />);

  expect(screen.queryByLabelText('Authenticator or recovery code')).toBeNull();
  enterCredentials();
  fireEvent.press(screen.getByRole('button', { name: 'Sign in' }));

  const codeInput = await screen.findByLabelText('Authenticator or recovery code');
  fireEvent.changeText(codeInput, '123456');
  fireEvent.press(screen.getByRole('button', { name: 'Sign in' }));

  await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/(driver)'));
  expect(mockSignIn).toHaveBeenLastCalledWith({
    email: 'driver@example.test',
    password: 'correct-password',
    mfaCode: '123456',
  });
});

it('does not show the MFA field for accounts that sign in without MFA', async () => {
  mockSignIn.mockResolvedValueOnce(signedInSession);
  render(<LoginPage />);
  enterCredentials();

  fireEvent.press(screen.getByRole('button', { name: 'Sign in' }));

  await waitFor(() => expect(mockSignIn).toHaveBeenCalledTimes(1));
  expect(screen.queryByLabelText('Authenticator or recovery code')).toBeNull();
});

it('keeps the login heading, visible labels, and forgot link in the intended order', () => {
  render(<LoginPage />);

  expect(screen.getByRole('header', { name: 'Welcome back' })).toBeTruthy();
  expect(screen.queryByText('Your transport, connected.')).toBeNull();
  expect(screen.getByText('Email address')).toBeTruthy();
  expect(screen.getByText('Password')).toBeTruthy();
  expect(screen.getByTestId('login-input-email-outline')).toBeTruthy();
  expect(screen.getAllByRole('button').map(button => button.props.accessibilityLabel)).toEqual([
    'Forgot your password?',
    'Sign in',
  ]);
});
