import React from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { Folder, Search, X, FileText } from 'lucide-react-native';
import { C, F } from '../theme';
import { DocRow, Empty, T } from '../components/ui';
import { Doc, FOLDERS, docText, folderOf, norm, useStore } from '../store';
import { nav, useNav } from '../nav';

const CHIPS: { key: string | null; label: string }[] = [
  { key: null, label: 'Všetko' },
  { key: 'scan', label: 'Naskenované' },
  { key: 'import', label: 'Importované PDF' },
  { key: 'ocr', label: 'S textom' },
  { key: 'folders', label: 'Priečinky' },
];
const ALL_FOLDERS = [...FOLDERS.map((f) => ({ key: f.key, name: f.name })), { key: 'ostatne', name: 'Ostatné' }];

function snippet(d: Doc, q: string) {
  const nq = norm(q);
  for (let i = 0; i < d.pages.length; i++) {
    const t = d.pages[i].text ?? '';
    const n = norm(t);
    const at = n.indexOf(nq);
    if (at >= 0) {
      const a = Math.max(0, at - 30);
      const b = Math.min(t.length, at + nq.length + 50);
      return {
        page: i,
        node: (
          <>
            {a > 0 ? '…' : ''}
            {t.slice(a, at).replace(/\s+/g, ' ')}
            <T style={{ backgroundColor: C.y, fontFamily: F.sb }}>{t.slice(at, at + nq.length)}</T>
            {t.slice(at + nq.length, b).replace(/\s+/g, ' ')}…
          </>
        ),
      };
    }
  }
  return null;
}

export default function Docs() {
  const docs = useStore();
  const { docsQuery: q, docsFolder: folder } = useNav();
  const sorted = [...docs].sort((a, b) => b.updated - a.updated);
  const nq = norm(q.trim());

  let list = sorted;
  if (folder === 'scan') list = list.filter((d) => d.kind === 'scan');
  else if (folder === 'import') list = list.filter((d) => d.kind === 'import');
  else if (folder === 'ocr') list = list.filter((d) => d.ocr === 'done');
  else if (folder && folder !== 'folders') list = list.filter((d) => folderOf(d) === folder);
  if (nq) list = list.filter((d) => norm(docText(d)).includes(nq));

  const folderName = ALL_FOLDERS.find((f) => f.key === folder)?.name;

  return (
    <View style={{ flex: 1 }}>
      <View style={{ paddingHorizontal: 20, paddingTop: 12 }}>
        <T style={{ fontFamily: F.xb, fontSize: 26, letterSpacing: -0.4 }}>{folderName ?? 'Dokumenty'}</T>
      </View>
      <View style={st.search}>
        <Search size={18} color={C.mute} strokeWidth={2} />
        <TextInput
          value={q}
          onChangeText={nav.setDocsQuery}
          placeholder="Hľadať slovo vo všetkých dokumentoch…"
          placeholderTextColor={C.mute}
          style={st.searchIn}
        />
        {!!q && (
          <Pressable onPress={() => nav.setDocsQuery('')} hitSlop={10}>
            <X size={18} color={C.mute} />
          </Pressable>
        )}
      </View>
      <View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 20, paddingBottom: 12 }}>
          {CHIPS.map((c) => {
            const on = c.key === folder || (c.key === 'folders' && !!folderName);
            return (
              <Pressable key={String(c.key)} onPress={() => nav.setDocsFolder(c.key)} style={[st.chip, on && st.chipOn]}>
                <T style={[st.chipT, on && { color: '#fff' }]}>{c.label}</T>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      {folder === 'folders' && !nq ? (
        <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 120, gap: 10 }}>
          <T style={{ color: C.mute, fontSize: 13, marginBottom: 4 }}>
            Dokumenty sa do priečinkov triedia samy podľa rozpoznaného textu.
          </T>
          {ALL_FOLDERS.map((f) => {
            const n = sorted.filter((d) => folderOf(d) === f.key).length;
            return (
              <Pressable key={f.key} style={st.folder} onPress={() => nav.setDocsFolder(f.key)}>
                <View style={st.fIc}>
                  <Folder size={22} color={C.ink} strokeWidth={1.8} />
                </View>
                <T style={{ flex: 1, fontFamily: F.b, fontSize: 15.5 }}>{f.name}</T>
                <T style={{ color: C.mute, fontFamily: F.sb }}>{n}</T>
              </Pressable>
            );
          })}
        </ScrollView>
      ) : (
        <ScrollView contentContainerStyle={{ paddingBottom: 120 }} keyboardShouldPersistTaps="handled">
          {!!nq && (
            <T style={{ marginHorizontal: 20, marginBottom: 10, color: C.mute, fontFamily: F.sb, fontSize: 13 }}>
              „{q.trim()}“ · {list.length} {list.length === 1 ? 'dokument' : list.length >= 2 && list.length <= 4 ? 'dokumenty' : 'dokumentov'}
            </T>
          )}
          {list.length === 0 ? (
            <Empty
              icon={<FileText size={32} color={C.yd} />}
              title={nq ? 'Nič sa nenašlo' : 'Žiadne dokumenty'}
              text={nq ? 'Skús iné slovo. Hľadá sa v názvoch aj v rozpoznanom texte.' : 'Naskenuj dokument tlačidlom + dole alebo importuj PDF.'}
            />
          ) : (
            list.map((d) => {
              const sn = nq ? snippet(d, q.trim()) : null;
              return (
                <DocRow
                  key={d.id}
                  d={d}
                  snippet={sn?.node}
                  onPress={() =>
                    sn ? nav.push({ name: 'viewer', id: d.id, page: sn.page, q: q.trim() }) : nav.push({ name: 'editor', id: d.id })
                  }
                />
              );
            })
          )}
        </ScrollView>
      )}
    </View>
  );
}

const st = StyleSheet.create({
  search: { marginHorizontal: 20, marginTop: 12, marginBottom: 12, borderWidth: 1, borderColor: C.line, borderRadius: 12, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 10 },
  searchIn: { flex: 1, paddingVertical: 12, fontSize: 14.5, fontFamily: F.r, color: C.ink },
  chip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20, borderWidth: 1, borderColor: C.line, backgroundColor: '#fff' },
  chipOn: { backgroundColor: C.ink, borderColor: C.ink },
  chipT: { fontFamily: F.sb, fontSize: 13, color: C.ink2 },
  folder: { flexDirection: 'row', alignItems: 'center', gap: 14, borderWidth: 1, borderColor: C.line, borderRadius: 14, padding: 12 },
  fIc: { width: 42, height: 42, borderRadius: 12, backgroundColor: C.yl, alignItems: 'center', justifyContent: 'center' },
});
