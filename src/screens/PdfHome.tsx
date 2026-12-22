import { tr, LOCALE } from '../i18n';
import React, { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import {
  BookOpen, Combine, FilePlus2, Highlighter, ImagePlus, MoreVertical, PenLine, RotateCw, Scissors, Signature, StickyNote, Type, ScanText, Images, File as FileIc, ScanLine, FileText,
  Share2, Pencil, Trash2, Layers, FolderOpen, Copy,
} from 'lucide-react-native';
import { C, F } from '../theme';
import { ActionSheet, Empty, PromptModal, SheetItem, T, Thumb } from '../components/ui';
import { ModuleHeader } from '../components/modui';
import { MODULES } from '../modules';
import { nav, pickPdfs, scanNew, sharePdf, withBusy } from '../nav';
import { Doc, deleteDoc, formatDate, formatSize, getDocs, pagesLabel, patchDoc, useStore } from '../store';
import { createBlank, createFromScans, duplicateDoc, importPdf, mergeNew } from '../pdf';
import { queueOcr } from '../ocr';
import { newTextDoc } from './TextHome';

const M = MODULES.pdf;
const RED = M.color;

export function openEditor(id: string, tool?: string) {
  nav.push({ name: 'pdfEditor', id, tool });
}

/** Vyber PDF z telefónu, ulož ho do SKENKO a otvor v editore. */
export async function openPdfFlow(tool?: string) {
  const assets = await pickPdfs(false);
  if (!assets.length) return;
  const a = assets[0];
  const d = await withBusy('Otváram PDF…', () => importPdf(a.uri, a.name));
  if (d) openEditor(d.id, tool);
}

export default function PdfHome() {
  const docs = useStore();
  const list = [...docs].sort((a, b) => b.updated - a.updated);
  const [sheet, setSheet] = useState<{ title: string; items: SheetItem[] } | null>(null);
  const [menu, setMenu] = useState<Doc | null>(null);
  const [rename, setRename] = useState<Doc | null>(null);
  const [blank, setBlank] = useState(false);

  /** Opýta sa, na ktorom PDF sa má nástroj použiť – posledné súbory alebo z telefónu. */
  function choose(title: string, then: (id: string) => void, phoneTool?: string) {
    const recent = getDocs()
      .slice()
      .sort((a, b) => b.updated - a.updated)
      .slice(0, 5);
    const items: SheetItem[] = [
      {
        label: 'Vybrať PDF z telefónu…',
        icon: <FolderOpen size={20} color={RED} />,
        onPress: async () => {
          const assets = await pickPdfs(false);
          if (!assets.length) return;
          const d = await withBusy('Otváram PDF…', () => importPdf(assets[0].uri, assets[0].name));
          if (d) then(d.id);
        },
      },
      ...recent.map((d) => ({ label: d.name, icon: <FileIc size={20} color={C.ink} />, onPress: () => then(d.id) })),
    ];
    setSheet({ title, items });
  }

  const tool = (t: string) => () => choose('Ktoré PDF chceš upraviť?', (id) => openEditor(id, t));
  const pages = () =>
    choose('Ktoré PDF?', (id) => {
      nav.setToolsDoc(id);
      nav.push({ name: 'scanTools' });
    });

  const create = () =>
    setSheet({
      title: 'Vytvoriť PDF',
      items: [
        {
          label: 'Z fotiek v galérii',
          icon: <Images size={20} color={RED} />,
          onPress: async () => {
            const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsMultipleSelection: true, quality: 0.85, orderedSelection: true });
            if (r.canceled || !r.assets.length) return;
            const d = await withBusy('Vytváram PDF…', () => createFromScans(r.assets.map((a) => a.uri), tr(`PDF z fotiek ${new Date().toLocaleDateString(LOCALE)}`), 'import'));
            if (d) openEditor(d.id);
          },
        },
        { label: 'Naskenovať papier', icon: <ScanLine size={20} color={RED} />, onPress: () => { nav.module('scan'); scanNew(); } },
        { label: 'Prázdne PDF (A4)', icon: <FilePlus2 size={20} color={RED} />, onPress: () => setBlank(true) },
        { label: 'Napísať dokument (SKENKO Text)', icon: <FileText size={20} color={MODULES.text.color} />, onPress: () => { nav.module('text'); newTextDoc(); } },
      ],
    });

  const merge = async () => {
    const assets = await pickPdfs(true);
    if (!assets.length) return;
    if (assets.length < 2) return Alert.alert('Spojiť PDF', 'Vyber aspoň dva PDF súbory (podrž prst na súbore a označ ďalšie).');
    const d = await withBusy('Spájam PDF…', () => mergeNew(assets.map((a) => ({ uri: a.uri, name: a.name }))));
    if (d) openEditor(d.id);
  };

  const big = [
    { label: 'Otvoriť PDF', sub: 'z telefónu alebo e-mailu', Icon: BookOpen, primary: true, on: () => openPdfFlow() },
    { label: 'Vytvoriť PDF', sub: 'z fotiek, skenu, prázdne', Icon: FilePlus2, on: create },
    { label: 'Spojiť PDF', sub: 'viac súborov do jedného', Icon: Combine, on: merge },
    { label: 'Podpísať', sub: 'podpis prstom do PDF', Icon: Signature, on: tool('sign') },
  ];
  const tools = [
    { l: 'Zvýrazniť', I: Highlighter, on: tool('hl') },
    { l: 'Pridať text', I: Type, on: tool('text') },
    { l: 'Kresliť', I: PenLine, on: tool('pen') },
    { l: 'Poznámka', I: StickyNote, on: tool('note') },
    { l: 'Formulár', I: Pencil, on: tool('form') },
    { l: 'Obrázok', I: ImagePlus, on: tool('img') },
    { l: 'Otočiť', I: RotateCw, on: pages },
    { l: 'Vybrať strany', I: Scissors, on: pages },
    {
      l: 'Rozpoznať text',
      I: ScanText,
      on: () =>
        choose('V ktorom PDF rozpoznať text?', (id) => {
          queueOcr(id);
          Alert.alert('Rozpoznávam text', 'Beží na pozadí. Potom budeš môcť v PDF hľadať a kopírovať text.');
        }),
    },
  ];

  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ paddingBottom: 130 }} showsVerticalScrollIndicator={false}>
        <ModuleHeader m="pdf" />
        <View style={st.grid}>
          {big.map((b) => (
            <Pressable key={b.label} onPress={b.on} style={({ pressed }) => [st.big, b.primary && { backgroundColor: RED, borderColor: RED }, pressed && { opacity: 0.85 }]}>
              <View style={[st.bigIc, b.primary && { backgroundColor: 'rgba(255,255,255,.2)' }]}>
                <b.Icon size={22} color={b.primary ? '#fff' : RED} strokeWidth={2} />
              </View>
              <T style={[st.bigT, b.primary && { color: '#fff' }]}>{b.label}</T>
              <T style={[st.bigS, b.primary && { color: 'rgba(255,255,255,.85)' }]}>{b.sub}</T>
            </Pressable>
          ))}
        </View>

        <T style={st.sec}>Nástroje</T>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingHorizontal: 20 }}>
          {tools.map((t) => (
            <Pressable key={t.l} style={({ pressed }) => [st.tool, pressed && { opacity: 0.6 }]} onPress={t.on}>
              <View style={st.toolIc}>
                <t.I size={20} color={C.ink} strokeWidth={1.9} />
              </View>
              <T style={st.toolT}>{t.l}</T>
            </Pressable>
          ))}
        </ScrollView>

        <View style={st.secRow}>
          <T style={[st.sec, { padding: 0 }]}>Moje PDF</T>
          {list.length > 0 && <T style={{ fontFamily: F.b, fontSize: 13, color: C.mute }}>{list.length}</T>}
        </View>
        {list.length === 0 ? (
          <Empty icon={<BookOpen size={30} color={RED} />} title="Zatiaľ žiadne PDF" text="Otvor PDF z telefónu alebo z e-mailu – tu ho budeš môcť čítať, podpisovať a upravovať." bg={M.soft} />
        ) : (
          list.map((d) => (
            <Pressable key={d.id} style={({ pressed }) => [st.row, pressed && { backgroundColor: C.soft }]} onPress={() => openEditor(d.id)}>
              <View style={st.thumb}>
                <Thumb uri={d.pages[0]?.thumb} style={{ width: '100%', height: '100%' }} />
                <View style={st.badge}>
                  <T style={{ color: '#fff', fontFamily: F.xb, fontSize: 8.5 }}>PDF</T>
                </View>
              </View>
              <View style={{ flex: 1 }}>
                <T style={{ fontFamily: F.b, fontSize: 15 }} numberOfLines={1}>
                  {d.name}
                </T>
                <T style={{ fontSize: 12.5, color: C.mute, marginTop: 3 }} numberOfLines={1}>
                  {formatDate(d.updated)} · {pagesLabel(d.pages.length)} · {formatSize(d.size)}
                </T>
                <View style={{ flexDirection: 'row', gap: 6 }}>
                  {d.kind === 'scan' && <Tagx t="Sken" />}
                  {d.edited && <Tagx t="Upravené" />}
                  {d.ocr === 'done' && <Tagx t="Text rozpoznaný" />}
                </View>
              </View>
              <Pressable hitSlop={12} onPress={() => setMenu(d)}>
                <MoreVertical size={20} color={C.mute} strokeWidth={2.4} />
              </Pressable>
            </Pressable>
          ))
        )}
      </ScrollView>

      <ActionSheet visible={!!sheet} onClose={() => setSheet(null)} title={sheet?.title} items={sheet?.items ?? []} />
      <ActionSheet
        visible={!!menu}
        onClose={() => setMenu(null)}
        title={menu?.name}
        items={
          menu
            ? [
                { label: 'Zdieľať / poslať', icon: <Share2 size={20} color={C.ink} />, onPress: () => sharePdf(menu) },
                { label: 'Podpísať', icon: <Signature size={20} color={C.ink} />, onPress: () => openEditor(menu.id, 'sign') },
                { label: 'Strany (otočiť, zmazať, presunúť)', icon: <Layers size={20} color={C.ink} />, onPress: () => { nav.setToolsDoc(menu.id); nav.push({ name: 'scanTools' }); } },
                { label: 'Premenovať', icon: <Pencil size={20} color={C.ink} />, onPress: () => setRename(menu) },
                { label: 'Vytvoriť kópiu', icon: <Copy size={20} color={C.ink} />, onPress: () => withBusy('Kopírujem…', () => duplicateDoc(menu.id, `${menu.name} (kópia)`)) },
                {
                  label: 'Zmazať',
                  danger: true,
                  icon: <Trash2 size={20} color={C.red} />,
                  onPress: () =>
                    Alert.alert(`Zmazať „${menu.name}“?`, 'PDF sa natrvalo odstráni z telefónu.', [
                      { text: 'Nie' },
                      { text: 'Zmazať', style: 'destructive', onPress: () => deleteDoc(menu.id) },
                    ]),
                },
              ]
            : []
        }
      />
      <PromptModal
        visible={!!rename}
        title="Názov PDF"
        initial={rename?.name ?? ''}
        onCancel={() => setRename(null)}
        onOk={(v) => {
          if (rename && v.trim()) patchDoc(rename.id, { name: v.trim() });
          setRename(null);
        }}
      />
      <PromptModal
        visible={blank}
        title="Názov nového PDF"
        initial={tr(`Nové PDF ${new Date().toLocaleDateString(LOCALE)}`)}
        onCancel={() => setBlank(false)}
        onOk={async (v) => {
          setBlank(false);
          const d = await withBusy('Vytváram PDF…', () => createBlank(v.trim() || 'Nové PDF'));
          if (d) openEditor(d.id, 'text');
        }}
      />
    </View>
  );
}

function Tagx({ t }: { t: string }) {
  return (
    <View style={st.tag}>
      <T style={{ fontSize: 11, fontFamily: F.b, color: M.dark }}>{t}</T>
    </View>
  );
}

const st = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, paddingHorizontal: 20, paddingTop: 6 },
  big: { width: '47.8%', borderRadius: 22, borderWidth: 1, borderColor: C.line, padding: 15, backgroundColor: C.card },
  bigIc: { width: 42, height: 42, borderRadius: 13, backgroundColor: M.soft, alignItems: 'center', justifyContent: 'center' },
  bigT: { fontFamily: F.xb, fontSize: 16, marginTop: 14, letterSpacing: -0.2 },
  bigS: { fontSize: 12, color: C.mute, marginTop: 2 },
  sec: { paddingHorizontal: 20, paddingTop: 26, paddingBottom: 12, fontSize: 17, fontFamily: F.xb, letterSpacing: -0.2 },
  secRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingTop: 26, paddingBottom: 12 },
  tool: { alignItems: 'center', width: 72, gap: 7 },
  toolIc: { width: 56, height: 56, borderRadius: 18, backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center' },
  toolT: { fontFamily: F.sb, fontSize: 11.5, color: C.ink2, textAlign: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 13, marginHorizontal: 20, marginBottom: 10, borderWidth: 1, borderColor: C.line, borderRadius: 18, padding: 10 },
  thumb: { width: 52, height: 68, borderRadius: 7, overflow: 'hidden', borderWidth: 1, borderColor: C.line, backgroundColor: C.card },
  badge: { position: 'absolute', left: 0, bottom: 0, backgroundColor: RED, paddingHorizontal: 5, paddingVertical: 2, borderTopRightRadius: 6 },
  tag: { alignSelf: 'flex-start', marginTop: 6, backgroundColor: M.soft, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
});
