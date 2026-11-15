import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { track } from '@/lib/analytics';
import { useAuth } from '@/lib/auth';
import { ask, friendlyReason } from '@/lib/advisor/runtime';
import type { ChatMessage } from '@/modules/apple-foundation-models';

/**
 * The tutor, at the moment you need it — not in a tab you have to remember.
 *
 * A blank chat screen makes you retype the context you were just looking at,
 * which is the wrong shape for someone who is stuck. This takes a SEED
 * describing what the learner is looking at, so the model already knows the
 * question, the answer, the topic or the score before a word is typed.
 *
 * ONE component, several placements. Four near-identical chat panels would have
 * drifted apart within a month.
 *
 * The seed is sent as the opening turn, NOT prefixed onto every message.
 * Repeating the context on each turn makes the model answer about the topic in
 * general instead of about what was actually just asked.
 */

export type TutorPrompt = { label: string; text: string };

export function InlineTutor({
  seed,
  prompts,
  title = 'Ask the tutor',
  where,
}: {
  /** What the learner is looking at. Sent once, as the opening turn. */
  seed: string;
  prompts: TutorPrompt[];
  title?: string;
  /** For analytics — which of the four placements this is. */
  where: string;
}) {
  const { isPro } = useAuth();
  const [open, setOpen] = useState(false);
  const [turns, setTurns] = useState<{ role: 'user' | 'assistant'; content: string }[]>([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [reason, setReason] = useState<string | null>(null);

  const send = async (text: string) => {
    if (!text.trim() || busy) return;
    setBusy(true);
    setInput('');
    const nextTurns = [...turns, { role: 'user' as const, content: text }];
    setTurns(nextTurns);
    track('tutor_ask', { where, is_pro: isPro });

    const messages: ChatMessage[] = [
      { role: 'user', content: seed },
      ...nextTurns.map((t) => ({ role: t.role, content: t.content })),
    ];
    const res = await ask(messages, isPro);
    setBusy(false);
    if (res.reason && res.reason !== 'free_limit_reached') {
      setReason(friendlyReason(res.reason));
      return;
    }
    setReason(null);
    setTurns((t) => [...t, { role: 'assistant', content: res.content }]);
  };

  if (!open) {
    return (
      <Pressable testID={`tutor-open-${where}`} style={styles.opener} onPress={() => setOpen(true)}>
        <Text style={styles.openerTitle}>🧠 {title}</Text>
        <Text style={styles.openerSub}>
          On-device tutor, available in the iPhone and iPad app only
        </Text>
      </Pressable>
    );
  }

  return (
    <View style={styles.root}>
      <View style={styles.head}>
        <Text style={styles.headTitle}>🧠 {title}</Text>
        <Pressable onPress={() => setOpen(false)} hitSlop={10}>
          <Text style={styles.close}>Close</Text>
        </Pressable>
      </View>

      {turns.map((t, i) => (
        <View key={i} style={[styles.bubble, t.role === 'user' ? styles.user : styles.assistant]}>
          <Text style={t.role === 'user' ? styles.userText : styles.assistantText}>{t.content}</Text>
        </View>
      ))}

      {busy && <ActivityIndicator style={{ marginVertical: 10 }} color="#0f172a" />}
      {reason && <Text style={styles.reason}>{reason}</Text>}

      {/* One-tap prompts for the things people actually say when stuck. */}
      {!busy && (
        <View style={styles.prompts}>
          {prompts.map((p) => (
            <Pressable key={p.label} style={styles.prompt} onPress={() => void send(p.text)}>
              <Text style={styles.promptText}>{p.label}</Text>
            </Pressable>
          ))}
        </View>
      )}

      <View style={styles.inputRow}>
        <TextInput
          testID={`tutor-input-${where}`}
          style={styles.input}
          value={input}
          onChangeText={setInput}
          placeholder="Ask anything about this…"
          editable={!busy}
          onSubmitEditing={() => void send(input)}
          returnKeyType="send"
        />
        <Pressable
          style={[styles.send, (!input.trim() || busy) && styles.sendOff]}
          disabled={!input.trim() || busy}
          onPress={() => void send(input)}>
          <Text style={styles.sendText}>Ask</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  opener: {
    padding: 14, borderRadius: 12, backgroundColor: '#eff6ff',
    borderWidth: 1, borderColor: '#bfdbfe', gap: 2,
  },
  openerTitle: { fontSize: 15, fontWeight: '700', color: '#1e40af' },
  openerSub: { fontSize: 12, color: '#1e3a8a' },
  root: {
    padding: 14, borderRadius: 12, backgroundColor: '#f8fafc',
    borderWidth: 1, borderColor: '#cbd5e1', gap: 8,
  },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  headTitle: { fontSize: 15, fontWeight: '700', color: '#0f172a' },
  close: { fontSize: 13, fontWeight: '600', color: '#2563eb' },
  bubble: { padding: 11, borderRadius: 10, maxWidth: '92%' },
  user: { alignSelf: 'flex-end', backgroundColor: '#0f172a' },
  assistant: { alignSelf: 'flex-start', backgroundColor: '#fff', borderWidth: 1, borderColor: '#e2e8f0' },
  userText: { color: '#fff', fontSize: 14, lineHeight: 20 },
  assistantText: { color: '#0f172a', fontSize: 14, lineHeight: 20 },
  reason: { fontSize: 13, color: '#b45309', lineHeight: 19 },
  prompts: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  prompt: {
    paddingHorizontal: 11, paddingVertical: 7, borderRadius: 999,
    backgroundColor: '#fff', borderWidth: 1, borderColor: '#cbd5e1',
  },
  promptText: { fontSize: 12, fontWeight: '600', color: '#0f172a' },
  inputRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  input: {
    flex: 1, borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 10,
    paddingHorizontal: 11, paddingVertical: 9, fontSize: 14, backgroundColor: '#fff',
  },
  send: { paddingHorizontal: 15, paddingVertical: 10, borderRadius: 10, backgroundColor: '#0f172a' },
  sendOff: { backgroundColor: '#cbd5e1' },
  sendText: { color: '#fff', fontWeight: '700', fontSize: 14 },
});
