import { BrandIcon } from '../brand/Logo';
import React from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { Check, ChevronDown, Home, Search, Settings, ScanText, FileDown, FilePlus2, Table2, ScanLine, Signature, Presentation, NotebookPen, CalendarDays } from 'lucide-react-native';
import { C, F } from '../theme';
import { T } from './ui';
import { MODULES, MODULE_ORDER, ModuleKey } from '../modules';
import { nav } from '../nav';

export function ModLogo({ m, size = 40 }: { m: ModuleKey; size?: number }) {
  return <BrandIcon k={m} size={size} />;
}

/** Hlavička vnútri modulu s prepínačom „SKENKO Text ▾“. */
export function ModuleHeader({ m, right }: { m: ModuleKey; right?: React.ReactNode }) {
  const M = MODULES[m];
  return (
    <View style={st.mh}>
      <Pressable style={({ pressed }) => [st.pill, pressed && { opacity: 0.7 }]} onPress={() => nav.switcher(true)}>
        <ModLogo m={m} size={30} />
        <T style={st.pillT}>
          SKENKO <T style={[st.pillT, { color: m === 'scan' ? M.dark : M.color }]}>{M.name}</T>
        </T>
        <ChevronDown size={16} color={C.ink} strokeWidth={2.4} />
      </Pressable>
      <View style={{ flexDirection: 'row', gap: 16, alignItems: 'center' }}>
        {right}
        <Pressable hitSlop={10} onPress={() => nav.tab('search')}>
          <Search size={22} color={C.ink} strokeWidth={2} />
        </Pressable>
        <Pressable hitSlop={10} onPress={() => nav.tab('settings')}>
          <Settings size={22} color={C.ink} strokeWidth={1.9} />
        </Pressable>
      </View>
    </View>
  );
}

function Sheet({ visible, onClose, children }: { visible: boolean; onClose: () => void; children: React.ReactNode }) {
  return (
    <Modal transparent visible={visible} animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={st.bg} onPress={onClose}>
        <Pressable style={st.sheet}>
          <View style={st.grab} />
          {children}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

export function ModuleSwitcher({ visible, current }: { visible: boolean; current: ModuleKey | null }) {
  return (
    <Sheet visible={visible} onClose={() => nav.switcher(false)}>
      <T style={st.title}>Prepnúť modul</T>
      {MODULE_ORDER.map((k) => {
        const M = MODULES[k];
        const on = k === current;
        return (
          <Pressable key={k} onPress={() => nav.module(k)} style={[st.item, on && { borderColor: M.color, borderWidth: 2, backgroundColor: M.soft }]}>
            <ModLogo m={k} size={46} />
            <View style={{ flex: 1 }}>
              <T style={{ fontFamily: F.xb, fontSize: 16 }}>SKENKO {M.name}</T>
              <T style={{ color: C.mute, fontSize: 12, marginTop: 2 }}>{M.desc}</T>
            </View>
            {on && <Check size={22} color={C.ink} strokeWidth={2.6} />}
          </Pressable>
        );
      })}
      <Pressable onPress={() => nav.module(null)} style={[st.item, { borderWidth: 0, backgroundColor: C.soft }]}>
        <Home size={22} color={C.ink} strokeWidth={1.9} />
        <T style={{ fontFamily: F.b, fontSize: 15, flex: 1 }}>Späť na výber modulov</T>
      </Pressable>
    </Sheet>
  );
}

export type CreateAction = { key: string; label: string; sub: string; icon: React.ReactNode; m: ModuleKey; onPress: () => void };

export function CreateMenu({ visible, actions }: { visible: boolean; actions: CreateAction[] }) {
  return (
    <Sheet visible={visible} onClose={() => nav.create(false)}>
      <T style={st.title}>Čo chceš vytvoriť?</T>
      {actions.map((a, i) => {
        const M = MODULES[a.m];
        return (
          <Pressable
            key={a.key}
            onPress={() => {
              nav.create(false);
              setTimeout(a.onPress, 200);
            }}
            style={({ pressed }) => [st.act, i === 0 && { backgroundColor: M.soft }, pressed && { opacity: 0.7 }]}
          >
            <View style={[st.actIc, { backgroundColor: i === 0 ? M.color : '#fff', borderColor: i === 0 ? M.color : C.line }]}>{a.icon}</View>
            <View style={{ flex: 1 }}>
              <T style={{ fontFamily: F.b, fontSize: 15 }}>{a.label}</T>
              <T style={{ color: C.mute, fontSize: 12.5, marginTop: 1 }}>{a.sub}</T>
            </View>
          </Pressable>
        );
      })}
    </Sheet>
  );
}

export const createIcons = {
  scan: (c = C.ink) => <ScanLine size={24} color={c} strokeWidth={1.9} />,
  text: (c = C.ink) => <FilePlus2 size={24} color={c} strokeWidth={1.8} />,
  slides: (c = C.ink) => <Presentation size={24} color={c} strokeWidth={1.8} />,
  notes: (c = C.ink) => <NotebookPen size={24} color={c} strokeWidth={1.8} />,
  cal: (c = C.ink) => <CalendarDays size={24} color={c} strokeWidth={1.8} />,
  sheet: (c = C.ink) => <Table2 size={24} color={c} strokeWidth={1.8} />,
  import: (c = C.ink) => <FileDown size={24} color={c} strokeWidth={1.8} />,
  ocr: (c = C.ink) => <ScanText size={24} color={c} strokeWidth={1.8} />,
  sign: (c = C.ink) => <Signature size={24} color={c} strokeWidth={1.8} />,
};

const st = StyleSheet.create({
  mh: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingTop: 10, paddingBottom: 8 },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    borderWidth: 1,
    borderColor: C.line,
    borderRadius: 16,
    paddingLeft: 6,
    paddingRight: 12,
    paddingVertical: 6,
    backgroundColor: C.card,
    elevation: 2,
  },
  pillT: { fontFamily: F.bl, fontSize: 17, letterSpacing: -0.2 },
  bg: { flex: 1, backgroundColor: 'rgba(0,0,0,.3)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: C.card, borderTopLeftRadius: 26, borderTopRightRadius: 26, padding: 18, paddingBottom: 40 },
  grab: { width: 44, height: 5, borderRadius: 3, backgroundColor: '#DCDFE4', alignSelf: 'center', marginBottom: 14 },
  title: { fontFamily: F.b, fontSize: 19, marginBottom: 12, marginLeft: 4 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 12, borderRadius: 16, borderWidth: 1, borderColor: C.line, marginBottom: 8 },
  act: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 10, borderRadius: 16, marginBottom: 4 },
  actIc: { width: 46, height: 46, borderRadius: 14, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
});
