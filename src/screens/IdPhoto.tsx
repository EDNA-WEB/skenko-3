import React, { useState } from 'react';
import { ActivityIndicator, Alert, Image, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as Sharing from 'expo-sharing';
import * as Print from 'expo-print';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { File, Paths } from 'expo-file-system';
import { PDFDocument } from '@cantoo/pdf-lib';
import { Camera, Images, Printer, Share2 } from 'lucide-react-native';
import { C, F } from '../theme';
import { Header, T } from '../components/ui';
import { nav, withBusy } from '../nav';
import { idPhoto } from '../../modules/skenko-native';
import { tr } from '../i18n';

const SIZES: { k: string; l: string; w: number; h: number; head: number }[] = [
  { k: 'eu', l: '3,5 × 4,5 cm', w: 35, h: 45, head: 0.74 },
  { k: 'small', l: '3 × 3,5 cm', w: 30, h: 35, head: 0.72 },
  { k: 'us', l: '5 × 5 cm (USA)', w: 51, h: 51, head: 0.6 },
  { k: 'card', l: '2,5 × 3 cm', w: 25, h: 30, head: 0.7 },
];
const BGS: { c: string; l: string }[] = [
  { c: '#FFFFFF', l: 'Biela' },
  { c: '#E9EBEE', l: 'Svetlosivá' },
  { c: '#CFE3F7', l: 'Svetlomodrá' },
];

export default function IdPhoto() {
  const [size, setSize] = useState(SIZES[0]);
  const [bg, setBg] = useState(BGS[0].c);
  const [src, setSrc] = useState<string | null>(null);
  const [out, setOut] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function pick(camera: boolean) {
    const fn = camera ? ImagePicker.launchCameraAsync : ImagePicker.launchImageLibraryAsync;
    if (camera) {
      const p = await ImagePicker.requestCameraPermissionsAsync();
      if (!p.granted) return Alert.alert('Fotoaparát', 'SKENKO potrebuje fotoaparát.');
    }
    const r = await fn({ mediaTypes: ['images'], quality: 1, cameraType: ImagePicker.CameraType.front });
    if (r.canceled || !r.assets[0]) return;
    // správne otočená kópia (bez EXIF otočenia)
    const img = await ImageManipulator.manipulate(r.assets[0].uri).resize({ height: 2000 }).renderAsync();
    const sv = await img.saveAsync({ format: SaveFormat.JPEG, compress: 0.95 });
    setSrc(sv.uri);
    make(sv.uri, size, bg);
  }

  async function make(u: string, sz = size, b = bg) {
    setBusy(true);
    setOut(null);
    try {
      const r = await idPhoto(u, sz.w, sz.h, b, sz.head);
      setOut(r.uri);
      if (r.faces > 1) Alert.alert('Fotka na doklad', 'Na fotke je viac tvárí – použil som najväčšiu.');
      else if (Math.abs(r.tilt) > 6) Alert.alert('Fotka na doklad', 'Hlava je naklonená. Na doklad sa odfoť s rovnou hlavou.');
    } catch (e: any) {
      Alert.alert('Fotka na doklad', String(e?.message ?? e));
    } finally {
      setBusy(false);
    }
  }

  /** Hárok 10 × 15 cm s toľkými fotkami, koľko sa zmestí – tlač vo fotolabe na 100 %. */
  async function sheet(print: boolean) {
    if (!out) return;
    await withBusy('Pripravujem hárok na tlač…', async () => {
      const mm = 72 / 25.4;
      const pdf = await PDFDocument.create();
      pdf.setCreator('SKENKO 3 – Developed by Matúš Bereš');
      const W = 152.4,
        H = 101.6;
      const page = pdf.addPage([W * mm, H * mm]);
      const img = await pdf.embedJpg(await new File(out).bytes());
      const gap = 3;
      const cols = Math.floor((W - gap) / (size.w + gap)),
        rows = Math.floor((H - gap) / (size.h + gap));
      const ox = (W - cols * size.w - (cols - 1) * gap) / 2,
        oy = (H - rows * size.h - (rows - 1) * gap) / 2;
      for (let r = 0; r < rows; r++)
        for (let c = 0; c < cols; c++) page.drawImage(img, { x: (ox + c * (size.w + gap)) * mm, y: (oy + r * (size.h + gap)) * mm, width: size.w * mm, height: size.h * mm });
      const f = new File(Paths.cache, `SKENKO-foto-10x15.pdf`);
      if (f.exists) f.delete();
      f.create();
      f.write(await pdf.save());
      if (print) {
        try {
          await Print.printAsync({ uri: f.uri });
          return;
        } catch {}
      }
      await Sharing.shareAsync(f.uri, { mimeType: 'application/pdf' });
    });
  }

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <Header title="Fotka na doklad" sub="Pozadie sa vymení a fotka oreže na rozmer" onBack={nav.back} />
      <ScrollView contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: 50 }}>
        <View>
          <T style={s.lab}>Rozmer</T>
          <View style={s.wrap}>
            {SIZES.map((z) => (
              <Pressable
                key={z.k}
                onPress={() => {
                  setSize(z);
                  if (src) make(src, z, bg);
                }}
                style={[s.chip, { borderColor: C.line, backgroundColor: z.k === size.k ? '#FFCC1A' : C.soft }]}
              >
                <T style={{ fontFamily: F.b, color: z.k === size.k ? '#111' : C.ink2 }}>{z.l}</T>
              </Pressable>
            ))}
          </View>
        </View>
        <View>
          <T style={s.lab}>Pozadie</T>
          <View style={s.wrap}>
            {BGS.map((b) => (
              <Pressable
                key={b.c}
                onPress={() => {
                  setBg(b.c);
                  if (src) make(src, size, b.c);
                }}
                style={[s.chip, { flexDirection: 'row', gap: 8, alignItems: 'center', borderColor: b.c === bg ? '#FFCC1A' : C.line, borderWidth: 2, backgroundColor: C.card }]}
              >
                <View style={{ width: 18, height: 18, borderRadius: 9, backgroundColor: b.c, borderWidth: 1, borderColor: '#C9CDD3' }} />
                <T style={{ fontFamily: F.sb }}>{b.l}</T>
              </Pressable>
            ))}
          </View>
        </View>

        <View style={[s.preview, { backgroundColor: C.soft, borderColor: C.line }]}>
          {busy ? (
            <ActivityIndicator color="#FFCC1A" size="large" />
          ) : out ? (
            <Image source={{ uri: out }} style={{ height: 300, aspectRatio: size.w / size.h, borderRadius: 4 }} resizeMode="contain" />
          ) : (
            <T style={{ color: C.mute, textAlign: 'center', paddingHorizontal: 30, lineHeight: 20 }}>
              Postav sa pred svetlú stenu, pozeraj rovno do fotoaparátu, s rovnomerným svetlom bez tieňov.
            </T>
          )}
        </View>

        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Pressable onPress={() => pick(true)} style={[s.btn, { backgroundColor: '#FFCC1A' }]}>
            <Camera size={20} color="#111" />
            <T style={{ fontFamily: F.b, color: '#111' }}>Odfotiť</T>
          </Pressable>
          <Pressable onPress={() => pick(false)} style={[s.btn, { backgroundColor: C.soft }]}>
            <Images size={20} color={C.ink} />
            <T style={{ fontFamily: F.b }}>Z galérie</T>
          </Pressable>
        </View>
        {out && (
          <View style={{ gap: 10 }}>
            <Pressable onPress={() => sheet(true)} style={[s.btn, { backgroundColor: C.inv, flex: 0 }]}>
              <Printer size={20} color="#fff" />
              <T style={{ fontFamily: F.b, color: '#fff' }}>Hárok 10 × 15 cm na tlač</T>
            </Pressable>
            <Pressable onPress={() => out && Sharing.shareAsync(out, { mimeType: 'image/jpeg' })} style={[s.btn, { backgroundColor: C.soft, flex: 0 }]}>
              <Share2 size={20} color={C.ink} />
              <T style={{ fontFamily: F.b }}>Zdieľať fotku</T>
            </Pressable>
            <T style={{ color: C.mute, fontSize: 12.5, lineHeight: 18 }}>
              {tr('Hárok vytlač vo fotolabe na fotopapier 10 × 15 cm v skutočnej veľkosti (100 %). Na slovenský občiansky, pas a vodičák fotia priamo na polícii.')}
            </T>
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  lab: { fontFamily: F.b, fontSize: 14, marginBottom: 8 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { paddingHorizontal: 14, height: 40, borderRadius: 20, borderWidth: 1, justifyContent: 'center' },
  preview: { height: 340, borderRadius: 20, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  btn: { flex: 1, height: 52, borderRadius: 16, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center' },
});
