import { Style, Workbook, key, newSheet } from './engine';

const H: Style = { b: true, fill: '#1F6E43', color: '#FFFFFF', ha: 'center', va: 'middle' };
const EUR: Style = { nf: 'currency', dec: 2 };
const TOT: Style = { b: true, fill: '#FFF6D1', nf: 'currency', dec: 2 };

function put(s: any, r: number, c: number, v: string, st?: Style) {
  s.cells[key(r, c)] = { v, ...(st ? { s: { ...st } } : {}) };
}

export function template(kind: string): Workbook {
  const s = newSheet('Hárok1');
  if (kind === 'vymer' || kind === 'rozpocet') {
    s.name = kind === 'vymer' ? 'Výkaz' : 'Rozpočet';
    const head = ['Položka', 'MJ', 'Množstvo', 'Cena/MJ', 'Spolu'];
    head.forEach((h, i) => put(s, 0, i, h, H));
    const rows = kind === 'vymer'
      ? [['EPS 70F 100 mm', 'm²', '145', '8,90'], ['Lepidlo Baumit StarContact', 'kg', '900', '0,48'], ['Hmoždinky Ejot 160 mm', 'ks', '870', '0,22'], ['Sklotextilná mriežka', 'm²', '160', '1,15'], ['Omietka Baumit Silikon', 'kg', '400', '2,10'], ['Práca – zateplenie', 'm²', '145', '18,00']]
      : [['Búracie práce', 'hod', '16', '25'], ['Materiál – obklad', 'm²', '32', '24,90'], ['Materiál – dlažba', 'm²', '8', '29,90'], ['Lepidlo a škárovačka', 'bal', '14', '12,50'], ['Inštalácie voda/elektro', 'kpl', '1', '850'], ['Práca – obklad a dlažba', 'm²', '40', '28']];
    rows.forEach((row, i) => {
      put(s, i + 1, 0, row[0]);
      put(s, i + 1, 1, row[1], { ha: 'center' });
      put(s, i + 1, 2, row[2]);
      put(s, i + 1, 3, row[3], EUR);
      put(s, i + 1, 4, `=C${i + 2}*D${i + 2}`, EUR);
    });
    const n = rows.length + 1;
    put(s, n, 3, 'Spolu', { b: true, ha: 'right' });
    put(s, n, 4, `=SUM(E2:E${n})`, TOT);
    put(s, n + 1, 3, 'DPH 23 %', { ha: 'right' });
    put(s, n + 1, 4, `=E${n + 1}*0,23`, EUR);
    put(s, n + 2, 3, 'Na úhradu', { b: true, ha: 'right' });
    put(s, n + 2, 4, `=E${n + 1}+E${n + 2}`, { ...TOT, fill: '#FFCC1A' });
    s.colW = { 0: 160, 1: 46, 2: 74, 3: 84, 4: 100 };
    s.freeze = { r: 1, c: 0 };
  } else if (kind === 'dochadzka') {
    s.name = 'Dochádzka';
    ['Dátum', 'Príchod', 'Odchod', 'Prestávka (min)', 'Odpracované (h)', 'Poznámka'].forEach((h, i) => put(s, 0, i, h, H));
    for (let i = 1; i <= 22; i++) {
      put(s, i, 0, '', { nf: 'date' });
      put(s, i, 1, '', { nf: 'time' });
      put(s, i, 2, '', { nf: 'time' });
      put(s, i, 3, '30');
      put(s, i, 4, `=IF(C${i + 1}="";"";ROUND((C${i + 1}-B${i + 1})*24-D${i + 1}/60;2))`, { nf: 'number', dec: 2 });
    }
    put(s, 23, 3, 'Spolu', { b: true, ha: 'right' });
    put(s, 23, 4, '=SUM(E2:E23)', { b: true, fill: '#FFF6D1', nf: 'number', dec: 2 });
    s.colW = { 0: 100, 1: 70, 2: 70, 3: 110, 4: 120, 5: 160 };
    s.freeze = { r: 1, c: 0 };
  } else if (kind === 'faktura') {
    s.name = 'Faktúra';
    put(s, 0, 0, 'FAKTÚRA č. 2026___', { b: true, size: 18, color: '#1F6E43' });
    put(s, 2, 0, 'Odberateľ:', { b: true });
    put(s, 3, 0, 'Dátum vystavenia:');
    put(s, 3, 1, '=TODAY()', { nf: 'date' });
    put(s, 4, 0, 'Splatnosť:');
    put(s, 4, 1, '=B4+14', { nf: 'date' });
    ['Položka', 'Množstvo', 'Cena/MJ', 'Spolu'].forEach((h, i) => put(s, 6, i, h, H));
    for (let i = 7; i < 12; i++) put(s, i, 3, `=IF(B${i + 1}="";"";B${i + 1}*C${i + 1})`, EUR);
    put(s, 12, 2, 'Na úhradu', { b: true, ha: 'right' });
    put(s, 12, 3, '=SUM(D8:D12)', { ...TOT, fill: '#FFCC1A' });
    s.colW = { 0: 200, 1: 80, 2: 90, 3: 105 };
  }
  return { sheets: [s], active: 0 };
}

export const TEMPLATES: [string, string][] = [
  ['blank', 'Prázdna'],
  ['rozpocet', 'Rozpočet stavby'],
  ['vymer', 'Výkaz výmer'],
  ['dochadzka', 'Dochádzka'],
  ['faktura', 'Faktúra'],
];
