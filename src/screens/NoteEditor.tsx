import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, BackHandler, Image, Keyboard, Modal, Pressable, ScrollView, Share, StyleSheet, TextInput, View } from 'react-native';
import Svg, { Circle, Rect } from 'react-native-svg';
import * as ImagePicker from 'expo-image-picker';
import * as Sharing from 'expo-sharing';
import * as Clipboard from 'expo-clipboard';
import { RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus, useAudioRecorder, useAudioRecorderState } from 'expo-audio';
import { ArrowLeft, AudioLines, Scissors, Camera, Check, CheckSquare, Copy, FileText, Image as ImageIcon, MoreVertical, Pause, Pencil, Pin, Play, Share2, Sheet, Square, Tag, Trash2, Type, X } from 'lucide-react-native';
import { C, F } from '../theme';
import { ActionSheet, PromptModal, SheetItem, T } from '../components/ui';
import { MODULES } from '../modules';
import { nav } from '../nav';
import { Block, LABELS, Note, adoptMedia, bid, deleteMedia, deleteNote, fmtDur, flushNotes, getNote, isEmpty, labelOf, mediaFile, noteText, noteTitle, noteToCells, noteToHtml, patchNote, useNotes } from '../notes';
import { createOffice } from '../files';
import AudioEditor from './AudioEditor';
import * as Notifications from 'expo-notifications';
import { logError } from '../crashlog';
import { LANG, LOCALE, SPEECH_LANG, tr } from '../i18n';
import { dictationAvailable, dictationFinish, dictationStart, dictationStop, onDictation } from '../../modules/skenko-native';

const M = MODULES.notes;
const RED = '#E5383B';
type TI = React.ComponentRef<typeof TextInput>;
type SV = React.ComponentRef<typeof ScrollView>;
type TextBlock = Extract<Block, { t: 'p' | 'task' }>;
type AudioBlock = Extract<Block, { t: 'audio' }>;
type ImgBlock = Extract<Block, { t: 'img' }>;

// ---------- vlna zvuku ----------
export function Wave({ lv, h, played = 1, color = M.color, rest = '#D9CCFB', marks, dur, onSeek }: { lv: number[]; h: number; played?: number; color?: string; rest?: string; marks?: number[]; dur?: number; onSeek?: (f: number) => void }) {
  const [w, setW] = useState(0);
  const n = lv.length || 1;
  const bw = w / n;
  return (
    <Pressable
      disabled={!onSeek}
      onLayout={(e) => setW(e.nativeEvent.layout.width)}
      onPress={(e) => onSeek && w && onSeek(Math.min(1, Math.max(0, e.nativeEvent.locationX / w)))}
      style={{ height: h + (marks?.length ? 6 : 0) }}
    >
      {w > 0 && (
        <Svg width={w} height={h + (marks?.length ? 6 : 0)}>
          {lv.map((v, i) => {
            const bh = Math.max(3, v * h);
            const ww = Math.max(1.5, bw - 2);
            return <Rect key={i} x={i * bw + (bw - ww) / 2} y={(h - bh) / 2} width={ww} height={bh} rx={ww / 2} fill={(i + 0.5) / n <= played ? color : rest} />;
          })}
          {!!dur && marks?.map((m, i) => <Circle key={i} cx={Math.min(w - 3, Math.max(3, (m / dur) * w))} cy={h + 3} r={2.6} fill={RED} />)}
        </Svg>
      )}
    </Pressable>
  );
}

// ---------- prehrávač nahrávky ----------
const SPEEDS = [1, 1.5, 2];
function AudioView({ b, onMenu, onEdit }: { b: AudioBlock; onMenu: () => void; onEdit: () => void }) {
  const player = useAudioPlayer(mediaFile(b.file).uri, { updateInterval: 150 });
  const s = useAudioPlayerStatus(player);
  const [rate, setRate] = useState(1);
  const dur = s.duration || b.dur;
  const cur = s.currentTime || 0;
  const toggle = () => {
    if (s.playing) return player.pause();
    if (s.didJustFinish || cur >= dur - 0.15) player.seekTo(0);
    player.setPlaybackRate(rate);
    player.play();
  };
  const nextRate = () => {
    const r = SPEEDS[(SPEEDS.indexOf(rate) + 1) % SPEEDS.length];
    setRate(r);
    player.setPlaybackRate(r);
  };
  return (
    <Pressable onLongPress={onMenu} style={st.audio}>
      <Pressable onPress={toggle} style={st.play} hitSlop={6}>
        {s.playing ? <Pause size={18} color="#fff" fill="#fff" strokeWidth={2} /> : <Play size={18} color="#fff" fill="#fff" strokeWidth={2} style={{ marginLeft: 2 }} />}
      </Pressable>
      <View style={{ flex: 1 }}>
        <Pressable onPress={onMenu}>
          <T style={st.aT} numberOfLines={1}>
            {b.name}
          </T>
        </Pressable>
        <Wave lv={b.lv} h={26} played={dur ? cur / dur : 0} marks={b.marks} dur={dur} onSeek={(f) => player.seekTo(f * dur)} />
        <T style={st.aTime}>
          {fmtDur(cur)} / {fmtDur(dur)}
        </T>
      </View>
      <Pressable
        onPress={() => {
          if (s.playing) player.pause();
          onEdit();
        }}
        style={st.speed}
        hitSlop={6}
      >
        <Scissors size={16} color={M.color} strokeWidth={2.3} />
      </Pressable>
      <Pressable onPress={nextRate} style={st.speed} hitSlop={6}>
        <T style={{ fontFamily: F.xb, color: M.color, fontSize: 13 }}>{String(rate).replace('.', LANG === 'en' ? '.' : ',')}×</T>
      </Pressable>
    </Pressable>
  );
}

// ---------- nahrávanie ----------
function Recorder({ onDone, onCancel, finishRef, bottom }: { onDone: (b: AudioBlock) => void; onCancel: () => void; finishRef: React.MutableRefObject<(() => void) | null>; bottom: number }) {
  const rec = useAudioRecorder({ ...RecordingPresets.HIGH_QUALITY, isMeteringEnabled: true });
  const state = useAudioRecorderState(rec, 100);
  const [started, setStarted] = useState(false);
  const [paused, setPaused] = useState(false);
  const levels = useRef<number[]>([]);
  const marks = useRef<number[]>([]);
  const [markN, setMarkN] = useState(0);
  const busy = useRef(false);
  const [bgRec, setBgRec] = useState(true);

  useEffect(() => {
    let dead = false;
    (async () => {
      try {
        const p = await requestRecordingPermissionsAsync();
        if (!p.granted) {
          Alert.alert(tr('Mikrofón'), tr('Na nahrávanie povoľ aplikácii prístup k mikrofónu v nastaveniach telefónu.'));
          return onCancel();
        }
        // nahrávanie na pozadí beží ako služba s upozornením – Android 13+ chce povolenie na upozornenia
        await Notifications.requestPermissionsAsync().catch(() => null);
        // služba na pozadí sa pri prvom spustení niekedy nestihne pripojiť – skúsi znova, potom nahrá bez pozadia
        const tries: [boolean, number][] = [
          [true, 0],
          [true, 700],
          [false, 300],
        ];
        let last: any = null;
        let ok = false;
        for (const [bg, wait] of tries) {
          if (dead) return;
          if (wait) await new Promise((r) => setTimeout(r, wait));
          try {
            await setAudioModeAsync({ allowsRecording: true, allowsBackgroundRecording: bg, playsInSilentMode: true });
            await rec.prepareToRecordAsync();
            ok = true;
            setBgRec(bg);
            break;
          } catch (e) {
            last = e;
            logError(e, { where: `record-prepare bg=${bg}` });
          }
        }
        if (!ok) throw last;
        if (dead) return;
        rec.record();
        setStarted(true);
      } catch (e: any) {
        Alert.alert(tr('Nahrávanie'), tr('Nahrávanie sa nepodarilo spustiť. Zatvor iné aplikácie, ktoré používajú mikrofón, a skús to znova.'));
        onCancel();
      }
    })();
    return () => {
      dead = true;
    };
  }, []);

  useEffect(() => {
    if (state.isRecording && typeof state.metering === 'number') {
      const v = Math.min(1, Math.max(0.04, (state.metering + 55) / 50));
      levels.current.push(v);
    }
  }, [state.durationMillis]);

  const finish = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    try {
      const sec = (state.durationMillis || rec.currentTime * 1000) / 1000;
      await rec.stop();
      await setAudioModeAsync({ allowsRecording: false, allowsBackgroundRecording: false }).catch(() => {});
      const uri = rec.uri;
      if (!uri || sec < 0.5) return onCancel();
      let file: string;
      try {
        file = adoptMedia(uri, uri.split('.').pop()?.split('?')[0] || 'm4a');
      } catch {
        file = adoptMedia(uri, 'm4a', false);
      }
      const all = levels.current.length ? levels.current : [0.3];
      const N = 48;
      const lv = Array.from({ length: N }, (_, i) => {
        const a = Math.floor((i * all.length) / N);
        const z = Math.max(a + 1, Math.floor(((i + 1) * all.length) / N));
        return Math.max(...all.slice(a, z), 0.06);
      });
      const t = new Date().toLocaleTimeString(LOCALE, { hour: '2-digit', minute: '2-digit' });
      onDone({ id: bid(), t: 'audio', file, dur: sec, name: `${tr('Nahrávka')} ${t}`, lv, marks: marks.current.length ? marks.current : undefined });
    } catch (e: any) {
      Alert.alert(tr('Nahrávanie'), e?.message ?? String(e));
      onCancel();
    }
  }, [state.durationMillis]);
  finishRef.current = finish;

  const togglePause = () => {
    if (paused) rec.record();
    else rec.pause();
    setPaused(!paused);
  };
  const live = levels.current.slice(-58);
  const pad = Array(Math.max(0, 58 - live.length)).fill(0.05);

  return (
    <View style={[st.panel, { bottom }]}>
      <View style={st.grab} />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'center' }}>
        <View style={[st.recDot, paused && { backgroundColor: C.mute }]} />
        <T style={{ fontFamily: F.b, color: paused ? C.mute : RED, fontSize: 13.5 }}>{!started ? 'Pripravujem…' : paused ? 'Pozastavené' : 'Nahrávam'}</T>
      </View>
      <T style={st.timer}>{fmtDur((state.durationMillis || 0) / 1000).padStart(5, '0')}</T>
      <View style={{ marginTop: 6 }}>
        <Wave lv={[...pad, ...live]} h={56} color={paused ? '#C9CDD4' : RED} />
      </View>
      <T style={st.hint}>{bgRec ? 'Nahrávanie pokračuje aj pri zhasnutej obrazovke' : 'Počas nahrávania nezhasínaj obrazovku'}</T>
      <View style={st.ctrls}>
        <Pressable onPress={togglePause} disabled={!started} style={({ pressed }) => [st.cBtn, pressed && { opacity: 0.7 }]}>
          {paused ? <Play size={24} color={C.ink} fill={C.ink} strokeWidth={2} /> : <Pause size={24} color={C.ink} fill={C.ink} strokeWidth={2} />}
        </Pressable>
        <Pressable onPress={finish} disabled={!started} style={({ pressed }) => [st.stop, pressed && { transform: [{ scale: 0.95 }] }]}>
          <Square size={26} color="#fff" fill="#fff" strokeWidth={2} />
        </Pressable>
        <Pressable
          onPress={() => {
            marks.current.push((state.durationMillis || 0) / 1000);
            setMarkN(marks.current.length);
          }}
          disabled={!started}
          style={({ pressed }) => [st.cBtn, pressed && { opacity: 0.7 }]}
        >
          <T style={{ fontFamily: F.xb, fontSize: 13 }}>{markN ? `${tr('Značka')} ${markN}` : '+ Značka'}</T>
        </Pressable>
      </View>
    </View>
  );
}

// ---------- diktovanie ----------
const DICT_LANGS = [
  { code: 'sk-SK', name: 'Slovenčina', flag: '🇸🇰' },
  { code: 'cs-CZ', name: 'Čeština', flag: '🇨🇿' },
  { code: 'en-US', name: 'English', flag: '🇬🇧' },
  { code: 'de-DE', name: 'Deutsch', flag: '🇩🇪' },
  { code: 'hu-HU', name: 'Magyar', flag: '🇭🇺' },
  { code: 'pl-PL', name: 'Polski', flag: '🇵🇱' },
  { code: 'uk-UA', name: 'Українська', flag: '🇺🇦' },
];
let lastLang: string = SPEECH_LANG;

const CMD: [RegExp, string][] = [
  [/(^|\s)(nový|novy) riadok(?=\s|$)/gi, '\n'],
  [/(^|\s)new line(?=\s|$)/gi, '\n'],
  [/(^|\s)nový řádek(?=\s|$)/gi, '\n'],
  [/(^|\s)(nowa linia|nowy wiersz|nowa linijka)(?=\s|$)/gi, '\n'],
  [/(^|\s)(čárka|przecinek)(?=\s|$)/gi, ','],
  [/(^|\s)(tečka|kropka)(?=\s|$)/gi, '.'],
  [/(^|\s)(otazník|znak zapytania)(?=\s|$)/gi, '?'],
  [/(^|\s)(vykřičník|wykrzyknik)(?=\s|$)/gi, '!'],
  [/(^|\s)(dvojtečka|dwukropek)(?=\s|$)/gi, ':'],
  [/(^|\s)(čiarka|ciarka|comma)(?=\s|$)/gi, ','],
  [/(^|\s)(bodka|period|full stop)(?=\s|$)/gi, '.'],
  [/(^|\s)(otáznik|otaznik|question mark)(?=\s|$)/gi, '?'],
  [/(^|\s)(výkričník|vykricnik|exclamation mark)(?=\s|$)/gi, '!'],
  [/(^|\s)(dvojbodka|colon)(?=\s|$)/gi, ':'],
];
function applyCmds(s: string) {
  let o = ' ' + s.trim();
  for (const [re, r] of CMD) o = o.replace(re, r === '\n' ? '\n' : r);
  return o.replace(/^ /, '').replace(/ +\n/g, '\n').replace(/\n +/g, '\n');
}
function joinText(a: string, b: string) {
  if (!b) return a;
  if (!a) return b;
  if (/^[,.?!:\n]/.test(b) || /\n$/.test(a)) return a + b;
  return a + ' ' + b;
}
function capitalize(s: string, startOfText: boolean) {
  return s.replace(/(^|[.?!]\s+|\n)(\p{Ll})/gu, (m, p, c, off) => (off === 0 && !startOfText ? m : p + c.toUpperCase()));
}

export function Dictation({ onDone, onCancel, bottom }: { onDone: (t: string) => void; onCancel: () => void; bottom: number }) {
  const [lang, setLang] = useState(lastLang);
  const [committed, setCommitted] = useState('');
  const [partial, setPartial] = useState('');
  const [lvl, setLvl] = useState(0);
  const [err, setErr] = useState<string | null>(null);
  const [listening, setListening] = useState(false);
  const active = useRef(true);
  const langRef = useRef(lang);
  const partialRef = useRef('');

  const start = useCallback(async () => {
    setErr(null);
    const ok = await dictationStart(langRef.current).catch(() => false);
    if (!ok) {
      setErr(tr('Rozpoznávanie reči nie je v tomto telefóne dostupné. Skús nainštalovať alebo zapnúť aplikáciu Google.'));
      setListening(false);
    }
  }, []);

  useEffect(() => {
    const sub = onDictation((e) => {
      if (!active.current) return;
      if (e.type === 'ready') setListening(true);
      else if (e.type === 'rms') setLvl(Math.min(1, Math.max(0, ((e.rms ?? 0) + 2) / 12)));
      else if (e.type === 'partial') {
        partialRef.current = e.text ?? '';
        setPartial(partialRef.current);
      } else if (e.type === 'final') {
        const t = applyCmds(e.text ?? '');
        partialRef.current = '';
        setPartial('');
        setCommitted((c) => joinText(c, t));
        setTimeout(() => active.current && start(), 60);
      } else if (e.type === 'error') {
        const code = e.code ?? 0;
        if (code === 7 || code === 6 || code === 8 || code === 5 || code === 11) {
          if (partialRef.current) {
            const t = applyCmds(partialRef.current);
            partialRef.current = '';
            setPartial('');
            setCommitted((c) => joinText(c, t));
          }
          setTimeout(() => active.current && start(), code === 8 ? 300 : 60);
        } else {
          setListening(false);
          setErr(
            code === 9
              ? tr('Povoľ aplikácii prístup k mikrofónu v nastaveniach telefónu.')
              : code === 12 || code === 13
                ? tr('Tento jazyk telefón zatiaľ nepozná. Stiahni ho v nastaveniach rozpoznávania reči alebo vyber iný.')
                : code === 1 || code === 2
                  ? tr('Na tento jazyk treba internet alebo stiahnutý balík reči pre offline použitie.')
                  : `${tr('Rozpoznávanie reči sa zastavilo')} (${code}).`,
          );
        }
      }
    });
    (async () => {
      const p = await requestRecordingPermissionsAsync();
      if (!p.granted) {
        setErr(tr('Povoľ aplikácii prístup k mikrofónu v nastaveniach telefónu.'));
        return;
      }
      if (!dictationAvailable()) {
        setErr(tr('Rozpoznávanie reči nie je v tomto telefóne dostupné. Skús nainštalovať alebo zapnúť aplikáciu Google.'));
        return;
      }
      start();
    })();
    return () => {
      active.current = false;
      sub.remove();
      dictationStop();
    };
  }, []);

  const pickLang = () => {
    const i = DICT_LANGS.findIndex((l) => l.code === lang);
    const nx = DICT_LANGS[(i + 1) % DICT_LANGS.length].code;
    setLang(nx);
    langRef.current = nx;
    lastLang = nx;
    if (partialRef.current) {
      const t = applyCmds(partialRef.current);
      partialRef.current = '';
      setPartial('');
      setCommitted((c) => joinText(c, t));
    }
    dictationStop().then(() => {
      if (active.current) start();
    });
  };
  const done = () => {
    active.current = false;
    dictationFinish();
    onDone(joinText(committed, partialRef.current ? applyCmds(partialRef.current) : ''));
  };
  const L = DICT_LANGS.find((l) => l.code === lang) ?? DICT_LANGS[0];
  const ring = 86 + lvl * 34;

  return (
    <View style={[st.panel, { bottom }]}>
      <View style={st.grab} />
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Pressable onPress={pickLang} style={st.lang}>
          <T style={{ fontFamily: F.b, fontSize: 13 }}>
            {L.flag} {L.name} ▾
          </T>
        </Pressable>
        <T style={{ fontFamily: F.sb, fontSize: 12.5, color: err ? RED : C.mute }}>{err ? 'Zastavené' : listening ? 'Počúvam…' : 'Spúšťam…'}</T>
      </View>
      <View style={st.live}>
        {err ? (
          <T style={{ fontSize: 14.5, lineHeight: 21, color: RED }}>{err}</T>
        ) : committed || partial ? (
          <T style={{ fontSize: 16.5, lineHeight: 24, color: C.ink }}>
            {committed}
            {committed && partial ? ' ' : ''}
            <T style={{ color: '#A79BC8', fontSize: 16.5 }}>{partial}</T>
            <T style={{ color: M.color, fontSize: 16.5, fontFamily: F.xb }}>|</T>
          </T>
        ) : (
          <T style={{ fontSize: 16, color: C.mute }}>Hovor, text sa bude písať sem…</T>
        )}
      </View>
      <View style={st.ctrls}>
        <Pressable
          onPress={() => {
            active.current = false;
            onCancel();
          }}
          style={({ pressed }) => [st.cBtn, pressed && { opacity: 0.7 }]}
        >
          <T style={{ fontFamily: F.b, fontSize: 13.5 }}>Zrušiť</T>
        </Pressable>
        <Pressable onPress={err ? start : done} style={{ width: 120, height: 120, alignItems: 'center', justifyContent: 'center' }}>
          <View style={[st.micRing, { width: ring, height: ring, borderRadius: ring / 2 }]} />
          <View style={st.mic}>
            <AudioLines size={30} color="#fff" strokeWidth={2.3} />
          </View>
        </Pressable>
        <Pressable onPress={done} style={({ pressed }) => [st.cBtn, { backgroundColor: M.soft }, pressed && { opacity: 0.7 }]}>
          <T style={{ fontFamily: F.xb, fontSize: 13.5, color: M.color }}>Hotovo</T>
        </Pressable>
      </View>
      <T style={[st.hint, { marginTop: 4 }]}>{'Povedz „čiarka“, „bodka“ alebo „nový riadok“'}</T>
    </View>
  );
}

// ---------- editor poznámky ----------
export default function NoteEditor({ id, start }: { id: string; start?: 'rec' | 'dict' }) {
  useNotes();
  const note = getNote(id);
  const [panel, setPanel] = useState<null | 'rec' | 'dict'>(start ?? null);
  const [menu, setMenu] = useState(false);
  const [labelSheet, setLabelSheet] = useState(false);
  const [audioMenu, setAudioMenu] = useState<AudioBlock | null>(null);
  const [rename, setRename] = useState<AudioBlock | null>(null);
  const [editAudio, setEditAudio] = useState<AudioBlock | null>(null);
  const [viewer, setViewer] = useState<ImgBlock | null>(null);
  const [kb, setKb] = useState(0);
  const [baseH, setBaseH] = useState(0);
  const [curH, setCurH] = useState(0);
  const refs = useRef(new Map<string, TI | null>());
  const titleRef = useRef<TI>(null);
  const focus = useRef<string | null>(null);
  const sel = useRef<{ id: string; start: number; end: number } | null>(null);
  const finishRec = useRef<(() => void) | null>(null);
  const scroll = useRef<SV>(null);
  const [focusReq, setFocusReq] = useState<{ id: string; at?: number } | null>(null);

  useEffect(() => {
    const a = Keyboard.addListener('keyboardDidShow', (e) => setKb(e.endCoordinates.height));
    const b = Keyboard.addListener('keyboardDidHide', () => setKb(0));
    return () => {
      a.remove();
      b.remove();
    };
  }, []);
  // ak systém okno pri klávesnici sám zmenší, neposúvame ešte raz
  const kbOffset = Math.max(0, kb - Math.max(0, baseH - curH));

  useEffect(() => {
    if (!start && note && isEmpty(note)) setTimeout(() => titleRef.current?.focus(), 250);
    return () => {
      const n = getNote(id);
      if (n && isEmpty(n)) deleteNote(id);
      flushNotes();
    };
  }, []);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (panel === 'rec') {
        finishRec.current?.();
        return true;
      }
      if (panel === 'dict') {
        setPanel(null);
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [panel]);

  useEffect(() => {
    if (!focusReq) return;
    const t = setTimeout(() => {
      const r = refs.current.get(focusReq.id);
      r?.focus();
      if (r && focusReq.at !== undefined) r.setSelection?.(focusReq.at, focusReq.at);
      setFocusReq(null);
    }, 40);
    return () => clearTimeout(t);
  }, [focusReq]);

  const blocks = useMemo(() => {
    const b = note?.blocks ?? [];
    return b.length && b[b.length - 1].t === 'p' ? b : [...b, { id: 'tail', t: 'p' as const, text: '' }];
  }, [note?.blocks]);

  if (!note) return null;
  const setBlocks = (bs: Block[]) => patchNote(id, { blocks: bs.filter((x, i) => x.id !== 'tail' || (x as TextBlock).text || i < bs.length - 1).map((x) => (x.id === 'tail' ? { ...x, id: bid() } : x)) });
  const upd = (bid_: string, p: Partial<TextBlock>) => setBlocks(blocks.map((b) => (b.id === bid_ ? ({ ...b, ...p } as Block) : b)));
  const idx = (bid_: string) => blocks.findIndex((b) => b.id === bid_);
  const curIdx = () => {
    const i = focus.current ? idx(focus.current) : -1;
    return i >= 0 ? i : blocks.length - 1;
  };

  const insertAfterCurrent = (nb: Block[]) => {
    const i = curIdx();
    const cur = blocks[i];
    const out = [...blocks];
    const after = cur && (cur.t === 'p' || cur.t === 'task') && !cur.text && cur.t === 'p' ? i : i + 1;
    const replace = after === i ? 1 : 0;
    out.splice(after, replace, ...nb);
    setBlocks(out);
    setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 120);
  };

  const insertText = (text: string) => {
    if (!text.trim()) return;
    const s = sel.current;
    const i = s ? idx(s.id) : -1;
    const b = i >= 0 ? blocks[i] : null;
    if (b && (b.t === 'p' || b.t === 'task')) {
      const before = b.text.slice(0, s!.start);
      const after = b.text.slice(s!.end);
      const ins = capitalize(text, !before.trim() || /[.?!\n]\s*$/.test(before));
      const sep = before && !/[\s\n]$/.test(before) && !/^[,.?!:\n]/.test(ins) ? ' ' : '';
      const sep2 = after && !/^[\s,.?!:]/.test(after) ? ' ' : '';
      const nt = before + sep + ins + sep2 + after;
      upd(b.id, { text: nt });
      sel.current = { id: b.id, start: (before + sep + ins).length, end: (before + sep + ins).length };
    } else {
      const last = blocks[blocks.length - 1] as TextBlock;
      const ins = capitalize(text, true);
      if (last.t === 'p' && !last.text) upd(last.id, { text: ins });
      else setBlocks([...blocks, { id: bid(), t: 'p', text: ins }]);
    }
  };

  const toggleTask = () => {
    const i = curIdx();
    const b = blocks[i];
    if (!b) return;
    if (b.t === 'task') {
      upd(b.id, { t: 'p', done: undefined } as any);
      setFocusReq({ id: b.id });
    } else if (b.t === 'p') {
      const lines = b.text.split('\n');
      if (lines.length > 1) {
        const tasks: Block[] = lines.filter((l) => l.trim()).map((l) => ({ id: bid(), t: 'task', text: l.trim(), done: false }));
        const out = [...blocks];
        out.splice(i, 1, ...tasks);
        setBlocks(out);
      } else {
        const nb = { ...b, t: 'task', done: false } as Block;
        if (b.id === 'tail') (nb as any).id = bid();
        setBlocks(blocks.map((x) => (x.id === b.id ? nb : x)));
        setFocusReq({ id: nb.id });
      }
    } else insertAfterCurrent([{ id: bid(), t: 'task', text: '', done: false }]);
  };
  const toggleHeading = () => {
    const b = blocks[curIdx()];
    if (b?.t === 'p') upd(b.id, { h: !b.h });
  };

  const addImages = async (camera: boolean) => {
    try {
      if (camera) {
        const p = await ImagePicker.requestCameraPermissionsAsync();
        if (!p.granted) return Alert.alert(tr('Fotoaparát'), tr('Povoľ aplikácii prístup k fotoaparátu v nastaveniach telefónu.'));
      }
      const r = camera
        ? await ImagePicker.launchCameraAsync({ quality: 0.8 })
        : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8, allowsMultipleSelection: true, selectionLimit: 10 });
      if (r.canceled) return;
      const nb: Block[] = [];
      for (const a of r.assets) {
        let file: string;
        try {
          file = adoptMedia(a.uri, 'jpg');
        } catch {
          file = adoptMedia(a.uri, 'jpg', false);
        }
        nb.push({ id: bid(), t: 'img', file, w: a.width || 1000, h: a.height || 750 });
      }
      insertAfterCurrent([...nb, { id: bid(), t: 'p', text: '' }]);
    } catch (e: any) {
      Alert.alert(tr('Fotka'), e?.message ?? String(e));
    }
  };

  const removeBlock = (b: Block) => {
    if (b.t === 'audio' || b.t === 'img') deleteMedia(b.file);
    setBlocks(blocks.filter((x) => x.id !== b.id));
  };

  const onKey = (b: TextBlock, key: string) => {
    if (key !== 'Backspace' || b.text) return;
    const i = idx(b.id);
    if (b.t === 'task') {
      upd(b.id, { t: 'p', done: undefined } as any);
      setFocusReq({ id: b.id, at: 0 });
      return;
    }
    if (i <= 0) return;
    const prev = blocks[i - 1];
    if (b.id !== 'tail' || i < blocks.length - 1) setBlocks(blocks.filter((x) => x.id !== b.id));
    if (prev.t === 'p' || prev.t === 'task') setFocusReq({ id: prev.id, at: prev.text.length });
  };

  const onSubmitTask = (b: TextBlock) => {
    const i = idx(b.id);
    if (!b.text.trim()) {
      upd(b.id, { t: 'p', text: '', done: undefined } as any);
      setFocusReq({ id: b.id, at: 0 });
      return;
    }
    const nb: Block = { id: bid(), t: 'task', text: '', done: false };
    const out = [...blocks];
    out.splice(i + 1, 0, nb);
    setBlocks(out);
    setFocusReq({ id: nb.id });
  };

  const openPanel = (p: 'rec' | 'dict') => {
    Keyboard.dismiss();
    setPanel(p);
  };

  const lb = labelOf(note.label);
  const created = new Date(note.created);
  const dateStr = `${created.toLocaleDateString(LOCALE, { day: 'numeric', month: 'long', year: 'numeric' })} ${tr('o')} ${created.toLocaleTimeString(LOCALE, { hour: '2-digit', minute: '2-digit' })}`;

  const convertText = async () => {
    const html = await noteToHtml(note);
    const f = createOffice('text', noteTitle(note), { html });
    nav.module('text');
    nav.push({ name: 'textEditor', id: f.id });
  };
  const convertSheet = () => {
    const f = createOffice('sheets', noteTitle(note), { wb: noteToCells(note) });
    nav.module('sheets');
    nav.push({ name: 'sheetEditor', id: f.id });
  };

  const menuItems: SheetItem[] = [
    { label: 'Štítok', icon: <Tag size={20} color={C.ink} />, onPress: () => setLabelSheet(true) },
    { label: 'Zdieľať text', icon: <Share2 size={20} color={C.ink} />, onPress: () => Share.share({ message: noteText(note) }) },
    { label: 'Kopírovať text', icon: <Copy size={20} color={C.ink} />, onPress: () => Clipboard.setStringAsync(noteText(note)) },
    { label: 'Vytvoriť dokument v SCANKO Text', icon: <FileText size={20} color={MODULES.text.color} />, onPress: convertText },
    { label: 'Vytvoriť tabuľku v SCANKO Sheets', icon: <Sheet size={20} color={MODULES.sheets.color} />, onPress: convertSheet },
    {
      label: 'Vymazať poznámku',
      danger: true,
      icon: <Trash2 size={20} color={C.red} />,
      onPress: () =>
        Alert.alert(tr('Vymazať poznámku?'), tr('Poznámka aj jej nahrávky a fotky sa natrvalo odstránia.'), [
          { text: tr('Nie') },
          {
            text: tr('Vymazať'),
            style: 'destructive',
            onPress: () => {
              deleteNote(id);
              nav.back();
            },
          },
        ]),
    },
  ];
  const labelItems: SheetItem[] = [
    ...LABELS.map((l) => ({
      label: l.name + (note.label === l.key ? '  ✓' : ''),
      icon: <View style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: l.color, margin: 3 }} />,
      onPress: () => patchNote(id, { label: l.key }, false),
    })),
    { label: 'Bez štítku', icon: <X size={20} color={C.mute} />, onPress: () => patchNote(id, { label: null }, false) },
  ];
  const audioItems: SheetItem[] = audioMenu
    ? [
        { label: 'Upraviť nahrávku', icon: <Scissors size={20} color={C.ink} />, onPress: () => setEditAudio(audioMenu) },
        { label: 'Premenovať', icon: <Pencil size={20} color={C.ink} />, onPress: () => setRename(audioMenu) },
        {
          label: 'Zdieľať nahrávku',
          icon: <Share2 size={20} color={C.ink} />,
          onPress: () => Sharing.shareAsync(mediaFile(audioMenu.file).uri, { mimeType: 'audio/mp4', dialogTitle: audioMenu.name }).catch(() => {}),
        },
        {
          label: 'Vymazať nahrávku',
          danger: true,
          icon: <Trash2 size={20} color={C.red} />,
          onPress: () =>
            Alert.alert(tr('Vymazať nahrávku?'), audioMenu.name, [
              { text: tr('Nie') },
              { text: tr('Vymazať'), style: 'destructive', onPress: () => removeBlock(audioMenu) },
            ]),
        },
      ]
    : [];

  return (
    <View
      style={{ flex: 1, backgroundColor: C.bg }}
      onLayout={(e) => {
        const h = e.nativeEvent.layout.height;
        setCurH(h);
        if (!kb) setBaseH(h);
      }}
    >
      <View style={st.top}>
        <Pressable hitSlop={10} onPress={() => nav.back()} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <ArrowLeft size={22} color={M.color} strokeWidth={2.4} />
          <T style={{ color: M.color, fontFamily: F.b, fontSize: 16 }}>Poznámky</T>
        </Pressable>
        <View style={{ flexDirection: 'row', gap: 20, alignItems: 'center' }}>
          <Pressable hitSlop={8} onPress={() => patchNote(id, { pinned: !note.pinned }, false)}>
            <Pin size={21} color={note.pinned ? M.color : C.ink} fill={note.pinned ? M.color : 'transparent'} strokeWidth={2} />
          </Pressable>
          <Pressable hitSlop={8} onPress={() => Share.share({ message: noteText(note) })}>
            <Share2 size={21} color={C.ink} strokeWidth={2} />
          </Pressable>
          <Pressable hitSlop={8} onPress={() => setMenu(true)}>
            <MoreVertical size={21} color={C.ink} strokeWidth={2} />
          </Pressable>
          <Pressable
            onPress={() => {
              Keyboard.dismiss();
              flushNotes();
              nav.back();
            }}
            style={({ pressed }) => [st.saveBtn, pressed && { opacity: 0.8 }]}
          >
            <Check size={17} color="#fff" strokeWidth={3} />
            <T style={st.saveT}>Uložiť</T>
          </Pressable>
        </View>
      </View>

      <ScrollView ref={scroll} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 22, paddingBottom: 300 + kbOffset }}>
        <Pressable onPress={() => setLabelSheet(true)}>
          <T style={st.date}>
            {dateStr}
            {lb ? ' · ' : ''}
            {lb ? <T style={{ color: lb.color, fontFamily: F.b, fontSize: 12.5 }}>{lb.name}</T> : null}
          </T>
        </Pressable>
        <TextInput
          ref={titleRef}
          value={note.title}
          onChangeText={(t) => patchNote(id, { title: t.replace(/\n/g, ' ') })}
          placeholder={tr('Nadpis')}
          placeholderTextColor="#C4C7CE"
          style={st.title}
          multiline
          submitBehavior="submit"
          onSubmitEditing={() => setFocusReq({ id: blocks[0].id })}
        />
        {blocks.map((b, i) => {
          if (b.t === 'audio') return <AudioView key={b.id + b.file} b={b} onMenu={() => setAudioMenu(b)} onEdit={() => setEditAudio(b)} />;
          if (b.t === 'img')
            return (
              <Pressable key={b.id} onPress={() => setViewer(b)} onLongPress={() => Alert.alert(tr('Vymazať fotku?'), '', [{ text: tr('Nie') }, { text: tr('Vymazať'), style: 'destructive', onPress: () => removeBlock(b) }])}>
                <Image source={{ uri: mediaFile(b.file).uri }} style={[st.img, { aspectRatio: Math.max(0.5, Math.min(2.2, b.w / b.h)) }]} />
              </Pressable>
            );
          const common = {
            ref: (r: TI | null) => {
              refs.current.set(b.id, r);
            },
            value: b.text,
            onFocus: () => {
              focus.current = b.id;
            },
            onSelectionChange: (e: any) => {
              sel.current = { id: b.id, ...e.nativeEvent.selection };
            },
            onKeyPress: (e: any) => onKey(b, e.nativeEvent.key),
            placeholderTextColor: '#C4C7CE',
            multiline: true,
            scrollEnabled: false,
          };
          if (b.t === 'task')
            return (
              <View key={b.id} style={st.task}>
                <Pressable hitSlop={10} onPress={() => upd(b.id, { done: !b.done })} style={[st.box, b.done && { backgroundColor: M.color, borderColor: M.color }]}>
                  {b.done && <Check size={14} color="#fff" strokeWidth={3} />}
                </Pressable>
                <TextInput
                  {...common}
                  onChangeText={(t) => {
                    if (t.includes('\n')) return onSubmitTask({ ...b, text: t.replace(/\n/g, '') });
                    upd(b.id, { text: t });
                  }}
                  submitBehavior="submit"
                  onSubmitEditing={() => onSubmitTask(b)}
                  placeholder={tr('Úloha')}
                  style={[st.p, { flex: 1, marginTop: 0, paddingVertical: 4 }, b.done && { color: C.mute, textDecorationLine: 'line-through' }]}
                />
              </View>
            );
          const lastText = i === blocks.length - 1;
          return (
            <TextInput
              key={b.id}
              {...common}
              onChangeText={(t) => {
                if (b.id === 'tail') {
                  const nb = { ...b, id: bid(), text: t };
                  setBlocks([...blocks.slice(0, -1), nb]);
                  focus.current = nb.id;
                  setFocusReq({ id: nb.id });
                } else upd(b.id, { text: t });
              }}
              placeholder={lastText && blocks.length === 1 ? tr('Začni písať…') : ''}
              style={[st.p, b.h && st.h2, lastText && { minHeight: 120 }]}
              textAlignVertical="top"
            />
          );
        })}
      </ScrollView>

      {panel === 'rec' ? (
        <Recorder
          bottom={kbOffset}
          finishRef={finishRec}
          onCancel={() => setPanel(null)}
          onDone={(a) => {
            setPanel(null);
            insertAfterCurrent([a, { id: bid(), t: 'p', text: '' }]);
          }}
        />
      ) : panel === 'dict' ? (
        <Dictation
          bottom={kbOffset}
          onCancel={() => setPanel(null)}
          onDone={(t) => {
            setPanel(null);
            insertText(t);
          }}
        />
      ) : (
        <View style={[st.bar, { bottom: 18 + kbOffset }]}>
          <Pressable style={st.bi} onPress={toggleHeading}>
            <Type size={22} color={C.ink} strokeWidth={2} />
          </Pressable>
          <Pressable style={st.bi} onPress={toggleTask}>
            <CheckSquare size={22} color={C.ink} strokeWidth={2} />
          </Pressable>
          <Pressable style={st.bi} onPress={() => addImages(true)}>
            <Camera size={22} color={C.ink} strokeWidth={2} />
          </Pressable>
          <Pressable style={st.bi} onPress={() => addImages(false)}>
            <ImageIcon size={22} color={C.ink} strokeWidth={2} />
          </Pressable>
          <Pressable style={[st.bi, { backgroundColor: M.soft }]} onPress={() => openPanel('dict')}>
            <AudioLines size={22} color={M.color} strokeWidth={2.2} />
          </Pressable>
          <Pressable style={[st.bi, { backgroundColor: '#FDECEC' }]} onPress={() => openPanel('rec')}>
            <View style={st.recBig} />
          </Pressable>
        </View>
      )}

      <ActionSheet visible={menu} title={noteTitle(note)} items={menuItems} onClose={() => setMenu(false)} />
      <ActionSheet visible={labelSheet} title={tr('Štítok')} items={labelItems} onClose={() => setLabelSheet(false)} />
      {editAudio && (
        <AudioEditor
          key={editAudio.id + editAudio.file}
          b={editAudio}
          onClose={() => setEditAudio(null)}
          onSave={(out) => {
            const cur = getNote(id)?.blocks ?? blocks;
            setBlocks(cur.flatMap((x) => (x.id === editAudio.id ? out : [x])));
            if (!out.some((o) => o.file === editAudio.file)) deleteMedia(editAudio.file);
            setEditAudio(null);
          }}
        />
      )}
      <ActionSheet visible={!!audioMenu} title={audioMenu?.name} items={audioItems} onClose={() => setAudioMenu(null)} />
      <PromptModal
        visible={!!rename}
        title={tr('Názov nahrávky')}
        initial={rename?.name ?? ''}
        onCancel={() => setRename(null)}
        onOk={(v: string) => {
          if (rename && v.trim()) setBlocks(blocks.map((x) => (x.id === rename.id ? { ...rename, name: v.trim() } : x)));
          setRename(null);
        }}
      />
      <Modal visible={!!viewer} transparent animationType="fade" onRequestClose={() => setViewer(null)} statusBarTranslucent>
        <View style={{ flex: 1, backgroundColor: '#000' }}>
          {viewer && <Image source={{ uri: mediaFile(viewer.file).uri }} style={{ flex: 1 }} resizeMode="contain" />}
          <Pressable onPress={() => setViewer(null)} style={st.vClose} hitSlop={10}>
            <X size={24} color="#fff" strokeWidth={2.4} />
          </Pressable>
        </View>
      </Modal>
    </View>
  );
}

const st = StyleSheet.create({
  saveBtn: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: M.color, borderRadius: 18, paddingHorizontal: 14, height: 36 },
  saveT: { color: '#fff', fontFamily: F.b, fontSize: 14.5 },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, height: 56 },
  date: { fontSize: 12.5, color: C.mute, fontFamily: F.sb, textAlign: 'center', marginTop: 4 },
  title: { fontFamily: F.bl, fontSize: 27, letterSpacing: -0.6, marginTop: 10, color: C.ink, padding: 0 },
  p: { fontSize: 16, lineHeight: 24, color: C.ink, marginTop: 6, fontFamily: F.r, padding: 0 },
  h2: { fontFamily: F.xb, fontSize: 20, lineHeight: 28, marginTop: 14 },
  audio: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 14, marginBottom: 6, padding: 12, borderRadius: 20, backgroundColor: M.soft, borderWidth: 1, borderColor: '#E9E2FD' },
  play: { width: 46, height: 46, borderRadius: 23, backgroundColor: M.color, alignItems: 'center', justifyContent: 'center' },
  aT: { fontFamily: F.b, fontSize: 13.5, marginBottom: 3, color: '#141414' },
  aTime: { fontSize: 11.5, color: C.mute, fontFamily: F.sb, marginTop: 2 },
  speed: { paddingHorizontal: 10, height: 30, borderRadius: 15, backgroundColor: '#EEE7FF', justifyContent: 'center' },
  task: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingVertical: 3 },
  box: { width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: '#C9BDF2', alignItems: 'center', justifyContent: 'center', marginTop: 4 },
  img: { width: '100%', borderRadius: 16, marginTop: 12, backgroundColor: C.soft },
  bar: { position: 'absolute', left: 14, right: 14, height: 64, borderRadius: 32, backgroundColor: C.bg, borderWidth: 1, borderColor: C.line, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around', paddingHorizontal: 6, elevation: 6, shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 16, shadowOffset: { width: 0, height: 4 } },
  bi: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  recBig: { width: 18, height: 18, borderRadius: 9, backgroundColor: RED },
  panel: { position: 'absolute', left: 0, right: 0, paddingHorizontal: 22, paddingTop: 10, paddingBottom: 26, borderTopLeftRadius: 28, borderTopRightRadius: 28, backgroundColor: C.bg, elevation: 16, shadowColor: '#000', shadowOpacity: 0.14, shadowRadius: 24, shadowOffset: { width: 0, height: -4 } },
  grab: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: '#DADDE2', marginBottom: 16 },
  recDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: RED },
  timer: { fontFamily: F.bl, fontSize: 44, letterSpacing: -1, textAlign: 'center', marginTop: 4, color: C.ink },
  hint: { textAlign: 'center', color: C.mute, fontSize: 12.5, marginTop: 8, fontFamily: F.m },
  ctrls: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 14, paddingHorizontal: 4 },
  cBtn: { minWidth: 84, height: 50, paddingHorizontal: 14, borderRadius: 25, backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center' },
  stop: { width: 76, height: 76, borderRadius: 38, backgroundColor: RED, alignItems: 'center', justifyContent: 'center', borderWidth: 6, borderColor: '#FDDCDC' },
  lang: { paddingHorizontal: 12, height: 34, borderRadius: 17, backgroundColor: C.soft, justifyContent: 'center' },
  live: { marginTop: 14, padding: 16, borderRadius: 18, backgroundColor: C.soft, borderWidth: 1, borderColor: C.line, minHeight: 92 },
  mic: { width: 78, height: 78, borderRadius: 39, backgroundColor: M.color, alignItems: 'center', justifyContent: 'center' },
  micRing: { position: 'absolute', backgroundColor: 'rgba(123,79,224,.16)' },
  vClose: { position: 'absolute', top: 44, right: 18, width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(255,255,255,.18)', alignItems: 'center', justifyContent: 'center' },
});
