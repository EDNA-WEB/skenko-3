import { LANG } from '../i18n';
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Animated, BackHandler, Image, Pressable, StyleSheet, View, findNodeHandle, useWindowDimensions } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { WebView as RNWebView } from 'react-native-webview';
const WebView: any = RNWebView;
import * as ImagePicker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { File, Directory, Paths } from 'expo-file-system';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Check, Flashlight, FlashlightOff, Images, X } from 'lucide-react-native';
import Svg, { Circle, Path, Polygon } from 'react-native-svg';
import { detectQuadFile, hasScanRender, previewQuad, scanRender } from '../../modules/skenko-native';
import { logError } from '../crashlog';
import { F } from '../theme';
import { T } from '../components/ui';
import { editorHtml } from '../editorHtml';
import { finishScan, scanOpts, setOmr } from '../scanSession';
import { nav } from '../nav';

const Y = '#FFCC1A';

/** Rohy rámu ako v logu SCANKO (A4 na výšku). */
function corners(w: number, h: number) {
  const L = 42, r = 16, i = 3;
  const a = w - i, b = h - i;
  return [
    `M${i} ${i + L}V${i + r}A${r} ${r} 0 0 1 ${i + r} ${i}H${i + L}`,
    `M${a - L} ${i}H${a - r}A${r} ${r} 0 0 1 ${a} ${i + r}V${i + L}`,
    `M${a} ${b - L}V${b - r}A${r} ${r} 0 0 1 ${a - r} ${b}H${a - L}`,
    `M${i + L} ${b}H${i + r}A${r} ${r} 0 0 1 ${i} ${b - r}V${b - L}`,
  ].join('');
}
const DARK = '#101214';

/** Pripraví fotku na spracovanie: správne otočená, max. 2600 px, JPEG ako data URL. */
type Pt = { x: number; y: number };
async function prep(uri: string) {
  const first = await ImageManipulator.manipulate(uri).renderAsync();
  const max = Math.max(first.width, first.height);
  const ctx = ImageManipulator.manipulate(uri);
  if (max > 2600) ctx.resize(first.width >= first.height ? { width: 2600 } : { height: 2600 });
  const img = await ctx.renderAsync();
  const out = await img.saveAsync({ format: SaveFormat.JPEG, compress: 0.9, base64: true });
  return { src: `data:image/jpeg;base64,${out.base64}`, uri: out.uri, w: img.width, h: img.height };
}

export default function Scanner() {
  const insets = useSafeAreaInsets();
  const win = useWindowDimensions();
  const fw = Math.round(Math.min(win.width * 0.84, (win.height * 0.58) / 1.414));
  const fh = Math.round(fw * 1.414);
  const [perm, requestPerm] = useCameraPermissions();
  const cam = useRef<CameraView>(null);
  const web = useRef<any>(null);
  const [html, setHtml] = useState<string | null>(null);
  const [mode, setMode] = useState<'camera' | 'review'>('camera');
  const [count, setCount] = useState(0);
  const [lastThumb, setLastThumb] = useState<string | null>(null);
  const [torch, setTorch] = useState(false);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [picSize, setPicSize] = useState<string | undefined>(undefined);
  const flash = useRef(new Animated.Value(0)).current;
  const webReady = useRef(false);
  const queue = useRef<{ id: string; src: string }[]>([]);
  const out = useRef<string[]>([]);
  const done = useRef(false);
  const opts = useRef(scanOpts()).current;
  // pôvodné fotky v plnom rozlíšení (finálna strana sa spracuje z nich, nie zo zmenšeniny)
  const origs = useRef<Record<string, string>>({});
  const renders = useRef<Promise<string[]>[]>([]);
  const editorOpts = { ...opts, native: hasScanRender() };
  // živé hľadanie okrajov papiera v náhľade fotoaparátu
  const [live, setLive] = useState<Pt[] | null>(null);
  const liveRef = useRef<Pt[] | null>(null);
  const miss = useRef(0);
  const liveId = useRef(0);
  const fails = useRef(0);
  const pending = useRef<Pt[] | null>(null);
  const jumpN = useRef(0);
  // plynulé zobrazenie: rám každý snímok obrazovky (60/s) dobieha k poslednej známej polohe okrajov
  const shown = useRef<Pt[] | null>(null);
  useEffect(() => {
    if (mode !== 'camera') return;
    let raf = 0;
    const tick = () => {
      const t = liveRef.current;
      const cur = shown.current;
      if (!t) {
        if (cur) {
          shown.current = null;
          setLive(null);
        }
      } else if (!cur) {
        shown.current = t;
        setLive(t);
      } else {
        let moved = 0;
        const nx = cur.map((p, i) => {
          const x = p.x + (t[i].x - p.x) * 0.22,
            y = p.y + (t[i].y - p.y) * 0.22;
          moved = Math.max(moved, Math.abs(x - p.x), Math.abs(y - p.y));
          return { x, y };
        });
        if (moved > 0.0004) {
          shown.current = nx;
          setLive(nx);
        }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [mode]);
  /**
   * Stabilizácia rámu: drobné trasenie ruky vyhladí, veľký skok prijme až keď ho potvrdia 2 snímky po sebe
   * (jeden zlý snímok rám nerozhodí). Nový rám sa ukáže až po 2 zhodných snímkoch.
   */
  function stabilize(prev: Pt[] | null, q: Pt[]): Pt[] | null {
    const dist = (a: Pt[], b: Pt[]) => Math.max(...a.map((p, i) => Math.hypot(p.x - b[i].x, p.y - b[i].y)));
    if (!prev) {
      const pd = pending.current;
      pending.current = q;
      return pd && dist(pd, q) < 0.04 ? q : null;
    }
    const d = dist(prev, q);
    if (d > 0.07) {
      // veľký skok prijme až po 3 zhodných snímkoch po sebe
      const pd = pending.current;
      if (pd && dist(pd, q) < 0.04) {
        jumpN.current++;
        pending.current = q;
        if (jumpN.current >= 2) {
          pending.current = null;
          jumpN.current = 0;
          return q;
        }
      } else {
        pending.current = q;
        jumpN.current = 0;
      }
      return prev;
    }
    jumpN.current = 0;
    pending.current = null;
    // malý pohyb = trasenie → silné vyhladenie; väčší = skutočný pohyb → rýchle dobehnutie
    // rám na obrazovke už plynulo dobieha sám – tu len utlmiť drobné chvenie
    const a = d < 0.008 ? 0.35 : d < 0.02 ? 0.7 : 1;
    return prev.map((p, i) => ({ x: p.x + (q[i].x - p.x) * a, y: p.y + (q[i].y - p.y) * a }));
  }
  const [liveErr, setLiveErr] = useState<string | null>(null);
  const liveWait = useRef<((q: Pt[] | null | undefined) => void) | null>(null);
  const [camSize, setCamSize] = useState({ w: 0, h: 0 });

  useEffect(() => {
    editorHtml('scan')
      .then(setHtml)
      .catch((e) => Alert.alert('Skener', String(e?.message ?? e)));
    return () => {
      if (!done.current) finishScan(null);
    };
  }, []);

  useEffect(() => {
    if (perm && !perm.granted && perm.canAskAgain) requestPerm();
  }, [perm]);

  useEffect(() => {
    if (opts.gallery) gallery();
  }, []);

  const send = (m: any) => web.current?.injectJavaScript(`window.__skenko && window.__skenko(${JSON.stringify(m)}); true;`);

  useEffect(() => {
    if (mode !== 'camera' || !perm?.granted) {
      liveRef.current = null;
      setLive(null);
      return;
    }
    let dead = false;
    const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
    (async () => {
      await sleep(400);
      while (!dead) {
        const t0 = Date.now();
        try {
          const tag = cam.current ? findNodeHandle(cam.current as any) : null;
          const pv = liveRef.current;
          const r = await previewQuad(tag ?? -1, pv ? pv.flatMap((p) => [p.x, p.y]) : null);
          if (dead) break;
          if (r.status !== 'ok') {
            if (++fails.current === 8) setLiveErr(r.status);
            if (fails.current === 15) logError(new Error(`Živé okraje nefungujú: ${r.status}${(r as any).error ? ' ' + (r as any).error : ''}`), { where: 'scanner-live' });
          } else {
            fails.current = 0;
            setLiveErr(null);
            const a = r.quad;
            const q = a && a.length === 8 ? [0, 1, 2, 3].map((i) => ({ x: a[i * 2], y: a[i * 2 + 1] })) : null;
            if (q) {
              miss.current = 0;
              const next = stabilize(liveRef.current, q);
              if (next) liveRef.current = next;
            } else if (++miss.current >= 5) {
              // krátke výpadky (prst, odlesk) rám neskryjú
              liveRef.current = null;
              pending.current = null;
            }
          }
        } catch (e: any) {
          if (++fails.current === 8) setLiveErr(String(e?.message ?? e).slice(0, 60));
        }
        await sleep(Math.max(30, 90 - (Date.now() - t0)));
      }
    })();
    return () => {
      dead = true;
    };
  }, [mode, perm?.granted]);

  /** Okraje zo živého náhľadu prepočítané na súradnice fotky (náhľad je orezaný na výšku obrazovky). */
  function toPhoto(q: Pt[], pw: number, ph: number): Pt[] {
    const av = camSize.w / camSize.h;
    const ap = pw / ph;
    return q.map((p) => (ap > av ? { x: 0.5 + (p.x - 0.5) * (av / ap), y: p.y } : { x: p.x, y: 0.5 + (p.y - 0.5) * (ap / av) }));
  }
  /** Žltý rám (návod) na fotke – keď sa okraje papiera nenájdu, oreže sa aspoň podľa neho. */
  function guideFor(pw: number, ph: number): Pt[] | undefined {
    if (!camSize.w || !camSize.h || !pw || !ph) return undefined;
    const x0 = (camSize.w - fw) / 2 / camSize.w,
      y0 = (camSize.h - fh) / 2 / camSize.h;
    const x1 = 1 - x0,
      y1 = 1 - y0;
    return toPhoto([{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }], pw, ph);
  }
  function hintFor(pw: number, ph: number): Pt[] | undefined {
    const q = liveRef.current;
    if (!q || !camSize.w || !camSize.h || !pw || !ph) return undefined;
    const av = camSize.w / camSize.h;
    const ap = pw / ph;
    return q.map((p) => (ap > av ? { x: 0.5 + (p.x - 0.5) * (av / ap), y: p.y } : { x: p.x, y: 0.5 + (p.y - 0.5) * (ap / av) }));
  }

  function addPages(p: { id: string; src: string; hint?: Pt[]; guide?: Pt[] }[]) {
    if (webReady.current) send({ type: 'add', lang: LANG, opts: editorOpts, pages: p });
    else queue.current.push(...p);
  }

  function close(result: string[] | null) {
    done.current = true;
    finishScan(result);
    nav.back();
  }

  function askCancel() {
    if (count === 0) return close(null);
    Alert.alert('Zahodiť sken?', `Naskenované strany (${count}) sa neuložia.`, [
      { text: 'Pokračovať' },
      { text: 'Zahodiť', style: 'destructive', onPress: () => close(null) },
    ]);
  }

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (saving) return true;
      if (mode === 'review') {
        setMode('camera');
        return true;
      }
      if (count > 0) {
        setMode('review');
        return true;
      }
      close(null);
      return true;
    });
    return () => sub.remove();
  }, [mode, count, saving]);

  async function shoot() {
    if (!cam.current || busy || !ready) return;
    setBusy(true);
    Animated.sequence([Animated.timing(flash, { toValue: 1, duration: 60, useNativeDriver: true }), Animated.timing(flash, { toValue: 0, duration: 220, useNativeDriver: true })]).start();
    try {
      const pic = await cam.current.takePictureAsync({ quality: 0.95, shutterSound: false });
      if (!pic?.uri) throw new Error('Fotka sa nepodarila');
      const liveHint = hintFor(pic.width, pic.height);
      const p = await prep(pic.uri);
      const fq = await detectQuadFile(p.uri);
      const hint = fq && fq.length === 8 ? [0, 1, 2, 3].map((i) => ({ x: fq[i * 2], y: fq[i * 2 + 1] })) : liveHint;
      const id = String(Date.now());
      origs.current[id] = pic.uri;
      setLastThumb(p.uri);
      const n = count + 1;
      setCount(n);
      addPages([{ id, src: p.src, hint }]);
      if (opts.max && n >= opts.max) setMode('review');
    } catch (e: any) {
      Alert.alert('Fotoaparát', String(e?.message ?? e));
    } finally {
      setBusy(false);
    }
  }

  async function gallery() {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsMultipleSelection: true, quality: 1, orderedSelection: true });
    if (r.canceled || !r.assets.length) return;
    setBusy(true);
    try {
      const list: { id: string; src: string; hint?: Pt[] }[] = [];
      for (const a of r.assets) {
        const p = await prep(a.uri);
        const fq = await detectQuadFile(p.uri);
        const gid = `${Date.now()}-${list.length}`;
        origs.current[gid] = a.uri;
        list.push({ id: gid, src: p.src, hint: fq && fq.length === 8 ? [0, 1, 2, 3].map((i) => ({ x: fq[i * 2], y: fq[i * 2 + 1] })) : undefined });
        setLastThumb(p.uri);
      }
      setCount((c) => c + list.length);
      addPages(list);
      setMode('review');
    } catch (e: any) {
      Alert.alert('Galéria', String(e?.message ?? e));
    } finally {
      setBusy(false);
    }
  }

  function onMessage(e: any) {
    let m: any;
    try {
      m = JSON.parse(e.nativeEvent.data);
    } catch {
      return;
    }
    if (m.type === 'live') {
      if (m.id === liveId.current) liveWait.current?.(m.quad ?? null);
      return;
    }
    if (m.type === 'ready') {
      webReady.current = true;
      if (queue.current.length) send({ type: 'add', lang: LANG, opts: editorOpts, pages: queue.current.splice(0) });
    } else if (m.type === 'addMore') setMode('camera');
    else if (m.type === 'empty') {
      setCount(0);
      setLastThumb(null);
      setMode('camera');
    } else if (m.type === 'cancel') askCancel();
    else if (m.type === 'pageSpec') {
      // strana sa spracuje priamo v telefóne v plnom rozlíšení
      setSaving(true);
      const dir = new Directory(Paths.cache, 'skenko-sken');
      if (!dir.exists) dir.create();
      const src = origs.current[m.id];
      renders.current[m.i] = scanRender(src, m.quad.flatMap((q: Pt) => [q.x, q.y]), m.rot || 0, m.filter || 'auto', !!m.book, dir.uri);
    } else if (m.type === 'page') {
      setSaving(true);
      if (m.i === 0) out.current = [];
      const dir = new Directory(Paths.cache, 'skenko-sken');
      if (!dir.exists) dir.create();
      const f = new File(dir, `strana-${Date.now()}-${m.i}.jpg`);
      f.create();
      f.write(m.b64, { encoding: 'base64' });
      out.current[m.i] = f.uri;
    } else if (m.type === 'omr') {
      setOmr(m.answers ?? []);
    } else if (m.type === 'done' && renders.current.length) {
      const list = renders.current;
      renders.current = [];
      Promise.all(list)
        .then((r) => {
          for (const u of Object.values(origs.current))
            try {
              if (u.startsWith('file://') && u.includes('/cache/')) new File(u).delete();
            } catch {}
          close(r.flat());
        })
        .catch((e) => {
          setSaving(false);
          Alert.alert('Skener', String(e?.message ?? e));
        });
    } else if (m.type === 'done') {
      close(out.current.filter(Boolean));
    } else if (m.type === 'error') {
      setSaving(false);
      Alert.alert('Skener', String(m.message ?? 'Niečo sa pokazilo.'));
    }
  }

  const camOk = perm?.granted;

  return (
    <View style={{ flex: 1, backgroundColor: DARK }}>
      {/* fotoaparát */}
      {mode === 'camera' && (
        <View style={{ flex: 1 }} onLayout={(e) => setCamSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
          {camOk ? (
            <CameraView ref={cam} style={StyleSheet.absoluteFill} facing="back" enableTorch={torch} autofocus="on" pictureSize={picSize} onCameraReady={() => {
              setReady(true);
              // najvyššie rozlíšenie fotoaparátu (4:3) – ostrejší sken
              cam.current
                ?.getAvailablePictureSizesAsync()
                .then((list) => {
                  const best = list
                    .map((x) => ({ x, wh: x.split('x').map(Number) }))
                    .filter(({ wh }) => wh.length === 2 && wh[0] > 0 && Math.abs(Math.max(wh[0], wh[1]) / Math.min(wh[0], wh[1]) - 4 / 3) < 0.05)
                    .sort((a, b) => b.wh[0] * b.wh[1] - a.wh[0] * a.wh[1])[0];
                  if (best && best.x !== picSize) setPicSize(best.x);
                })
                .catch(() => {});
            }} animateShutter={false} />
          ) : (
            <View style={st.perm}>
              <T style={{ color: '#fff', fontFamily: F.xb, fontSize: 20, textAlign: 'center' }}>SCANKO potrebuje fotoaparát</T>
              <T style={{ color: 'rgba(255,255,255,.7)', textAlign: 'center', marginTop: 8, lineHeight: 20 }}>Fotoaparát sa používa iba na skenovanie dokumentov. Fotky ostávajú len v tvojom telefóne.</T>
              <Pressable onPress={() => requestPerm()} style={st.permBtn}>
                <T style={{ fontFamily: F.b, color: '#111' }}>Povoliť fotoaparát</T>
              </Pressable>
            </View>
          )}
          {/* rám – značka SCANKO */}
          {camOk && live && camSize.w > 0 && (
            <Svg pointerEvents="none" style={StyleSheet.absoluteFill} width={camSize.w} height={camSize.h}>
              <Polygon points={live.map((p) => `${p.x * camSize.w},${p.y * camSize.h}`).join(' ')} fill={Y} fillOpacity={0.12} stroke={Y} strokeWidth={3} strokeLinejoin="round" />
              {live.map((p, i) => (
                <Circle key={i} cx={p.x * camSize.w} cy={p.y * camSize.h} r={5} fill={Y} />
              ))}
            </Svg>
          )}
          <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: '#fff', opacity: flash }]} />

          <View style={[st.top, { paddingTop: insets.top + 6 }]}>
            <Pressable style={st.round} onPress={askCancel} hitSlop={8}>
              <X size={24} color="#fff" strokeWidth={2.2} />
            </Pressable>
            <View style={st.pill}>
              <T style={{ color: '#fff', fontFamily: F.b, fontSize: 13.5 }}>
                {live ? 'Papier nájdený – odfoť' : liveErr ? `Hľadanie okrajov nefunguje (${liveErr})` : opts.steps?.[count] ?? (count ? (opts.omr ? `Hárok ${count + 1}` : `Strana ${count + 1}`) : opts.title ?? 'Namier na papier')}
              </T>
            </View>
            <Pressable style={st.round} onPress={() => setTorch((t) => !t)} hitSlop={8}>
              {torch ? <Flashlight size={22} color={Y} strokeWidth={2.2} /> : <FlashlightOff size={22} color="#fff" strokeWidth={2.2} />}
            </Pressable>
          </View>

          <View style={[st.bottom, { paddingBottom: insets.bottom + 18 }]}>
            <T style={st.tip}>Tip: papier na tmavšom podklade, telefón držať rovno nad ním</T>
            <View style={st.row}>
              <Pressable style={st.side} onPress={gallery}>
                <Images size={26} color="#fff" strokeWidth={1.9} />
                <T style={st.sideT}>Galéria</T>
              </Pressable>
              <Pressable onPress={shoot} disabled={!camOk || busy} style={({ pressed }) => [st.shutter, pressed && { transform: [{ scale: 0.94 }] }]}>
                <View style={st.shutterIn}>{busy && <ActivityIndicator color="#111" />}</View>
              </Pressable>
              <Pressable style={st.side} onPress={() => count && setMode('review')} disabled={!count}>
                {lastThumb ? (
                  <View>
                    <Image source={{ uri: lastThumb }} style={st.thumb} />
                    <View style={st.badge}>
                      <T style={{ fontFamily: F.xb, fontSize: 11, color: '#111' }}>{count}</T>
                    </View>
                  </View>
                ) : (
                  <View style={[st.thumb, { borderStyle: 'dashed' }]} />
                )}
                <T style={[st.sideT, !count && { opacity: 0.4 }]}>Hotovo</T>
              </Pressable>
            </View>
          </View>
        </View>
      )}

      {/* úprava strán – vždy načítaná, aby sa nestratili naskenované strany */}
      {html && (
        <View style={mode === 'review' ? { flex: 1, paddingTop: insets.top, paddingBottom: insets.bottom } : st.hidden} pointerEvents={mode === 'review' ? 'auto' : 'none'}>
          <WebView
            ref={web}
            originWhitelist={['*']}
            source={{ html }}
            onMessage={onMessage}
            javaScriptEnabled
            domStorageEnabled
            setSupportMultipleWindows={false}
            overScrollMode="never"
            textZoom={100}
            style={{ flex: 1, backgroundColor: DARK }}
          />
        </View>
      )}
      {saving && (
        <View style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,.35)' }]}>
          <ActivityIndicator color={Y} size="large" />
        </View>
      )}
    </View>
  );
}

const st = StyleSheet.create({
  hidden: { position: 'absolute', width: 1, height: 1, opacity: 0, left: -10 },
  top: { position: 'absolute', top: 0, left: 0, right: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16 },
  round: { width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(0,0,0,.4)', alignItems: 'center', justifyContent: 'center' },
  pill: { backgroundColor: 'rgba(0,0,0,.45)', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 18 },
  bottom: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingTop: 14, backgroundColor: 'rgba(16,18,20,.55)' },
  tip: { color: 'rgba(255,255,255,.75)', fontSize: 12.5, textAlign: 'center', marginBottom: 14, paddingHorizontal: 20 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around', paddingHorizontal: 16 },
  side: { width: 76, alignItems: 'center', gap: 6 },
  sideT: { color: '#fff', fontFamily: F.sb, fontSize: 12 },
  shutter: { width: 82, height: 82, borderRadius: 41, borderWidth: 4, borderColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  shutterIn: { width: 64, height: 64, borderRadius: 32, backgroundColor: Y, alignItems: 'center', justifyContent: 'center' },
  thumb: { width: 44, height: 56, borderRadius: 8, borderWidth: 2, borderColor: '#fff', backgroundColor: 'rgba(255,255,255,.08)' },
  badge: { position: 'absolute', top: -8, right: -10, minWidth: 22, height: 22, borderRadius: 11, backgroundColor: Y, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 5 },
  perm: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 30 },
  permBtn: { marginTop: 22, backgroundColor: Y, paddingHorizontal: 22, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
});
