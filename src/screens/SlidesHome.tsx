import { tr, LOCALE } from '../i18n';
import React, { useState } from 'react';
import { Alert, View } from 'react-native';
import { Pencil, Copy, Trash2 } from 'lucide-react-native';
import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import { C } from '../theme';
import { ActionSheet, PromptModal } from '../components/ui';
import { OfficeHome } from '../components/OfficeHome';
import { createOffice, deleteOffice, duplicateOffice, nextName, OfficeFile, renameOffice, useOffice } from '../files';
import { formatDate } from '../store';

const plural = (n: number, one: string, few: string, many: string) => (n === 1 ? `1 ${one}` : n >= 2 && n <= 4 ? `${n} ${few}` : `${n} ${many}`);
import { nav, withBusy } from '../nav';

// rovnaké šablóny ako v editore (editors/slides/src/templates.ts)
const TPL: { key: string; name: string; desc: string; colors: [string, string] }[] = [
  { key: 'ponuka', colors: ['#14213D', '#EE7A1B'] as [string, string], name: 'Cenová ponuka', desc: 'o nás, rozsah prác, cena, termín' },
  { key: 'porada', colors: ['#1C2A44', '#6B7BD1'] as [string, string], name: 'Porada', desc: 'program, výsledky, úlohy' },
  { key: 'skolenie', colors: ['#0F3A8A', '#2F6FE4'] as [string, string], name: 'Školenie', desc: 'ciele, obsah, zhrnutie' },
  { key: 'firma', colors: ['#141414', '#C8A55A'] as [string, string], name: 'Prezentácia firmy', desc: 'služby, čísla, referencie' },
  { key: 'referat', colors: ['#FF6B4A', '#FFB23E'] as [string, string], name: 'Školský referát', desc: 'úvod, hlavné body, záver' },
  { key: 'projekt', colors: ['#1E4D2B', '#3E9B4F'] as [string, string], name: 'Projekt', desc: 'cieľ, harmonogram, rozpočet' },
];

export function newSlidesFile(tpl = 'blank') {
  const t = TPL.find((x) => x.key === tpl);
  const name = !t ? nextName('slides') : `${tr(t.name)} ${new Date().toLocaleDateString(LOCALE)}`;
  const f = createOffice('slides', name, { template: tpl, isNew: true });
  nav.push({ name: 'slidesEditor', id: f.id });
}

export async function importSlides() {
  const r = await DocumentPicker.getDocumentAsync({
    type: ['application/vnd.openxmlformats-officedocument.presentationml.presentation', 'application/vnd.ms-powerpoint'],
    copyToCacheDirectory: true,
  });
  if (r.canceled || !r.assets[0]) return;
  const a = r.assets[0];
  await withBusy('Otváram prezentáciu…', async () => {
    if (/\.(ppt|pps)$/i.test(a.name)) throw new Error(tr('Starý formát .ppt zatiaľ nepodporujem – ulož ho v PowerPointe ako .pptx.'));
    const name = a.name.replace(/\.(pptx|ppsx)$/i, '');
    const f = createOffice('slides', name, { pptxB64: await new File(a.uri).base64() });
    nav.push({ name: 'slidesEditor', id: f.id });
  });
}

export default function SlidesHome() {
  const files = useOffice()
    .filter((f) => f.kind === 'slides')
    .sort((a, b) => b.updated - a.updated);
  const [menu, setMenu] = useState<OfficeFile | null>(null);
  const [rename, setRename] = useState<OfficeFile | null>(null);

  return (
    <View style={{ flex: 1 }}>
      <OfficeHome
        m="slides"
        title="Nová prezentácia"
        sub="Snímky, motívy, prechody a animácie ako v PowerPointe – a prezentovanie priamo z telefónu."
        newLabel="Prázdna"
        importLabel="Otvoriť .pptx"
        templates={TPL}
        files={files.map((f) => ({
          id: f.id,
          name: f.name,
          meta: `${formatDate(f.updated)} · ${plural(f.pages ?? 1, 'snímka', 'snímky', 'snímok')}`,
          preview: f.preview?.replace(/\s+/g, ' ').slice(0, 90).trim(),
        }))}
        listTitle="Moje prezentácie"
        emptyText="Začni prázdnou prezentáciou, vyber šablónu alebo otvor PowerPoint (.pptx) z telefónu."
        onNew={newSlidesFile}
        onImport={importSlides}
        onOpen={(id) => nav.push({ name: 'slidesEditor', id })}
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
                    Alert.alert(`${tr('Zmazať')} „${menu.name}“?`, tr('Prezentácia sa natrvalo odstráni.'), [
                      { text: tr('Nie') },
                      { text: tr('Zmazať'), style: 'destructive', onPress: () => deleteOffice(menu.id) },
                    ]),
                },
              ]
            : []
        }
      />
      <PromptModal
        visible={!!rename}
        title="Názov prezentácie"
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
