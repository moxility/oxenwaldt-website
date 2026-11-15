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
    title: 'Learn ArchiMate 3.2 anywhere',
    body: 'Original-language multiple-choice questions across the whole language — layers, elements, relationships, and viewpoints. New content lands continuously.',
  },
  {
    emoji: '🧠',
    title: 'Explanations with citations',
    body: 'Every answer explains why it is right and cites the ArchiMate 3.2 section it comes from. The AI tutor runs on-device with Apple Intelligence, so it is only in the iPhone and iPad app.',
  },
  {
    emoji: '📊',
    title: 'See your progress',
    body: 'Points, daily streak, accuracy per topic, completion. The app surfaces your weakest topics so you can focus where it matters.',
  },
  {
    emoji: '⏱️',
    title: 'Practise against the clock',
    body: 'Mock exam mode gives you 40 questions in 60 minutes, so you get used to answering under exam-style time pressure.',
  },
  {
    emoji: '🎯',
    title: 'Free in your browser',
    body: 'A free account covers every topic up to a daily question limit. Pro removes the limit and adds mock exams; Pro and its trial are offered in the iPhone app only, not in the browser.',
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
