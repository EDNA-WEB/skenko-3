import React, { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { FileText, MoreVertical, Plus, FileDown, Pencil, Copy, Trash2, Search } from 'lucide-react-native';
import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import { C, F } from '../theme';
import { ActionSheet, Empty, PromptModal, T } from '../components/ui';
import { ModuleHeader } from '../components/modui';
import { MODULES } from '../modules';
import { TEMPLATES } from '../templates';
import { createOffice, deleteOffice, duplicateOffice, nextName, OfficeFile, renameOffice, useOffice } from '../files';
import { formatDate } from '../store';
import { nav, withBusy } from '../nav';

const M = MODULES.text;

export function newTextDoc(tplKey = 'blank') {
  const t = TEMPLATES.find((x) => x.key === tplKey) ?? TEMPLATES[0];
  const name = tplKey === 'blank' ? nextName('text') : `${t.name} ${new Date().toLocaleDateString('sk-SK')}`;
  const f = createOffice('text', name, { html: t.html(), isNew: true });
  nav.push({ name: 'textEditor', id: f.id });
}

export async function importDocx() {
  const r = await DocumentPicker.getDocumentAsync({
    type: ['application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'text/plain'],
    copyToCacheDirectory: true,
  });
  if (r.canceled || !r.assets[0]) return;
  const a = r.assets[0];
  await withBusy('Otváram dokument…', async () => {
    const name = a.name.replace(/\.(docx|txt)$/i, '');
    const file = new File(a.uri);
    if (/\.txt$/i.test(a.name)) {
      const text = await file.text();
      const html = text.split(/\n{2,}/).map((p) => `<p>${p.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/\n/g, '<br>')}</p>`).join('');
      const f = createOffice('text', name, { html });
      nav.push({ name: 'textEditor', id: f.id });
    } else {
      const f = createOffice('text', name, { docxB64: await file.base64() });
      nav.push({ name: 'textEditor', id: f.id });
    }
  });
}

export default function TextHome() {
  const files = useOffice()
    .filter((f) => f.kind === 'text')
    .sort((a, b) => b.updated - a.updated);
  const [menu, setMenu] = useState<OfficeFile | null>(null);
  const [rename, setRename] = useState<OfficeFile | null>(null);

  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ paddingBottom: 130 }}>
        <ModuleHeader m="text" />
        <T style={st.lab}>Začni novým</T>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingHorizontal: 20 }}>
          {TEMPLATES.map((t) => (
            <Pressable key={t.key} style={{ width: 86 }} onPress={() => newTextDoc(t.key)}>
              <View style={[st.tpl, t.key === 'blank' && st.blank]}>
                {t.key === 'blank' ? (
                  <Plus size={32} color="#B6BBC4" strokeWidth={1.6} />
                ) : (
                  <View style={{ width: '100%' }}>
                    <View style={{ height: 6, width: '35%', backgroundColor: t.accent ?? '#D7DBE1', borderRadius: 2, marginBottom: 8 }} />
                    <View style={[st.line, { width: '65%', backgroundColor: '#6E737C', height: 5 }]} />
                    {[1, 0.8, 1, 0.55, 1, 0.8].map((w, i) => (
                      <View key={i} style={[st.line, { width: `${w * 100}%` }]} />
                    ))}
                  </View>
                )}
              </View>
              <T style={st.tplT} numberOfLines={2}>
                {t.name}
              </T>
            </Pressable>
          ))}
        </ScrollView>

        <View style={st.sh}>
          <T style={{ fontFamily: F.b, fontSize: 16 }}>Moje dokumenty</T>
          <Pressable onPress={importDocx} style={st.imp} hitSlop={6}>
            <FileDown size={16} color={M.color} strokeWidth={2} />
            <T style={{ fontFamily: F.b, fontSize: 13, color: M.color }}>Otvoriť .docx</T>
          </Pressable>
        </View>

        {files.length === 0 ? (
          <Empty icon={<FileText size={32} color={M.color} />} title="Zatiaľ žiadne dokumenty" text="Vyber šablónu vyššie alebo otvor Word dokument (.docx) z telefónu." bg={M.soft} />
        ) : (
          files.map((f) => (
            <Pressable key={f.id} onPress={() => nav.push({ name: 'textEditor', id: f.id })} style={({ pressed }) => [st.row, pressed && { backgroundColor: C.soft }]}>
              <View style={st.ic}>
                <FileText size={22} color={M.color} strokeWidth={1.8} />
              </View>
              <View style={{ flex: 1 }}>
                <T style={{ fontFamily: F.b, fontSize: 15 }} numberOfLines={1}>
                  {f.name}
                </T>
                <T style={{ fontSize: 12.5, color: C.mute, marginTop: 2 }} numberOfLines={1}>
                  {formatDate(f.updated)}
                  {f.pages ? ` · ${f.pages} ${f.pages === 1 ? 'strana' : f.pages < 5 ? 'strany' : 'strán'}` : ''}
                  {f.words != null ? ` · ${f.words} slov` : ''}
                </T>
              </View>
              <Pressable hitSlop={12} onPress={() => setMenu(f)}>
                <MoreVertical size={20} color={C.mute} strokeWidth={2.4} />
              </Pressable>
            </Pressable>
          ))
        )}
      </ScrollView>

      <ActionSheet
        visible={!!menu}
        onClose={() => setMenu(null)}
        title={menu?.name}
        items={
          menu
            ? [
                { label: 'Premenovať', icon: <Pencil size={20} color={C.ink} />, onPress: () => setRename(menu) },
                { label: 'Vytvoriť kópiu', icon: <Copy size={20} color={C.ink} />, onPress: () => duplicateOffice(menu.id) },
                {
                  label: 'Zmazať',
                  danger: true,
                  icon: <Trash2 size={20} color={C.red} />,
                  onPress: () =>
                    Alert.alert(`Zmazať „${menu.name}“?`, 'Dokument sa natrvalo odstráni.', [
                      { text: 'Nie' },
                      { text: 'Zmazať', style: 'destructive', onPress: () => deleteOffice(menu.id) },
                    ]),
                },
              ]
            : []
        }
      />
      <PromptModal
        visible={!!rename}
        title="Názov dokumentu"
        initial={rename?.name ?? ''}
        onCancel={() => setRename(null)}
        onOk={(v) => {
          if (rename) renameOffice(rename.id, v);
          setRename(null);
        }}
      />
    </View>
  );
}

const st = StyleSheet.create({
  lab: { paddingHorizontal: 20, paddingTop: 10, paddingBottom: 10, fontSize: 12, fontFamily: F.b, color: C.mute, textTransform: 'uppercase', letterSpacing: 0.8 },
  tpl: { height: 112, borderWidth: 1, borderColor: C.line, borderRadius: 8, padding: 10, backgroundColor: '#fff', elevation: 1, alignItems: 'center', justifyContent: 'center' },
  blank: { borderStyle: 'dashed', borderWidth: 2, elevation: 0 },
  line: { height: 3, backgroundColor: '#D7DBE1', borderRadius: 2, marginBottom: 5 },
  tplT: { fontFamily: F.sb, fontSize: 12, textAlign: 'center', marginTop: 7 },
  sh: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingTop: 22, paddingBottom: 10 },
  imp: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: M.soft, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, marginHorizontal: 20, marginBottom: 9, borderWidth: 1, borderColor: C.line, borderRadius: 14, padding: 12 },
  ic: { width: 42, height: 42, borderRadius: 11, backgroundColor: M.soft, alignItems: 'center', justifyContent: 'center' },
});
