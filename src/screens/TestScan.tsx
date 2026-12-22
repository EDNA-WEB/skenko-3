import React, { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import * as Sharing from 'expo-sharing';
import * as Print from 'expo-print';
import { File, Paths } from 'expo-file-system';
import { Minus, Plus, Printer, ScanLine, Sheet, Trash2, ChevronDown, ChevronUp } from 'lucide-react-native';
import { C, F, isDark } from '../theme';
import { Header, T } from '../components/ui';
import { nav, withBusy } from '../nav';
import { startScan, takeOmr } from '../scanSession';
import { TestResult, answerSheetPdf, score } from '../omr';
import { createOffice } from '../files';
import { LOCALE, tr } from '../i18n';

type State = { n: number; key: string[]; results: TestResult[] };
const store = new File(Paths.document, 'skenko-test.json');
function load(): State {
  try {
    if (store.exists) return JSON.parse(store.textSync());
  } catch {}
  return { n: 20, key: [], results: [] };
}
function save(s: State) {
  try {
    if (!store.exists) store.create();
    store.write(JSON.stringify(s));
  } catch {}
}

const G = '#1D9A5B';

export default function TestScan() {
  const [st, setSt] = useState<State>(load);
  const [open, setOpen] = useState<number | null>(null);
  const set = (p: Partial<State>) =>
    setSt((s) => {
      const n = { ...s, ...p };
      save(n);
      return n;
    });
  const key = Array.from({ length: st.n }, (_, i) => st.key[i] ?? '');
  const filled = key.filter(Boolean).length;

  async function printSheet() {
    await withBusy('Pripravujem hárok…', async () => {
      const uri = await answerSheetPdf(st.n, tr('Test – hárok odpovedí'));
      try {
        await Print.printAsync({ uri });
      } catch {
        await Sharing.shareAsync(uri, { mimeType: 'application/pdf' });
      }
    });
  }
  async function shareSheet() {
    await withBusy('Pripravujem hárok…', async () => {
      const uri = await answerSheetPdf(st.n, tr('Test – hárok odpovedí'));
      await Sharing.shareAsync(uri, { mimeType: 'application/pdf' });
    });
  }
  async function scanSheets() {
    if (!filled) return Alert.alert('Sken testov', 'Najprv zadaj správne odpovede.');
    const imgs = await startScan({ omr: st.n, filter: 'auto', title: 'Odfoť celý hárok so štyrmi štvorčekmi v rohoch' });
    const ans = takeOmr();
    for (const u of imgs ?? [])
      try {
        new File(u).delete();
      } catch {}
    if (!ans.length) return;
    set({ results: [...st.results, ...ans.map((a) => ({ answers: a, at: Date.now() }))] });
  }
  function toSheet() {
    const head = [tr('Hárok'), tr('Body'), tr('Max'), '%', ...key.map((_, i) => String(i + 1))];
    const cells: Record<string, any> = {};
    head.forEach((h, c) => (cells[`0,${c}`] = { v: h, s: { b: true, fill: '#1F6E43', color: '#FFFFFF', ha: 'center' } }));
    cells['1,0'] = { v: tr('Správne'), s: { b: true } };
    key.forEach((k, i) => (cells[`1,${i + 4}`] = { v: k, s: { b: true, ha: 'center', fill: '#E5F6EC' } }));
    st.results.forEach((r, j) => {
      const sc = score(r.answers, key);
      const row = j + 2;
      cells[`${row},0`] = { v: `${tr('Hárok')} ${j + 1}` };
      cells[`${row},1`] = { v: String(sc.ok) };
      cells[`${row},2`] = { v: String(sc.max) };
      cells[`${row},3`] = { v: `${sc.pct} %` };
      r.answers.forEach((a, i) => (cells[`${row},${i + 4}`] = { v: a || '–', s: { ha: 'center', ...(key[i] && a !== key[i] ? { color: '#D84343', b: true } : {}) } }));
    });
    const colW: Record<number, number> = { 0: 90, 1: 54, 2: 54, 3: 60 };
    key.forEach((_, i) => (colW[i + 4] = 34));
    const name = `${tr('Výsledky testu')} ${new Date().toLocaleDateString(LOCALE)}`;
    const f = createOffice('sheets', name, { wb: { sheets: [{ name: tr('Výsledky'), cells, colW, freeze: { r: 2, c: 1 } }], active: 0 } });
    nav.push({ name: 'sheetEditor', id: f.id });
  }

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <Header title="Sken testov" sub="Vytlač hárok, odfoť vyplnené a appka ich opraví" onBack={nav.back} />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 60, gap: 16 }}>
        <View style={[s.card, { backgroundColor: C.card, borderColor: C.line }]}>
          <T style={s.h}>1. Počet otázok</T>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 18, marginTop: 10 }}>
            <Pressable style={[s.step, { backgroundColor: C.soft }]} onPress={() => set({ n: Math.max(5, st.n - 5) })}>
              <Minus size={20} color={C.ink} />
            </Pressable>
            <T style={{ fontFamily: F.xb, fontSize: 28, minWidth: 50, textAlign: 'center' }}>{st.n}</T>
            <Pressable style={[s.step, { backgroundColor: C.soft }]} onPress={() => set({ n: Math.min(60, st.n + 5) })}>
              <Plus size={20} color={C.ink} />
            </Pressable>
            <T style={{ color: C.mute, flex: 1, fontSize: 12.5 }}>každá otázka má odpovede A, B, C, D</T>
          </View>
        </View>

        <View style={[s.card, { backgroundColor: C.card, borderColor: C.line }]}>
          <T style={s.h}>2. Správne odpovede</T>
          <T style={{ color: C.mute, fontSize: 12.5, marginTop: 2 }}>{`${tr('Zadané')}: ${filled} / ${st.n}`}</T>
          <View style={{ marginTop: 8 }}>
            {key.map((k, i) => (
              <View key={i} style={s.krow}>
                <T style={{ fontFamily: F.b, width: 34, color: C.ink2 }}>{i + 1}.</T>
                {['A', 'B', 'C', 'D'].map((L) => (
                  <Pressable
                    key={L}
                    onPress={() => {
                      const nk = [...key];
                      nk[i] = nk[i] === L ? '' : L;
                      set({ key: nk });
                    }}
                    style={[s.bub, { borderColor: k === L ? G : C.line, backgroundColor: k === L ? G : 'transparent' }]}
                  >
                    <T style={{ fontFamily: F.b, color: k === L ? '#fff' : C.ink2 }}>{L}</T>
                  </Pressable>
                ))}
              </View>
            ))}
          </View>
        </View>

        <View style={[s.card, { backgroundColor: C.card, borderColor: C.line }]}>
          <T style={s.h}>3. Hárok odpovedí</T>
          <T style={{ color: C.mute, fontSize: 12.5, marginTop: 2, lineHeight: 18 }}>Vytlač ho pre každého žiaka. Štvorčeky v rohoch nezakrývaj – podľa nich appka nájde krúžky.</T>
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
            <Pressable onPress={printSheet} style={[s.btn, { backgroundColor: C.inv }]}>
              <Printer size={18} color="#fff" />
              <T style={{ fontFamily: F.b, color: '#fff' }}>Vytlačiť</T>
            </Pressable>
            <Pressable onPress={shareSheet} style={[s.btn, { backgroundColor: C.soft }]}>
              <T style={{ fontFamily: F.b }}>Uložiť PDF</T>
            </Pressable>
          </View>
        </View>

        <Pressable onPress={scanSheets} style={({ pressed }) => [s.big, pressed && { opacity: 0.85 }]}>
          <ScanLine size={22} color="#111" strokeWidth={2.3} />
          <T style={{ fontFamily: F.xb, fontSize: 16, color: '#111' }}>4. Skenovať vyplnené hárky</T>
        </Pressable>

        {st.results.length > 0 && (
          <View style={[s.card, { backgroundColor: C.card, borderColor: C.line }]}>
            <T style={s.h}>Výsledky</T>
            {st.results.map((r, j) => {
              const sc = score(r.answers, key);
              const wrong = key.map((k, i) => (k && r.answers[i] !== k ? i : -1)).filter((i) => i >= 0);
              return (
                <View key={j} style={{ borderBottomWidth: 1, borderBottomColor: C.line, paddingVertical: 10 }}>
                  <Pressable onPress={() => setOpen(open === j ? null : j)} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                    <T style={{ fontFamily: F.b, flex: 1 }}>{`${tr('Hárok')} ${j + 1}`}</T>
                    <T style={{ fontFamily: F.xb, color: sc.pct >= 50 ? G : C.red }}>{`${sc.ok} / ${sc.max} · ${sc.pct} %`}</T>
                    {open === j ? <ChevronUp size={18} color={C.mute} /> : <ChevronDown size={18} color={C.mute} />}
                  </Pressable>
                  {open === j && (
                    <T style={{ color: C.ink2, marginTop: 6, fontSize: 13, lineHeight: 19 }}>
                      {wrong.length
                        ? wrong.map((i) => `${i + 1}. ${r.answers[i] === '*' ? tr('viac krúžkov') : r.answers[i] || tr('nevyplnené')} → ${key[i]}`).join('\n')
                        : tr('Všetko správne')}
                    </T>
                  )}
                </View>
              );
            })}
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
              <Pressable onPress={toSheet} style={[s.btn, { backgroundColor: G }]}>
                <Sheet size={18} color="#fff" />
                <T style={{ fontFamily: F.b, color: '#fff' }}>Do tabuľky</T>
              </Pressable>
              <Pressable
                onPress={() =>
                  Alert.alert('Vymazať výsledky?', '', [
                    { text: 'Nie' },
                    { text: 'Vymazať', style: 'destructive', onPress: () => set({ results: [] }) },
                  ])
                }
                style={[s.btn, { backgroundColor: isDark ? '#3A1F21' : '#FDECEC' }]}
              >
                <Trash2 size={18} color={C.red} />
                <T style={{ fontFamily: F.b, color: C.red }}>Vymazať</T>
              </Pressable>
            </View>
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  card: { borderRadius: 20, borderWidth: 1, padding: 16 },
  h: { fontFamily: F.xb, fontSize: 16 },
  step: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  krow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 5 },
  bub: { width: 40, height: 40, borderRadius: 20, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  btn: { flex: 1, height: 48, borderRadius: 14, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center' },
  big: { height: 60, borderRadius: 18, backgroundColor: '#FFCC1A', flexDirection: 'row', gap: 10, alignItems: 'center', justifyContent: 'center' },
});
