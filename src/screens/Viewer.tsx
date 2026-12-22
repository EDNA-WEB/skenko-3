import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Image, Pressable, ScrollView, StyleSheet, TextInput, View, useWindowDimensions } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import * as Sharing from 'expo-sharing';
import PdfThumbnail from 'react-native-pdf-thumbnail';
import { File } from 'expo-file-system';
import { ChevronDown, ChevronUp, Copy, FileText, FileType, Search, Share2, X, ChevronLeft, ChevronRight } from 'lucide-react-native';
import { C, F } from '../theme';
import { tr } from '../i18n';
import { Header, T } from '../components/ui';
import { getDoc, norm, pdfFile, useStore } from '../store';
import { exportFile, safeName } from '../pdf';
import { nav, sharePdf } from '../nav';
import { queueOcr } from '../ocr';

function esc(s: string) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

export default function Viewer({ id, page = 0, q: q0 = '' }: { id: string; page?: number; q?: string }) {
  useStore();
  const d = getDoc(id);
  const [pi, setPi] = useState(page);
  const [q, setQ] = useState(q0);
  const [searching, setSearching] = useState(!!q0);
  const [hi, setHi] = useState<{ uri: string; w: number; h: number } | null>(null);
  const { width } = useWindowDimensions();

  const p = d?.pages[Math.min(pi, (d?.pages.length ?? 1) - 1)];

  useEffect(() => {
    if (!d) return;
    let on = true;
    let made: string | null = null;
    setHi(null);
    PdfThumbnail.generate(pdfFile(id).uri, pi, { maxWidth: 1400, quality: 85 })
      .then((r) => {
        made = r.uri;
        if (on) setHi({ uri: r.uri, w: r.width, h: r.height });
      })
      .catch(() => {});
    return () => {
      on = false;
      // náhľad vo vysokom rozlíšení netreba držať v pamäti telefónu
      setTimeout(() => {
        try {
          if (made) new File(made).delete();
        } catch {}
      }, 1500);
    };
  }, [id, pi, p?.thumb]);

  const nq = norm(q.trim());
  const hits = useMemo(() => {
    if (!d || !nq) return [] as number[];
    return d.pages.map((pg, i) => ((pg.words ?? []).filter((w) => norm(w.t).includes(nq)).length ? i : -1)).filter((i) => i >= 0);
  }, [d, nq]);
  const totalHits = useMemo(() => (d && nq ? d.pages.reduce((a, pg) => a + (pg.words ?? []).filter((w) => norm(w.t).includes(nq)).length, 0) : 0), [d, nq]);

  if (!d || !p) return null;
  const imgW = width - 40;
  const ratio = hi ? hi.h / hi.w : 1.414;
  const imgH = imgW * ratio;
  const allText = d.pages.map((x) => x.text ?? '').join('\n\n');

  const jump = (dir: 1 | -1) => {
    if (!hits.length) return;
    const next = dir === 1 ? hits.find((i) => i > pi) ?? hits[0] : [...hits].reverse().find((i) => i < pi) ?? hits[hits.length - 1];
    setPi(next);
  };

  const share = async (name: string, content: string, mime: string) => {
    const uri = exportFile(name, content);
    await Sharing.shareAsync(uri, { mimeType: mime, dialogTitle: name });
  };

  return (
    <View style={{ flex: 1 }}>
      <Header
        title={d.name}
        sub={`Strana ${pi + 1} z ${d.pages.length}`}
        onBack={nav.back}
        right={
          <Pressable onPress={() => setSearching(!searching)} hitSlop={12}>
            <Search size={22} color={C.ink} strokeWidth={2} />
          </Pressable>
        }
      />
      {searching && (
        <View style={st.found}>
          <TextInput
            value={q}
            onChangeText={setQ}
            autoFocus={!q0}
            placeholder={tr("Hľadať v dokumente…")}
            placeholderTextColor="#a08a3a"
            style={st.foundIn}
          />
          {!!nq && <T style={st.foundT}>{totalHits}×</T>}
          <Pressable onPress={() => jump(-1)} hitSlop={8}>
            <ChevronUp size={22} color="#5a4a00" />
          </Pressable>
          <Pressable onPress={() => jump(1)} hitSlop={8}>
            <ChevronDown size={22} color="#5a4a00" />
          </Pressable>
          <Pressable onPress={() => { setQ(''); setSearching(false); }} hitSlop={8}>
            <X size={20} color="#5a4a00" />
          </Pressable>
        </View>
      )}

      <ScrollView contentContainerStyle={{ paddingBottom: 380 }}>
        <View style={[st.page, { width: imgW, height: imgH }]}>
          <Image source={{ uri: hi?.uri ?? p.thumb }} style={{ width: imgW, height: imgH }} resizeMode="contain" />
          {(p.words ?? []).map((w, i) => {
            const m = nq && norm(w.t).includes(nq);
            if (!m) return null;
            return (
              <View
                key={i}
                style={{
                  position: 'absolute',
                  left: w.x * imgW - 2,
                  top: w.y * imgH - 1,
                  width: w.w * imgW + 4,
                  height: w.h * imgH + 2,
                  backgroundColor: 'rgba(255,204,26,.45)',
                  borderRadius: 3,
                }}
              />
            );
          })}
          {!hi && <ActivityIndicator style={{ position: 'absolute', top: 12, right: 12 }} color={C.ink} />}
        </View>
        <View style={st.pager}>
          <Pressable disabled={pi === 0} onPress={() => setPi(pi - 1)} style={[st.pbtn, pi === 0 && { opacity: 0.3 }]}>
            <ChevronLeft size={22} color={C.ink} />
          </Pressable>
          <T style={{ fontFamily: F.sb, color: C.ink2 }}>
            {pi + 1} / {d.pages.length}
          </T>
          <Pressable disabled={pi >= d.pages.length - 1} onPress={() => setPi(pi + 1)} style={[st.pbtn, pi >= d.pages.length - 1 && { opacity: 0.3 }]}>
            <ChevronRight size={22} color={C.ink} />
          </Pressable>
        </View>
      </ScrollView>

      <View style={st.sheet}>
        <View style={st.grab} />
        <View style={st.shh}>
          <T style={{ fontFamily: F.b, fontSize: 17 }}>Rozpoznaný text</T>
          {p.text !== undefined ? (
            <T style={st.conf}>{p.words?.length ?? 0} slov</T>
          ) : d.ocr === 'running' ? (
            <T style={[st.conf, { backgroundColor: C.yl, color: '#7a5c00' }]}>Rozpoznávam…</T>
          ) : null}
        </View>
        <ScrollView style={st.txt} nestedScrollEnabled>
          {p.text !== undefined ? (
            <T selectable style={st.txtT}>
              {p.text.trim() || 'Na tejto strane sa nenašiel žiadny text.'}
            </T>
          ) : d.ocr === 'running' ? (
            <T style={st.txtT}>Text sa práve rozpoznáva, o chvíľu sa tu zobrazí.</T>
          ) : (
            <Pressable onPress={() => queueOcr(id)}>
              <T style={[st.txtT, { fontFamily: F.sb, color: C.ink }]}>Text ešte nie je rozpoznaný. Ťukni sem a spusti rozpoznávanie.</T>
            </Pressable>
          )}
        </ScrollView>
        <View style={st.acts}>
          <Act
            icon={<Copy size={20} color={C.ink} />}
            label="Kopírovať"
            onPress={async () => {
              await Clipboard.setStringAsync(p.text ?? '');
              Alert.alert('Skopírované', `Text strany ${pi + 1} je v schránke.`);
            }}
          />
          <Act
            icon={<FileType size={20} color={C.ink} />}
            label="Do Wordu"
            onPress={() =>
              share(
                `${safeName(d.name)}.doc`,
                `<html><head><meta charset="utf-8"><title>${esc(d.name)}</title></head><body style="font-family:Calibri,Arial">` +
                  d.pages.map((x, i) => `<h3>Strana ${i + 1}</h3>` + (x.text ?? '').split(/\n\n+/).map((b) => `<p>${esc(b).replace(/\n/g, '<br>')}</p>`).join('')).join('<br style="page-break-before:always">') +
                  '</body></html>',
                'application/msword',
              )
            }
          />
          <Act icon={<FileText size={20} color={C.ink} />} label="Uložiť TXT" onPress={() => share(`${safeName(d.name)}.txt`, allText, 'text/plain')} />
          <Act icon={<Share2 size={20} color={C.ink} />} label="Zdieľať" onPress={() => sharePdf(d)} />
        </View>
      </View>
    </View>
  );
}

function Act({ icon, label, onPress }: { icon: React.ReactNode; label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [st.act, pressed && { backgroundColor: C.soft }]}>
      {icon}
      <T style={{ fontFamily: F.sb, fontSize: 12 }}>{label}</T>
    </Pressable>
  );
}

const st = StyleSheet.create({
  found: { marginHorizontal: 20, marginBottom: 8, backgroundColor: C.yl, borderRadius: 12, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 10 },
  foundIn: { flex: 1, paddingVertical: 10, fontFamily: F.sb, color: '#5a4a00', fontSize: 14 },
  foundT: { fontFamily: F.b, color: '#5a4a00', fontSize: 13 },
  page: { marginHorizontal: 20, marginTop: 6, borderRadius: 10, borderWidth: 1, borderColor: C.line, overflow: 'hidden', backgroundColor: C.card },
  pager: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 22, marginTop: 14 },
  pbtn: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, borderColor: C.line, alignItems: 'center', justifyContent: 'center' },
  sheet: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 360, backgroundColor: C.card, borderTopLeftRadius: 26, borderTopRightRadius: 26, paddingHorizontal: 20, paddingTop: 12, elevation: 16 },
  grab: { width: 44, height: 5, borderRadius: 3, backgroundColor: '#DCDFE4', alignSelf: 'center', marginBottom: 14 },
  shh: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  conf: { fontFamily: F.b, fontSize: 12, color: C.green, backgroundColor: C.greenBg, paddingHorizontal: 9, paddingVertical: 4, borderRadius: 8, overflow: 'hidden' },
  txt: { backgroundColor: C.soft, borderRadius: 12, padding: 14, flexGrow: 0, height: 180 },
  txtT: { fontSize: 13.5, lineHeight: 21, color: C.ink2 },
  acts: { flexDirection: 'row', gap: 8, marginTop: 14 },
  act: { flex: 1, borderWidth: 1, borderColor: C.line, borderRadius: 12, paddingVertical: 12, alignItems: 'center', gap: 5 },
});
