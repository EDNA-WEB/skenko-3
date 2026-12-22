import React, { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { ChevronLeft, ChevronRight, Plus, RotateCw, Save, ScanText, Share2, Trash2, Pencil, Wrench, Copy, Signature } from 'lucide-react-native';
import { MODULES } from '../modules';
import { Directory } from 'expo-file-system';
import { C, F } from '../theme';
import { ActionSheet, Btn, Header, PromptModal, T, Thumb, Empty } from '../components/ui';
import { deleteDoc, formatSize, getDoc, pagesLabel, patchDoc, pdfFile, useStore } from '../store';
import { deletePages, duplicateDoc, movePage, rotatePages, safeName } from '../pdf';
import { nav, scanInto, sharePdf, withBusy } from '../nav';
import { queueOcr } from '../ocr';

export async function savePdfToPhone(id: string) {
  const d = getDoc(id);
  if (!d) return;
  try {
    const dir = await Directory.pickDirectoryAsync();
    if (!dir) return;
    await withBusy('Ukladám PDF…', async () => {
      const bytes = await pdfFile(id).bytes();
      const f = dir.createFile(`${safeName(d.name)}.pdf`, 'application/pdf');
      f.write(bytes);
    });
    Alert.alert('Uložené', `„${d.name}.pdf“ je uložené v zvolenom priečinku.`);
  } catch (e: any) {
    if (String(e?.message ?? e).toLowerCase().includes('cancel')) return;
    Alert.alert('Nepodarilo sa uložiť', 'Skús PDF radšej zdieľať (napr. do Súborov alebo na Disk).');
  }
}

export default function Editor({ id }: { id: string }) {
  useStore();
  const d = getDoc(id);
  const [sel, setSel] = useState(0);
  const [rename, setRename] = useState(false);
  const [more, setMore] = useState(false);
  const { width } = useWindowDimensions();
  const cell = (width - 40 - 28) / 3;

  if (!d) return <Empty icon={<ScanText size={30} color={C.yd} />} title="Dokument neexistuje" text="Možno bol zmazaný." />;
  const n = d.pages.length;
  const cur = Math.min(sel, n - 1);

  const run = (label: string, fn: () => Promise<any>) => withBusy(label, fn);

  return (
    <View style={{ flex: 1 }}>
      <Header
        title={d.name}
        sub={`${pagesLabel(n)} · ${formatSize(d.size)} · ťukni na stranu a uprav ju`}
        onBack={nav.back}
        onTitle={() => setRename(true)}
        onMore={() => setMore(true)}
      />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 10, paddingBottom: 230 }}>
        <View style={st.grid}>
          {d.pages.map((p, i) => (
            <Pressable
              key={p.thumb}
              onPress={() => setSel(i)}
              onLongPress={() => nav.push({ name: 'viewer', id, page: i })}
              style={[st.pg, { width: cell, height: cell / 0.72 }, i === cur && st.pgSel]}
            >
              <Thumb uri={p.thumb} style={{ flex: 1, borderWidth: 0 }} />
              <View style={[st.no, i === cur && { backgroundColor: C.y }]}>
                <T style={[st.noT, i === cur && { color: C.ink }]}>{i + 1}</T>
              </View>
            </Pressable>
          ))}
          <Pressable style={[st.pg, st.add, { width: cell, height: cell / 0.72 }]} onPress={() => scanInto(id)}>
            <Plus size={26} color={C.mute} strokeWidth={2} />
            <T style={{ fontFamily: F.b, color: C.mute, fontSize: 13 }}>Doskenovať</T>
          </Pressable>
        </View>

        <View style={st.info}>
          {d.ocr === 'done' ? (
            <T style={st.infoT}>✓ Text je rozpoznaný – dlho podrž stranu alebo ťukni na „Text“.</T>
          ) : d.ocr === 'running' ? (
            <T style={st.infoT}>Rozpoznávam text na stranách…</T>
          ) : (
            <Pressable onPress={() => queueOcr(id)}>
              <T style={st.infoT}>Text zatiaľ nie je rozpoznaný. Ťukni sem a rozpoznaj ho.</T>
            </Pressable>
          )}
        </View>
      </ScrollView>

      <View style={st.tools}>
        <Tool icon={<RotateCw size={22} color={C.ink2} />} label="Otočiť" onPress={() => run('Otáčam stranu…', () => rotatePages(id, [cur], 90))} />
        <Tool icon={<ChevronLeft size={22} color={C.ink2} />} label="Dopredu" disabled={cur === 0} onPress={() => run('Presúvam…', () => movePage(id, cur, cur - 1)).then(() => setSel(cur - 1))} />
        <Tool icon={<ChevronRight size={22} color={C.ink2} />} label="Dozadu" disabled={cur >= n - 1} onPress={() => run('Presúvam…', () => movePage(id, cur, cur + 1)).then(() => setSel(cur + 1))} />
        <Tool icon={<ScanText size={22} color={C.ink2} />} label="Text" onPress={() => nav.push({ name: 'viewer', id, page: cur })} />
        <Tool
          icon={<Trash2 size={22} color={C.red} />}
          label="Zmazať"
          danger
          onPress={() => {
            if (n === 1) {
              Alert.alert('Posledná strana', 'Dokument musí mať aspoň jednu stranu. Celý dokument zmažeš cez ⋮ hore.');
              return;
            }
            Alert.alert(`Zmazať stranu ${cur + 1}?`, undefined, [
              { text: 'Nie' },
              { text: 'Zmazať', style: 'destructive', onPress: () => run('Mažem stranu…', () => deletePages(id, [cur])).then(() => setSel(Math.max(0, cur - 1))) },
            ]);
          }}
        />
      </View>
      <View style={st.bottom}>
        <Btn label="Zdieľať" kind="s" icon={<Share2 size={20} color={C.ink} />} onPress={() => sharePdf(d)} style={{ flex: 1 }} />
        <Btn label="Uložiť PDF" icon={<Save size={20} color={C.ink} />} onPress={() => savePdfToPhone(id)} style={{ flex: 1 }} />
      </View>

      <PromptModal
        visible={rename}
        title="Názov dokumentu"
        initial={d.name}
        onCancel={() => setRename(false)}
        onOk={(v) => {
          patchDoc(id, { name: v, updated: Date.now() });
          setRename(false);
        }}
      />
      <ActionSheet
        visible={more}
        onClose={() => setMore(false)}
        title={d.name}
        items={[
          { label: 'Podpísať a upraviť v SKENKO PDF', icon: <Signature size={20} color={MODULES.pdf.color} />, onPress: () => nav.push({ name: 'pdfEditor', id }) },
          { label: 'Premenovať', icon: <Pencil size={20} color={C.ink} />, onPress: () => setRename(true) },
          { label: 'Strany a nástroje', icon: <Wrench size={20} color={C.ink} />, onPress: () => { nav.setToolsDoc(id); nav.push({ name: 'scanTools' }); } },
          { label: 'Rozpoznať text znova', icon: <ScanText size={20} color={C.ink} />, onPress: () => { patchDoc(id, { pages: getDoc(id)!.pages.map((p) => ({ thumb: p.thumb, layer: p.layer })) }); queueOcr(id); } },
          { label: 'Uložiť kópiu', icon: <Copy size={20} color={C.ink} />, onPress: () => run('Kopírujem…', () => duplicateDoc(id, `${d.name} (kópia)`)) },
          {
            label: 'Zmazať dokument',
            danger: true,
            icon: <Trash2 size={20} color={C.red} />,
            onPress: () =>
              Alert.alert(`Zmazať „${d.name}“?`, 'Dokument sa natrvalo odstráni z telefónu.', [
                { text: 'Nie' },
                { text: 'Zmazať', style: 'destructive', onPress: () => { nav.back(); deleteDoc(id); } },
              ]),
          },
        ]}
      />
    </View>
  );
}

function Tool({ icon, label, onPress, danger, disabled }: { icon: React.ReactNode; label: string; onPress: () => void; danger?: boolean; disabled?: boolean }) {
  return (
    <Pressable onPress={onPress} disabled={disabled} style={({ pressed }) => [st.tool, (pressed || disabled) && { opacity: disabled ? 0.35 : 0.6 }]}>
      {icon}
      <T style={{ fontFamily: F.sb, fontSize: 11.5, color: danger ? C.red : C.ink2 }}>{label}</T>
    </Pressable>
  );
}

const st = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 14, rowGap: 22 },
  pg: { borderRadius: 8, borderWidth: 1, borderColor: C.line, backgroundColor: C.card, elevation: 1 },
  pgSel: { borderWidth: 3, borderColor: C.y },
  no: { position: 'absolute', bottom: -11, alignSelf: 'center', backgroundColor: C.inv, borderRadius: 10, paddingHorizontal: 9, paddingVertical: 2 },
  noT: { color: '#fff', fontFamily: F.b, fontSize: 11 },
  add: { borderStyle: 'dashed', borderWidth: 2, borderColor: '#CFD3DA', alignItems: 'center', justifyContent: 'center', gap: 6, elevation: 0 },
  info: { marginTop: 26, backgroundColor: C.soft, borderRadius: 12, padding: 12 },
  infoT: { fontSize: 13, color: C.ink2, fontFamily: F.m },
  tools: { position: 'absolute', left: 16, right: 16, bottom: 96, backgroundColor: C.card, borderWidth: 1, borderColor: C.line, borderRadius: 16, flexDirection: 'row', justifyContent: 'space-around', paddingVertical: 10, elevation: 3 },
  tool: { alignItems: 'center', gap: 5, paddingHorizontal: 6, paddingVertical: 4 },
  bottom: { position: 'absolute', left: 20, right: 20, bottom: 18, flexDirection: 'row', gap: 10 },
});
