import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, FlatList, Linking, Modal, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { confirmAction, notify } from '@/lib/dialog';
import { useAuth } from '@/lib/auth';
import { supabase } from '@/lib/supabase';
import { restorePurchases } from '@/lib/purchases';
import { disableStreakReminder, enableStreakReminder, getStreakReminderState } from '@/lib/notifications';
import { redeemPromoCode } from '@/lib/promo';

export default function SettingsScreen() {
  const { user, isPro, signOut, refreshPro } = useAuth();
  const router = useRouter();
  const [restoring, setRestoring] = useState(false);
  const [reminderEnabled, setReminderEnabled] = useState(false);
  const [reminderHour, setReminderHour] = useState(19);
  const [reminderToggling, setReminderToggling] = useState(false);
  const [hourPickerVisible, setHourPickerVisible] = useState(false);
  const [promoCode, setPromoCode] = useState('');
  const [redeeming, setRedeeming] = useState(false);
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
            "We can't schedule reminders without notification permission. Enable it in iOS Settings → PMP Exam Practice → Notifications.",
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

  const support = () => {
    Linking.openURL('mailto:magnus@oxenwaldt.com?subject=PMP%20Exam%20Practice%20-%20Support');
  };

  /**
   * In-app account deletion. Guideline 5.1.1(v): an app that lets users create
   * an account must let them delete it from inside the app. The RPC is
   * SECURITY DEFINER and always operates on auth.uid(), so it can only ever
   * delete the caller.
   */
  const deleteAccount = () => {
    if (!confirmAction('Delete your account?', 'This permanently removes your account, your practice history and your progress. It cannot be undone. An active subscription is managed by Apple and is not cancelled by this — cancel it in App Store settings.')) return;
    void (async () => {
      setDeleting(true);
      const { error } = await supabase.rpc('delete_my_account');
      setDeleting(false);
      if (error) {
        notify("Couldn't delete your account", error.message);
        return;
      }
      await signOut();
    })();
  };

  const submitPromo = async () => {
    if (!promoCode.trim()) return;
    setRedeeming(true);
    const res = await redeemPromoCode(promoCode.trim());
    setRedeeming(false);
    if (res.success) {
      Alert.alert('Pro unlocked', res.message);
      setPromoCode('');
      await refreshPro();
    } else {
      Alert.alert("Couldn't redeem", res.message);
    }
  };

  const pmiSite = () => Linking.openURL('https://www.pmi.org/certifications/project-management-pmp');
  const pmiEco = () => Linking.openURL('https://www.pmi.org/certifications/project-management-pmp/earn-the-pmp/pmp-exam-preparation');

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
            Pro will be offered in the iPhone app, which is not on the App Store yet. It cannot be bought or restored in the browser. Pro already linked to your account is recognised here after you sign in.
          </Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.label}>Have a promo code?</Text>
          <TextInput
            style={styles.promoInput}
            placeholder="LAUNCH2026"
            value={promoCode}
            onChangeText={setPromoCode}
            autoCapitalize="characters"
            autoCorrect={false}
            editable={!redeeming}
            onSubmitEditing={submitPromo}
            returnKeyType="go"
          />
          <Pressable style={[styles.button, (!promoCode.trim() || redeeming) && styles.buttonDisabled]} disabled={!promoCode.trim() || redeeming} onPress={submitPromo}>
            <Text style={styles.buttonText}>{redeeming ? 'Redeeming...' : 'Redeem'}</Text>
          </Pressable>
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
          <Text style={styles.label}>PMI resources</Text>
          <Pressable style={styles.linkRow} onPress={pmiSite}>
            <Text style={styles.linkText}>PMP certification overview (pmi.org)</Text>
          </Pressable>
          <Pressable style={styles.linkRow} onPress={pmiEco}>
            <Text style={styles.linkText}>Exam Content Outline and eligibility</Text>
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

        <Pressable
          style={[styles.buttonSecondary, styles.dangerSecondary, deleting && styles.buttonDisabled]}
          disabled={deleting}
          onPress={deleteAccount}>
          <Text style={styles.dangerSecondaryText}>{deleting ? 'Deleting…' : 'Delete account'}</Text>
        </Pressable>

        <Text style={styles.legal}>
          PMP, PMI and PMBOK are registered trademarks of the Project Management Institute, Inc.
          This app is not affiliated with, endorsed by or sponsored by PMI. Practice content is
          original and written against the publicly available PMP Examination Content Outline,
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
  // Deliberately quieter than sign-out: destructive, but it should take a
  // deliberate tap rather than catch a thumb on the way past.
  dangerSecondary: { borderColor: '#fecaca', marginTop: 8 },
  dangerSecondaryText: { color: '#dc2626', fontWeight: '600', fontSize: 15 },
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
  promoInput: {
    borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10,
    fontSize: 16, fontFamily: 'Menlo', letterSpacing: 1.5, textAlign: 'center', backgroundColor: '#fff',
  },
});
