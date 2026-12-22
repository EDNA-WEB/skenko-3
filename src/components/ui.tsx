import React from 'react';
import {
  ActivityIndicator,
  Image,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  ViewStyle,
  TextStyle,
} from 'react-native';
import { ArrowLeft, MoreVertical } from 'lucide-react-native';
import { C, F } from '../theme';
import { tr, trChildren } from '../i18n';
import { Doc, formatDate, pagesLabel } from '../store';

export function T({ style, children, ...p }: React.ComponentProps<typeof Text>) {
  return (
    <Text {...p} style={[{ fontFamily: F.r, color: C.ink }, style]}>
      {trChildren(children)}
    </Text>
  );
}

export function Header({
  title,
  sub,
  onBack,
  onMore,
  right,
  onTitle,
}: {
  title: string;
  sub?: string;
  onBack?: () => void;
  onMore?: () => void;
  right?: React.ReactNode;
  onTitle?: () => void;
}) {
  return (
    <View style={s.hdr}>
      {onBack && (
        <Pressable onPress={onBack} hitSlop={12} style={s.hbtn}>
          <ArrowLeft size={24} color={C.ink} strokeWidth={2} />
        </Pressable>
      )}
      <Pressable style={{ flex: 1 }} onPress={onTitle} disabled={!onTitle}>
        <T style={s.htitle} numberOfLines={1}>
          {title}
        </T>
        {!!sub && (
          <T style={s.hsub} numberOfLines={1}>
            {sub}
          </T>
        )}
      </Pressable>
      {right}
      {onMore && (
        <Pressable onPress={onMore} hitSlop={12} style={s.hbtn}>
          <MoreVertical size={24} color={C.ink} strokeWidth={2.4} />
        </Pressable>
      )}
    </View>
  );
}

export function Btn({
  label,
  icon,
  onPress,
  kind = 'y',
  style,
  disabled,
}: {
  label: string;
  icon?: React.ReactNode;
  onPress: () => void;
  kind?: 'y' | 's' | 'dark';
  style?: ViewStyle;
  disabled?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        s.btn,
        kind === 'y' && { backgroundColor: C.y },
        kind === 's' && { borderWidth: 1, borderColor: C.line, backgroundColor: C.card },
        kind === 'dark' && { backgroundColor: C.inv },
        (pressed || disabled) && { opacity: 0.6 },
        style,
      ]}
    >
      {icon}
      <T style={[s.btnT, kind === 'dark' && { color: '#fff' }]}>{label}</T>
    </Pressable>
  );
}

export function Tag({ label, kind }: { label: string; kind?: 'g' | 'y' }) {
  return (
    <View style={[s.tag, kind === 'g' && { backgroundColor: C.greenBg }, kind === 'y' && { backgroundColor: C.yl }]}>
      <T style={[s.tagT, kind === 'g' && { color: C.green }, kind === 'y' && { color: '#7a5c00' }]}>{label}</T>
    </View>
  );
}

export function OcrTag({ d }: { d: Doc }) {
  if (d.ocr === 'done') return <Tag label="Text rozpoznaný ✓" kind="g" />;
  if (d.ocr === 'running') return <Tag label="Rozpoznávam text…" kind="y" />;
  if (d.ocr === 'error') return <Tag label="Text sa nepodarilo rozpoznať" />;
  return <Tag label={d.kind === 'import' ? 'Importované PDF' : 'Bez textu'} />;
}

export function Thumb({ uri, style }: { uri?: string; style?: ViewStyle }) {
  return (
    <View style={[s.thumb, style]}>
      {uri ? <Image source={{ uri }} style={StyleSheet.absoluteFill} resizeMode="cover" /> : null}
    </View>
  );
}

export function DocRow({ d, onPress, snippet }: { d: Doc; onPress: () => void; snippet?: React.ReactNode }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [s.row, pressed && { backgroundColor: C.soft }]}>
      <Thumb uri={d.pages[0]?.thumb} style={{ width: 54, height: 72 }} />
      <View style={{ flex: 1 }}>
        <T style={{ fontFamily: F.b, fontSize: 16 }} numberOfLines={1}>
          {d.name}
        </T>
        <T style={{ color: C.mute, fontSize: 13, marginTop: 2 }}>
          {formatDate(d.updated)} · {pagesLabel(d.pages.length)}
        </T>
        {snippet ? (
          <T style={{ color: C.ink2, fontSize: 12.5, marginTop: 4 }} numberOfLines={2}>
            {snippet}
          </T>
        ) : (
          <View style={{ flexDirection: 'row', marginTop: 6 }}>
            <OcrTag d={d} />
          </View>
        )}
      </View>
    </Pressable>
  );
}

export function Empty({ icon, title, text, bg = C.yl }: { icon: React.ReactNode; title: string; text: string; bg?: string }) {
  return (
    <View style={{ alignItems: 'center', padding: 36, gap: 10 }}>
      <View style={{ width: 72, height: 72, borderRadius: 20, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }}>
        {icon}
      </View>
      <T style={{ fontFamily: F.b, fontSize: 17, marginTop: 6 }}>{title}</T>
      <T style={{ color: C.mute, textAlign: 'center', lineHeight: 20 }}>{text}</T>
    </View>
  );
}

export function Busy({ text }: { text: string | null }) {
  return (
    <Modal transparent visible={!!text} animationType="fade" statusBarTranslucent>
      <View style={s.busyBg}>
        <View style={s.busy}>
          <ActivityIndicator size="large" color={C.ink} />
          <T style={{ fontFamily: F.sb, marginTop: 14, textAlign: 'center' }}>{text}</T>
        </View>
      </View>
    </Modal>
  );
}

export function PromptModal({
  visible,
  title,
  initial,
  ok = 'Uložiť',
  onOk,
  onCancel,
}: {
  visible: boolean;
  title: string;
  initial: string;
  ok?: string;
  onOk: (v: string) => void;
  onCancel: () => void;
}) {
  const [v, setV] = React.useState(initial);
  React.useEffect(() => setV(initial), [initial, visible]);
  return (
    <Modal transparent visible={visible} animationType="fade" onRequestClose={onCancel} statusBarTranslucent>
      <View style={s.busyBg}>
        <View style={[s.busy, { alignItems: 'stretch', width: '86%' }]}>
          <T style={{ fontFamily: F.b, fontSize: 18, marginBottom: 14 }}>{title}</T>
          <TextInput
            value={v}
            onChangeText={setV}
            autoFocus
            selectTextOnFocus
            style={s.input}
            onSubmitEditing={() => v.trim() && onOk(v.trim())}
          />
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 16 }}>
            <Btn label="Zrušiť" kind="s" onPress={onCancel} style={{ flex: 1 }} />
            <Btn label={ok} onPress={() => v.trim() && onOk(v.trim())} style={{ flex: 1 }} />
          </View>
        </View>
      </View>
    </Modal>
  );
}

export type SheetItem = { label: string; icon?: React.ReactNode; danger?: boolean; onPress: () => void };
export function ActionSheet({ items, visible, onClose, title }: { items: SheetItem[]; visible: boolean; onClose: () => void; title?: string }) {
  return (
    <Modal transparent visible={visible} animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={[s.busyBg, { justifyContent: 'flex-end' }]} onPress={onClose}>
        <Pressable style={s.sheet}>
          <View style={s.grab} />
          {!!title && <T style={{ fontFamily: F.b, fontSize: 17, marginBottom: 8 }}>{title}</T>}
          {items.map((it) => (
            <Pressable
              key={it.label}
              style={({ pressed }) => [s.sheetItem, pressed && { backgroundColor: C.soft }]}
              onPress={() => {
                onClose();
                setTimeout(it.onPress, 150);
              }}
            >
              {it.icon}
              <T style={{ fontFamily: F.sb, fontSize: 16, color: it.danger ? C.red : C.ink }}>{it.label}</T>
            </Pressable>
          ))}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

export const s = StyleSheet.create({
  hdr: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 20, paddingVertical: 12 },
  hbtn: { padding: 2 },
  htitle: { fontFamily: F.b, fontSize: 19 } as TextStyle,
  hsub: { fontSize: 13, color: C.mute, marginTop: 2 } as TextStyle,
  btn: { flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', borderRadius: 14, paddingVertical: 16, paddingHorizontal: 14 },
  btnT: { fontFamily: F.b, fontSize: 15.5 } as TextStyle,
  tag: { backgroundColor: C.soft, borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3 },
  tagT: { fontFamily: F.b, fontSize: 11, color: C.ink2 } as TextStyle,
  thumb: { backgroundColor: C.card, borderWidth: 1, borderColor: C.line, borderRadius: 8, overflow: 'hidden' },
  row: { flexDirection: 'row', gap: 14, alignItems: 'center', borderWidth: 1, borderColor: C.line, borderRadius: 16, padding: 12, marginHorizontal: 20, marginBottom: 10 },
  busyBg: { flex: 1, backgroundColor: 'rgba(0,0,0,.35)', alignItems: 'center', justifyContent: 'center' },
  busy: { backgroundColor: C.card, borderRadius: 20, padding: 26, alignItems: 'center', minWidth: 220, maxWidth: '86%' },
  input: { borderWidth: 1, borderColor: C.line, borderRadius: 12, padding: 14, fontSize: 16, fontFamily: F.m, color: C.ink },
  sheet: { backgroundColor: C.card, borderTopLeftRadius: 26, borderTopRightRadius: 26, padding: 20, paddingBottom: 34, width: '100%' },
  grab: { width: 44, height: 5, borderRadius: 3, backgroundColor: '#DCDFE4', alignSelf: 'center', marginBottom: 14 },
  sheetItem: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 15, paddingHorizontal: 8, borderRadius: 12 },
});
