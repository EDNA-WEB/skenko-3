import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Modal, PanResponder, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Svg, { Line, Rect } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { File, Paths } from 'expo-file-system';
import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { Crop, Flag, Pause, Play, Redo2, RotateCcw, RotateCw, Scissors, Split, Undo2, Volume2, WandSparkles, X } from 'lucide-react-native';
import { C, F } from '../theme';
import { T } from '../components/ui';
import { MODULES } from '../modules';
import { Block, adoptMedia, bid, fmtDur, mediaFile } from '../notes';
import { Edl, cut, edlLen, intersect, keep, slice, speechRanges, toDisp, toOrig, waveFor } from '../audioEdl';
import { audioAnalyze, audioRender } from '../../modules/skenko-native';
import { LANG, tr } from '../i18n';

type AudioBlock = Extract<Block, { t: 'audio' }>;
const M = MODULES.notes;
const RED = '#E5383B';
const GAINS = [1, 1.5, 2, 3];
const SPEEDS = [1, 1.5, 2, 0.75];
const BARS = 90;
type Snap = { edl: Edl; gain: number; marks: number[]; splits: number[] };

const nf = (n: number) => String(n).replace('.', LANG === 'en' ? '.' : ',');

export default function AudioEditor({ b, onClose, onSave }: { b: AudioBlock; onClose: () => void; onSave: (blocks: AudioBlock[]) => void }) {
  const insets = useSafeAreaInsets();
  const uri = mediaFile(b.file).uri;
  const player = useAudioPlayer(uri, { updateInterval: 50 });
  const s = useAudioPlayerStatus(player);

  const [info, setInfo] = useState<{ dur: number; peaks: number[]; win: number } | null>(null);
  const [st8, setSt8] = useState<Snap>({ edl: [[0, b.dur]], gain: 1, marks: b.marks ?? [], splits: [] });
  const [undo, setUndo] = useState<Snap[]>([]);
  const [redo, setRedo] = useState<Snap[]>([]);
  const [sel, setSel] = useState<[number, number] | null>(null);
  const [head, setHead] = useState(0); // čas v upravenej nahrávke
  const [rate, setRate] = useState(1);
  const [busy, setBusy] = useState<string | null>(null);
  const [w, setW] = useState(0);

  // priebeh hlasitosti z celého súboru (presná vlna, hľadanie ticha)
  useEffect(() => {
    let dead = false;
    audioAnalyze(uri, 50)
      .then((r) => {
        if (dead) return;
        const dur = r.dur || b.dur;
        setInfo({ dur, peaks: r.peaks, win: 0.05 });
        setSt8((x) => (undo.length ? x : { ...x, edl: [[0, dur]] }));
      })
      .catch(() => !dead && setInfo({ dur: b.dur, peaks: b.lv, win: b.dur / Math.max(1, b.lv.length) }));
    return () => {
      dead = true;
      try {
        player.pause();
      } catch {}
    };
  }, []);

  const { edl, gain, marks, splits } = st8;
  const L = edlLen(edl);
  const wave = useMemo(() => (info ? waveFor(edl, info.peaks, info.win, BARS) : b.lv), [info, edl]);

  // prehrávanie preskakuje vystrihnuté časti
  const playing = s.playing;
  useEffect(() => {
    if (!playing) return;
    const t = s.currentTime;
    const d = toDisp(edl, t);
    if (d === null) {
      const next = edl.find(([a]) => a > t);
      if (next) player.seekTo(next[0]);
      else {
        player.pause();
        setHead(0);
      }
      return;
    }
    if (sel && d >= sel[1]) {
      player.pause();
      setHead(sel[0]);
      return;
    }
    setHead(d);
  }, [s.currentTime]);
  useEffect(() => {
    if (s.didJustFinish) setHead(0);
  }, [s.didJustFinish]);

  const seek = (d: number) => {
    const x = Math.max(0, Math.min(L, d));
    setHead(x);
    player.seekTo(toOrig(edl, x));
  };
  const togglePlay = () => {
    if (playing) return player.pause();
    let from = head;
    if (sel && (head < sel[0] || head >= sel[1] - 0.05)) from = sel[0];
    if (from >= L - 0.05) from = 0;
    seek(from);
    player.setPlaybackRate(rate);
    player.play();
  };

  const commit = (next: Partial<Snap>, keepSel = false) => {
    setUndo((u) => [...u.slice(-40), st8]);
    setRedo([]);
    setSt8({ ...st8, ...next });
    if (!keepSel) setSel(null);
    player.pause();
  };
  const needSel = () => {
    Alert.alert(tr('Označ časť nahrávky'), tr('Potiahni prstom po vlne a označ časť, ktorú chceš upraviť.'));
  };

  const tools: { k: string; label: string; icon: React.ReactNode; color: string; on: () => void; badge?: string; off?: boolean }[] = [
    {
      k: 'crop',
      label: 'Orezať',
      color: M.color,
      icon: <Crop size={22} color={M.color} strokeWidth={2.2} />,
      on: () => {
        if (!sel) return needSel();
        commit({ edl: keep(edl, sel[0], sel[1]) });
        setHead(0);
      },
      off: !sel,
    },
    {
      k: 'cut',
      label: 'Vystrihnúť',
      color: RED,
      icon: <Scissors size={22} color={RED} strokeWidth={2.2} />,
      on: () => {
        if (!sel) return needSel();
        if (sel[1] - sel[0] >= L - 0.1) return Alert.alert(tr('Vystrihnúť'), tr('Nemôžeš vystrihnúť celú nahrávku.'));
        commit({ edl: cut(edl, sel[0], sel[1]) });
        setHead(Math.min(sel[0], L - (sel[1] - sel[0])));
      },
      off: !sel,
    },
    {
      k: 'split',
      label: 'Rozdeliť',
      color: '#2F6FE4',
      icon: <Split size={22} color="#2F6FE4" strokeWidth={2.2} />,
      on: () => {
        if (head < 0.3 || head > L - 0.3) return Alert.alert(tr('Rozdeliť'), tr('Posuň ukazovateľ na miesto, kde chceš nahrávku rozdeliť.'));
        const o = toOrig(edl, head);
        if (splits.some((x) => Math.abs(x - o) < 0.2)) return;
        commit({ splits: [...splits, o].sort((x, y) => x - y) }, true);
      },
      badge: splits.length ? String(splits.length + 1) : undefined,
    },
    {
      k: 'mark',
      label: 'Značka',
      color: '#EE7A1B',
      icon: <Flag size={22} color="#EE7A1B" strokeWidth={2.2} />,
      on: () => {
        const o = toOrig(edl, head);
        const near = marks.findIndex((m) => Math.abs(m - o) < Math.max(0.4, L / 60));
        commit({ marks: near >= 0 ? marks.filter((_, i) => i !== near) : [...marks, o].sort((x, y) => x - y) }, true);
      },
    },
    {
      k: 'gain',
      label: 'Zosilniť',
      color: '#1D8A4C',
      icon: <Volume2 size={22} color="#1D8A4C" strokeWidth={2.2} />,
      on: () => commit({ gain: GAINS[(GAINS.indexOf(gain) + 1) % GAINS.length] }, true),
      badge: gain > 1 ? `${nf(gain)}×` : undefined,
    },
    {
      k: 'silence',
      label: 'Bez ticha',
      color: '#0E9AA7',
      icon: <WandSparkles size={22} color="#0E9AA7" strokeWidth={2.2} />,
      on: () => {
        if (!info || info.peaks.length < 4) return;
        const next = intersect(edl, speechRanges(info.peaks, info.win));
        const saved = L - edlLen(next);
        if (saved < 0.3 || !next.length) return Alert.alert(tr('Bez ticha'), tr('V nahrávke som nenašiel dlhšie ticho.'));
        commit({ edl: next });
        setHead(0);
        Alert.alert(tr('Bez ticha'), `${tr('Odstránené ticho')}: ${fmtDur(saved)}`);
      },
    },
  ];

  // dotyk na vlne: ťuknutie = ukazovateľ, potiahnutie = výber, ťahanie okraja = úprava výberu
  const g = useRef({ mode: 'none' as 'none' | 'new' | 'a' | 'b', x0: 0, moved: false });
  const live = useRef({ w, L, sel, edl });
  live.current = { w, L, sel, edl };
  const pan = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: (e) => {
          const { w: W, L: LL, sel: S } = live.current;
          const x = e.nativeEvent.locationX;
          g.current = { mode: 'new', x0: x, moved: false };
          if (S && W) {
            const ax = (S[0] / LL) * W;
            const bx = (S[1] / LL) * W;
            if (Math.abs(x - ax) < 26) g.current.mode = 'a';
            else if (Math.abs(x - bx) < 26) g.current.mode = 'b';
          }
        },
        onPanResponderMove: (_e, gs) => {
          const { w: W, L: LL, sel: S } = live.current;
          if (!W) return;
          if (Math.abs(gs.dx) > 6) g.current.moved = true;
          if (!g.current.moved) return;
          const x = Math.max(0, Math.min(W, g.current.x0 + gs.dx));
          const t = (x / W) * LL;
          if (g.current.mode === 'a' && S) setSel([Math.min(t, S[1] - 0.1), S[1]]);
          else if (g.current.mode === 'b' && S) setSel([S[0], Math.max(t, S[0] + 0.1)]);
          else {
            const t0 = (g.current.x0 / W) * LL;
            setSel([Math.min(t0, t), Math.max(t0, t)]);
          }
        },
        onPanResponderRelease: (e) => {
          const { w: W, L: LL } = live.current;
          if (!g.current.moved && W) {
            const t = (g.current.x0 / W) * LL;
            setHead(t);
            player.seekTo(toOrig(live.current.edl, t));
          }
          setSel((x) => (x && x[1] - x[0] < 0.1 ? null : x));
        },
      }),
    [],
  );

  async function save() {
    player.pause();
    const pts = splits.map((o) => toDisp(edl, o)).filter((d): d is number => d !== null && d > 0.3 && d < L - 0.3);
    const unchanged = edl.length === 1 && edl[0][0] < 0.01 && Math.abs(edl[0][1] - (info?.dur ?? b.dur)) < 0.05 && gain === 1 && !pts.length;
    if (unchanged) {
      onSave([{ ...b, marks: marks.length ? marks : undefined }]);
      return;
    }
    setBusy(tr('Ukladám nahrávku…'));
    const made: string[] = [];
    try {
      const cuts = [0, ...pts.sort((x, y) => x - y), L];
      const out: AudioBlock[] = [];
      for (let i = 0; i < cuts.length - 1; i++) {
        const ranges = slice(edl, cuts[i], cuts[i + 1]);
        if (!ranges.length) continue;
        const tmp = new File(Paths.cache, `rec-${Date.now()}-${i}.m4a`);
        const r = await audioRender(uri, tmp.uri, ranges as [number, number][], gain);
        const name = adoptMedia(tmp.uri, 'm4a');
        made.push(name);
        let lv = waveFor([[0, r.dur]], [], 1, 48);
        let dur = r.dur;
        try {
          const a = await audioAnalyze(mediaFile(name).uri, 50);
          dur = a.dur || dur;
          lv = waveFor([[0, dur]], a.peaks, 0.05, 48);
        } catch {}
        const pm = marks
          .map((o) => toDisp(edl, o))
          .filter((d): d is number => d !== null && d >= cuts[i] && d < cuts[i + 1])
          .map((d) => d - cuts[i]);
        out.push({
          id: i === 0 ? b.id : bid(),
          t: 'audio',
          file: name,
          dur,
          name: cuts.length > 2 ? `${b.name} (${i + 1})` : b.name,
          lv,
          marks: pm.length ? pm : undefined,
        });
      }
      if (!out.length) throw new Error(tr('Nič na uloženie'));
      onSave(out);
    } catch (e: any) {
      for (const n of made) {
        try {
          mediaFile(n).delete();
        } catch {}
      }
      setBusy(null);
      Alert.alert(tr('Nahrávku sa nepodarilo uložiť'), e?.message ?? String(e));
    }
  }

  const close = () => {
    if (!undo.length) return onClose();
    Alert.alert(tr('Zahodiť úpravy?'), tr('Zmeny v nahrávke sa neuložia.'), [
      { text: tr('Nie') },
      { text: tr('Zahodiť'), style: 'destructive', onPress: onClose },
    ]);
  };

  const H = 150;
  const bw = w / BARS;
  const px = (d: number) => (L ? (d / L) * w : 0);
  const shownMarks = marks.map((o) => toDisp(edl, o)).filter((d): d is number => d !== null);
  const shownSplits = splits.map((o) => toDisp(edl, o)).filter((d): d is number => d !== null);
  const changed = undo.length > 0;

  return (
    <Modal visible animationType="slide" onRequestClose={close} statusBarTranslucent navigationBarTranslucent>
      <View style={[st.wrap, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
        <View style={st.top}>
          <Pressable hitSlop={10} onPress={close} style={st.iconBtn}>
            <X size={22} color={C.ink} strokeWidth={2.2} />
          </Pressable>
          <View style={{ flex: 1, alignItems: 'center' }}>
            <T style={st.title}>Upraviť nahrávku</T>
            <T style={st.sub} numberOfLines={1}>
              {b.name}
            </T>
          </View>
          <Pressable onPress={save} disabled={!!busy} style={({ pressed }) => [st.save, !changed && { opacity: 0.55 }, pressed && { opacity: 0.8 }]}>
            <T style={st.saveT}>Uložiť</T>
          </Pressable>
        </View>

        <ScrollView contentContainerStyle={{ paddingBottom: 24 }} scrollEnabled={false}>
          <View style={st.timeRow}>
            <T style={st.time}>{fmtDur(head)}</T>
            <T style={st.timeAll}> / {fmtDur(L)}</T>
          </View>
          <T style={st.selT}>
            {sel ? `${tr('Výber')} ${fmtDur(sel[0])} – ${fmtDur(sel[1])} (${fmtDur(sel[1] - sel[0])})` : tr('Ťukni na vlnu alebo po nej potiahni a označ časť')}
          </T>

          <View style={st.waveBox} onLayout={(e) => setW(e.nativeEvent.layout.width)} {...pan.panHandlers}>
            {!info ? (
              <View style={{ height: H, alignItems: 'center', justifyContent: 'center' }} pointerEvents="none">
                <ActivityIndicator color={M.color} />
              </View>
            ) : (
              w > 0 && (
                <Svg width={w} height={H} pointerEvents="none">
                  {sel && <Rect x={px(sel[0])} y={0} width={Math.max(2, px(sel[1]) - px(sel[0]))} height={H} fill={M.color} opacity={0.13} />}
                  {wave.map((v, i) => {
                    const bh = Math.max(4, v * (H - 30));
                    const ww = Math.max(1.5, bw - 1.6);
                    const mid = (i + 0.5) * bw;
                    const d = ((i + 0.5) / BARS) * L;
                    const inSel = sel && d >= sel[0] && d <= sel[1];
                    return <Rect key={i} x={mid - ww / 2} y={(H - bh) / 2} width={ww} height={bh} rx={ww / 2} fill={inSel ? M.color : d <= head ? '#9B7BEA' : '#D9CCFB'} />;
                  })}
                  {shownMarks.map((d, i) => (
                    <Rect key={'m' + i} x={px(d) - 1} y={H - 14} width={2} height={14} fill={RED} />
                  ))}
                  {shownMarks.map((d, i) => (
                    <Rect key={'mf' + i} x={px(d)} y={H - 14} width={8} height={6} fill={RED} />
                  ))}
                  {sel && (
                    <>
                      <Rect x={px(sel[0]) - 2} y={0} width={4} height={H} rx={2} fill={M.color} />
                      <Rect x={px(sel[1]) - 2} y={0} width={4} height={H} rx={2} fill={M.color} />
                      <Rect x={px(sel[0]) - 7} y={H / 2 - 16} width={14} height={32} rx={7} fill={M.color} />
                      <Rect x={px(sel[1]) - 7} y={H / 2 - 16} width={14} height={32} rx={7} fill={M.color} />
                    </>
                  )}
                  <Rect x={Math.min(w - 2, Math.max(0, px(head) - 1))} y={0} width={2} height={H} fill={RED} />
                  {shownSplits.map((d, i) => (
                    <Line key={'s' + i} x1={px(d)} x2={px(d)} y1={4} y2={H - 4} stroke="#2F6FE4" strokeWidth={3} strokeDasharray="5,4" />
                  ))}
                </Svg>
              )
            )}
          </View>

          <View style={st.ctrls}>
            <Pressable onPress={() => seek(head - 5)} style={st.cBtn} hitSlop={6}>
              <RotateCcw size={22} color={C.ink} strokeWidth={2.1} />
              <T style={st.cBtnT}>5</T>
            </Pressable>
            <Pressable onPress={togglePlay} style={({ pressed }) => [st.play, pressed && { transform: [{ scale: 0.95 }] }]}>
              {playing ? <Pause size={28} color="#fff" fill="#fff" /> : <Play size={28} color="#fff" fill="#fff" style={{ marginLeft: 3 }} />}
            </Pressable>
            <Pressable onPress={() => seek(head + 5)} style={st.cBtn} hitSlop={6}>
              <RotateCw size={22} color={C.ink} strokeWidth={2.1} />
              <T style={st.cBtnT}>5</T>
            </Pressable>
          </View>
          <View style={st.chips}>
            <Pressable
              onPress={() => {
                const r = SPEEDS[(SPEEDS.indexOf(rate) + 1) % SPEEDS.length];
                setRate(r);
                player.setPlaybackRate(r);
              }}
              style={st.chip}
            >
              <T style={st.chipT}>
                {tr('Rýchlosť')} {nf(rate)}×
              </T>
            </Pressable>
            {sel ? (
              <Pressable onPress={() => setSel(null)} style={st.chip}>
                <T style={st.chipT}>Zrušiť výber</T>
              </Pressable>
            ) : (
              <Pressable onPress={() => setSel([0, L])} style={st.chip}>
                <T style={st.chipT}>Označiť všetko</T>
              </Pressable>
            )}
          </View>
        </ScrollView>

        <View style={st.toolbar}>
          <View style={st.undoRow}>
            <Pressable
              disabled={!undo.length}
              onPress={() => {
                setRedo((r) => [...r, st8]);
                setSt8(undo[undo.length - 1]);
                setUndo(undo.slice(0, -1));
                setSel(null);
              }}
              style={[st.undo, !undo.length && { opacity: 0.35 }]}
            >
              <Undo2 size={19} color={C.ink} strokeWidth={2.2} />
              <T style={st.undoT}>Späť</T>
            </Pressable>
            <Pressable
              disabled={!redo.length}
              onPress={() => {
                setUndo((u) => [...u, st8]);
                setSt8(redo[redo.length - 1]);
                setRedo(redo.slice(0, -1));
                setSel(null);
              }}
              style={[st.undo, !redo.length && { opacity: 0.35 }]}
            >
              <Redo2 size={19} color={C.ink} strokeWidth={2.2} />
              <T style={st.undoT}>Znova</T>
            </Pressable>
          </View>
          <View style={st.tools}>
            {tools.map((t) => (
              <Pressable key={t.k} onPress={t.on} style={({ pressed }) => [st.tool, pressed && { transform: [{ scale: 0.95 }] }]}>
                <View style={[st.tIc, { backgroundColor: t.color + '1A', borderColor: t.color + '40' }, t.off && { opacity: 0.45 }]}>
                  {t.icon}
                  {!!t.badge && (
                    <View style={[st.badge, { backgroundColor: t.color }]}>
                      <T style={st.badgeT}>{t.badge}</T>
                    </View>
                  )}
                </View>
                <T style={[st.tT, t.off && { color: C.mute }]} numberOfLines={1}>
                  {t.label}
                </T>
              </Pressable>
            ))}
          </View>
        </View>

        {busy && (
          <View style={[StyleSheet.absoluteFill, st.busy]}>
            <View style={st.busyBox}>
              <ActivityIndicator color={M.color} size="large" />
              <T style={{ marginTop: 12, fontFamily: F.b, color: C.ink }}>{busy}</T>
            </View>
          </View>
        )}
      </View>
    </Modal>
  );
}

const st = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: '#FBFAFF' },
  top: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingVertical: 10, gap: 10 },
  iconBtn: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  title: { fontFamily: F.xb, fontSize: 17, color: C.ink },
  sub: { fontSize: 12.5, color: C.mute, marginTop: 1, maxWidth: 220 },
  save: { backgroundColor: M.color, borderRadius: 20, paddingHorizontal: 18, height: 40, alignItems: 'center', justifyContent: 'center' },
  saveT: { color: '#fff', fontFamily: F.b, fontSize: 15 },
  timeRow: { flexDirection: 'row', justifyContent: 'center', alignItems: 'baseline', marginTop: 18 },
  time: { fontFamily: F.xb, fontSize: 40, color: C.ink, fontVariant: ['tabular-nums'] },
  timeAll: { fontSize: 18, color: C.mute, fontFamily: F.b },
  selT: { textAlign: 'center', color: C.mute, fontSize: 13, marginTop: 4, minHeight: 18 },
  waveBox: { marginHorizontal: 18, marginTop: 16, backgroundColor: '#fff', borderRadius: 18, borderWidth: 1, borderColor: '#ECE6FB', paddingVertical: 4, overflow: 'hidden' },
  ctrls: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 34, marginTop: 22 },
  cBtn: { width: 52, height: 52, borderRadius: 26, backgroundColor: '#F1EDFC', alignItems: 'center', justifyContent: 'center' },
  cBtnT: { position: 'absolute', fontSize: 9, fontFamily: F.xb, color: C.ink, top: 20 },
  play: { width: 72, height: 72, borderRadius: 36, backgroundColor: M.color, alignItems: 'center', justifyContent: 'center', elevation: 6, shadowColor: '#3B1E8C', shadowOpacity: 0.3, shadowRadius: 12, shadowOffset: { width: 0, height: 5 } },
  chips: { flexDirection: 'row', justifyContent: 'center', gap: 10, marginTop: 18 },
  chip: { borderRadius: 16, borderWidth: 1, borderColor: '#E3D9FD', backgroundColor: '#fff', paddingHorizontal: 14, paddingVertical: 8 },
  chipT: { fontSize: 13, fontFamily: F.b, color: C.ink },
  toolbar: { backgroundColor: '#fff', borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingTop: 10, paddingBottom: 14, borderTopWidth: 1, borderColor: '#EEEAF8' },
  undoRow: { flexDirection: 'row', justifyContent: 'flex-end', gap: 6, paddingHorizontal: 14 },
  undo: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 14, backgroundColor: '#F4F5F8' },
  undoT: { fontSize: 13, fontFamily: F.b, color: C.ink },
  tools: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 8, marginTop: 6 },
  tool: { width: '33.33%', alignItems: 'center', paddingVertical: 8 },
  tIc: { width: 54, height: 54, borderRadius: 17, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5 },
  tT: { fontSize: 12.5, fontFamily: F.b, color: C.ink, marginTop: 6 },
  badge: { position: 'absolute', top: -6, right: -8, minWidth: 22, height: 20, borderRadius: 10, paddingHorizontal: 5, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: '#fff' },
  badgeT: { color: '#fff', fontSize: 10.5, fontFamily: F.xb },
  busy: { backgroundColor: 'rgba(20,16,40,.35)', alignItems: 'center', justifyContent: 'center' },
  busyBox: { backgroundColor: '#fff', borderRadius: 20, padding: 26, alignItems: 'center', minWidth: 200 },
});
