import React, { useRef, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import {
  ScanLine, IdCard, Presentation, ClipboardCheck, BookOpen, ScanText, Layers, FileText, FileOutput, Sheet, Images, FileInput, FileType2,
  PencilOff, NotebookPen, Languages, SquareUser, Receipt, WandSparkles, Stamp, Grid2x2, Droplet, Type, Signature, FormInput, Highlighter, Combine, Scissors, RotateCw,
  FolderOpen, File as FileIc,
} from 'lucide-react-native';
import { C, F, isDark } from '../theme';
import { ActionSheet, SheetItem, T } from '../components/ui';
import { MODULES } from '../modules';
import { docText, getDocs } from '../store';
import { nav, pickPdfs, withBusy } from '../nav';
import { createFromScans, importPdf, mergeNew } from '../pdf';
import { queueOcr } from '../ocr';
import { openEditor } from './PdfHome';
import { importDocx } from './TextHome';
import { importSheet } from './SheetsHome';
import { createOffice } from '../files';
import { ScanMode, runScan } from '../scanTools';
import { startScan } from '../scanSession';
import { LOCALE, tr } from '../i18n';

const Y = '#E8B400', R = '#E5383B', B = '#2F6FE4', G = '#1D9A5B', P = '#8B5CF6', O = '#F2762E', K = '#D9468F', TQ = '#0EA5A4';
type Tile = [string, any, string, () => void];

export default function ToolsHub() {
  const [sheet, setSheet] = useState<{ title: string; items: SheetItem[] } | null>(null);

  /** Na ktorom PDF? – posledné súbory alebo z telefónu. */
  function choose(title: string, then: (id: string) => void) {
    const recent = getDocs()
      .slice()
      .sort((a, b) => b.updated - a.updated)
      .slice(0, 5);
    setSheet({
      title,
      items: [
        {
          label: 'Vybrať PDF z telefónu…',
          icon: <FolderOpen size={20} color={MODULES.pdf.color} />,
          onPress: async () => {
            const a = await pickPdfs(false);
            if (!a.length) return;
            const d = await withBusy('Otváram PDF…', () => importPdf(a[0].uri, a[0].name));
            if (d) then(d.id);
          },
        },
        {
          label: 'Naskenovať papier',
          icon: <ScanLine size={20} color={MODULES.scan.color === '#FFCC1A' ? '#B88A00' : MODULES.scan.color} />,
          onPress: async () => {
            const imgs = await startScan();
            if (!imgs?.length) return;
            const d = await withBusy('Ukladám dokument…', () => createFromScans(imgs));
            if (d) then(d.id);
          },
        },
        ...recent.map((d) => ({ label: d.name, icon: <FileIc size={20} color={C.ink} />, onPress: () => then(d.id) })),
      ],
    });
  }
  const edit = (t: string) => () => choose('Ktoré PDF chceš upraviť?', (id) => openEditor(id, t));
  const pages = () =>
    choose('Ktoré PDF?', (id) => {
      nav.setToolsDoc(id);
      nav.push({ name: 'scanTools' });
    });

  const photos = async () => {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsMultipleSelection: true, quality: 0.85, orderedSelection: true });
    if (r.canceled || !r.assets.length) return;
    const d = await withBusy('Vytváram PDF…', () => createFromScans(r.assets.map((a) => a.uri), tr(`PDF z fotiek ${new Date().toLocaleDateString(LOCALE)}`), 'import'));
    if (d) openEditor(d.id);
  };
  const merge = async () => {
    const a = await pickPdfs(true);
    if (!a.length) return;
    if (a.length < 2) return Alert.alert('Spojiť PDF', 'Vyber aspoň dva PDF súbory (podrž prst na súbore a označ ďalšie).');
    const d = await withBusy('Spájam PDF…', () => mergeNew(a.map((x) => ({ uri: x.uri, name: x.name }))));
    if (d) openEditor(d.id);
  };
  const ocr = () =>
    choose('V ktorom PDF rozpoznať text?', (id) => {
      queueOcr(id);
      Alert.alert('Rozpoznávam text', 'Beží na pozadí. Potom budeš môcť v PDF hľadať a kopírovať text.');
    });
  const toText = () =>
    choose('Z ktorého PDF vytiahnuť text?', (id) => {
      const d = getDocs().find((x) => x.id === id);
      if (!d) return;
      const text = docText(d).trim();
      if (d.ocr !== 'done' || !text) {
        queueOcr(id);
        return Alert.alert('Rozpoznávam text', 'Text z PDF ešte nie je rozpoznaný. Beží to na pozadí – skús to znova o chvíľu.');
      }
      const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
      const html = text
        .split(/\n{2,}/)
        .map((p) => `<p>${esc(p).replace(/\n/g, '<br>')}</p>`)
        .join('');
      const f = createOffice('text', d.name, { html });
      nav.push({ name: 'textEditor', id: f.id });
    });

  const m = (k: ScanMode) => () => runScan(k);
  const push = (name: 'testScan' | 'idPhoto') => () => nav.push({ name });
  const signStamp = () =>
    setSheet({
      title: 'Podpis a pečiatka',
      items: [
        { label: 'Podpis prstom', icon: <Signature size={20} color={R} />, onPress: () => setTimeout(edit('sign'), 250) },
        { label: 'Pečiatka z fotky', icon: <Stamp size={20} color={R} />, onPress: () => setTimeout(edit('stamp'), 250) },
      ],
    });
  const GROUPS: { t: string; tools: Tile[] }[] = [
    { t: 'Skenovanie', tools: [
      ['Univerzálny sken', ScanLine, Y, m('quick')], ['Občiansky a preukazy', IdCard, P, m('id')], ['Tabuľa a prezentácia', Presentation, O, m('board')], ['Sken testov', ClipboardCheck, G, push('testScan')],
      ['Kniha', BookOpen, TQ, m('book')], ['Rozpoznať text', ScanText, Y, m('text')], ['Viac strán naraz', Layers, '#6366F1', m('multi')],
    ] },
    { t: 'Konverzia', tools: [
      ['Na Word', FileText, B, m('word')], ['Na PDF', FileOutput, R, m('pdf')], ['Na Excel', Sheet, G, m('excel')], ['Na PowerPoint', Presentation, O, m('pptx')],
      ['Fotky do PDF', Images, R, photos], ['Word do PDF', FileInput, B, () => importDocx('pdf')], ['Excel do PDF', FileInput, G, () => importSheet('pdf')], ['PDF do textu', FileType2, B, toText],
    ] },
    { t: 'Študijné nástroje', tools: [
      ['Sken testov', ClipboardCheck, G, push('testScan')], ['Odstrániť poznámky', PencilOff, P, m('noink')], ['Zošit chýb', NotebookPen, B, m('mistakes')], ['Preložiť obrázok', Languages, B, m('translate')],
    ] },
    { t: 'Doklady a účtenky', tools: [
      ['Občiansky a preukazy', IdCard, P, m('id')], ['Fotka na doklad', SquareUser, K, push('idPhoto')], ['Účtenky do tabuľky', Receipt, G, m('receipts')],
    ] },
    { t: 'Úprava strany', tools: [
      ['Kúzelná guma', WandSparkles, P, edit('erase')], ['Odstrániť poznámky', PencilOff, P, m('noink')], ['Podpis a pečiatka', Stamp, R, signStamp], ['Mozaika', Grid2x2, K, edit('mosaic')],
      ['Vodotlač', Droplet, R, edit('watermark')], ['Upraviť text', Type, B, edit('retext')],
    ] },
    { t: 'PDF', tools: [
      ['Podpísať', Signature, R, edit('sign')], ['Vyplniť formulár', FormInput, R, edit('form')], ['Zvýrazniť', Highlighter, R, edit('hl')], ['Spojiť PDF', Combine, R, merge],
      ['Vybrať strany', Scissors, R, pages], ['Otočiť strany', RotateCw, R, pages],
    ] },
  ];
  const [active, setActive] = useState(0);
  const sc = useRef<any>(null);
  const ys = useRef<number[]>([]);
  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <T style={s.h1}>Nástroje</T>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 14, gap: 6, alignItems: 'center' }} style={{ flexGrow: 0, flexShrink: 0, height: 50, marginTop: 8 }}>
        {GROUPS.map((g, i) => (
          <Pressable
            key={g.t}
            onPress={() => {
              setActive(i);
              sc.current?.scrollTo({ y: (ys.current[i] ?? 0) - 6, animated: true });
            }}
            style={[s.chip, { backgroundColor: i === active ? (isDark ? 'rgba(255,204,26,.16)' : '#FFF3C4') : C.soft, borderColor: i === active ? (isDark ? '#5A4A12' : '#F5DC85') : C.line }]}
          >
            <T style={{ fontFamily: i === active ? F.b : F.sb, fontSize: 14, color: i === active ? C.ink : C.ink2 }}>{g.t}</T>
          </Pressable>
        ))}
      </ScrollView>
      <ScrollView
        ref={sc}
        contentContainerStyle={{ paddingBottom: 140 }}
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={32}
        onScroll={(e) => {
          const y = e.nativeEvent.contentOffset.y + 40;
          let a = 0;
          ys.current.forEach((v, i) => y >= v && (a = i));
          if (a !== active) setActive(a);
        }}
      >
        {GROUPS.map((g, gi) => (
          <View key={g.t} onLayout={(e) => (ys.current[gi] = e.nativeEvent.layout.y)} style={{ marginTop: gi ? 22 : 14 }}>
            <T style={s.gT}>{g.t}</T>
            <View style={[s.grid, { backgroundColor: C.card, borderColor: C.line }]}>
              {g.tools.map(([l, I, c, on]) => (
                <Pressable key={l} onPress={on} style={({ pressed }) => [s.tile, pressed && { opacity: 0.6 }]}>
                  <View style={[s.ic, { backgroundColor: c + (isDark ? '2B' : '1C') }]}>
                    <I size={23} color={c} strokeWidth={2.1} />
                  </View>
                  <T style={[s.tT, { color: C.ink2 }]} numberOfLines={2}>
                    {l}
                  </T>
                </Pressable>
              ))}
            </View>
          </View>
        ))}
      </ScrollView>
      <ActionSheet visible={!!sheet} onClose={() => setSheet(null)} title={sheet?.title} items={sheet?.items ?? []} />
    </View>
  );
}

const s = StyleSheet.create({
  h1: { fontFamily: F.xb, fontSize: 28, paddingHorizontal: 20, paddingTop: 16 },
  chip: { paddingHorizontal: 15, height: 38, borderRadius: 19, borderWidth: 1, justifyContent: 'center' },
  gT: { fontFamily: F.xb, fontSize: 17, paddingHorizontal: 20, marginBottom: 10 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: 16, borderRadius: 24, borderWidth: 1, paddingVertical: 8 },
  tile: { width: '25%', alignItems: 'center', gap: 8, paddingVertical: 10, paddingHorizontal: 3 },
  ic: { width: 50, height: 50, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  tT: { fontFamily: F.sb, fontSize: 12, textAlign: 'center', lineHeight: 15 },
});
