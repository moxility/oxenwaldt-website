import { useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { Dimensions, FlatList, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Theme } from '@/constants/theme';
import { markOnboardingSeen } from '@/lib/onboarding';
import { track } from '@/lib/analytics';

const { width: SCREEN_W } = Dimensions.get('window');

type Slide = { title: string; body: string; emoji: string };

const SLIDES: Slide[] = [
  {
    emoji: '📚',
    title: 'Practice TOGAF 10 anywhere',
    body: '230+ original-language questions covering every part of the standard — Foundation MCQs and Practitioner scenarios. New content lands continuously.',
  },
  {
    emoji: '🧠',
    title: 'AI tutor in the iPhone app',
    body: 'Ask any question about TOGAF 10 and get a short explanation with chapter citations. The tutor runs on-device with Apple Intelligence, so it is in the iPhone and iPad app only, not in the browser.',
  },
  {
    emoji: '📊',
    title: 'See your progress',
    body: 'Points, daily streak, accuracy per topic, completion. The app surfaces your weakest topics so you can focus where it matters.',
  },
  {
    emoji: '⏱️',
    title: 'Take real-format mock exams',
    body: 'Foundation: 40 MCQs in 60 minutes. Practitioner: 8 scenarios in 90 minutes. Same timing as the Open Group certification.',
  },
  {
    emoji: '🎯',
    title: 'Pass the exam',
    body: 'Pro unlocks Practitioner scenarios, mock exams, and unlimited daily questions. Pro and its free trial are offered in the iPhone app; they cannot be bought in the browser.',
  },
];

export default function Onboarding() {
  const router = useRouter();
  const listRef = useRef<FlatList<Slide>>(null);
  const [index, setIndex] = useState(0);

  const finish = async () => {
    await markOnboardingSeen();
    track('onboarding_complete');
    router.replace('/auth/sign-up');
  };

  const next = () => {
    if (index === SLIDES.length - 1) return finish();
    listRef.current?.scrollToIndex({ index: index + 1, animated: true });
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <View style={styles.skipRow}>
        <Pressable onPress={finish} style={styles.skip}>
          <Text style={styles.skipText}>Skip</Text>
        </Pressable>
      </View>

      <FlatList
        ref={listRef}
        data={SLIDES}
        keyExtractor={(_, i) => String(i)}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={(e) => {
          const i = Math.round(e.nativeEvent.contentOffset.x / SCREEN_W);
          setIndex(i);
        }}
        renderItem={({ item }) => (
          <View style={[styles.slide, { width: SCREEN_W }]}>
            <Text style={styles.emoji}>{item.emoji}</Text>
            <Text style={styles.title}>{item.title}</Text>
            <Text style={styles.body}>{item.body}</Text>
          </View>
        )}
      />

      <View style={styles.dots}>
        {SLIDES.map((_, i) => (
          <View key={i} style={[styles.dot, i === index && styles.dotActive]} />
        ))}
      </View>

      <View style={styles.footer}>
        <Pressable style={styles.primary} onPress={next}>
          <Text style={styles.primaryText}>{index === SLIDES.length - 1 ? 'Create account' : 'Next'}</Text>
        </Pressable>
        {index === SLIDES.length - 1 && (
          <Pressable onPress={async () => { await markOnboardingSeen(); router.replace('/auth/sign-in'); }} style={styles.signInLink}>
            <Text style={styles.signInLinkText}>Already have an account? Sign in</Text>
          </Pressable>
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Theme.colors.bg },
  skipRow: { flexDirection: 'row', justifyContent: 'flex-end', paddingHorizontal: Theme.spacing.xxl, paddingTop: Theme.spacing.sm },
  skip: { padding: Theme.spacing.sm },
  skipText: { color: Theme.colors.textMuted, fontSize: Theme.fontSize.md, fontWeight: '500' },
  slide: { padding: Theme.spacing.xxl, justifyContent: 'center', alignItems: 'center', flex: 1 },
  emoji: { fontSize: 80, marginBottom: Theme.spacing.xxl },
  title: { fontSize: Theme.fontSize.xxxl, fontWeight: '700', textAlign: 'center', color: Theme.colors.text, marginBottom: Theme.spacing.lg },
  body: { fontSize: Theme.fontSize.lg, textAlign: 'center', color: Theme.colors.textMuted, lineHeight: 24, paddingHorizontal: Theme.spacing.lg },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 8, paddingVertical: Theme.spacing.lg },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: Theme.colors.borderStrong },
  dotActive: { backgroundColor: Theme.colors.primary, width: 24 },
  footer: { padding: Theme.spacing.xxl, gap: Theme.spacing.md },
  primary: { backgroundColor: Theme.colors.primary, padding: Theme.spacing.lg, borderRadius: Theme.radius.lg, alignItems: 'center' },
  primaryText: { color: Theme.colors.primaryText, fontWeight: '700', fontSize: Theme.fontSize.lg },
  signInLink: { alignItems: 'center', padding: Theme.spacing.sm },
  signInLinkText: { color: Theme.colors.link, fontSize: Theme.fontSize.base, fontWeight: '500' },
});
