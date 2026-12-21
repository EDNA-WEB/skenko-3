import React, { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Sheet as SheetIc, MoreVertical, Plus, FileDown, Pencil, Copy, Trash2 } from 'lucide-react-native';
import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import { C, F } from '../theme';
import { ActionSheet, Empty, PromptModal, T } from '../components/ui';
import { ModuleHeader } from '../components/modui';
import { MODULES } from '../modules';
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
  const name = tpl === 'blank' ? nextName('sheets') : `${t.name} ${new Date().toLocaleDateString('sk-SK')}`;
  const f = createOffice('sheets', name, { template: tpl });
  nav.push({ name: 'sheetEditor', id: f.id });
}

export async function importSheet() {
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
    nav.push({ name: 'sheetEditor', id: f.id });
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
      <ScrollView contentContainerStyle={{ paddingBottom: 130 }}>
        <ModuleHeader m="sheets" />
        <T style={st.lab}>Začni novou</T>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingHorizontal: 20 }}>
          {TPL.map((t) => (
            <Pressable key={t.key} style={{ width: 86 }} onPress={() => newSheetFile(t.key)}>
              <View style={[st.tpl, { backgroundColor: t.tint }, t.key === 'blank' && st.blank]}>
                {t.key === 'blank' ? (
                  <Plus size={32} color="#B6BBC4" strokeWidth={1.6} />
                ) : (
                  <View style={{ width: '100%', gap: 3 }}>
                    {[0, 1, 2, 3, 4].map((r) => (
                      <View key={r} style={{ flexDirection: 'row', gap: 3 }}>
                        {[0, 1, 2].map((c) => (
                          <View key={c} style={{ flex: 1, height: 11, borderRadius: 1, backgroundColor: r === 0 ? '#1F6E43' : 'rgba(255,255,255,.9)' }} />
                        ))}
                      </View>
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
          <T style={{ fontFamily: F.b, fontSize: 16 }}>Moje tabuľky</T>
          <Pressable onPress={importSheet} style={st.imp} hitSlop={6}>
            <FileDown size={16} color={M.color} strokeWidth={2} />
            <T style={{ fontFamily: F.b, fontSize: 13, color: M.color }}>Otvoriť .xlsx / .csv</T>
          </Pressable>
        </View>

        {files.length === 0 ? (
          <Empty icon={<SheetIc size={32} color={M.color} />} title="Zatiaľ žiadne tabuľky" text="Vyber šablónu vyššie alebo otvor súbor Excel (.xlsx) z telefónu." bg={M.soft} />
        ) : (
          files.map((f) => (
            <Pressable key={f.id} onPress={() => nav.push({ name: 'sheetEditor', id: f.id })} style={({ pressed }) => [st.row, pressed && { backgroundColor: C.soft }]}>
              <View style={st.ic}>
                <SheetIc size={22} color={M.color} strokeWidth={1.8} />
              </View>
              <View style={{ flex: 1 }}>
                <T style={{ fontFamily: F.b, fontSize: 15 }} numberOfLines={1}>
                  {f.name}
                </T>
                <T style={{ fontSize: 12.5, color: C.mute, marginTop: 2 }}>
                  {formatDate(f.updated)}
                  {f.sheets ? ` · ${f.sheets} ${f.sheets === 1 ? 'hárok' : f.sheets < 5 ? 'hárky' : 'hárkov'}` : ''}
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
