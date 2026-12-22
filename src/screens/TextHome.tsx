import { tr, LOCALE } from '../i18n';
import React, { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { FileText, MoreVertical, Plus, FileDown, Pencil, Copy, Trash2, Search } from 'lucide-react-native';
import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import { C, F } from '../theme';
import { ActionSheet, Empty, PromptModal, T } from '../components/ui';
import { ModuleHeader } from '../components/modui';
import { MODULES } from '../modules';
import { OfficeHome } from '../components/OfficeHome';

const TPL_DESC: Record<string, string> = { ponuka: 'ceny, položky, DPH', faktura: 'dodávateľ, odberateľ', zmluva: 'predmet, cena, termín', protokol: 'odovzdanie diela', list: 'formálny list', cv: 'osobné údaje, prax' };
import { TEMPLATES } from '../templates';
import { createOffice, deleteOffice, duplicateOffice, nextName, OfficeFile, renameOffice, useOffice } from '../files';
import { formatDate } from '../store';
import { nav, withBusy } from '../nav';

const M = MODULES.text;

export function newTextDoc(tplKey = 'blank') {
  const t = TEMPLATES.find((x) => x.key === tplKey) ?? TEMPLATES[0];
  const name = tplKey === 'blank' ? nextName('text') : `${tr(t.name)} ${new Date().toLocaleDateString(LOCALE)}`;
  const f = createOffice('text', name, { html: t.html(), isNew: true });
  nav.push({ name: 'textEditor', id: f.id });
}

export async function importDocx(then?: 'pdf') {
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
      nav.push({ name: 'textEditor', id: f.id, then });
    } else {
      const f = createOffice('text', name, { docxB64: await file.base64() });
      nav.push({ name: 'textEditor', id: f.id, then });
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
      <OfficeHome
        m="text"
        title="Nový dokument"
        sub="Píš ponuky, zmluvy aj listy – s písmami, tabuľkami a exportom do Wordu a PDF."
        newLabel="Prázdny"
        importLabel="Otvoriť .docx"
        templates={TEMPLATES.filter((t) => t.key !== 'blank').map((t) => ({ key: t.key, name: t.name, desc: TPL_DESC[t.key] ?? '' }))}
        files={
          files.map((f) => ({
                id: f.id,
                name: f.name,
                meta: `${formatDate(f.updated)}${f.pages ? ` · ${f.pages} ${f.pages === 1 ? 'strana' : f.pages < 5 ? 'strany' : 'strán'}` : ''}${f.words != null ? ` · ${f.words} slov` : ''}`,
                preview: f.preview?.replace(/\s+/g, ' ').slice(0, 90).trim(),
              }))
        }
        listTitle="Moje dokumenty"
        emptyText="Začni prázdnym dokumentom, vyber šablónu alebo otvor Word (.docx) z telefónu."
        onNew={newTextDoc}
        onImport={importDocx}
        onOpen={(id) => nav.push({ name: 'textEditor', id })}
        onMenu={(id) => setMenu(files.find((f) => f.id === id) ?? null)}
      />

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
  tpl: { height: 112, borderWidth: 1, borderColor: C.line, borderRadius: 8, padding: 10, backgroundColor: C.card, elevation: 1, alignItems: 'center', justifyContent: 'center' },
  blank: { borderStyle: 'dashed', borderWidth: 2, elevation: 0 },
  line: { height: 3, backgroundColor: '#D7DBE1', borderRadius: 2, marginBottom: 5 },
  tplT: { fontFamily: F.sb, fontSize: 12, textAlign: 'center', marginTop: 7 },
  sh: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingTop: 22, paddingBottom: 10 },
  imp: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: M.soft, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, marginHorizontal: 20, marginBottom: 9, borderWidth: 1, borderColor: C.line, borderRadius: 14, padding: 12 },
  ic: { width: 42, height: 42, borderRadius: 11, backgroundColor: M.soft, alignItems: 'center', justifyContent: 'center' },
});
