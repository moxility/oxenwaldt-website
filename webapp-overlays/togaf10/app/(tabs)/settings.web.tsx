import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, FlatList, Linking, Modal, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { confirmAction, notify } from '@/lib/dialog';
import { useAuth } from '@/lib/auth';
import { clearStudyPlan } from '@/lib/study-plan';
import { supabase } from '@/lib/supabase';
import { restorePurchases } from '@/lib/purchases';
import { disableStreakReminder, enableStreakReminder, getStreakReminderState } from '@/lib/notifications';
import { submitSupportTicket, SUPPORT_CATEGORIES, type SupportCategory } from '@/lib/support';
import { MoreApps } from '@/components/more-apps';

export default function SettingsScreen() {
  const { user, isPro, signOut, refreshPro } = useAuth();
  const router = useRouter();
  const [restoring, setRestoring] = useState(false);
  const [reminderEnabled, setReminderEnabled] = useState(false);
  const [reminderHour, setReminderHour] = useState(19);
  const [reminderToggling, setReminderToggling] = useState(false);
  const [hourPickerVisible, setHourPickerVisible] = useState(false);
  const [supportOpen, setSupportOpen] = useState(false);
  const [supportCategory, setSupportCategory] = useState<SupportCategory>('bug');
  const [supportSubject, setSupportSubject] = useState('');
  const [supportBody, setSupportBody] = useState('');
  const [supportSending, setSupportSending] = useState(false);
  const [deleting, setDeleting] = useState(false);

  // Guideline 5.1.1(v): account creation requires in-app account deletion.
  const confirmDeleteAccount = () => {
    // Both steps are kept: this is destructive and the friction is deliberate.
    if (!confirmAction('Delete account', 'This permanently deletes your account and all your progress, answers and tutor history. This cannot be undone.')) return;
    if (!confirmAction('Are you sure?', 'Your account and all data will be permanently deleted.')) return;
    void deleteAccount();
  };

  const deleteAccount = async () => {
    setDeleting(true);
    const { error } = await supabase.rpc('delete_own_account');
    setDeleting(false);
    if (error) {
      notify('Could not delete account', `${error.message}\n\nPlease contact support and we will remove it for you.`);
      return;
    }
    // Keep web account cleanup aligned with the native study plan.
    if (user) await clearStudyPlan(user.id).catch(() => {});
    await disableStreakReminder().catch(() => {});
    await signOut();
    router.replace('/');
  };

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
            "We can't schedule reminders without notification permission. Enable it in iOS Settings → TOGAF 10 Practice → Notifications.",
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

  const restore = async () => {
    setRestoring(true);
    const ok = await restorePurchases();
    setRestoring(false);
    if (ok) {
      await refreshPro();
      Alert.alert('Restored', 'Your Pro subscription has been restored.');
    } else {
      Alert.alert('Nothing to restore', 'No active Pro purchase found on this Apple ID.');
    }
  };

  const sendSupportTicket = async () => {
    if (!user || supportSubject.trim().length < 3 || supportBody.trim().length < 10) return;
    setSupportSending(true);
    const res = await submitSupportTicket({
      userId: user.id,
      email: user.email ?? null,
      category: supportCategory,
      subject: supportSubject,
      body: supportBody,
    });
    setSupportSending(false);
    if (res.success) {
      Alert.alert('Ticket sent', res.message);
      setSupportOpen(false);
      setSupportSubject('');
      setSupportBody('');
      setSupportCategory('bug');
    } else {
      Alert.alert("Couldn't send", res.message);
    }
  };

  const togafSite = () => Linking.openURL('https://www.opengroup.org/togaf');
  const togafCert = () => Linking.openURL('https://www.opengroup.org/certifications/togaf-ea');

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
          <Text style={styles.label}>TOGAF® resources</Text>
          <Pressable style={styles.linkRow} onPress={togafSite}>
            <Text style={styles.linkText}>Official TOGAF Standard 10 (opengroup.org)</Text>
          </Pressable>
          <Pressable style={styles.linkRow} onPress={togafCert}>
            <Text style={styles.linkText}>Book your TOGAF certification exam</Text>
          </Pressable>
        </View>

        <View style={styles.card}>
          <Text style={styles.label}>Support</Text>
          {!supportOpen ? (
            <Pressable style={styles.linkRow} onPress={() => setSupportOpen(true)}>
              <Text style={styles.linkText}>Report an issue / contact support</Text>
            </Pressable>
          ) : (
            <>
              <View style={styles.categoryRow}>
                {SUPPORT_CATEGORIES.map((c) => (
                  <Pressable
                    key={c.key}
                    style={[styles.categoryPill, supportCategory === c.key && styles.categoryPillActive]}
                    onPress={() => setSupportCategory(c.key)}>
                    <Text style={[styles.categoryPillText, supportCategory === c.key && styles.categoryPillTextActive]}>
                      {c.label}
                    </Text>
                  </Pressable>
                ))}
              </View>
              <TextInput
                style={styles.supportInput}
                placeholder="Subject"
                value={supportSubject}
                onChangeText={setSupportSubject}
                editable={!supportSending}
                maxLength={200}
              />
              <TextInput
                style={[styles.supportInput, styles.supportBody]}
                placeholder="Describe the issue — what happened, what you expected"
                value={supportBody}
                onChangeText={setSupportBody}
                editable={!supportSending}
                multiline
                maxLength={4000}
              />
              <Pressable
                style={[styles.button, (supportSending || supportSubject.trim().length < 3 || supportBody.trim().length < 10) && styles.buttonDisabled]}
                disabled={supportSending || supportSubject.trim().length < 3 || supportBody.trim().length < 10}
                onPress={sendSupportTicket}>
                <Text style={styles.buttonText}>{supportSending ? 'Sending…' : 'Send ticket'}</Text>
              </Pressable>
              <Pressable style={styles.linkRow} onPress={() => setSupportOpen(false)}>
                <Text style={styles.linkTextMuted}>Cancel</Text>
              </Pressable>
              <Text style={styles.help}>Replies go to {user?.email ?? 'your account email'}.</Text>
            </>
          )}
        </View>

        <View style={styles.card}>
          <MoreApps />
        </View>

        <Pressable style={[styles.button, styles.danger]} onPress={signOut}>
          <Text style={styles.buttonText}>Sign out</Text>
        </Pressable>

        <Pressable
          testID="delete-account"
          style={[styles.button, styles.destructive, deleting && styles.buttonDisabledState]}
          disabled={deleting}
          onPress={confirmDeleteAccount}>
          <Text style={styles.destructiveText}>{deleting ? 'Deleting account…' : 'Delete account'}</Text>
        </Pressable>
        <Text style={styles.deleteHint}>
          Permanently deletes your account and all associated data. This cannot be undone.
        </Text>

        <Text style={styles.legal}>
          TOGAF® is a registered trademark of The Open Group. Practice content is based on the
          TOGAF Standard 10th Edition (with Technical Corrigendum 1, May 2025) and is provided
          for personal study use.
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
  destructive: { backgroundColor: '#fff', borderWidth: 1, borderColor: '#dc2626', marginTop: 12 },
  destructiveText: { color: '#dc2626', fontWeight: '700', fontSize: 16, textAlign: 'center' },
  buttonDisabledState: { opacity: 0.5 },
  deleteHint: { fontSize: 12, color: '#94a3b8', textAlign: 'center', marginTop: 8, lineHeight: 17 },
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
  categoryRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  categoryPill: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, backgroundColor: '#fff', borderWidth: 1, borderColor: '#cbd5e1' },
  categoryPillActive: { backgroundColor: '#0f172a', borderColor: '#0f172a' },
  categoryPillText: { fontSize: 12, color: '#475569', fontWeight: '600' },
  categoryPillTextActive: { color: '#fff' },
  supportInput: {
    borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10,
    fontSize: 15, backgroundColor: '#fff',
  },
  supportBody: { minHeight: 90, textAlignVertical: 'top' },
  linkTextMuted: { color: '#94a3b8', fontSize: 14, textAlign: 'center' },
});
