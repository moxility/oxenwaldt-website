import { useRouter } from 'expo-router';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';

import { useAuth } from '@/lib/auth';
import { appStoreUrl, otherLiveApps } from '@/constants/family';

/**
 * What Pro actually gives you — every item, always listed, locked when you
 * cannot use it.
 *
 * Hiding paid features does not protect the free experience, it just leaves the
 * learner unable to judge whether upgrading is worth it. So the list is
 * complete on both plans; on Free each row carries a lock and the whole card is
 * a route to the paywall.
 *
 * Free rows are marked honestly too. The diagram exercises and the notation
 * reference are genuinely free, and claiming otherwise to pad the Pro list
 * would be a lie the user discovers in about ten seconds.
 */

type Feature = { title: string; detail: string; pro: boolean };

const FEATURES: Feature[] = [
  { title: 'Every topic, every question', detail: '361 questions across all 12 ArchiMate 3.2 topics', pro: false },
  { title: 'Diagram exercises', detail: 'Tap the relationship that is not permitted, in a real model', pro: false },
  { title: 'Notation reference', detail: 'Every relationship drawn, and the pairs that cost marks', pro: false },
  { title: 'Explanations and citations', detail: 'Why each answer is right, referenced to the specification', pro: false },
  { title: 'Unlimited daily questions', detail: 'Free is capped each day. Pro is not', pro: true },
  { title: 'Mock exam mode', detail: '40 questions in 60 minutes, under exam-style timing', pro: true },
  { title: 'Browse a whole topic', detail: 'Read every question with its answer and citation, without a session', pro: true },
  { title: 'Full AI tutor access', detail: 'Cited answers on-device, in the iPhone and iPad app only', pro: true },
];

export function ProFeatures({ compact }: { compact?: boolean }) {
  const { isPro } = useAuth();
  const router = useRouter();

  return (
    <View style={styles.root}>
      <View style={styles.head}>
        <Text style={styles.title}>{isPro ? 'Your Pro features' : "What's in Pro"}</Text>
        {!isPro && <Text style={styles.badge}>FREE VERSION</Text>}
      </View>

      {FEATURES.map((f) => {
        const locked = f.pro && !isPro;
        return (
          <View key={f.title} style={styles.row}>
            <Text style={[styles.mark, locked && styles.markLocked]}>{locked ? '🔒' : '✓'}</Text>
            <View style={{ flex: 1 }}>
              <Text style={[styles.rowTitle, locked && styles.dim]}>
                {f.title}
                {!f.pro && <Text style={styles.freeTag}>  FREE</Text>}
              </Text>
              {!compact && <Text style={[styles.rowDetail, locked && styles.dim]}>{f.detail}</Text>}
            </View>
          </View>
        );
      })}

      {!isPro && (
        <Pressable testID="pro-features-upgrade" style={styles.cta} onPress={() => router.push('/paywall')}>
          <Text style={styles.ctaText}>How to get Pro</Text>
        </Pressable>
      )}
    </View>
  );
}

/**
 * Other apps by the same developer.
 *
 * Only renders apps that are actually purchasable. A link to an app still in
 * review is a dead App Store page — bad for the user and a broken link for App
 * Review to object to.
 */
export function MoreApps() {
  const apps = otherLiveApps();
  if (!apps.length) return null;

  return (
    <View style={styles.root}>
      <Text style={styles.title}>More from this developer</Text>
      {apps.map((a) => (
        <Pressable
          key={a.id}
          testID={`more-app-${a.id}`}
          style={styles.appRow}
          onPress={() => Linking.openURL(appStoreUrl(a))}>
          <View style={{ flex: 1 }}>
            <Text style={styles.appName}>{a.name}</Text>
            <Text style={styles.appTag}>{a.tagline}</Text>
          </View>
          <Text style={styles.appChevron}>View ›</Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: 8 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { fontSize: 17, fontWeight: '700' },
  badge: {
    fontSize: 10, fontWeight: '800', color: '#92400e', letterSpacing: 0.6,
    backgroundColor: '#fef3c7', paddingHorizontal: 8, paddingVertical: 3,
    borderRadius: 999, overflow: 'hidden',
  },
  row: { flexDirection: 'row', gap: 10, alignItems: 'flex-start', paddingVertical: 5 },
  mark: { fontSize: 15, width: 22, color: '#16a34a' },
  markLocked: { color: '#94a3b8' },
  rowTitle: { fontSize: 15, fontWeight: '600', color: '#0f172a' },
  rowDetail: { fontSize: 13, color: '#64748b', lineHeight: 18, marginTop: 1 },
  dim: { color: '#94a3b8' },
  freeTag: { fontSize: 10, fontWeight: '800', color: '#16a34a', letterSpacing: 0.5 },
  cta: { marginTop: 8, backgroundColor: '#0f172a', padding: 15, borderRadius: 12, alignItems: 'center' },
  ctaText: { color: '#fff', fontWeight: '700', fontSize: 15 },
  appRow: {
    flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14,
    backgroundColor: '#f8fafc', borderRadius: 12, borderWidth: 1, borderColor: '#e2e8f0',
  },
  appName: { fontSize: 15, fontWeight: '600', color: '#0f172a' },
  appTag: { fontSize: 12, color: '#64748b', marginTop: 2, lineHeight: 17 },
  appChevron: { fontSize: 13, fontWeight: '700', color: '#2563eb' },
});
