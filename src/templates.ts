import { isEN } from './i18n';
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

export const TEMPLATES: Template[] = isEN ? TEMPLATES_EN : TEMPLATES_SK;
