jest.mock(
  '@react-native-async-storage/async-storage',
  () => require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

jest.mock('expo-router/react-navigation', () => ({
  usePreventRemove: jest.fn(),
  useNavigation: () => ({ dispatch: jest.fn() }),
}));
