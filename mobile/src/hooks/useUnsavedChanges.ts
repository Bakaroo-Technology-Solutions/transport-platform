import { usePreventRemove, useNavigation } from 'expo-router/react-navigation';
import { Alert } from 'react-native';

/** Uses the SDK 57 navigation guard for native back gestures and parent removals. */
export function useUnsavedChanges(dirty: boolean) {
  const navigation = useNavigation();
  usePreventRemove(dirty, ({ data }) => {
    Alert.alert('Discard changes?', 'Your unsaved changes will be lost.', [
      { text: 'Keep editing', style: 'cancel' },
      { text: 'Discard', style: 'destructive', onPress: () => navigation.dispatch(data.action) },
    ]);
  });
}
