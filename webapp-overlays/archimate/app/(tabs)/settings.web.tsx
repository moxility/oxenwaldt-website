import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, FlatList, Linking, Modal, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { confirmAction, notify } from '@/lib/dialog';
import { useAuth } from '@/lib/auth';
import { disableStreakReminder, enableStreakReminder, getStreakReminderState } from '@/lib/notifications';
import { MoreApps, ProFeatures } from '@/components/pro-features';
import { deleteAccount } from '@/lib/account';
import { EULA_URL, PRIVACY_URL, TERMS_URL } from '@/constants/legal';

export default function SettingsScreen() {
  const { user, isPro, signOut, refreshPro } = useAuth();
  const router = useRouter();
  const [reminderEnabled, setReminderEnabled] = useState(false);
  const [reminderHour, setReminderHour] = useState(19);
  const [reminderToggling, setReminderToggling] = useState(false);
  const [hourPickerVisible, setHourPickerVisible] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    void getStreakReminderState().then((s) => {
      setReminderEnabled(s.enabled && s.permissionGranted);
      setReminderHour(s.hour);
    });
  }, []);

  const toggleReminder = async (next: boolean) => {
    setReminderToggling(true);
    try {
      if (next) {
        const ok = await enableStreakReminder(reminderHour);
        if (ok) {
          setReminderEnabled(true);
        } else {
          Alert.alert(
            'Notifications blocked',
            "We can't schedule reminders without notification permission. Enable it in iOS Settings → ArchiMate 3.2 Practice → Notifications.",
          );
        }
      } else {
        await disableStreakReminder();
        setReminderEnabled(false);
      }
    } finally {
      setReminderToggling(false);
    }
  };

  const formatHour = (h: number) => {
    if (h === 0) return '12 AM';
    if (h < 12) return `${h} AM`;
    if (h === 12) return '12 PM';
    return `${h - 12} PM`;
  };

  const pickHour = async (h: number) => {
    setReminderHour(h);
    setHourPickerVisible(false);
    if (reminderEnabled) {
      await enableStreakReminder(h);
    }
  };


  // Was a mailto: to a personal address — which dies silently on any device
  // with no mail account and arrives with no idea which build the person is on.
  const support = () => router.push('/support');

  const confirmDelete = () => {
    if (!confirmAction('Delete account', 'This permanently deletes your account and every practice attempt, session, and statistic tied to it. This cannot be undone.')) return;
    void runDelete();
  };

  const runDelete = async () => {
    setDeleting(true);
    const res = await deleteAccount();
    setDeleting(false);
    if (res.success) {
      await signOut();
      notify('Account deleted', 'Your account and all associated data have been removed.');
    } else {
      notify("Couldn't delete account", res.message);
    }
  };

  const archimateSite = () => Linking.openURL('https://www.opengroup.org/archimate-forum');
  const openUrl = (url: string) => Linking.openURL(url);

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView contentContainerStyle={styles.container}>
        <Text style={styles.title}>Settings</Text>

        <View style={styles.card}>
          <Text style={styles.label}>Signed in as</Text>
          <Text style={styles.value}>{user?.email}</Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.label}>Subscription</Text>
          <Text style={styles.value}>{isPro ? 'Pro' : 'Free'}</Text>
          {!isPro && (
            <Text style={styles.help}>
              Free covers every topic with a daily question limit. Pro removes the limit and adds
              mock exams, browsing every question with its citation, and the full AI tutor.
            </Text>
          )}
          {!isPro && (
            <Pressable style={styles.button} onPress={() => router.push('/paywall')}>
              <Text style={styles.buttonText}>About Pro</Text>
            </Pressable>
          )}
          <Text testID="web-restore-note" style={styles.help}>
            Pro, its free trial and restoring a purchase are offered in the iPhone app only; they cannot be bought or restored in the browser. Pro already linked to your account is recognised here after you sign in.
          </Text>
        </View>

        <View style={styles.card}>
          <View style={styles.toggleRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.value}>Daily streak reminder</Text>
              <Text style={styles.help}>
                {reminderEnabled
                  ? `Reminds you at ${formatHour(reminderHour)} every day to keep your streak alive.`
                  : 'A daily nudge to practise so your streak does not break.'}
              </Text>
            </View>
            <Switch value={reminderEnabled} onValueChange={toggleReminder} disabled={reminderToggling} />
          </View>
          {reminderEnabled && (
            <Pressable style={styles.buttonSecondary} onPress={() => setHourPickerVisible(true)}>
              <Text style={styles.buttonSecondaryText}>Reminder time: {formatHour(reminderHour)}</Text>
            </Pressable>
          )}
        </View>

        <View style={styles.card}>
          <Text style={styles.label}>ArchiMate® resources</Text>
          <Pressable style={styles.linkRow} onPress={archimateSite}>
            <Text style={styles.linkText}>The Open Group ArchiMate Forum (opengroup.org)</Text>
          </Pressable>
        </View>

        <View style={styles.card}>
          <ProFeatures />
        </View>

        <View style={styles.card}>
          <MoreApps />
        </View>

        <View style={styles.card}>
          <Text style={styles.label}>Legal</Text>
          <Pressable style={styles.linkRow} onPress={() => openUrl(EULA_URL)}>
            <Text style={styles.linkText}>Terms of Use (EULA)</Text>
          </Pressable>
          <Pressable style={styles.linkRow} onPress={() => openUrl(PRIVACY_URL)}>
            <Text style={styles.linkText}>Privacy Policy</Text>
          </Pressable>
          <Pressable style={styles.linkRow} onPress={() => openUrl(TERMS_URL)}>
            <Text style={styles.linkText}>Terms of Service</Text>
          </Pressable>
        </View>

        <View style={styles.card}>
          <Text style={styles.label}>Support</Text>
          <Pressable style={styles.linkRow} onPress={support}>
            <Text style={styles.linkText}>Contact support</Text>
          </Pressable>
        </View>

        <Pressable style={[styles.button, styles.danger]} onPress={signOut}>
          <Text style={styles.buttonText}>Sign out</Text>
        </Pressable>

        <Pressable style={[styles.deleteButton, deleting && styles.buttonDisabled]} disabled={deleting} onPress={confirmDelete}>
          <Text style={styles.deleteButtonText}>{deleting ? 'Deleting...' : 'Delete account'}</Text>
        </Pressable>

        <Text style={styles.legal}>
          ArchiMate® is a registered trademark of The Open Group. This is an independent study
          app and is not affiliated with, endorsed by, or sponsored by The Open Group. Practice
          content paraphrases the ArchiMate 3.2 Specification and is provided for personal study use.
        </Text>
      </ScrollView>

      <Modal visible={hourPickerVisible} transparent animationType="slide" onRequestClose={() => setHourPickerVisible(false)}>
        <Pressable style={styles.modalBackdrop} onPress={() => setHourPickerVisible(false)}>
          <Pressable style={styles.modalSheet} onPress={(e) => e.stopPropagation()}>
            <Text style={styles.modalTitle}>Choose reminder time</Text>
            <FlatList
              data={Array.from({ length: 24 }, (_, h) => h)}
              keyExtractor={(h) => String(h)}
              renderItem={({ item }) => (
                <Pressable style={[styles.hourRow, item === reminderHour && styles.hourRowSelected]} onPress={() => pickHour(item)}>
                  <Text style={[styles.hourText, item === reminderHour && styles.hourTextSelected]}>{formatHour(item)}</Text>
                </Pressable>
              )}
              style={{ maxHeight: 360 }}
            />
            <Pressable style={styles.modalClose} onPress={() => setHourPickerVisible(false)}>
              <Text style={styles.modalCloseText}>Cancel</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#fff' },
  container: { padding: 24, gap: 20 },
  title: { fontSize: 28, fontWeight: '700' },
  card: { padding: 16, backgroundColor: '#f1f5f9', borderRadius: 12, gap: 8 },
  label: { fontSize: 13, color: '#64748b' },
  value: { fontSize: 16, fontWeight: '500', color: '#0f172a' },
  button: { padding: 14, backgroundColor: '#0f172a', borderRadius: 12, alignItems: 'center', marginTop: 4 },
  buttonText: { color: '#fff', fontWeight: '600' },
  buttonSecondary: { padding: 14, backgroundColor: '#fff', borderRadius: 12, alignItems: 'center', borderWidth: 1, borderColor: '#cbd5e1', marginTop: 4 },
  buttonSecondaryText: { color: '#0f172a', fontWeight: '600' },
  buttonDisabled: { opacity: 0.5 },
  danger: { backgroundColor: '#dc2626' },
  deleteButton: { padding: 14, borderRadius: 12, alignItems: 'center', borderWidth: 1, borderColor: '#fecaca', backgroundColor: '#fff' },
  deleteButtonText: { color: '#dc2626', fontWeight: '600' },
  linkRow: { paddingVertical: 6 },
  linkText: { color: '#2563eb', fontSize: 15, fontWeight: '500' },
  legal: { fontSize: 11, color: '#94a3b8', marginTop: 16, lineHeight: 16 },
  toggleRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  help: { fontSize: 13, color: '#64748b', marginTop: 4 },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  modalSheet: { backgroundColor: '#fff', borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 20, paddingBottom: 32 },
  modalTitle: { fontSize: 18, fontWeight: '700', marginBottom: 12, textAlign: 'center' },
  hourRow: { paddingVertical: 14, paddingHorizontal: 16, borderRadius: 10 },
  hourRowSelected: { backgroundColor: '#dbeafe' },
  hourText: { fontSize: 16, color: '#0f172a' },
  hourTextSelected: { color: '#1e40af', fontWeight: '700' },
  modalClose: { marginTop: 12, paddingVertical: 14, alignItems: 'center', borderRadius: 10, backgroundColor: '#f1f5f9' },
  modalCloseText: { fontSize: 16, fontWeight: '600', color: '#0f172a' },
});
