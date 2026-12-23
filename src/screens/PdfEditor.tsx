import { LANG } from '../i18n';
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, BackHandler, View } from 'react-native';
import { WebView as RNWebView } from 'react-native-webview';
const WebView: any = RNWebView;
import * as Print from 'expo-print';
import * as ImagePicker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { EDITOR_GUARD, editorUri } from '../editorHtml';
import { useEditorGuard } from '../components/EditorGuard';
import { ensureDocFonts } from '../docfonts';
import { getDoc, patchDoc, pdfFile } from '../store';
import { replacePdf, unlockDoc } from '../pdf';
import { queueOcr } from '../ocr';
import { nav, sharePdf, withBusy } from '../nav';
import { PromptModal } from '../components/ui';

export default function PdfEditor({ id, tool }: { id: string; tool?: string }) {
  const web = useRef<any>(null);
  const [base, setBase] = useState<string | null>(null);
  const [html, setHtml] = useState<string | null>(null);
  const [rename, setRename] = useState<string | null>(null);
  const leaving = useRef(false);
  const guard = useEditorGuard('pdf', '#E5383B');

  useEffect(() => {
    ensureDocFonts()
      .then(setBase)
      .catch(() => setBase(''));
    editorUri('pdf')
      .then(setHtml)
      .catch((e) => Alert.alert('PDF editor sa nepodarilo otvoriť', String(e?.message ?? e)));
  }, []);

  // systémové „späť“: najprv uložiť úpravy
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (leaving.current) return false;
      send({ type: 'back' });
      return true;
    });
    return () => sub.remove();
  }, []);

  const send = (m: any) => web.current?.injectJavaScript(`window.__skenko && window.__skenko(${JSON.stringify(m)}); true;`);

  async function onMessage(e: any) {
    let m: any;
    try {
      m = JSON.parse(e.nativeEvent.data);
    } catch {
      return;
    }
    if (guard.handle(m)) return;
    const d = getDoc(id);
    switch (m.type) {
      case 'ready':
        if (!d) return nav.back();
        send({ type: 'load', lang: LANG, name: d.name, url: pdfFile(id).uri, fontBase: base || '', tool: tool === 'form' ? undefined : tool });
        break;
      case 'needPassword': {
        const ok = await unlockDoc(id).catch(() => false);
        if (!ok) {
          leaving.current = true;
          return nav.back();
        }
        send({ type: 'load', lang: LANG, name: d?.name, b64: await pdfFile(id).base64(), fontBase: base || '', tool: tool === 'form' ? undefined : tool });
        break;
      }
      case 'needBytes':
        send({ type: 'load', lang: LANG, name: d?.name, b64: await pdfFile(id).base64(), fontBase: base || '', tool });
        break;
      case 'saved': {
        if (m.changed) {
          const ok = await withBusy('Ukladám PDF…', () => replacePdf(id, m.b64));
          if (!ok) return;
        }
        const cur = getDoc(id);
        if (!cur) return;
        if (m.then === 'back') {
          leaving.current = true;
          nav.back();
        } else if (m.then === 'share') await sharePdf(cur);
        else if (m.then === 'print') await Print.printAsync({ uri: pdfFile(id).uri }).catch(() => {});
        else if (m.then === 'pages') {
          nav.setToolsDoc(id);
          leaving.current = true;
          nav.replace({ name: 'scanTools' });
        } else if (m.then === 'ocr') {
          queueOcr(id);
          Alert.alert('Rozpoznávam text', 'Beží na pozadí. Potom budeš môcť v tomto PDF hľadať a kopírovať text.');
        }
        break;
      }
      case 'renameAsk':
        setRename(d?.name ?? '');
        break;
      case 'pickImage':
        await pickImage(!!m.stamp);
        break;
      case 'error':
        Alert.alert('PDF', String(m.message ?? 'Niečo sa pokazilo.'));
        break;
    }
  }

  async function pickImage(stamp = false) {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.9 });
    if (r.canceled || !r.assets[0]) return;
    const a = r.assets[0];
    const scale = Math.min(1, 1600 / Math.max(a.width || 1600, a.height || 1600));
    const ctx = ImageManipulator.manipulate(a.uri);
    if (scale < 1) ctx.resize({ width: Math.round((a.width || 1600) * scale) });
    const img = await ctx.renderAsync();
    const out = await img.saveAsync({ format: SaveFormat.JPEG, compress: 0.85, base64: true });
    send({ type: 'image', stamp, dataUrl: `data:image/jpeg;base64,${out.base64}`, w: out.width, h: out.height });
  }

  if (base === null || html === null)
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#EEF0F3' }}>
        <ActivityIndicator color="#E5383B" />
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
      <PromptModal
        visible={rename !== null}
        title="Názov PDF"
        initial={rename ?? ''}
        onCancel={() => setRename(null)}
        onOk={(v) => {
          const n = v.trim();
          setRename(null);
          if (!n) return;
          patchDoc(id, { name: n });
          send({ type: 'name', name: n });
        }}
      />
    </View>
  );
}
