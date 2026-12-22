import React, { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import {
  ScanLine, Images, ScanText, Signature, FormInput, Highlighter, Combine, Scissors, RotateCw, FileText, Sheet, FileType2, FolderOpen, File as FileIc,
} from 'lucide-react-native';
import { C, F, isDark } from '../theme';
import { ActionSheet, SheetItem, T } from '../components/ui';
import { MODULES } from '../modules';
import { docText, getDocs } from '../store';
import { nav, pickPdfs, scanNew, withBusy } from '../nav';
import { createFromScans, importPdf, mergeNew } from '../pdf';
import { queueOcr } from '../ocr';
import { openEditor } from './PdfHome';
import { importDocx } from './TextHome';
import { importSheet } from './SheetsHome';
import { createOffice } from '../files';
import { LOCALE, tr } from '../i18n';

type Tool = { l: string; I: typeof ScanLine; on: () => void };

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

  const groups: { title: string; color: string; tools: Tool[] }[] = [
    {
      title: 'Skenovanie',
      color: MODULES.scan.color,
      tools: [
        { l: 'Sken do PDF', I: ScanLine, on: () => scanNew() },
        { l: 'Fotky do PDF', I: Images, on: photos },
        { l: 'Rozpoznať text', I: ScanText, on: ocr },
      ],
    },
    {
      title: 'PDF',
      color: MODULES.pdf.color,
      tools: [
        { l: 'Podpísať', I: Signature, on: edit('sign') },
        { l: 'Vyplniť formulár', I: FormInput, on: edit('form') },
        { l: 'Zvýrazniť', I: Highlighter, on: edit('hl') },
        { l: 'Spojiť PDF', I: Combine, on: merge },
        { l: 'Vybrať strany', I: Scissors, on: pages },
        { l: 'Otočiť strany', I: RotateCw, on: pages },
      ],
    },
    {
      title: 'Prevod',
      color: MODULES.text.color,
      tools: [
        { l: 'Word do PDF', I: FileText, on: () => importDocx('pdf') },
        { l: 'Excel do PDF', I: Sheet, on: () => importSheet('pdf') },
        { l: 'PDF do textu', I: FileType2, on: toText },
      ],
    },
  ];

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <ScrollView contentContainerStyle={{ paddingBottom: 140 }} showsVerticalScrollIndicator={false}>
        <T style={s.h1}>Nástroje</T>
        <T style={s.sub}>Všetko, čo SKENKO dokáže, na jednom mieste.</T>
        {groups.map((g) => (
          <View key={g.title} style={{ marginTop: 18 }}>
            <View style={s.gHead}>
              <View style={[s.dot, { backgroundColor: g.color }]} />
              <T style={s.gT}>{g.title}</T>
            </View>
            <View style={s.grid}>
              {g.tools.map((t) => (
                <Pressable
                  key={t.l}
                  onPress={t.on}
                  style={({ pressed }) => [s.tile, { backgroundColor: C.card, borderColor: C.line }, pressed && { transform: [{ scale: 0.96 }], backgroundColor: C.soft }]}
                >
                  <View style={[s.ic, { backgroundColor: g.color + (isDark ? '2E' : '1F') }]}>
                    <t.I size={22} color={g.color === MODULES.scan.color && !isDark ? '#B88A00' : g.color} strokeWidth={2.1} />
                  </View>
                  <T style={s.tT} numberOfLines={2}>
                    {t.l}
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
  h1: { fontFamily: F.xb, fontSize: 28, paddingHorizontal: 20, paddingTop: 18 },
  sub: { color: C.mute, fontSize: 14, paddingHorizontal: 20, marginTop: 4 },
  gHead: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 20, marginBottom: 10 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  gT: { fontFamily: F.b, fontSize: 15 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, paddingHorizontal: 16 },
  tile: { width: '30.9%', aspectRatio: 1, borderRadius: 20, borderWidth: 1, alignItems: 'center', justifyContent: 'center', gap: 10, padding: 8 },
  ic: { width: 46, height: 46, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  tT: { fontFamily: F.sb, fontSize: 12.5, textAlign: 'center' },
});
