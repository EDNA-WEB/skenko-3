import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, Share, StyleSheet, TextInput, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { Copy, Share2, FileText, Languages } from 'lucide-react-native';
import { C, F, isDark } from '../theme';
import { Header, T } from '../components/ui';
import { nav } from '../nav';
import { createOffice, nextName } from '../files';
import { identifyLanguage, translate } from '../../modules/skenko-native';
import { LANG, tr } from '../i18n';

let data = { text: '', translate: false };
/** Otvorí výsledok rozpoznania textu (prípadne rovno s prekladom). */
export function showOcr(text: string, withTranslate = false) {
  data = { text, translate: withTranslate };
  nav.push({ name: 'ocrResult' });
}

const LANGS: [string, string][] = [
  ['sk', 'Slovenčina'],
  ['cs', 'Čeština'],
  ['en', 'English'],
  ['de', 'Deutsch'],
  ['hu', 'Magyar'],
  ['pl', 'Polski'],
  ['uk', 'Українська'],
  ['es', 'Español'],
  ['fr', 'Français'],
  ['it', 'Italiano'],
];
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export default function OcrResult() {
  const [text, setText] = useState(data.text);
  const [target, setTarget] = useState<string | null>(null);
  const [src, setSrc] = useState<string | null>(null);
  const [out, setOut] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    identifyLanguage(text.slice(0, 1500))
      .then((l) => {
        setSrc(l);
        // prekladaj do jazyka appky; ak je text už v ňom, tak do angličtiny / slovenčiny
        const mine = LANG === 'en' ? 'en' : 'sk';
        if (data.translate) setTarget(l.split('-')[0] === mine ? (mine === 'en' ? 'sk' : 'en') : mine);
      })
      .catch(() => setSrc('und'));
  }, []);

  useEffect(() => {
    if (!target || !src) return;
    run(target);
  }, [target, src]);

  async function run(to: string) {
    if (!src || src === 'und') {
      setOut('');
      return Alert.alert('Preklad', 'Nepodarilo sa zistiť, v akom jazyku je text.');
    }
    if (src === to || src.split('-')[0] === to) {
      setOut(text);
      return;
    }
    setBusy(true);
    try {
      const paras = text.split(/\n{2,}/);
      const res = await translate(paras, src.split('-')[0], to);
      setOut(res.join('\n\n'));
    } catch (e: any) {
      Alert.alert('Preklad', `${tr('Preklad sa nepodaril.')}\n\n${String(e?.message ?? e)}\n\n${tr('Pri prvom preklade do jazyka sa stiahne jeho balíček (asi 30 MB), treba internet.')}`);
    } finally {
      setBusy(false);
    }
  }

  const shown = target ? out : text;
  const copy = async () => {
    await Clipboard.setStringAsync(shown);
    Alert.alert('Skopírované', 'Text je v schránke – môžeš ho vložiť kamkoľvek.');
  };
  const toDoc = () => {
    const html = shown
      .split(/\n{2,}/)
      .map((p) => `<p>${esc(p).replace(/\n/g, '<br>')}</p>`)
      .join('');
    const f = createOffice('text', nextName('text'), { html });
    nav.replace({ name: 'textEditor', id: f.id });
  };

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <Header title={target ? 'Preklad' : 'Rozpoznaný text'} sub={src && src !== 'und' ? `${tr('Jazyk textu')}: ${src.toUpperCase()}` : undefined} onBack={nav.back} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, flexShrink: 0, height: 50 }} contentContainerStyle={{ gap: 6, paddingHorizontal: 14, alignItems: 'center' }}>
        <Pressable onPress={() => setTarget(null)} style={[s.chip, !target && s.chipOn]}>
          <T style={[s.chipT, !target && { color: '#111' }]}>Originál</T>
        </Pressable>
        {LANGS.map(([k, l]) => (
          <Pressable key={k} onPress={() => setTarget(k)} style={[s.chip, target === k && s.chipOn]}>
            <Languages size={14} color={target === k ? '#111' : C.ink2} />
            <T style={[s.chipT, target === k && { color: '#111' }]}>{l}</T>
          </Pressable>
        ))}
      </ScrollView>
      {busy ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 }}>
          <ActivityIndicator color={C.y} size="large" />
          <T style={{ color: C.mute, textAlign: 'center', paddingHorizontal: 30 }}>Prekladám v telefóne… pri prvom použití jazyka sa sťahuje jeho balíček.</T>
        </View>
      ) : (
        <TextInput
          multiline
          value={shown}
          onChangeText={(v) => (target ? setOut(v) : setText(v))}
          style={[s.text, { color: C.ink, backgroundColor: C.card, borderColor: C.line }]}
          textAlignVertical="top"
          placeholder={tr('Na fotke som nenašiel žiadny text.')}
          placeholderTextColor={C.mute}
        />
      )}
      <View style={[s.bar, { borderTopColor: C.line, backgroundColor: C.bg }]}>
        {[
          ['Kopírovať', Copy, copy],
          ['Zdieľať', Share2, () => Share.share({ message: shown })],
          ['Do dokumentu', FileText, toDoc],
        ].map(([l, I, on]: any) => (
          <Pressable key={l} onPress={on} disabled={!shown || busy} style={({ pressed }) => [s.btn, { backgroundColor: isDark ? '#2A2C2F' : '#F6F7F9' }, pressed && { opacity: 0.7 }]}>
            <I size={20} color={C.ink} />
            <T style={{ fontFamily: F.b, fontSize: 13 }}>{l}</T>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, height: 36, borderRadius: 18, backgroundColor: 'rgba(127,127,127,.12)' },
  chipOn: { backgroundColor: '#FFCC1A' },
  chipT: { fontFamily: F.sb, fontSize: 13.5, color: C.ink2 },
  text: { flex: 1, margin: 14, padding: 16, borderRadius: 18, borderWidth: 1, fontSize: 16, lineHeight: 24, fontFamily: F.r },
  bar: { flexDirection: 'row', gap: 10, padding: 14, borderTopWidth: 1 },
  btn: { flex: 1, height: 64, borderRadius: 16, alignItems: 'center', justifyContent: 'center', gap: 4 },
});
