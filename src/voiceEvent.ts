// Z vety typu „zajtra o ôsmej obhliadka Sobrance“ spraví udalosť (dátum, čas, názov).
export type Parsed = { title: string; start: number; end: number; allDay: boolean; hasDate: boolean; hasTime: boolean };

const norm = (s: string) =>
  s
    .toLocaleLowerCase('sk')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

const ORD: Record<string, number> = {
  jednej: 1, jednu: 1, druhej: 2, tretej: 3, stvrtej: 4, piatej: 5, siestej: 6, siedmej: 7, osmej: 8, deviatej: 9, desiatej: 10, jedenastej: 11, dvanastej: 12,
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12,
};
const MONTHS: Record<string, number> = {
  januara: 0, februara: 1, marca: 2, aprila: 3, maja: 4, juna: 5, jula: 6, augusta: 7, septembra: 8, oktobra: 9, novembra: 10, decembra: 11,
  january: 0, february: 1, march: 2, april: 3, may: 4, june: 5, july: 6, august: 7, september: 8, october: 9, november: 10, december: 11,
};
const WD: [RegExp, number][] = [
  [/\b(v |vo |on )?(pondelok|monday)\b/, 1],
  [/\b(v |vo |on )?(utorok|tuesday)\b/, 2],
  [/\b(v |vo |on )?(stredu|streda|wednesday)\b/, 3],
  [/\b(v |vo |on )?(stvrtok|thursday)\b/, 4],
  [/\b(v |vo |on )?(piatok|friday)\b/, 5],
  [/\b(v |vo |on )?(sobotu|sobota|saturday)\b/, 6],
  [/\b(v |vo |on )?(nedelu|nedela|sunday)\b/, 0],
];

export function parseEvent(text: string, now = new Date()): Parsed {
  const orig = text.trim();
  // pracujeme na verzii bez diakritiky, ale vystrihávame rovnaké pozície z originálu (dĺžky sa zhodujú pre NFD→bez znamienok? nie vždy) – preto značky
  let n = norm(orig);
  const cut: [number, number][] = [];
  const take = (re: RegExp) => {
    const m = re.exec(n);
    if (!m) return null;
    cut.push([m.index, m.index + m[0].length]);
    n = n.slice(0, m.index) + ' '.repeat(m[0].length) + n.slice(m.index + m[0].length);
    return m;
  };
  let day = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let hasDate = false;
  let m: RegExpExecArray | null;
  if (take(/\b(pozajtra|day after tomorrow)\b/)) {
    day.setDate(day.getDate() + 2);
    hasDate = true;
  } else if (take(/\b(zajtra|tomorrow)\b/)) {
    day.setDate(day.getDate() + 1);
    hasDate = true;
  } else if (take(/\b(dnes|today|tonight)\b/)) hasDate = true;
  if (!hasDate && (m = take(/\b(?:o|za|in) (?:(\d+) (?:dni|dnoch|days|tyzdne|tyzdnov|weeks)|tyzden|a week|week)\b/))) {
    const k = m[1] ? Number(m[1]) : 1;
    day.setDate(day.getDate() + (/tyzd|week/.test(m[0]) ? 7 * k : k));
    hasDate = true;
  }
  if (!hasDate && (m = take(/\b(\d{1,2})\.\s?(\d{1,2})\.(\s?(\d{4}))?/))) {
    day = new Date(m[4] ? Number(m[4]) : now.getFullYear(), Number(m[2]) - 1, Number(m[1]));
    if (!m[4] && day.getTime() < new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()) day.setFullYear(day.getFullYear() + 1);
    hasDate = true;
  }
  if (!hasDate) {
    const mm = new RegExp(`\\b(\\d{1,2})\\.?\\s?(${Object.keys(MONTHS).join('|')})\\b`).exec(n);
    if (mm) {
      take(new RegExp(mm[0].replace('.', '\\.')));
      day = new Date(now.getFullYear(), MONTHS[mm[2]], Number(mm[1]));
      if (day.getTime() < new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()) day.setFullYear(day.getFullYear() + 1);
      hasDate = true;
    }
  }
  if (!hasDate)
    for (const [re, wd] of WD) {
      if (take(re)) {
        let diff = (wd - day.getDay() + 7) % 7;
        if (diff === 0) diff = 7;
        day.setDate(day.getDate() + diff);
        hasDate = true;
        break;
      }
    }
  take(/\b(buduci|next) (tyzden|week)\b/);

  // čas
  let h: number | null = null;
  let min = 0;
  let h2: number | null = null;
  let min2 = 0;
  if ((m = take(/\b(?:od|from) (\d{1,2})(?:[:.](\d{2}))? (?:do|to|-) (\d{1,2})(?:[:.](\d{2}))?\b/))) {
    h = Number(m[1]);
    min = Number(m[2] ?? 0);
    h2 = Number(m[3]);
    min2 = Number(m[4] ?? 0);
  } else if ((m = take(/\b(?:o|at) pol (\w+)\b/)) && ORD[m[1]]) {
    h = ORD[m[1]] - 1;
    min = 30;
  } else if ((m = take(/\b(?:o|at) (\d{1,2})(?:[:.](\d{2}))?(?: ?(?:hod(?:ine|in)?|h|am|pm))?\b/))) {
    h = Number(m[1]);
    min = Number(m[2] ?? 0);
    if (/pm/.test(m[0]) && h < 12) h += 12;
  } else if ((m = take(/\b(?:o|at) (\w+)(?: hodine)?\b/)) && ORD[m[1]]) h = ORD[m[1]];
  const pm = take(/\b(poobede|popoludni|vecer|afternoon|evening|in the evening|pm)\b/);
  take(/\b(rano|doobeda|dopoludnia|morning|am)\b/);
  if (h !== null && pm && h < 12) h += 12;
  if (h2 !== null && pm && h2 < 12) h2 += 12;
  // „o 3“ bez upresnenia – pracovný čas skôr poobede
  if (h !== null && !pm && h >= 1 && h <= 5) h += 12;

  const hasTime = h !== null && h < 24;
  let start: number;
  let end: number;
  let allDay = false;
  if (hasTime) {
    start = new Date(day.getFullYear(), day.getMonth(), day.getDate(), h!, min).getTime();
    end = h2 !== null ? new Date(day.getFullYear(), day.getMonth(), day.getDate(), h2, min2).getTime() : start + 3600000;
    if (end <= start) end = start + 3600000;
  } else if (hasDate) {
    allDay = true;
    start = day.getTime();
    end = start;
  } else {
    const t = new Date(now);
    t.setMinutes(0, 0, 0);
    start = t.getTime() + 3600000;
    end = start + 3600000;
  }

  // názov = zvyšok pôvodného textu
  const keep = orig.split('').map((ch, i) => (cut.some(([a, b]) => i >= a && i < b) ? ' ' : ch));
  let title = keep
    .join('')
    .replace(/\s+/g, ' ')
    .replace(/^[\s,.\-–]+|[\s,.\-–]+$/g, '')
    .replace(/^(a|mam|mám|treba|pridaj|pripomeň|pripomen|add|remind me( to)?)\s+/i, '')
    .trim();
  title = title.charAt(0).toLocaleUpperCase('sk') + title.slice(1);
  return { title, start, end, allDay, hasDate, hasTime };
}
