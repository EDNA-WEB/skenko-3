import React from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Switch, View } from 'react-native';
import { BrandIcon } from '../brand/Logo';
import Constants from 'expo-constants';
import { C, F, UI, setUi } from '../theme';
import { LANG, LOCALE, tr } from '../i18n';
import { reloadAppAsync } from 'expo';
import { T } from '../components/ui';
import { deleteAll, formatSize, setSettings, useSettings, useStore } from '../store';
import { deleteAllOffice, useOffice } from '../files';
import { deleteAllNotes, useNotes } from '../notes';
import { deleteAllEvents, exactAlarmStatus, getPrefs as calPrefs, requestExactAlarm, setPrefs as setCalPrefs, useCalendar } from '../calendar';
import { askPhonePermission, clearPhoneCache } from '../phoneCal';
import { createBackup, pickBackup, restoreBackup, shareBackup } from '../backup';
import { clearCrashes, getCrashes, logError, shareCrashReport } from '../crashlog';

const PRIVACY_EN = `SKENKO 3 requires no sign-up, collects no personal data and contains no ads or tracking.

• Scans, PDFs, documents, spreadsheets, presentations and notes are stored only on your phone.
• Text recognition runs right on your phone (Google ML Kit); images are not sent anywhere.
• The camera is only used when you start scanning or take a photo.
• The microphone is only used while you record or dictate a note. Dictation uses your phone's speech recognition service (usually Google), which may process speech online if no offline language pack is installed.
• Backups are created only when you ask for one, and you decide where to save them.
• Error reports stay on your phone until you send them yourself.
• A file leaves your phone only when you share or print it yourself.
• Uninstalling the app deletes all its files.

Contact: matusvanberes@gmail.com
Developed by Matúš Bereš`;

const PRIVACY = `SKENKO 3 nevyžaduje registráciu, nezbiera žiadne osobné údaje a neobsahuje reklamy ani sledovanie.

• Skeny, PDF, dokumenty, tabuľky, prezentácie a poznámky sa ukladajú iba v pamäti tvojho telefónu.
• Rozpoznávanie textu prebieha priamo v telefóne (Google ML Kit), obrázky sa nikam neodosielajú.
• Fotoaparát sa používa len pri skenovaní alebo fotení, keď ho sám spustíš.
• Mikrofón sa používa len počas nahrávania alebo diktovania poznámky. Diktovanie využíva rozpoznávanie reči v telefóne (zvyčajne od Google), ktoré môže reč spracovať online, ak nemáš stiahnutý offline jazykový balík.
• Záloha vznikne iba vtedy, keď o ňu požiadaš, a sám rozhodneš, kam ju uložíš.
• Popis chýb ostáva v telefóne, kým ho sám nepošleš.
• Súbor opustí telefón iba vtedy, keď ho sám zdieľaš alebo vytlačíš.
• Odinštalovaním appky sa všetky jej súbory zmažú.

Kontakt: matusvanberes@gmail.com
Developed by Matúš Bereš`;

const PRIVACY_CS = `SKENKO 3 nevyžaduje registraci, nesbírá žádné osobní údaje a neobsahuje reklamy ani sledování.

• Skeny, PDF, dokumenty, tabulky, prezentace a poznámky se ukládají jen v paměti tvého telefonu.
• Rozpoznávání textu probíhá přímo v telefonu (Google ML Kit), obrázky se nikam neodesílají.
• Fotoaparát se používá jen při skenování nebo focení, když ho sám spustíš.
• Mikrofon se používá jen během nahrávání nebo diktování poznámky. Diktování využívá rozpoznávání řeči v telefonu (obvykle od Google), které může řeč zpracovat online, pokud nemáš stažený offline jazykový balíček.
• Záloha vznikne jen tehdy, když o ni požádáš, a sám rozhodneš, kam ji uložíš.
• Popis chyb zůstává v telefonu, dokud ho sám nepošleš.
• Soubor opustí telefon jen tehdy, když ho sám sdílíš nebo vytiskneš.
• Odinstalováním aplikace se všechny její soubory smažou.

Kontakt: matusvanberes@gmail.com
Developed by Matúš Bereš`;

const PRIVACY_PL = `SKENKO 3 nie wymaga rejestracji, nie zbiera danych osobowych i nie zawiera reklam ani śledzenia.

• Skany, PDF, dokumenty, arkusze, prezentacje i notatki są zapisywane tylko w pamięci twojego telefonu.
• Rozpoznawanie tekstu odbywa się w telefonie (Google ML Kit), obrazy nie są nigdzie wysyłane.
• Aparat jest używany tylko podczas skanowania lub robienia zdjęć, gdy sam go uruchomisz.
• Mikrofon jest używany tylko podczas nagrywania lub dyktowania notatki. Dyktowanie korzysta z rozpoznawania mowy w telefonie (zwykle Google), które może przetwarzać mowę online, jeśli nie masz pobranego pakietu offline.
• Kopia zapasowa powstaje tylko na twoje żądanie, a ty decydujesz, gdzie ją zapisać.
• Opis błędów zostaje w telefonie, dopóki sam go nie wyślesz.
• Plik opuszcza telefon tylko wtedy, gdy sam go udostępnisz lub wydrukujesz.
• Odinstalowanie aplikacji usuwa wszystkie jej pliki.

Kontakt: matusvanberes@gmail.com
Developed by Matúš Bereš`;

export default function Settings() {
  const s = useSettings();
  const docs = useStore();
  const office = useOffice();
  const notes = useNotes();
  const total = docs.reduce((a, d) => a + d.size, 0) + office.reduce((a, f) => a + f.size, 0);
  const [busy, setBusy] = React.useState<string | null>(null);
  const [crashN, setCrashN] = React.useState(getCrashes().length);
  useCalendar();
  const [exact, setExact] = React.useState(true);
  React.useEffect(() => {
    exactAlarmStatus().then(setExact);
  }, []);

  const doBackup = async () => {
    try {
      setBusy(tr('Pripravujem zálohu…'));
      const r = await createBackup((d, t) => setBusy(`${tr('Pripravujem zálohu…')} ${t ? Math.round((d / t) * 100) : 100} %`));
      setBusy(null);
      await shareBackup(r.file);
    } catch (e: any) {
      setBusy(null);
      logError(e, { where: 'záloha' });
      Alert.alert(tr('Záloha sa nepodarila'), e?.message ?? String(e));
    }
  };
  const doRestore = async () => {
    try {
      const p = await pickBackup();
      if (!p) return;
      const when = new Date(p.man.created).toLocaleString(LOCALE);
      Alert.alert(
        tr('Obnoviť zo zálohy?'),
        `${tr('Záloha z')} ${when}\n${p.man.docs} ${tr('skenov a PDF')} · ${p.man.office} ${tr('dokumentov, tabuliek a prezentácií')} · ${p.man.notes} ${tr('poznámok')} · ${formatSize(p.man.bytes)}\n\n${tr('Všetky súčasné súbory v SKENKO sa nahradia obsahom zálohy.')}`,
        [
          { text: tr('Nie') },
          {
            text: tr('Obnoviť'),
            style: 'destructive',
            onPress: async () => {
              try {
                setBusy(tr('Obnovujem…'));
                await restoreBackup(p.file, p.man, (d, t) => setBusy(`${tr('Obnovujem…')} ${Math.round((d / t) * 100)} %`));
                setBusy(null);
                Alert.alert(tr('Hotovo'), tr('Záloha je obnovená. Appka sa teraz reštartuje.'), [{ text: 'OK', onPress: () => reloadAppAsync().catch(() => {}) }]);
              } catch (e: any) {
                setBusy(null);
                logError(e, { where: 'obnova' });
                Alert.alert(tr('Obnova sa nepodarila'), `${e?.message ?? String(e)}\n\n${tr('Tvoje súčasné súbory ostali bez zmeny.')}`);
              }
            },
          },
        ],
      );
    } catch (e: any) {
      Alert.alert(tr('Záloha'), e?.message ?? String(e));
    }
  };
  return (
    <ScrollView contentContainerStyle={{ paddingBottom: 130 }}>
      <View style={{ paddingHorizontal: 20, paddingTop: 12, paddingBottom: 6 }}>
        <T style={{ fontFamily: F.xb, fontSize: 26, letterSpacing: -0.4 }}>Nastavenia</T>
      </View>

      <T style={st.lab}>Vzhľad</T>
      <Seg
        value={UI.theme}
        options={[
          ['system', 'Podľa telefónu'],
          ['light', 'Svetlý'],
          ['dark', 'Tmavý'],
        ]}
        onChange={(v) => changeUi({ theme: v as any })}
      />
      <T style={st.lab}>Jazyk</T>
      <Seg
        value={UI.lang}
        options={[
          ['system', 'Podľa telefónu'],
          ['sk', 'Slovenčina'],
          ['cs', 'Čeština'],
          ['pl', 'Polski'],
          ['en', 'English'],
        ]}
        wrap
        onChange={(v) => changeUi({ lang: v as any })}
      />

      <T style={st.lab}>SKENKO Scan – rozpoznávanie textu</T>
      <Row
        t="Rozpoznať text automaticky"
        s="Po každom skenovaní sa text prečíta sám (offline, v telefóne)."
        right={<Switch value={s.autoOcr} onValueChange={(v) => setSettings({ autoOcr: v })} trackColor={{ true: C.y, false: C.line }} thumbColor="#fff" />}
      />
      <Row
        t="Hľadateľné PDF"
        s="Do PDF sa vloží neviditeľný text, takže sa dá vyhľadávať a kopírovať aj v iných appkách."
        right={<Switch value={s.textLayer} onValueChange={(v) => setSettings({ textLayer: v })} trackColor={{ true: C.y, false: C.line }} thumbColor="#fff" />}
      />

      <T style={st.lab}>SKENKO Calendar</T>
      <Row
        t="Udalosti z kalendára v telefóne"
        s="Zobrazí aj udalosti z Google kalendára a iných kalendárov v telefóne (iba na čítanie)."
        right={
          <Switch
            value={calPrefs().phone}
            onValueChange={async (v) => {
              if (v && !(await askPhonePermission())) return Alert.alert(tr('Kalendár'), tr('Povoľ prístup ku kalendáru v nastaveniach telefónu.'));
              clearPhoneCache();
              setCalPrefs({ phone: v });
            }}
            trackColor={{ true: '#0E9AA7', false: C.line }}
            thumbColor="#fff"
          />
        }
      />
      {!exact && (
        <Pressable onPress={() => requestExactAlarm().then(() => exactAlarmStatus().then(setExact))}>
          <Row t="Pripomienky presne na minútu" s="Telefón teraz môže pripomienky mierne posúvať. Ťukni a povoľ presný čas." />
        </Pressable>
      )}

      <T style={st.lab}>Úložisko</T>
      <Row t="Dokumenty v telefóne" s={`${docs.filter((d) => d.kind === 'scan').length} skenov · ${docs.filter((d) => d.kind !== 'scan').length} PDF · ${office.filter((f) => f.kind === 'text').length} dokumentov · ${office.filter((f) => f.kind === 'sheets').length} tabuliek · ${office.filter((f) => f.kind === 'slides').length} prezentácií · ${notes.length} poznámok · ${formatSize(total)}`} />
      <Pressable
        onPress={() =>
          Alert.alert('Zmazať všetky súbory?', 'Zmažú sa skeny, dokumenty, tabuľky, prezentácie, poznámky aj udalosti v kalendári. Táto akcia sa nedá vrátiť.', [
            { text: 'Nie' },
            { text: 'Zmazať všetko', style: 'destructive', onPress: () => { deleteAll(); deleteAllOffice(); deleteAllNotes(); deleteAllEvents(); } },
          ])
        }
      >
        <Row t="Zmazať všetky súbory" danger />
      </Pressable>

      <T style={st.lab}>Záloha</T>
      <Pressable onPress={doBackup} disabled={!!busy}>
        <Row t="Zálohovať všetko" s="Všetky súbory a poznámky do jedného súboru – ulož si ho na Google Disk, do počítača alebo pošli e-mailom." />
      </Pressable>
      <Pressable onPress={doRestore} disabled={!!busy}>
        <Row t="Obnoviť zo zálohy" s="Napr. v novom telefóne – vyber súbor .skenko." />
      </Pressable>
      {!!busy && <T style={{ paddingHorizontal: 20, paddingTop: 6, color: C.mute, fontFamily: F.sb }}>{busy}</T>}

      <T style={st.lab}>Pomoc</T>
      <Pressable onPress={() => shareCrashReport().catch(() => {})}>
        <Row t="Poslať popis chýb" s={crashN ? `${tr('Zaznamenané chyby')}: ${crashN}. ${tr('Pošli ich autorovi, aby ich mohol opraviť.')}` : 'Zatiaľ žiadne zaznamenané chyby.'} />
      </Pressable>
      {crashN > 0 && (
        <Pressable
          onPress={() => {
            clearCrashes();
            setCrashN(0);
          }}
        >
          <Row t="Vymazať záznam chýb" />
        </Pressable>
      )}

      <T style={st.lab}>O aplikácii</T>
      <Pressable onPress={() => Alert.alert('Ochrana súkromia', ({ sk: PRIVACY, en: PRIVACY_EN, cs: PRIVACY_CS, pl: PRIVACY_PL } as const)[LANG])}>
        <Row t="Ochrana súkromia" s="Čo SKENKO robí s tvojimi údajmi (nič neodosiela)." />
      </Pressable>

      <Pressable
        onPress={() => {
          setUi({ onboarded: false });
          reloadAppAsync().catch(() => {});
        }}
      >
        <Row t="Ukázať úvod znova" />
      </Pressable>

      <View style={st.about}>
        <BrandIcon k="suite" size={64} />
        <T style={{ fontFamily: F.xb, fontSize: 20, marginTop: 12 }}>
          SKENKO <T style={{ fontFamily: F.xb, fontSize: 20, color: C.yd }}>3</T>
        </T>
        <T style={{ color: C.mute, marginTop: 4 }}>
          Verzia {Constants.expoConfig?.version ?? '1.0.0'} · beta
        </T>
        <T style={{ color: C.mute, marginTop: 14, fontFamily: F.sb }}>Developed by Matúš Bereš</T>
        <T style={{ color: C.mute, marginTop: 6, fontSize: 12, textAlign: 'center' }}>
          {`Scan · Text · Sheets · Slides · PDF · Notes · Calendar\n${tr('Bez registrácie a bez reklám. Všetko ostáva iba v tvojom telefóne.')}`}
        </T>
      </View>
    </ScrollView>
  );
}

function changeUi(p: Parameters<typeof setUi>[0]) {
  setUi(p);
  Alert.alert(tr('Zmena sa prejaví po reštarte appky.'), undefined, [
    { text: 'Neskôr' },
    { text: 'Reštartovať teraz', onPress: () => reloadAppAsync().catch(() => {}) },
  ]);
}

function Seg({ value, options, onChange, wrap }: { value: string; options: [string, string][]; onChange: (v: string) => void; wrap?: boolean }) {
  const [v, setV] = React.useState(value);
  return (
    <View style={[st.seg, wrap && { flexWrap: 'wrap' }, { backgroundColor: C.soft, borderColor: C.line }]}>
      {options.map(([k, l]) => (
        <Pressable
          key={k}
          onPress={() => {
            if (k === v) return;
            setV(k);
            onChange(k);
          }}
          style={[st.segI, wrap && { flexBasis: k === 'system' ? '100%' : '22%' }, k === v && { backgroundColor: C.card, elevation: 2, shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 4 }]}
        >
          <T style={{ fontFamily: k === v ? F.b : F.sb, fontSize: 13, color: k === v ? C.ink : C.mute }}>{l}</T>
        </Pressable>
      ))}
    </View>
  );
}

function Row({ t, s, right, danger }: { t: string; s?: string; right?: React.ReactNode; danger?: boolean }) {
  return (
    <View style={st.row}>
      <View style={{ flex: 1 }}>
        <T style={{ fontFamily: F.sb, fontSize: 15, color: danger ? C.red : C.ink }}>{t}</T>
        {!!s && <T style={{ color: C.mute, fontSize: 12.5, marginTop: 3, lineHeight: 17 }}>{s}</T>}
      </View>
      {right}
    </View>
  );
}

const st = StyleSheet.create({
  seg: { flexDirection: 'row', marginHorizontal: 20, marginBottom: 6, borderRadius: 14, borderWidth: 1, padding: 4, gap: 4 },
  segI: { flex: 1, alignItems: 'center', paddingVertical: 10, borderRadius: 11 },
  lab: { paddingHorizontal: 20, paddingTop: 18, paddingBottom: 8, fontSize: 12, fontFamily: F.b, color: C.mute, textTransform: 'uppercase', letterSpacing: 0.8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, marginHorizontal: 20, marginBottom: 8, borderWidth: 1, borderColor: C.line, borderRadius: 14, padding: 14 },
  about: { alignItems: 'center', marginTop: 28, paddingHorizontal: 30 },
  lg: { width: 64, height: 64, borderRadius: 18, backgroundColor: C.inv, alignItems: 'center', justifyContent: 'center' },
});
