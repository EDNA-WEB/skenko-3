import React, { useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { ArrowUpDown, Copy, FileDown, Layers, Plus, RotateCw, ScanText, Scissors, Share2, Trash2, FileText, CheckSquare } from 'lucide-react-native';
import { C, F } from '../theme';
import { DocRow, Header, PromptModal, T, Thumb } from '../components/ui';
import { formatSize, getDoc, pagesLabel, useStore } from '../store';
import { deletePages, duplicateDoc, extractPages, mergePdfs, rotatePages } from '../pdf';
import { importFlow, nav, pickPdfs, scanInto, sharePdf, useNav, withBusy } from '../nav';
import { queueOcr } from '../ocr';

export default function Tools() {
  const docs = useStore();
  const { toolsDoc } = useNav();
  const d = toolsDoc ? getDoc(toolsDoc) : undefined;
  const [sel, setSel] = useState<number[]>([]);
  const [splitName, setSplitName] = useState<string | null>(null);

  useEffect(() => setSel([]), [toolsDoc]);

  if (!d) {
    const sorted = [...docs].sort((a, b) => b.updated - a.updated);
    return (
      <ScrollView contentContainerStyle={{ paddingBottom: 120 }}>
        <View style={{ paddingHorizontal: 20, paddingTop: 12 }}>
          <T style={{ fontFamily: F.xb, fontSize: 26, letterSpacing: -0.4 }}>Nástroje PDF</T>
          <T style={{ color: C.mute, marginTop: 4 }}>Vyber PDF, ktoré chceš upraviť.</T>
        </View>
        <Pressable
          style={st.importBox}
          onPress={async () => {
            const nd = await importFlow();
            if (nd) nav.setToolsDoc(nd.id);
          }}
        >
          <View style={[st.ic, { backgroundColor: C.y }]}>
            <FileDown size={22} color={C.ink} />
          </View>
          <View style={{ flex: 1 }}>
            <T style={{ fontFamily: F.b, fontSize: 15 }}>Otvoriť PDF z telefónu</T>
            <T style={{ color: C.mute, fontSize: 12.5, marginTop: 2 }}>Stiahnuté súbory, prílohy, Disk…</T>
          </View>
        </Pressable>
        {sorted.length > 0 && <T style={st.lab}>alebo tvoje dokumenty</T>}
        {sorted.map((x) => (
          <DocRow key={x.id} d={x} onPress={() => nav.setToolsDoc(x.id)} />
        ))}
      </ScrollView>
    );
  }

  const id = d.id;
  const n = d.pages.length;
  const target = sel.length ? sel : d.pages.map((_, i) => i);
  const toggle = (i: number) => setSel((s) => (s.includes(i) ? s.filter((x) => x !== i) : [...s, i]));
  const needSel = (what: string) => {
    Alert.alert('Vyber strany', `Najprv ťukni na strany, ktoré chceš ${what}.`);
  };

  return (
    <View style={{ flex: 1 }}>
      <Header title="Nástroje PDF" sub="Upraviť existujúce PDF" onBack={() => nav.setToolsDoc(null)} onMore={() => sharePdf(d)} />
      <ScrollView contentContainerStyle={{ paddingBottom: 120 }}>
        <View style={st.file}>
          <View style={st.pdf}>
            <T style={{ color: '#fff', fontFamily: F.xb, fontSize: 11 }}>PDF</T>
          </View>
          <View style={{ flex: 1 }}>
            <T style={{ fontFamily: F.b, fontSize: 15 }} numberOfLines={1}>
              {d.name}.pdf
            </T>
            <T style={{ color: C.mute, fontSize: 12.5, marginTop: 2 }}>
              {pagesLabel(n)} · {formatSize(d.size)} · {d.ocr === 'done' ? 's textom' : 'bez textu'}
            </T>
          </View>
          <Pressable style={st.mini} onPress={() => nav.setToolsDoc(null)}>
            <T style={{ fontFamily: F.b, fontSize: 12, color: '#5a4a00' }}>Zmeniť</T>
          </Pressable>
        </View>

        <View style={st.selRow}>
          <T style={{ color: C.mute, fontSize: 12.5, fontFamily: F.sb, flex: 1 }}>
            {sel.length ? `Vybrané: ${sel.length} z ${n}` : 'Ťukni na strany pre výber (inak sa použijú všetky)'}
          </T>
          {n > 1 && (
            <Pressable hitSlop={8} onPress={() => setSel(sel.length === n ? [] : d.pages.map((_, i) => i))} style={{ flexDirection: 'row', gap: 5, alignItems: 'center' }}>
              <CheckSquare size={16} color={C.yd} />
              <T style={{ fontFamily: F.b, fontSize: 12.5, color: C.yd }}>{sel.length === n ? 'Zrušiť' : 'Všetky'}</T>
            </Pressable>
          )}
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingHorizontal: 20, paddingTop: 6, paddingBottom: 16 }}>
          {d.pages.map((p, i) => (
            <Pressable key={p.thumb} onPress={() => toggle(i)} style={[st.pg, sel.includes(i) && st.pgSel]}>
              <Thumb uri={p.thumb} style={{ flex: 1, borderWidth: 0 }} />
              <View style={[st.no, sel.includes(i) && { backgroundColor: C.y }]}>
                <T style={[st.noT, sel.includes(i) && { color: C.ink }]}>{i + 1}</T>
              </View>
            </Pressable>
          ))}
        </ScrollView>

        <T style={st.lab}>Čo chceš urobiť?</T>
        <View style={st.grid}>
          <Tile icon={<RotateCw size={22} color={C.ink} />} t="Otočiť strany" s={sel.length ? `${sel.length} vybrané` : 'všetky o 90°'} onPress={() => withBusy('Otáčam…', () => rotatePages(id, target, 90))} />
          <Tile
            icon={<Trash2 size={22} color={C.ink} />}
            t="Zmazať strany"
            s="vyber strany"
            onPress={() => {
              if (!sel.length) return needSel('zmazať');
              if (sel.length >= n) return Alert.alert('Nedá sa', 'Musí ostať aspoň jedna strana.');
              Alert.alert(`Zmazať ${sel.length} ${sel.length === 1 ? 'stranu' : 'strany'}?`, undefined, [
                { text: 'Nie' },
                { text: 'Zmazať', style: 'destructive', onPress: () => withBusy('Mažem…', () => deletePages(id, sel)).then(() => setSel([])) },
              ]);
            }}
          />
          <Tile icon={<ArrowUpDown size={22} color={C.ink} />} t="Zmeniť poradie" s="v editore" onPress={() => nav.push({ name: 'editor', id })} />
          <Tile icon={<Plus size={22} color={C.ink} />} t="Pridať sken" s="doskenuj stranu" onPress={() => scanInto(id)} />
          <Tile
            icon={<Layers size={22} color={C.ink} />}
            t="Zlúčiť PDF"
            s="pridať ďalšie PDF"
            onPress={async () => {
              const a = await pickPdfs(true);
              if (a.length) withBusy('Zlučujem…', () => mergePdfs(id, a.map((x) => x.uri)));
            }}
          />
          <Tile
            icon={<Scissors size={22} color={C.ink} />}
            t="Rozdeliť"
            s="vybrané → nové PDF"
            onPress={() => {
              if (!sel.length) return needSel('oddeliť do nového PDF');
              setSplitName(`${d.name} – časť`);
            }}
          />
          <Tile
            y
            icon={<ScanText size={22} color={C.ink} />}
            t="Rozpoznať text"
            s={d.ocr === 'done' ? 'hotovo ✓' : d.ocr === 'running' ? 'prebieha…' : 'hľadateľné PDF'}
            onPress={() => {
              queueOcr(id);
              nav.push({ name: 'viewer', id });
            }}
          />
          <Tile icon={<Copy size={22} color={C.ink} />} t="Uložiť kópiu" s="originál ostane" onPress={() => withBusy('Kopírujem…', () => duplicateDoc(id, `${d.name} (kópia)`)).then((c) => c && Alert.alert('Hotovo', `Vytvorená kópia „${c.name}“.`))} />
          <Tile icon={<FileText size={22} color={C.ink} />} t="Otvoriť" s="strany a text" onPress={() => nav.push({ name: 'viewer', id })} />
          <Tile icon={<Share2 size={22} color={C.ink} />} t="Zdieľať PDF" s="e-mail, WhatsApp…" onPress={() => sharePdf(d)} />
        </View>
      </ScrollView>

      <PromptModal
        visible={splitName !== null}
        title="Názov nového PDF"
        initial={splitName ?? ''}
        ok="Vytvoriť"
        onCancel={() => setSplitName(null)}
        onOk={async (v) => {
          setSplitName(null);
          const nd = await withBusy('Vytváram nové PDF…', () => extractPages(id, sel, v));
          if (nd) {
            setSel([]);
            Alert.alert('Hotovo', `Nové PDF „${nd.name}“ má ${pagesLabel(nd.pages.length)}.`, [
              { text: 'Ostať tu' },
              { text: 'Otvoriť', onPress: () => nav.setToolsDoc(nd.id) },
            ]);
          }
        }}
      />
    </View>
  );
}

function Tile({ icon, t, s, onPress, y }: { icon: React.ReactNode; t: string; s: string; onPress: () => void; y?: boolean }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [st.tl, y && { backgroundColor: C.yl, borderColor: '#FFE48A' }, pressed && { opacity: 0.7 }]}>
      <View style={[st.ic, y && { backgroundColor: C.y }]}>{icon}</View>
      <View style={{ flex: 1 }}>
        <T style={{ fontFamily: F.b, fontSize: 13.5 }} numberOfLines={1}>
          {t}
        </T>
        <T style={{ fontSize: 11.5, color: C.mute, marginTop: 1 }} numberOfLines={1}>
          {s}
        </T>
      </View>
    </Pressable>
  );
}

const st = StyleSheet.create({
  importBox: { margin: 20, marginBottom: 8, borderWidth: 1, borderColor: '#FFE48A', backgroundColor: C.yl, borderRadius: 14, padding: 14, flexDirection: 'row', gap: 12, alignItems: 'center' },
  lab: { paddingHorizontal: 20, paddingTop: 14, paddingBottom: 10, fontSize: 12, fontFamily: F.b, color: C.mute, textTransform: 'uppercase', letterSpacing: 0.8 },
  file: { marginHorizontal: 20, marginTop: 6, borderWidth: 1, borderColor: C.line, borderRadius: 14, padding: 12, flexDirection: 'row', gap: 12, alignItems: 'center' },
  pdf: { width: 40, height: 50, borderRadius: 6, backgroundColor: '#E5484D', alignItems: 'center', justifyContent: 'center' },
  mini: { backgroundColor: C.yl, paddingHorizontal: 11, paddingVertical: 7, borderRadius: 8 },
  selRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingTop: 14 },
  pg: { width: 72, height: 100, borderRadius: 8, borderWidth: 1, borderColor: C.line, backgroundColor: '#fff', marginBottom: 10 },
  pgSel: { borderWidth: 3, borderColor: C.y },
  no: { position: 'absolute', bottom: -10, alignSelf: 'center', backgroundColor: C.ink, borderRadius: 10, paddingHorizontal: 8, paddingVertical: 1 },
  noT: { color: '#fff', fontFamily: F.b, fontSize: 11 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 9, paddingHorizontal: 20 },
  tl: { width: '48.6%', borderWidth: 1, borderColor: C.line, borderRadius: 14, paddingVertical: 11, paddingHorizontal: 10, flexDirection: 'row', gap: 10, alignItems: 'center', backgroundColor: '#fff' },
  ic: { width: 40, height: 40, borderRadius: 11, backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center' },
});
