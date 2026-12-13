import { Alert } from 'react-native';
import { useAuth } from '@auth/AuthContext';
import { useOfflineQueue } from '@stores/offlineQueueStore';
export function useSafeSignOut() {
  const { session, signOut } = useAuth();
  const finish = () => { void signOut().catch(() => Alert.alert('Couldn’t sign out', 'Please try again to remove your account from this device.')); };
  return () => {
    const state = useOfflineQueue.getState();
    const reviews = (state.conflicts ?? []).filter(item => item.userId === session?.identity.id && item.tenantId === session.identity.tenantId).length;
    const count = state.queue.filter(item => item.userId === session?.identity.id && item.tenantId === session.identity.tenantId).length;
    if (!count && !reviews) { finish(); return; }
    Alert.alert('Unsent trip updates', reviews ? `You have ${reviews} trip update${reviews === 1 ? '' : 's'} needing review${count ? ` and ${count} waiting to sync` : ''}. Signing out removes these details from this device. Keep this session open to review them.` : `You have ${count} trip update${count === 1 ? '' : 's'} waiting to sync. Signing out removes them from this device. Cancel to sync first.`, [
      { text: 'Cancel', style: 'cancel' }, { text: 'Sign out and remove', style: 'destructive', onPress: () => { finish(); } },
    ]);
  };
}
