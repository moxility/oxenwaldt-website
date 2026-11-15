import { Stack, useRouter } from 'expo-router';
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAuth } from '@/lib/auth';
import { ProFeatures } from '@/components/pro-features';
import { EULA_URL, PRIVACY_URL } from '@/constants/legal';

// Browser build: RevenueCat is not configured on web, so nothing here can be
// bought, trialled or restored. Say so plainly instead of rendering a dead offer.
// The iPhone app went live on the App Store after WEB-2, so the note links to it
// (same listing as oxenwaldt.com/archimate/) rather than ending at "iPhone only".
const APP_STORE_URL = 'https://apps.apple.com/app/id6795196951';

export default function PaywallWeb() {
  const { isPro } = useAuth();
  const router = useRouter();

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <Stack.Screen options={{ title: 'Pro' }} />
      <ScrollView contentContainerStyle={styles.container}>
        <Text style={styles.title}>{isPro ? 'You have Pro' : 'Pro'}</Text>
        <Text style={styles.sub}>Learn ArchiMate 3.2 without a daily limit.</Text>

        <ProFeatures />

        {!isPro && (
          <View testID="web-paywall-note" style={styles.note}>
            <Text style={styles.noteTitle}>Not available in the browser</Text>
            <Text style={styles.noteBody}>Pro, its free trial and restoring a purchase are offered in the iPhone app only; they cannot be bought or restored in the browser. Pro already linked to your account is recognised here after you sign in.</Text>
            <Text style={styles.noteBody}>
              Everything marked FREE works here with your free account.
            </Text>
            <Pressable testID="web-appstore-link" onPress={() => Linking.openURL(APP_STORE_URL)}>
              <Text style={styles.storeLink}>Get ArchiMate 3.2 Practice on the App Store</Text>
            </Pressable>
          </View>
        )}
      </ScrollView>

      <View style={styles.footer}>
        <Pressable style={styles.button} onPress={() => router.back()}>
          <Text style={styles.buttonText}>Back to practice</Text>
        </Pressable>
        <View style={styles.legalLinks}>
          <Pressable onPress={() => Linking.openURL(EULA_URL)}>
            <Text style={styles.legalLink}>Terms of Use (EULA)</Text>
          </Pressable>
          <Text style={styles.legalDot}>·</Text>
          <Pressable onPress={() => Linking.openURL(PRIVACY_URL)}>
            <Text style={styles.legalLink}>Privacy Policy</Text>
          </Pressable>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#fff' },
  container: { padding: 24, gap: 16 },
  title: { fontSize: 32, fontWeight: '700' },
  sub: { fontSize: 16, color: '#475569' },
  note: { padding: 16, borderRadius: 12, backgroundColor: '#f8fafc', borderWidth: 1, borderColor: '#e2e8f0', gap: 8 },
  noteTitle: { fontSize: 15, fontWeight: '700', color: '#0f172a' },
  noteBody: { fontSize: 14, color: '#475569', lineHeight: 20 },
  storeLink: { fontSize: 14, color: '#2563eb', fontWeight: '700' },
  footer: { padding: 16, paddingTop: 12, borderTopWidth: 1, borderTopColor: '#e2e8f0', backgroundColor: '#fff', gap: 8 },
  button: { backgroundColor: '#0f172a', padding: 16, borderRadius: 12, alignItems: 'center' },
  buttonText: { color: '#fff', fontWeight: '700', fontSize: 18 },
  legalLinks: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8 },
  legalLink: { fontSize: 12, color: '#2563eb', fontWeight: '600' },
  legalDot: { fontSize: 12, color: '#94a3b8' },
});
