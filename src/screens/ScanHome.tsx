import React from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { Folder, Images, ScanLine, ScanText, Search, FolderOpen } from 'lucide-react-native';
import * as ImagePicker from 'expo-image-picker';
import { createFromScans } from '../pdf';
import { queueOcr } from '../ocr';
import { getSettings } from '../store';
import { ModuleHeader } from '../components/modui';
import { C, F } from '../theme';
import { tr } from '../i18n';
import { T, Thumb, Tag } from '../components/ui';
import { formatSize, useStore } from '../store';
import { nav, scanNew, withBusy } from '../nav';

async function fromGallery() {
  const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsMultipleSelection: true, quality: 0.85, orderedSelection: true });
  if (r.canceled || !r.assets.length) return;
  const d = await withBusy('Ukladám dokument…', () => createFromScans(r.assets.map((a) => a.uri)));
  if (d) {
    nav.push({ name: 'editor', id: d.id });
    if (getSettings().autoOcr) queueOcr(d.id);
  }
}

export default function ScanHome() {
  const docs = useStore().filter((d) => d.kind === 'scan');
  const recent = [...docs].sort((a, b) => b.updated - a.updated).slice(0, 8);
  const total = docs.reduce((a, d) => a + d.size, 0);
  const [q, setQ] = React.useState('');

  return (
    <ScrollView contentContainerStyle={{ paddingBottom: 130 }} keyboardShouldPersistTaps="handled">
      <ModuleHeader m="scan" />

      <View style={st.search}>
        <Search size={18} color={C.mute} strokeWidth={2} />
        <TextInput
          value={q}
          onChangeText={setQ}
          placeholder={tr("Hľadať v skenoch aj v rozpoznanom texte…")}
          placeholderTextColor={C.mute}
          style={st.searchIn}
          returnKeyType="search"
          onSubmitEditing={() => {
            nav.setDocsQuery(q.trim());
            nav.setDocsFolder(null);
            nav.push({ name: 'scanDocs' });
            setQ('');
          }}
        />
      </View>

      <View style={st.qa}>
        <Quick y icon={<ScanLine size={30} color={C.ink} strokeWidth={1.8} />} label="Nový sken" onPress={scanNew} />
        <Quick icon={<Images size={30} color={C.ink} strokeWidth={1.6} />} label="Z fotiek v galérii" onPress={fromGallery} />
        <Quick icon={<ScanText size={28} color={C.ink} strokeWidth={1.6} />} label="Všetky skeny" onPress={() => { nav.setDocsQuery(''); nav.setDocsFolder(null); nav.push({ name: 'scanDocs' }); }} />
        <Quick icon={<Folder size={30} color={C.ink} strokeWidth={1.6} />} label="Smart priečinky" onPress={() => { nav.setDocsQuery(''); nav.setDocsFolder('folders'); nav.push({ name: 'scanDocs' }); }} />
      </View>

      <View style={st.sh}>
        <T style={{ fontFamily: F.b, fontSize: 16 }}>Nedávne dokumenty</T>
        {docs.length > 0 && (
          <Pressable onPress={() => { nav.setDocsQuery(''); nav.setDocsFolder(null); nav.push({ name: 'scanDocs' }); }} hitSlop={10}>
            <T style={{ fontFamily: F.sb, fontSize: 13, color: '#5a6b8c' }}>Zobraziť všetko</T>
          </Pressable>
        )}
      </View>

      {recent.length === 0 ? (
        <Pressable style={st.empty} onPress={scanNew}>
          <ScanLine size={28} color={C.yd} strokeWidth={2} />
          <T style={{ fontFamily: F.sb, color: C.ink2, textAlign: 'center' }}>
            {`${tr('Zatiaľ tu nič nie je.')}\n${tr('Ťukni na „Nový sken“ a naskenuj prvý dokument.')}`}
          </T>
        </Pressable>
      ) : (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 20, gap: 12 }}>
          {recent.map((d) => (
            <Pressable key={d.id} style={{ width: 116 }} onPress={() => nav.push({ name: 'editor', id: d.id })}>
              <View style={st.rcBox}>
                <Thumb uri={d.pages[0]?.thumb} style={{ flex: 1, borderRadius: 4 }} />
              </View>
              <T style={st.rcName} numberOfLines={1}>
                {d.name}
              </T>
              <View style={{ flexDirection: 'row', marginTop: 5 }}>
                {d.ocr === 'done' ? (
                  <Tag label="OCR ✓" kind="g" />
                ) : d.ocr === 'running' ? (
                  <Tag label="OCR…" kind="y" />
                ) : (
                  <Tag label={d.edited ? 'Upravené' : d.kind === 'import' ? 'PDF' : 'Sken'} />
                )}
              </View>
            </Pressable>
          ))}
        </ScrollView>
      )}

      <View style={st.cl}>
        <FolderOpen size={22} color={C.ink} strokeWidth={1.8} />
        <View style={{ flex: 1 }}>
          <T style={{ fontFamily: F.b, fontSize: 13.5 }}>Uložené v telefóne</T>
          <View style={st.bar}>
            <View style={[st.barIn, { width: `${Math.min(100, Math.max(4, (total / (500 * 1024 * 1024)) * 100))}%` }]} />
          </View>
          <T style={{ fontSize: 12.5, color: C.mute }}>
            {docs.length} {docs.length === 1 ? 'dokument' : docs.length >= 2 && docs.length <= 4 ? 'dokumenty' : 'dokumentov'} · {formatSize(total)}
          </T>
        </View>
        <Pressable style={st.mini} onPress={() => { nav.setDocsQuery(''); nav.setDocsFolder(null); nav.push({ name: 'scanDocs' }); }}>
          <T style={{ fontFamily: F.b, fontSize: 12, color: '#5a4a00' }}>Otvoriť</T>
        </Pressable>
      </View>
    </ScrollView>
  );
}

function Quick({ icon, label, onPress, y }: { icon: React.ReactNode; label: string; onPress: () => void; y?: boolean }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [st.q, y && { backgroundColor: C.y, borderColor: C.y }, pressed && { opacity: 0.75 }]}>
      {icon}
      <T style={{ fontFamily: F.sb, fontSize: 14.5 }}>{label}</T>
    </Pressable>
  );
}

const st = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingTop: 12, paddingBottom: 12 },
  lg: { width: 40, height: 40, borderRadius: 11, backgroundColor: C.y, alignItems: 'center', justifyContent: 'center' },
  nm: { fontFamily: F.xb, fontSize: 21, letterSpacing: -0.3 },
  hi: { fontFamily: F.m, fontSize: 12.5, color: C.mute },
  search: { marginHorizontal: 20, marginTop: 6, marginBottom: 16, borderWidth: 1, borderColor: C.line, borderRadius: 12, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 10 },
  searchIn: { flex: 1, paddingVertical: 12, fontSize: 14.5, fontFamily: F.r, color: C.ink },
  qa: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, paddingHorizontal: 20 },
  q: { width: '47.8%', height: 104, borderWidth: 1, borderColor: C.line, borderRadius: 14, alignItems: 'center', justifyContent: 'center', gap: 10, backgroundColor: C.card },
  sh: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingTop: 22, paddingBottom: 10 },
  rcBox: { height: 128, borderRadius: 10, backgroundColor: C.soft, borderWidth: 1, borderColor: C.line, padding: 9 },
  rcName: { fontFamily: F.sb, fontSize: 12.5, marginTop: 7 },
  empty: { marginHorizontal: 20, borderWidth: 2, borderStyle: 'dashed', borderColor: C.line, borderRadius: 14, padding: 22, alignItems: 'center', gap: 10 },
  cl: { margin: 20, marginTop: 18, borderWidth: 1, borderColor: C.line, borderRadius: 14, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12 },
  bar: { height: 6, backgroundColor: '#ECEEF1', borderRadius: 3, marginTop: 7, marginBottom: 3, overflow: 'hidden' },
  barIn: { height: '100%', backgroundColor: C.y, borderRadius: 3 },
  mini: { backgroundColor: C.yl, paddingHorizontal: 11, paddingVertical: 7, borderRadius: 8 },
});
