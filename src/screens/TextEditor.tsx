import { LANG, tr } from '../i18n';
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, BackHandler, Linking, View } from 'react-native';
import { WebView as RNWebView } from 'react-native-webview';
const WebView: any = RNWebView;
import * as Sharing from 'expo-sharing';
import * as Print from 'expo-print';
import * as ImagePicker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { File, Paths } from 'expo-file-system';
import { PDFDocument, degrees, rgb } from '@cantoo/pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import { Asset } from 'expo-asset';
import { EDITOR_GUARD, editorUri } from '../editorHtml';
import { useEditorGuard } from '../components/EditorGuard';
import { ensureDocFonts, embeddedFontCss } from '../docfonts';
import { deleteOffice, getOfficeFile, readContent, renameOffice, writeContent } from '../files';
import { getDocs } from '../store';
import { nav, withBusy } from '../nav';
import { safeName } from '../pdf';
import { ActionSheet, SheetItem } from '../components/ui';
import { C } from '../theme';
import { setPresenting } from '../presenting';
import { externalEval, hasExternalDisplay, hideExternal, onExternalDisplay, showExternal } from '../../modules/skenko-native';

export default function TextEditor({ id, kind = 'text', then }: { id: string; kind?: 'text' | 'sheets' | 'slides'; then?: 'pdf' }) {
  const web = useRef<any>(null);
  const [base, setBase] = useState<string | null>(null);
  const [html, setHtml] = useState<string | null>(null);
  const guard = useEditorGuard(kind, kind === 'sheets' ? '#1D8A4C' : kind === 'slides' ? '#EE7A1B' : '#2F6FE4');
  const [scanPick, setScanPick] = useState<SheetItem[] | null>(null);

  useEffect(() => {
    ensureDocFonts()
      .then(setBase)
      .catch(() => setBase(''));
    editorUri(kind)
      .then(setHtml)
      .catch((e) => Alert.alert('Editor sa nepodarilo otvoriť', String(e?.message ?? e)));
  }, [kind]);

  // prezentácie: hardvérové tlačidlo Späť ukončí prezentovanie / úpravu skôr, než zavrie editor
  useEffect(() => {
    if (kind !== 'slides') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      send({ type: 'hwBack' });
      return true;
    });
    // pripojený televízor / projektor ako druhá obrazovka
    const ext = onExternalDisplay((on) => send({ type: 'external', on }));
    return () => {
      sub.remove();
      ext.remove();
      setPresenting(false);
      hideExternal().catch(() => {});
    };
  }, [kind]);
  const extOn = useRef(false);

  const send = (m: any) => web.current?.injectJavaScript(`window.__skenko && window.__skenko(${JSON.stringify(m)}); true;`);

  async function onMessage(e: any) {
    let m: any;
    try {
      m = JSON.parse(e.nativeEvent.data);
    } catch {
      return;
    }
    if (guard.handle(m)) return;
    const f = getOfficeFile(id);
    switch (m.type) {
      case 'ready': {
        const c: any = (await readContent(id)) ?? {};
        if (kind === 'slides') send({ type: 'external', on: hasExternalDisplay() });
        if (kind === 'slides') send({ type: 'load', lang: LANG, name: f?.name ?? tr('Prezentácia'), deck: c.deck, template: c.template, pptxB64: c.pptxB64, isNew: !!c.isNew });
        else if (kind === 'sheets') send({ type: 'load', lang: LANG, then, name: f?.name ?? tr('Tabuľka'), wb: c.wb, template: c.template, xlsxB64: c.xlsxB64, csv: c.csv });
        else send({ type: 'load', lang: LANG, then, name: f?.name ?? tr('Dokument'), doc: c.doc, html: c.html, docxB64: c.docxB64, page: c.page, isNew: !!c.isNew });
        break;
      }
      case 'save':
        if (kind === 'slides') writeContent(id, { deck: m.deck }, { preview: m.preview, pages: m.slides });
        else if (kind === 'sheets') writeContent(id, { wb: m.wb }, { preview: m.preview, sheets: m.sheets });
        else writeContent(id, { doc: m.doc, page: m.page }, { preview: m.preview, words: m.words, pages: m.pages });
        break;
      case 'back':
        nav.back();
        break;
      case 'openFailed': {
        // nečitateľný súbor – nič neprepisujeme; prázdnu položku po importe odstránime
        const c: any = await readContent(id).catch(() => null);
        if (c && (c.xlsxB64 || c.docxB64 || c.pptxB64) && !c.wb && !c.doc && !c.deck) deleteOffice(id);
        Alert.alert(tr(kind === 'sheets' ? 'Tabuľka' : kind === 'slides' ? 'Prezentácia' : 'Dokument'), `${tr(String(m.message ?? 'Súbor sa nepodarilo otvoriť.'))}`);
        nav.back();
        break;
      }
      case 'openUrl': {
        // odkaz z bunky alebo textu – web, e-mail alebo telefón; iné schémy neotvárame
        const raw = String(m.url ?? '').trim();
        const url = /^(https?:|mailto:|tel:)/i.test(raw) ? raw : /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(raw) ? `mailto:${raw}` : /^[\w-]+(\.[\w-]+)+/.test(raw) ? `https://${raw}` : '';
        if (url) Linking.openURL(url).catch(() => Alert.alert(tr('Odkaz'), tr('Odkaz sa nepodarilo otvoriť.')));
        break;
      }
      case 'rename':
        renameOffice(id, m.name);
        break;
      case 'export':
        if (m.format === 'docx') await shareBase64(m.b64, `${safeName(m.name)}.docx`, 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
        else if (m.format === 'xlsx') await shareBase64(m.b64, `${safeName(m.name)}.xlsx`, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        else if (m.format === 'pptx') await shareBase64(m.b64, `${safeName(m.name)}.pptx`, 'application/vnd.openxmlformats-officedocument.presentationml.presentation');
        else if (m.format === 'png') await shareBase64(m.b64, `${safeName(m.name)}.png`, 'image/png');
        else if (m.format === 'txt') await shareText(m.text, `${safeName(m.name)}.txt`);
        else if (m.format === 'csv') await shareText(m.text, `${safeName(m.name)}.csv`, 'text/csv');
        else if (m.format === 'pdf') await withBusy('Vytváram PDF…', () => makePdf(m, false));
        break;
      case 'print':
        await withBusy('Pripravujem tlač…', () => makePdf(m, true));
        break;
      case 'present':
        // na výšku zostáva len režim prednášajúceho (pult na telefóne)
        await setPresenting(!!m.on, !m.presenter);
        if (m.on && m.presenter && hasExternalDisplay() && html) {
          // druhá obrazovka ukazuje len snímky, telefón je pult prednášajúceho
          const aud = html.replace('<head>', `<head><script>window.__FONT_BASE=${JSON.stringify(base || './')};window.__AUDIENCE=1;</script>`);
          extOn.current = await showExternal(aud, base || '').catch(() => false);
          send({ type: 'external', on: extOn.current });
          if (extOn.current) externalEval(`window.__skenko && window.__skenko(${JSON.stringify({ type: 'audience', deck: m.deck, i: m.i ?? 0, lang: LANG })}); true;`);
        } else if (!m.on && extOn.current) {
          extOn.current = false;
          hideExternal().catch(() => {});
        }
        break;
      case 'showSlide':
        if (extOn.current) externalEval(`window.__skenko && window.__skenko(${JSON.stringify({ type: 'goto', i: m.i, step: m.step })}); true;`);
        break;
      case 'showBlack':
        if (extOn.current) externalEval(`window.__skenko && window.__skenko(${JSON.stringify({ type: 'black', on: !!m.on })}); true;`);
        break;
      case 'pick':
        if (m.what === 'image' || m.what === 'camera') await pickImage(m.what === 'camera', m.purpose);
        else if (m.what === 'scan') pickScan();
        break;
    }
  }

  async function shareBase64(b64: string, name: string, mime: string) {
    const out = new File(Paths.cache, name);
    if (out.exists) out.delete();
    out.create();
    out.write(b64, { encoding: 'base64' });
    await Sharing.shareAsync(out.uri, { mimeType: mime, dialogTitle: name });
  }
  async function shareText(text: string, name: string, mime = 'text/plain') {
    const out = new File(Paths.cache, name);
    if (out.exists) out.delete();
    out.create();
    out.write(text);
    await Sharing.shareAsync(out.uri, { mimeType: mime, dialogTitle: name });
  }

  async function makePdf(m: any, printOnly: boolean) {
    const fontCss = await embeddedFontCss(m.fonts ?? ['Calibri', 'Cambria']);
    const full = m.html.replace('<style>', `<style>${fontCss}`);
    if (m.w && m.h) {
      // snímky: veľkosť strany priamo v bodoch
      if (printOnly) return void (await Print.printAsync({ html: full, width: m.w, height: m.h }));
      const { uri } = await Print.printToFileAsync({ html: full, width: m.w, height: m.h });
      const out = new File(Paths.cache, `${safeName(m.name)}.pdf`);
      if (out.exists) out.delete();
      new File(uri).copySync(out);
      await Sharing.shareAsync(out.uri, { mimeType: 'application/pdf', dialogTitle: m.name });
      return;
    }
    const sizes: Record<string, [number, number]> = { A4: [210, 297], A5: [148, 210], A3: [297, 420], Letter: [215.9, 279.4], Legal: [215.9, 355.6], DL: [110, 220] };
    let [w, h] = sizes[m.page?.size] ?? sizes.A4;
    if (m.page?.orientation === 'landscape') [w, h] = [h, w];
    const pt = (mm: number) => Math.round((mm / 25.4) * 72);
    if (printOnly) {
      await Print.printAsync({ html: full, width: pt(w), height: pt(h) });
      return;
    }
    const { uri } = await Print.printToFileAsync({ html: full, width: pt(w), height: pt(h) });
    const stamped = await stampPdf(uri, m.page);
    const out = new File(Paths.cache, `${safeName(m.name)}.pdf`);
    if (out.exists) out.delete();
    out.create();
    out.write(stamped);
    await Sharing.shareAsync(out.uri, { mimeType: 'application/pdf', dialogTitle: m.name });
  }

  async function pickImage(camera: boolean, purpose?: string) {
    try {
      if (camera) {
        const p = await ImagePicker.requestCameraPermissionsAsync();
        if (!p.granted) return Alert.alert('Fotoaparát', 'Appka nemá povolenie používať fotoaparát.');
      }
      const r = camera
        ? await ImagePicker.launchCameraAsync({ quality: 0.8 })
        : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.85 });
      if (r.canceled || !r.assets?.[0]) return;
      const a = r.assets[0];
      const ctx = ImageManipulator.manipulate(a.uri);
      const maxW = kind === 'slides' ? (purpose === 'bg' ? 1920 : 1600) : 1400;
      if ((a.width ?? 0) > maxW) ctx.resize({ width: maxW });
      const img = await ctx.renderAsync();
      const res = await img.saveAsync({ format: SaveFormat.JPEG, compress: 0.78, base64: true });
      send({ type: 'insertImage', src: `data:image/jpeg;base64,${res.base64}`, width: Math.min(480, res.width), height: res.height, purpose });
    } catch (e: any) {
      Alert.alert('Obrázok sa nepodarilo vložiť', String(e?.message ?? e));
    }
  }

  function pickScan() {
    const scans = getDocs().filter((d) => d.pages.some((p) => p.text?.trim()));
    if (!scans.length) {
      Alert.alert('Žiadny rozpoznaný text', 'V SKENKO Scan zatiaľ nemáš dokument s rozpoznaným textom. Naskenuj dokument a text sa rozpozná automaticky.');
      return;
    }
    setScanPick(
      scans.slice(0, 12).map((d) => ({
        label: d.name,
        onPress: () => send({ type: 'insertText', text: d.pages.map((p) => p.text ?? '').join('\n\n') }),
      })),
    );
  }

  if (base === null || html === null)
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#EEF0F3' }}>
        <ActivityIndicator size="large" color={C.ink} />
      </View>
    );

  return (
    <View style={{ flex: 1, backgroundColor: '#EEF0F3' }}>
      <WebView
        key={guard.key}
        ref={web}
        originWhitelist={['*']}
        source={{ uri: html }}
        injectedJavaScriptBeforeContentLoaded={`window.__FONT_BASE=${JSON.stringify(base || './')};${EDITOR_GUARD}`}
        onMessage={onMessage}
        allowFileAccess
        allowFileAccessFromFileURLs
        allowUniversalAccessFromFileURLs
        javaScriptEnabled
        domStorageEnabled
        keyboardDisplayRequiresUserAction={false}
        hideKeyboardAccessoryView
        setSupportMultipleWindows={false}
        overScrollMode="never"
        textZoom={100}
        style={{ flex: 1, backgroundColor: '#EEF0F3' }}
      />
      {guard.overlay}
      <ActionSheet visible={!!scanPick} onClose={() => setScanPick(null)} title="Vložiť text zo skenu" items={scanPick ?? []} />
    </View>
  );
}

// hlavička, päta, čísla strán, vodoznak a rámček priamo do PDF
let stampFont: Uint8Array | null = null;
async function stampPdf(uri: string, page: any): Promise<Uint8Array> {
  const bytes = await new File(uri).bytes();
  const pdf = await PDFDocument.load(bytes);
  const needs = page?.header || page?.footer || page?.pageNumbers || page?.watermark || page?.border;
  if (!needs) return bytes;
  if (!stampFont) {
    const a = Asset.fromModule(require('../../assets/fonts/PdfText.ttf'));
    await a.downloadAsync();
    stampFont = await new File(a.localUri ?? a.uri).bytes();
  }
  pdf.registerFontkit(fontkit);
  const font = await pdf.embedFont(stampFont, { subset: true });
  const pages = pdf.getPages();
  const gray = rgb(0.42, 0.44, 0.47);
  pages.forEach((p, i) => {
    const { width, height } = p.getSize();
    const ml = (page.margins?.left ?? 2.5) * 28.35;
    const mr = (page.margins?.right ?? 2.5) * 28.35;
    if (page.header) {
      const t = String(page.header).split('\n')[0];
      const tw = font.widthOfTextAtSize(t, 9);
      p.drawText(t, { x: width - mr - tw, y: height - Math.max(18, (page.margins?.top ?? 2.5) * 28.35 * 0.5), size: 9, font, color: gray });
    }
    const foot = [page.footer ? String(page.footer).split('\n')[0] : '', page.pageNumbers ? `Strana ${i + 1} z ${pages.length}` : ''].filter(Boolean).join('   ');
    if (foot) {
      const tw = font.widthOfTextAtSize(foot, 9);
      p.drawText(foot, { x: (width - tw) / 2, y: Math.max(14, (page.margins?.bottom ?? 2.5) * 28.35 * 0.4), size: 9, font, color: gray });
    }
    if (page.watermark) {
      const s = 64;
      const tw = font.widthOfTextAtSize(page.watermark, s);
      p.drawText(page.watermark, { x: width / 2 - (tw / 2) * 0.77, y: height / 2 - (tw / 2) * 0.64, size: s, font, color: rgb(0.6, 0.6, 0.6), opacity: 0.18, rotate: degrees(40) });
    }
    if (page.border) p.drawRectangle({ x: 18, y: 18, width: width - 36, height: height - 36, borderColor: rgb(0.5, 0.5, 0.5), borderWidth: 1 });
    void ml;
  });
  return pdf.save();
}
