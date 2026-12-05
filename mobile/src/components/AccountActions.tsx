import { Alert, View, StyleSheet } from 'react-native';
import { useSafeSignOut } from '@hooks/useSafeSignOut';
import { SupportContact } from './SupportContact';
import { AppButton } from './ui';
import { Spacing } from '@theme/tokens';
import { useRef, useState } from 'react';
import { authApi } from '@api/authApi';
import { useAuth } from '@auth/AuthContext';
import { requestErrorMessage } from '@utils/requestError';
export function AccountActions() {
  const safeSignOut = useSafeSignOut();
  const { signOut } = useAuth();
  const [deleting, setDeleting] = useState(false);
  const deleteInFlight = useRef(false);
  const deleteAccount = async () => {
    if (deleteInFlight.current) return;
    deleteInFlight.current = true;
    setDeleting(true);
    let deletedOnServer = false;
    try {
      await authApi.deleteAccount();
      deletedOnServer = true;
      await signOut();
    } catch (error) {
      deleteInFlight.current = false;
      setDeleting(false);
      Alert.alert(
        deletedOnServer ? 'Account deleted' : 'Account not deleted',
        deletedOnServer
          ? 'Your account is deleted, but this device could not fully clear its local sign-in data. Close the app and contact your transport provider if sign-in information remains.'
          : requestErrorMessage(error, 'Try again or contact your transport provider.'),
      );
    }
  };
  const confirmDelete = () => Alert.alert(
    'Delete account permanently?',
    'This removes your mobile sign-in, personal account details, notifications, and saved access on this device. Your transportation provider may retain trip, safety, billing, and other records required for service or by law. Any trip updates that have not synced will be removed from this device. This cannot be undone.',
    [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete account', style: 'destructive', onPress: () => { void deleteAccount(); } },
    ],
  );
  return <View style={styles.section}><SupportContact />
    <AppButton label="Sign out" leftIcon="logout" variant="outlined" onPress={safeSignOut} />
    <AppButton label="Delete account" leftIcon="delete-outline" variant="destructive" onPress={confirmDelete} loading={deleting} />
  </View>;
}
const styles = StyleSheet.create({ section: { gap: Spacing.lg, marginTop: Spacing.sm } });
