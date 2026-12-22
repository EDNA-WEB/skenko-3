import { tr, LOCALE } from '../i18n';
import React, { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Sheet as SheetIc, MoreVertical, Plus, FileDown, Pencil, Copy, Trash2 } from 'lucide-react-native';
import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import { C, F } from '../theme';
import { ActionSheet, Empty, PromptModal, T } from '../components/ui';
import { ModuleHeader } from '../components/modui';
import { MODULES } from '../modules';
import { OfficeHome } from '../components/OfficeHome';

const SH_DESC: Record<string, string> = { rozpocet: 'materiál, práca, DPH', vymer: 'položky, MJ, množstvá', dochadzka: 'hodiny po dňoch', faktura: 'položky a súčet' };
import { createOffice, deleteOffice, duplicateOffice, nextName, OfficeFile, renameOffice, useOffice } from '../files';
import { formatDate } from '../store';
import { nav, withBusy } from '../nav';

const M = MODULES.sheets;
const TPL: { key: string; name: string; tint: string }[] = [
  { key: 'blank', name: 'Prázdna', tint: '#fff' },
  { key: 'rozpocet', name: 'Rozpočet stavby', tint: '#E7F5EC' },
  { key: 'vymer', name: 'Výkaz výmer', tint: '#FFF6D1' },
  { key: 'dochadzka', name: 'Dochádzka', tint: '#EEF3FF' },
  { key: 'faktura', name: 'Faktúra', tint: '#FFE9E9' },
];

export function newSheetFile(tpl = 'blank') {
  const t = TPL.find((x) => x.key === tpl) ?? TPL[0];
  const name = tpl === 'blank' ? nextName('sheets') : `${tr(t.name)} ${new Date().toLocaleDateString(LOCALE)}`;
  const f = createOffice('sheets', name, { template: tpl });
  nav.push({ name: 'sheetEditor', id: f.id });
}

export async function importSheet(then?: 'pdf') {
  const r = await DocumentPicker.getDocumentAsync({
    type: ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'text/csv', 'text/comma-separated-values', 'application/vnd.ms-excel'],
    copyToCacheDirectory: true,
  });
  if (r.canceled || !r.assets[0]) return;
  const a = r.assets[0];
  await withBusy('Otváram tabuľku…', async () => {
    const name = a.name.replace(/\.(xlsx|csv|xls)$/i, '');
    const file = new File(a.uri);
    if (/\.xls$/i.test(a.name)) throw new Error('Starý formát .xls zatiaľ nepodporujem – ulož ho ako .xlsx.');
    const content = /\.csv$/i.test(a.name) ? { csv: await file.text() } : { xlsxB64: await file.base64() };
    const f = createOffice('sheets', name, content);
    nav.push({ name: 'sheetEditor', id: f.id, then });
  });
}

export default function SheetsHome() {
  const files = useOffice()
    .filter((f) => f.kind === 'sheets')
    .sort((a, b) => b.updated - a.updated);
  const [menu, setMenu] = useState<OfficeFile | null>(null);
  const [rename, setRename] = useState<OfficeFile | null>(null);

  return (
    <View style={{ flex: 1 }}>
      <OfficeHome
        m="sheets"
        title="Nová tabuľka"
        sub="Vzorce, grafy a formátovanie ako v Exceli – rozpočty, výkazy aj dochádzka."
        newLabel="Prázdna"
        importLabel="Otvoriť .xlsx"
        templates={TPL.filter((t) => t.key !== 'blank').map((t) => ({ key: t.key, name: t.name, desc: SH_DESC[t.key] ?? '' }))}
        files={
          files.map((f) => ({
                id: f.id,
                name: f.name,
                meta: `${formatDate(f.updated)}${f.sheets ? ` · ${f.sheets} ${f.sheets === 1 ? 'hárok' : f.sheets < 5 ? 'hárky' : 'hárkov'}` : ''}`,
                preview: f.preview?.replace(/\s+/g, ' ').slice(0, 90).trim(),
              }))
        }
        listTitle="Moje tabuľky"
        emptyText="Začni prázdnou tabuľkou, vyber šablónu alebo otvor Excel (.xlsx) z telefónu."
        onNew={newSheetFile}
        onImport={importSheet}
        onOpen={(id) => nav.push({ name: 'sheetEditor', id })}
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
                    Alert.alert(`Zmazať „${menu.name}“?`, 'Tabuľka sa natrvalo odstráni.', [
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
        title="Názov tabuľky"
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
  tpl: { height: 112, borderWidth: 1, borderColor: C.line, borderRadius: 8, padding: 10, elevation: 1, alignItems: 'center', justifyContent: 'center' },
  blank: { borderStyle: 'dashed', borderWidth: 2, elevation: 0 },
  tplT: { fontFamily: F.sb, fontSize: 12, textAlign: 'center', marginTop: 7 },
  sh: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingTop: 22, paddingBottom: 10 },
  imp: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: M.soft, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, marginHorizontal: 20, marginBottom: 9, borderWidth: 1, borderColor: C.line, borderRadius: 14, padding: 12 },
  ic: { width: 42, height: 42, borderRadius: 11, backgroundColor: M.soft, alignItems: 'center', justifyContent: 'center' },
});
