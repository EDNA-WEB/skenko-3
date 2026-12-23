import React, { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { T } from './ui';
import { logError, shareCrashReport } from '../crashlog';
import { nav } from '../nav';

/**
 * Stráži načítanie webového editora: ak do 15 s nepošle „ready“ alebo spadne, namiesto
 * nekonečného načítavania / bielej obrazovky ukáže hlásenie s možnosťou skúsiť znova.
 */
export function useEditorGuard(kind: string, accent: string) {
  const [attempt, setAttempt] = useState(0);
  const [failed, setFailed] = useState<string | null>(null);
  const ready = useRef(false);
  const lastErr = useRef<string | null>(null);

  useEffect(() => {
    ready.current = false;
    const t = setTimeout(() => {
      if (!ready.current) {
        logError(new Error(`Editor ${kind} sa nenačítal do 15 s${lastErr.current ? ` – ${lastErr.current}` : ''}`), { where: `editor-${kind}` });
        setFailed(lastErr.current ?? '');
      }
    }, 15000);
    return () => clearTimeout(t);
  }, [attempt]);

  /** Vráti true, ak správu spracoval strážca. */
  function handle(m: any): boolean {
    if (m?.type === 'ready') {
      ready.current = true;
      return false;
    }
    if (m?.type === 'jsError') {
      lastErr.current = String(m.msg ?? '').slice(0, 300);
      logError({ message: `[${kind}] ${m.msg}`, stack: `WebView: ${m.ua ?? '?'}\n${m.src ?? ''}\n${m.stack ?? ''}` }, { where: `editor-${kind}` });
      return true;
    }
    return false;
  }

  const overlay =
    failed === null ? null : (
      <View style={[StyleSheet.absoluteFill, st.wrap]}>
        <View style={[st.badge, { backgroundColor: accent }]}>
          <T style={st.badgeT}>!</T>
        </View>
        <T style={st.title}>Editor sa nepodarilo načítať</T>
        <T style={st.text}>Skús to znova. Ak sa to opakuje, aktualizuj v Obchode Play aplikáciu „Android System WebView“ a pošli nám popis chyby.</T>
        {!!failed && <T style={st.err}>{failed}</T>}
        <Pressable
          style={[st.btn, { backgroundColor: accent }]}
          onPress={() => {
            setFailed(null);
            lastErr.current = null;
            setAttempt((a) => a + 1);
          }}
        >
          <T style={st.btnT}>Skúsiť znova</T>
        </Pressable>
        <Pressable style={st.btn2} onPress={() => shareCrashReport()}>
          <T style={st.btn2T}>Poslať popis chyby</T>
        </Pressable>
        <Pressable style={st.btn2} onPress={() => nav.back()}>
          <T style={st.btn2T}>Späť</T>
        </Pressable>
      </View>
    );

  return { key: `w${attempt}`, handle, overlay };
}

const st = StyleSheet.create({
  wrap: { backgroundColor: '#F4F5F8', alignItems: 'center', justifyContent: 'center', padding: 28 },
  badge: { width: 56, height: 56, borderRadius: 18, alignItems: 'center', justifyContent: 'center', marginBottom: 16 },
  badgeT: { color: '#fff', fontSize: 28, fontWeight: '800' },
  title: { fontSize: 19, fontWeight: '800', color: '#14161B', textAlign: 'center' },
  text: { fontSize: 14.5, color: '#5B6170', textAlign: 'center', marginTop: 8, lineHeight: 21 },
  err: { fontSize: 12, color: '#8A90A0', textAlign: 'center', marginTop: 10 },
  btn: { marginTop: 22, borderRadius: 14, paddingVertical: 13, paddingHorizontal: 26, minWidth: 220, alignItems: 'center' },
  btnT: { color: '#fff', fontWeight: '700', fontSize: 15.5 },
  btn2: { marginTop: 8, paddingVertical: 10, paddingHorizontal: 20, minWidth: 220, alignItems: 'center' },
  btn2T: { color: '#2A2F3A', fontWeight: '600', fontSize: 15 },
});
