import { LANG } from './i18n';
// Šablóny pre SKENKO Text (HTML, ktoré editor načíta)
const today = () => {
  const d = new Date();
  return `${d.getDate()}. ${d.getMonth() + 1}. ${d.getFullYear()}`;
};

export type Template = { key: string; name: string; accent?: string; html: () => string };

const tableRow = (cells: string[], th = false) =>
  `<tr>${cells.map((c) => (th ? `<th data-bg="#DCE6F7"><p>${c}</p></th>` : `<td><p>${c}</p></td>`)).join('')}</tr>`;

const TEMPLATES_SK: Template[] = [
  { key: 'blank', name: 'Prázdny', html: () => '<p></p>' },
  {
    key: 'ponuka',
    name: 'Cenová ponuka',
    accent: '#2F6FE4',
    html: () => `
<p data-style="title">CENOVÁ PONUKA</p>
<p data-style="subtitle">Číslo ponuky: 2026-___ · Dátum: ${today()}</p>
<table><tbody>${tableRow(['Dodávateľ', 'Odberateľ'], true)}${tableRow(['Meno a priezvisko<br>Adresa<br>IČO: ', 'Meno a priezvisko<br>Adresa'])}</tbody></table>
<h2>Predmet ponuky</h2>
<p>Popis prác: </p>
<h2>Rozpočet</h2>
<table><tbody>${tableRow(['Položka', 'Množstvo', 'MJ', 'Cena/MJ', 'Spolu'], true)}${tableRow(['', '', '', '', ''])}${tableRow(['', '', '', '', ''])}${tableRow(['', '', '', '', ''])}${tableRow(['<strong>Spolu</strong>', '', '', '', '<strong></strong>'])}</tbody></table>
<p>Termín realizácie: </p><p>Platnosť ponuky: 30 dní od vystavenia.</p>
<p></p><p style="text-align:right">.................................................<br>podpis</p>`,
  },
  {
    key: 'faktura',
    name: 'Faktúra',
    accent: '#E5484D',
    html: () => `
<p data-style="title">FAKTÚRA č. 2026___</p>
<table><tbody>${tableRow(['Dodávateľ', 'Odberateľ'], true)}${tableRow(['Meno a priezvisko<br>Adresa<br>IČO:  · DIČ: <br>IBAN: ', 'Meno a priezvisko / firma<br>Adresa<br>IČO: '])}</tbody></table>
<p>Dátum vystavenia: ${today()} · Dátum dodania: ${today()} · Splatnosť: 14 dní</p>
<p>Variabilný symbol: 2026___ · Forma úhrady: prevodom</p>
<table><tbody>${tableRow(['Položka', 'Množstvo', 'MJ', 'Cena/MJ', 'Spolu'], true)}${tableRow(['', '', '', '', ''])}${tableRow(['', '', '', '', ''])}${tableRow(['<strong>Na úhradu</strong>', '', '', '', '<strong></strong>'])}</tbody></table>
<p>Nie som platiteľ DPH.</p><p></p><p style="text-align:right">.................................................<br>pečiatka a podpis</p>`,
  },
  {
    key: 'zmluva',
    name: 'Zmluva o dielo',
    accent: '#1D8A4C',
    html: () => `
<h1 style="text-align:center">ZMLUVA O DIELO</h1>
<p style="text-align:center">uzavretá podľa § 536 a nasl. Obchodného zákonníka</p>
<h2>Čl. I – Zmluvné strany</h2><p><strong>Zhotoviteľ:</strong> meno, adresa, IČO</p><p><strong>Objednávateľ:</strong> meno, adresa</p>
<h2>Čl. II – Predmet zmluvy</h2><p>Zhotoviteľ sa zaväzuje vykonať pre objednávateľa dielo: </p>
<h2>Čl. III – Čas plnenia</h2><p>Začiatok prác: · Ukončenie prác: </p>
<h2>Čl. IV – Cena diela</h2><p>Cena diela je dohodnutá vo výške ______ € a bude uhradená </p>
<h2>Čl. V – Záverečné ustanovenia</h2><p>Zmluva je vyhotovená v dvoch rovnopisoch, každá strana dostane jeden.</p>
<p></p><p>V ____________ dňa ${today()}</p><p></p>
<table><tbody>${tableRow(['.................................<br>zhotoviteľ', '.................................<br>objednávateľ'])}</tbody></table>`,
  },
  {
    key: 'protokol',
    name: 'Preberací protokol',
    accent: '#C99A00',
    html: () => `
<h1 style="text-align:center">PREBERACÍ PROTOKOL</h1>
<p>Stavba / dielo: </p><p>Adresa: </p><p>Zhotoviteľ: </p><p>Objednávateľ: </p>
<h2>Rozsah odovzdaných prác</h2><ul><li><p></p></li></ul>
<h2>Zistené nedostatky</h2><ul data-type="taskList"><li data-type="taskItem" data-checked="false"><p>bez nedostatkov</p></li></ul>
<p>Objednávateľ preberá dielo dňa ${today()} bez výhrad / s výhradami uvedenými vyššie.</p><p></p>
<table><tbody>${tableRow(['.................................<br>odovzdal', '.................................<br>prevzal'])}</tbody></table>`,
  },
  {
    key: 'list',
    name: 'Úradný list',
    html: () => `
<p style="text-align:right">Meno a priezvisko<br>Ulica a číslo<br>PSČ Obec</p><p></p>
<p>Názov úradu<br>Ulica a číslo<br>PSČ Obec</p><p></p>
<p style="text-align:right">V ____________ dňa ${today()}</p>
<p><strong>Vec: </strong></p><p></p><p>Dobrý deň,</p><p></p><p>S pozdravom</p><p></p><p>Meno a priezvisko</p>`,
  },
  {
    key: 'cv',
    name: 'Životopis',
    html: () => `
<p data-style="title">Meno Priezvisko</p><p data-style="subtitle">Telefón · e-mail · adresa</p>
<h2>Pracovné skúsenosti</h2><p><strong>2020 – súčasnosť</strong> · Pozícia, firma</p><ul><li><p>náplň práce</p></li></ul>
<h2>Vzdelanie</h2><p><strong>rok – rok</strong> · Škola, odbor</p>
<h2>Zručnosti</h2><ul><li><p>vodičský preukaz sk. B</p></li><li><p>práca s PC</p></li></ul>
<h2>Jazyky</h2><p>slovenčina – materinský jazyk</p>`,
  },
];

const todayEN = () => new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
const TEMPLATES_EN: Template[] = [
  { key: 'blank', name: 'Blank', html: () => '<p></p>' },
  {
    key: 'ponuka',
    name: 'Price quote',
    accent: '#2F6FE4',
    html: () =>
      `<p data-style="title">PRICE QUOTE</p>` +
      `<p data-style="subtitle">Quote no.: 2026-___ · Date: ${todayEN()}</p>` +
      `<table><tbody>${tableRow(['Supplier', 'Customer'], true)}${tableRow(['Name<br>Address<br>Company ID: ', 'Name<br>Address'])}</tbody></table>` +
      `<h2>Scope of the quote</h2><p>Description of work: </p>` +
      `<h2>Budget</h2>` +
      `<table><tbody>${tableRow(['Item', 'Quantity', 'Unit', 'Unit price', 'Total'], true)}${tableRow(['', '', '', '', ''])}${tableRow(['', '', '', '', ''])}${tableRow(['', '', '', '', ''])}${tableRow(['<strong>Total</strong>', '', '', '', '<strong></strong>'])}</tbody></table>` +
      `<p>Completion date: </p><p>Quote valid for 30 days from issue.</p>` +
      `<p></p><p style="text-align:right">.................................................<br>signature</p>`,
  },
  {
    key: 'faktura',
    name: 'Invoice',
    accent: '#1D8A4C',
    html: () =>
      `<p data-style="title">INVOICE no. 2026___</p>` +
      `<table><tbody>${tableRow(['Supplier', 'Customer'], true)}${tableRow(['Name<br>Address<br>Company ID:  · VAT ID: <br>IBAN: ', 'Name / company<br>Address<br>Company ID: '])}</tbody></table>` +
      `<p>Issue date: ${todayEN()} · Delivery date: ${todayEN()} · Due in: 14 days</p>` +
      `<p>Reference: 2026___ · Payment: bank transfer</p>` +
      `<table><tbody>${tableRow(['Item', 'Quantity', 'Unit', 'Unit price', 'Total'], true)}${tableRow(['', '', '', '', ''])}${tableRow(['', '', '', '', ''])}${tableRow(['<strong>Amount due</strong>', '', '', '', '<strong></strong>'])}</tbody></table>` +
      `<p>Not registered for VAT.</p><p></p><p style="text-align:right">.................................................<br>stamp and signature</p>`,
  },
  {
    key: 'zmluva',
    name: 'Work contract',
    accent: '#111111',
    html: () =>
      `<h1 style="text-align:center">CONTRACT FOR WORK</h1>` +
      `<h2>Art. I – Contracting parties</h2><p><strong>Contractor:</strong> name, address, company ID</p><p><strong>Client:</strong> name, address</p>` +
      `<h2>Art. II – Subject of the contract</h2><p>The contractor undertakes to carry out the following work for the client: </p>` +
      `<h2>Art. III – Schedule</h2><p>Start of work: · Completion of work: </p>` +
      `<h2>Art. IV – Price</h2><p>The agreed price of the work is ______ and will be paid </p>` +
      `<h2>Art. V – Final provisions</h2><p>The contract is made in two copies, each party receives one.</p>` +
      `<p></p><p>In ____________ on ${todayEN()}</p><p></p>` +
      `<table><tbody>${tableRow(['.................................<br>contractor', '.................................<br>client'])}</tbody></table>`,
  },
  {
    key: 'protokol',
    name: 'Handover report',
    accent: '#C99A00',
    html: () =>
      `<h1 style="text-align:center">HANDOVER REPORT</h1>` +
      `<p>Project / work: </p><p>Address: </p><p>Contractor: </p><p>Client: </p>` +
      `<h2>Scope of handed-over work</h2><ul><li><p></p></li></ul>` +
      `<h2>Defects found</h2><ul data-type="taskList"><li data-type="taskItem" data-checked="false"><p>no defects</p></li></ul>` +
      `<p>The client accepts the work on ${todayEN()} without reservations / with the reservations listed above.</p><p></p>` +
      `<table><tbody>${tableRow(['.................................<br>handed over', '.................................<br>received'])}</tbody></table>`,
  },
  {
    key: 'list',
    name: 'Formal letter',
    html: () =>
      `<p style="text-align:right">Name<br>Street and number<br>Postcode City</p><p></p>` +
      `<p>Recipient<br>Street and number<br>Postcode City</p><p></p>` +
      `<p style="text-align:right">${todayEN()}</p>` +
      `<p><strong>Subject: </strong></p><p></p><p>Dear Sir or Madam,</p><p></p><p>Yours faithfully,</p><p></p><p>Name</p>`,
  },
  {
    key: 'cv',
    name: 'CV',
    accent: '#2F6FE4',
    html: () =>
      `<p data-style="title">First Last</p><p data-style="subtitle">Phone · e-mail · address</p>` +
      `<h2>Work experience</h2><p><strong>2020 – present</strong> · Position, company</p><ul><li><p>responsibilities</p></li></ul>` +
      `<h2>Education</h2><p><strong>year – year</strong> · School, field</p>` +
      `<h2>Skills</h2><ul><li><p>driving licence B</p></li><li><p>computer skills</p></li></ul>` +
      `<h2>Languages</h2><p>English – </p>`,
  },
];


const todayL = (loc: string) => new Date().toLocaleDateString(loc, { day: 'numeric', month: 'numeric', year: 'numeric' });
const TEMPLATES_CS: Template[] = [
  { key: 'blank', name: 'Prázdný', html: () => '<p></p>' },
  {
    key: 'ponuka',
    name: 'Cenová nabídka',
    accent: '#2F6FE4',
    html: () => `
<p data-style="title">CENOVÁ NABÍDKA</p>
<p data-style="subtitle">Číslo nabídky: 2026-___ · Datum: ${todayL('cs-CZ')}</p>
<table><tbody>${tableRow(['Dodavatel', 'Odběratel'], true)}${tableRow(['Jméno a příjmení<br>Adresa<br>IČO: ', 'Jméno a příjmení<br>Adresa'])}</tbody></table>
<h2>Předmět nabídky</h2>
<p>Popis prací: </p>
<h2>Rozpočet</h2>
<table><tbody>${tableRow(['Položka', 'Množství', 'MJ', 'Cena/MJ', 'Celkem'], true)}${tableRow(['', '', '', '', ''])}${tableRow(['', '', '', '', ''])}${tableRow(['', '', '', '', ''])}${tableRow(['<strong>Celkem</strong>', '', '', '', '<strong></strong>'])}</tbody></table>
<p>Termín realizace: </p><p>Platnost nabídky: 30 dní od vystavení.</p>
<p></p><p style="text-align:right">.................................................<br>podpis</p>`,
  },
  {
    key: 'faktura',
    name: 'Faktura',
    accent: '#E5484D',
    html: () => `
<p data-style="title">FAKTURA č. 2026___</p>
<table><tbody>${tableRow(['Dodavatel', 'Odběratel'], true)}${tableRow(['Jméno a příjmení<br>Adresa<br>IČO:  · DIČ: <br>Číslo účtu: ', 'Jméno a příjmení / firma<br>Adresa<br>IČO: '])}</tbody></table>
<p>Datum vystavení: ${todayL('cs-CZ')} · DUZP: ${todayL('cs-CZ')} · Splatnost: 14 dní</p>
<p>Variabilní symbol: 2026___ · Forma úhrady: převodem</p>
<table><tbody>${tableRow(['Položka', 'Množství', 'MJ', 'Cena/MJ', 'Celkem'], true)}${tableRow(['', '', '', '', ''])}${tableRow(['', '', '', '', ''])}${tableRow(['<strong>K úhradě</strong>', '', '', '', '<strong></strong>'])}</tbody></table>
<p>Nejsem plátce DPH.</p><p></p><p style="text-align:right">.................................................<br>razítko a podpis</p>`,
  },
  {
    key: 'zmluva',
    name: 'Smlouva o dílo',
    accent: '#1D8A4C',
    html: () => `
<h1 style="text-align:center">SMLOUVA O DÍLO</h1>
<p style="text-align:center">uzavřená podle § 2586 a násl. občanského zákoníku</p>
<h2>Čl. I – Smluvní strany</h2><p><strong>Zhotovitel:</strong> jméno, adresa, IČO</p><p><strong>Objednatel:</strong> jméno, adresa</p>
<h2>Čl. II – Předmět smlouvy</h2><p>Zhotovitel se zavazuje provést pro objednatele dílo: </p>
<h2>Čl. III – Doba plnění</h2><p>Zahájení prací: · Dokončení prací: </p>
<h2>Čl. IV – Cena díla</h2><p>Cena díla je sjednána ve výši ______ Kč a bude uhrazena </p>
<h2>Čl. V – Závěrečná ustanovení</h2><p>Smlouva je vyhotovena ve dvou stejnopisech, každá strana obdrží jeden.</p>
<p></p><p>V ____________ dne ${todayL('cs-CZ')}</p><p></p>
<table><tbody>${tableRow(['.................................<br>zhotovitel', '.................................<br>objednatel'])}</tbody></table>`,
  },
  {
    key: 'protokol',
    name: 'Předávací protokol',
    accent: '#C99A00',
    html: () => `
<h1 style="text-align:center">PŘEDÁVACÍ PROTOKOL</h1>
<p>Stavba / dílo: </p><p>Adresa: </p><p>Zhotovitel: </p><p>Objednatel: </p>
<h2>Rozsah předaných prací</h2><ul><li><p></p></li></ul>
<h2>Zjištěné nedostatky</h2><ul data-type="taskList"><li data-type="taskItem" data-checked="false"><p>bez nedostatků</p></li></ul>
<p>Objednatel přebírá dílo dne ${todayL('cs-CZ')} bez výhrad / s výhradami uvedenými výše.</p><p></p>
<table><tbody>${tableRow(['.................................<br>předal', '.................................<br>převzal'])}</tbody></table>`,
  },
  {
    key: 'list',
    name: 'Úřední dopis',
    html: () => `
<p style="text-align:right">Jméno a příjmení<br>Ulice a číslo<br>PSČ Obec</p><p></p>
<p>Název úřadu<br>Ulice a číslo<br>PSČ Obec</p><p></p>
<p style="text-align:right">V ____________ dne ${todayL('cs-CZ')}</p>
<p><strong>Věc: </strong></p><p></p><p>Dobrý den,</p><p></p><p>S pozdravem</p><p></p><p>Jméno a příjmení</p>`,
  },
  {
    key: 'cv',
    name: 'Životopis',
    html: () => `
<p data-style="title">Jméno Příjmení</p><p data-style="subtitle">Telefon · e-mail · adresa</p>
<h2>Pracovní zkušenosti</h2><p><strong>2020 – současnost</strong> · Pozice, firma</p><ul><li><p>náplň práce</p></li></ul>
<h2>Vzdělání</h2><p><strong>rok – rok</strong> · Škola, obor</p>
<h2>Dovednosti</h2><ul><li><p>řidičský průkaz sk. B</p></li><li><p>práce s PC</p></li></ul>
<h2>Jazyky</h2><p>čeština – mateřský jazyk</p>`,
  },
];
const TEMPLATES_PL: Template[] = [
  { key: 'blank', name: 'Pusty', html: () => '<p></p>' },
  {
    key: 'ponuka',
    name: 'Oferta cenowa',
    accent: '#2F6FE4',
    html: () => `
<p data-style="title">OFERTA CENOWA</p>
<p data-style="subtitle">Numer oferty: 2026-___ · Data: ${todayL('pl-PL')}</p>
<table><tbody>${tableRow(['Wykonawca', 'Zamawiający'], true)}${tableRow(['Imię i nazwisko<br>Adres<br>NIP: ', 'Imię i nazwisko<br>Adres'])}</tbody></table>
<h2>Przedmiot oferty</h2>
<p>Opis prac: </p>
<h2>Kosztorys</h2>
<table><tbody>${tableRow(['Pozycja', 'Ilość', 'j.m.', 'Cena/j.m.', 'Razem'], true)}${tableRow(['', '', '', '', ''])}${tableRow(['', '', '', '', ''])}${tableRow(['', '', '', '', ''])}${tableRow(['<strong>Razem</strong>', '', '', '', '<strong></strong>'])}</tbody></table>
<p>Termin realizacji: </p><p>Ważność oferty: 30 dni od wystawienia.</p>
<p></p><p style="text-align:right">.................................................<br>podpis</p>`,
  },
  {
    key: 'faktura',
    name: 'Faktura',
    accent: '#E5484D',
    html: () => `
<p data-style="title">FAKTURA nr 2026___</p>
<table><tbody>${tableRow(['Sprzedawca', 'Nabywca'], true)}${tableRow(['Imię i nazwisko<br>Adres<br>NIP: <br>Nr konta: ', 'Imię i nazwisko / firma<br>Adres<br>NIP: '])}</tbody></table>
<p>Data wystawienia: ${todayL('pl-PL')} · Data sprzedaży: ${todayL('pl-PL')} · Termin płatności: 14 dni</p>
<p>Sposób płatności: przelew</p>
<table><tbody>${tableRow(['Pozycja', 'Ilość', 'j.m.', 'Cena/j.m.', 'Razem'], true)}${tableRow(['', '', '', '', ''])}${tableRow(['', '', '', '', ''])}${tableRow(['<strong>Do zapłaty</strong>', '', '', '', '<strong></strong>'])}</tbody></table>
<p>Zwolnienie z VAT.</p><p></p><p style="text-align:right">.................................................<br>pieczątka i podpis</p>`,
  },
  {
    key: 'zmluva',
    name: 'Umowa o dzieło',
    accent: '#1D8A4C',
    html: () => `
<h1 style="text-align:center">UMOWA O DZIEŁO</h1>
<p style="text-align:center">zawarta na podstawie art. 627 i nast. Kodeksu cywilnego</p>
<h2>§ 1 – Strony umowy</h2><p><strong>Wykonawca:</strong> imię, adres, NIP</p><p><strong>Zamawiający:</strong> imię, adres</p>
<h2>§ 2 – Przedmiot umowy</h2><p>Wykonawca zobowiązuje się wykonać dla zamawiającego dzieło: </p>
<h2>§ 3 – Termin wykonania</h2><p>Rozpoczęcie prac: · Zakończenie prac: </p>
<h2>§ 4 – Wynagrodzenie</h2><p>Wynagrodzenie ustalono na kwotę ______ zł i zostanie zapłacone </p>
<h2>§ 5 – Postanowienia końcowe</h2><p>Umowę sporządzono w dwóch jednobrzmiących egzemplarzach, po jednym dla każdej ze stron.</p>
<p></p><p>____________, dnia ${todayL('pl-PL')}</p><p></p>
<table><tbody>${tableRow(['.................................<br>wykonawca', '.................................<br>zamawiający'])}</tbody></table>`,
  },
  {
    key: 'protokol',
    name: 'Protokół odbioru',
    accent: '#C99A00',
    html: () => `
<h1 style="text-align:center">PROTOKÓŁ ODBIORU</h1>
<p>Budowa / dzieło: </p><p>Adres: </p><p>Wykonawca: </p><p>Zamawiający: </p>
<h2>Zakres przekazanych prac</h2><ul><li><p></p></li></ul>
<h2>Stwierdzone usterki</h2><ul data-type="taskList"><li data-type="taskItem" data-checked="false"><p>bez usterek</p></li></ul>
<p>Zamawiający odbiera dzieło dnia ${todayL('pl-PL')} bez zastrzeżeń / z zastrzeżeniami podanymi powyżej.</p><p></p>
<table><tbody>${tableRow(['.................................<br>przekazał', '.................................<br>odebrał'])}</tbody></table>`,
  },
  {
    key: 'list',
    name: 'Pismo urzędowe',
    html: () => `
<p style="text-align:right">Imię i nazwisko<br>Ulica i numer<br>Kod pocztowy Miejscowość</p><p></p>
<p>Nazwa urzędu<br>Ulica i numer<br>Kod pocztowy Miejscowość</p><p></p>
<p style="text-align:right">____________, dnia ${todayL('pl-PL')}</p>
<p><strong>Dotyczy: </strong></p><p></p><p>Szanowni Państwo,</p><p></p><p>Z poważaniem</p><p></p><p>Imię i nazwisko</p>`,
  },
  {
    key: 'cv',
    name: 'CV',
    html: () => `
<p data-style="title">Imię Nazwisko</p><p data-style="subtitle">Telefon · e-mail · adres</p>
<h2>Doświadczenie zawodowe</h2><p><strong>2020 – obecnie</strong> · Stanowisko, firma</p><ul><li><p>zakres obowiązków</p></li></ul>
<h2>Wykształcenie</h2><p><strong>rok – rok</strong> · Szkoła, kierunek</p>
<h2>Umiejętności</h2><ul><li><p>prawo jazdy kat. B</p></li><li><p>obsługa komputera</p></li></ul>
<h2>Języki</h2><p>polski – język ojczysty</p>`,
  },
];
export const TEMPLATES: Template[] = ({ sk: TEMPLATES_SK, en: TEMPLATES_EN, cs: TEMPLATES_CS, pl: TEMPLATES_PL } as const)[LANG];
