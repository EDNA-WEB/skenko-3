// Šablóny novej prezentácie – hotový obsah, ktorý si používateľ len prepíše.
import { Deck, El, makeSlide, themeById, uid } from './model';

import { TPL_TR } from './tplText';

let tplLang = -1;
/** Jazyk obsahu šablón (en/cs/pl); slovenčina ostáva bez zmeny. */
export function setTemplateLang(l?: string) {
  tplLang = l === 'en' ? 0 : l === 'cs' ? 1 : l === 'pl' ? 2 : -1;
}
const L = (x: string) => (tplLang >= 0 ? TPL_TR[x]?.[tplLang] ?? x : x);
const p = (...l: string[]) => l.map((x) => `<p>${L(x)}</p>`).join('');
const ul = (...l: string[]) => `<ul>${l.map((x) => `<li><p>${L(x)}</p></li>`).join('')}</ul>`;

function table(rows: string[][], y = 150, h = 260): El {
  return { id: uid(), type: 'table', x: 60, y, w: 840, h, rows: rows.map((r) => r.map(L)), tbl: { head: true, band: true, color: 'acc', size: 18 } };
}
function chart(labels: string[], series: { name: string; values: number[] }[], kind: 'col' | 'bar' | 'line' | 'pie' = 'col'): El {
  return { id: uid(), type: 'chart', x: 80, y: 140, w: 800, h: 360, chart: { kind, labels: labels.map(L), series: series.map((x) => ({ ...x, name: L(x.name) })), values: true } };
}

export const TEMPLATES: { id: string; name: string; theme: string; sub: string }[] = [
  { id: 'blank', name: 'Prázdna prezentácia', theme: 'stavba', sub: '1 snímka' },
  { id: 'ponuka', name: 'Cenová ponuka', theme: 'stavba', sub: '6 snímok' },
  { id: 'porada', name: 'Porada', theme: 'kancelaria', sub: '5 snímok' },
  { id: 'skolenie', name: 'Školenie', theme: 'cisty', sub: '6 snímok' },
  { id: 'firma', name: 'Prezentácia firmy', theme: 'elegant', sub: '6 snímok' },
  { id: 'referat', name: 'Školský referát', theme: 'svezi', sub: '6 snímok' },
  { id: 'projekt', name: 'Projekt', theme: 'priroda', sub: '6 snímok' },
];

export function buildTemplate(id: string, themeId?: string, W = 960, H = 540): Deck {
  const tpl = TEMPLATES.find((t) => t.id === id) ?? TEMPLATES[0];
  const t = themeById(themeId ?? tpl.theme);
  const S = (layout: string, txt: Record<string, string> = {}, extra: El[] = [], notes = '') => {
    const s = makeSlide(layout, t, W, H, txt);
    s.els.push(...extra);
    s.notes = notes;
    return s;
  };
  let slides;
  switch (tpl.id) {
    case 'ponuka':
      slides = [
        S('title', { title: p('Cenová ponuka'), subtitle: p('Názov zákazky · 2027') }),
        S('content', { title: p('O nás'), body: ul('Firma s viac ako 10 rokmi skúseností', 'Vlastná partia a technika', 'Záruka na všetky práce', 'Termíny dodržiavame') }),
        S('picture', { title: p('Rozsah prác'), body: ul('Príprava a lešenie', 'Hlavné práce', 'Dokončovacie práce', 'Upratanie a odvoz') }),
        S('titleOnly', { title: p('Cena') }, [table([['Položka', 'Množstvo', 'Cena'], ['Materiál', '1 kpl', '0 €'], ['Práca', '1 kpl', '0 €'], ['Doprava', '1 kpl', '0 €'], ['Spolu', '', '0 €']])]),
        S('number', { title: p('Termín realizácie'), number: p('14 dní'), body: p('od podpisu zmluvy a zaplatenia zálohy') }),
        S('section', { title: p('Ďakujem'), subtitle: p('Meno Priezvisko · telefón · e-mail') }),
      ];
      break;
    case 'porada':
      slides = [
        S('title', { title: p('Porada tímu'), subtitle: p('Dátum · miesto') }),
        S('content', { title: p('Program'), body: ul('Výsledky za uplynulé obdobie', 'Rozpracované úlohy', 'Problémy a riešenia', 'Plán na ďalšie obdobie') }),
        S('titleOnly', { title: p('Výsledky') }, [chart(['Jan', 'Feb', 'Mar', 'Apr'], [{ name: 'Plán', values: [40, 45, 50, 55] }, { name: 'Skutočnosť', values: [38, 47, 52, 60] }])]),
        S('titleOnly', { title: p('Úlohy') }, [table([['Úloha', 'Zodpovedný', 'Termín', 'Stav'], ['Úloha 1', 'Meno', '15. 1.', 'Hotovo'], ['Úloha 2', 'Meno', '22. 1.', 'Rieši sa'], ['Úloha 3', 'Meno', '31. 1.', 'Nezačaté']])]),
        S('content', { title: p('Ďalšie kroky'), body: ul('Krok 1', 'Krok 2', 'Ďalšia porada: dátum') }),
      ];
      break;
    case 'skolenie':
      slides = [
        S('title', { title: p('Názov školenia'), subtitle: p('Lektor · dátum') }),
        S('content', { title: p('Čo sa naučíte'), body: ul('Prvý cieľ školenia', 'Druhý cieľ školenia', 'Tretí cieľ školenia') }),
        S('two', { title: p('Prehľad'), body: ul('Teória', 'Príklady', 'Postupy'), body2: ul('Cvičenia', 'Otázky', 'Test') }),
        S('section', { title: p('Časť 1'), subtitle: p('Základy') }),
        S('quote', { body: p('Učenie je jediná vec, ktorú myseľ nikdy nevyčerpá.'), subtitle: p('— Leonardo da Vinci') }),
        S('content', { title: p('Zhrnutie'), body: ul('Najdôležitejšia myšlienka', 'Čo si odniesť do praxe', 'Kde hľadať ďalšie informácie') }),
      ];
      break;
    case 'firma':
      slides = [
        S('title', { title: p('Názov firmy'), subtitle: p('Kto sme a čo robíme') }),
        S('content', { title: p('O nás'), body: p('Stručne opíšte firmu – čím sa zaoberáte, pre koho pracujete a čím ste výnimoční.') }),
        S('two', { title: p('Naše služby'), body: ul('Služba 1', 'Služba 2', 'Služba 3'), body2: ul('Služba 4', 'Služba 5', 'Služba 6') }),
        S('number', { title: p('V číslach'), number: p('250+'), body: p('spokojných zákazníkov') }),
        S('quote', { body: p('Spoľahliví, rýchli a férovo naceňujú. Odporúčam.'), subtitle: p('— spokojný zákazník') }),
        S('section', { title: p('Kontakt'), subtitle: p('web · telefón · e-mail') }),
      ];
      break;
    case 'referat':
      slides = [
        S('title', { title: p('Názov referátu'), subtitle: p('Meno · trieda') }),
        S('content', { title: p('Úvod'), body: p('O čom je táto prezentácia a prečo je téma zaujímavá.') }),
        S('picture', { title: p('Hlavné body'), body: ul('Prvý bod', 'Druhý bod', 'Tretí bod') }),
        S('number', { title: p('Zaujímavosť'), number: p('1969'), body: p('rok, kedy človek prvýkrát stál na Mesiaci') }),
        S('content', { title: p('Záver'), body: ul('Čo sme sa dozvedeli', 'Prečo je to dôležité') }),
        S('content', { title: p('Zdroje'), body: ul('Kniha / web 1', 'Kniha / web 2') }),
      ];
      break;
    case 'projekt':
      slides = [
        S('title', { title: p('Názov projektu'), subtitle: p('Návrh riešenia · 2027') }),
        S('content', { title: p('Cieľ projektu'), body: ul('Aký problém riešime', 'Pre koho', 'Ako zmeriame úspech') }),
        S('titleOnly', { title: p('Harmonogram') }, [table([['Fáza', 'Začiatok', 'Koniec'], ['Príprava', 'január', 'február'], ['Realizácia', 'marec', 'jún'], ['Odovzdanie', 'júl', 'júl']])]),
        S('titleOnly', { title: p('Rozpočet') }, [chart(['Materiál', 'Práca', 'Služby', 'Rezerva'], [{ name: 'Rozpočet', values: [45, 30, 15, 10] }], 'pie')]),
        S('two', { title: p('Riziká a opatrenia'), body: ul('Riziko 1', 'Riziko 2'), body2: ul('Opatrenie 1', 'Opatrenie 2') }),
        S('section', { title: p('Ďakujem za pozornosť'), subtitle: p('Otázky?') }),
      ];
      break;
    default:
      slides = [S('title')];
  }
  return { v: 1, w: W, h: H, theme: t, slides };
}
