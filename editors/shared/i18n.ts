// Preklad webových editorov SCANKO do angličtiny.
// Zdrojové texty sú po slovensky; keď appka pošle lang: 'en', prekladač prejde celé rozhranie
// (texty, title, placeholder, hlásenia) a sleduje ho aj pri každej zmene. Obsah dokumentu sa neprekladá.

import { CS } from './i18n_cs';
import { PL } from './i18n_pl';

const EN: Record<string, string> = {
  'Prejsť na bunku': 'Go to cell', 'Hárok s týmto názvom už existuje': 'A sheet with this name already exists', 'Odstrániť': 'Delete', 'OK': 'OK', 'Skryť riadky': 'Hide rows', 'Skryť stĺpce': 'Hide columns',
  'Zobraziť skryté riadky a stĺpce': 'Unhide rows and columns', 'Otvoriť odkaz': 'Open link', 'Odkaz sa nepodarilo otvoriť.': 'The link could not be opened.',
  'PDF – všetky hárky': 'PDF – all sheets', 'celá tabuľka na tlač': 'whole workbook for printing',
  'Komentáre k bunkám sa nepodarilo načítať, zvyšok tabuľky je v poriadku.': 'Cell comments could not be loaded – the rest of the spreadsheet is fine.',
  'Súbor nie je dokument Word (.docx).': 'The file is not a Word document (.docx).',
  'Pečiatka': 'Stamp',
  'Guma': 'Eraser',
  'Mozaika': 'Mosaic',
  'Upraviť text': 'Edit text',
  'Vodotlač': 'Watermark',
  'Bez vodotlače': 'No watermark',
  'Tabuľa': 'Whiteboard',
  'Bez pera': 'No pen',
  'Potiahni rohy okolo otázky, ktorú chceš uložiť': 'Drag the corners around the question you want to save',
  'Vyber fotku pečiatky – biele pozadie sa odstráni samo': 'Pick a photo of the stamp – the white background is removed automatically',
  'Potiahni prstom cez miesto, ktoré chceš vymazať': 'Drag your finger over the spot you want to erase',
  'Potiahni prstom cez údaje, ktoré chceš skryť': 'Drag your finger over the details you want to hide',
  'Potiahni prstom cez text, ktorý chceš prepísať': 'Drag your finger over the text you want to rewrite',
  'Na hárku som nenašiel štyri čierne štvorčeky v rohoch. Odfoť celý hárok.': 'I could not find the four black corner squares on the sheet. Photograph the whole sheet.',
  // ---- spoločné ----
  'Dokument': 'Document', 'Tabuľka': 'Spreadsheet', 'Domov': 'Home', 'Vložiť': 'Insert', 'Zobraziť': 'View', 'Zobrazenie': 'View',
  'Hotovo': 'Done', 'Uložené': 'Saved', 'Ukladám…': 'Saving…', 'Uložiť': 'Save', 'Zrušiť': 'Cancel', 'Zmazať': 'Delete', 'Vymazať': 'Clear',
  'Premenovať': 'Rename', 'Tlačiť': 'Print', 'Vytlačiť': 'Print', 'Uložiť a zdieľať': 'Save and share', 'Ďalšie': 'More', 'Žiadne': 'None',
  'Text': 'Text', 'Obrázok': 'Image', 'Podpis': 'Signature', 'Poznámka': 'Note', 'Komentár': 'Comment', 'Farba': 'Color', 'Písmo': 'Font',
  'Veľkosť písma': 'Font size', 'Farba písma': 'Font color', 'Bez farby': 'No color', 'Automatická': 'Automatic', 'Štandardné farby': 'Standard colors',
  'Vlastná farba': 'Custom color', 'Na stred': 'Center', 'Vľavo': 'Left', 'Vpravo': 'Right', 'Hore': 'Top', 'Dole': 'Bottom', 'Lupa': 'Zoom',
  'Zarovnanie': 'Alignment', 'Symbol': 'Symbol', 'Nahradiť': 'Replace', 'Nahradiť všetko': 'Replace all', 'Nahradiť za…': 'Replace with…',
  'Nájsť a nahradiť': 'Find and replace', 'Súbor sa nepodarilo otvoriť:': 'Could not open the file:', 'cez tlačiareň v telefóne': "using the phone's printer",
  'Príliš žluťoučký kôň': 'The quick brown fox', 'Upraviť': 'Edit', 'Stredné': 'Medium', 'Malé': 'Small', 'Veľké': 'Large', 'Strany': 'Pages',
  'Strana': 'Page', 'z': 'of', 'Zvýrazniť': 'Highlight', 'Rozpoznať text': 'Recognize text', 'Vložiť podpis': 'Insert signature', 'Komentár k bunke': 'Cell comment',
  'otvoríš vo Worde, Google Docs…': 'opens in Word, Google Docs…', 'otvoríš v Exceli, Google Sheets…': 'opens in Excel, Google Sheets…',
  'na tlač a posielanie': 'for printing and sending', 'Nástroje': 'Tools', 'Áno': 'Yes', 'Nie': 'No', 'Použiť': 'Apply', 'Ukážka': 'Preview',
  'Chyba:': 'Error:', 'Nahradené:': 'Replaced:', 'slov': 'words', 'znakov': 'characters', 'odsekov': 'paragraphs', 'strana': 'page', 'strany': 'pages', 'strán': 'pages',
  'Najprv sa podpíš prstom': 'Sign with your finger first',
  'Cenová tabuľka': 'Price table', 'Cena': 'Price', 'Materiál': 'Material', 'Práca': 'Labour', 'Fotoaparát': 'Camera', 'Galéria': 'Gallery',

  // ---- SCANKO Text ----
  '(prázdny nadpis)': '(empty heading)', '+ riadok nad': '+ row above', '+ riadok pod': '+ row below', '+ stĺpec vpravo': '+ column right', '+ stĺpec vľavo': '+ column left',
  '− riadok': '− row', '− stĺpec': '− column', 'Adresa (web, e-mail)': 'Address (web, e-mail)', 'Ako vo vete.': 'Sentence case.', 'Bez medzier': 'No spacing',
  'Bez podčiarknutia': 'No underline', 'Bez rámčeka a tieňa': 'No border or shading', 'Bez vodoznaku': 'No watermark', 'Bez zvýraznenia': 'No highlight',
  'Bezpätkové': 'Sans serif', 'Biela': 'White', 'Bodkované': 'Dotted', 'Citát': 'Quote', 'Chyba pri vytváraní .docx:': 'Error creating .docx:', 'Do bloku': 'Justify',
  'Dokument nemá nadpisy. Použi štýly Nadpis 1, 2 alebo 3 v karte Domov.': 'The document has no headings. Use the Heading 1, 2 or 3 styles on the Home tab.',
  'Dokument nemá žiadne komentáre. Označ text a v karte Revízia ťukni na „Nový komentár“.': 'The document has no comments. Select text and tap “New comment” on the Review tab.',
  'Dolný index': 'Subscript', 'Horný index': 'Superscript', 'Dvojito prečiarknuté': 'Double strikethrough', 'Dvojité': 'Double', 'DÔVERNÉ': 'CONFIDENTIAL', 'KÓPIA': 'COPY',
  'NEPLATNÉ': 'VOID', 'Dátum a čas': 'Date and time', 'Efekty': 'Effects', 'Elipsa': 'Ellipse', 'Farba bunky': 'Cell color', 'Farba strany': 'Page color',
  'Hlavička': 'Header', 'Päta': 'Footer', 'Hlavička (hore na každej strane)': 'Header (top of every page)', 'Päta (dole na každej strane)': 'Footer (bottom of every page)',
  'Hlavička a päta': 'Header and footer', 'Hrubé': 'Thick', 'Hviezda': 'Star', 'Hľadať písmo…': 'Search fonts…', 'Hľadať v dokumente…': 'Search in document…',
  'Ilustrácie': 'Illustrations', 'Jednoduché': 'Single', 'Kapitálky': 'Small caps', 'Komentáre': 'Comments', 'Kontrola pravopisu vypnutá': 'Spell check off',
  'Kontrola pravopisu zapnutá (podľa klávesnice telefónu)': "Spell check on (uses the phone's keyboard)", 'Kruh': 'Circle', 'Kurzíva': 'Italic', 'Tučné': 'Bold',
  'Tučná kurzíva': 'Bold italic', 'Podčiarknutie': 'Underline', 'Prečiarknuté': 'Strikethrough', 'Malý': 'Small', 'Stredný': 'Medium', 'Veľký': 'Large',
  'Medzera pred': 'Spacing before', 'Medzera za': 'Spacing after', 'Mobilné': 'Mobile', 'Na výšku': 'Portrait', 'Na šírku': 'Landscape',
  'Nadpis 1': 'Heading 1', 'Nadpis 2': 'Heading 2', 'Nadpis 3': 'Heading 3', 'Najprv označ text': 'Select some text first', 'Napíš komentár…': 'Write a comment…',
  'Navigácia': 'Navigation', 'Navigácia podľa nadpisov': 'Navigate by headings', 'Nedávno použité': 'Recently used', 'Normálne': 'Normal', 'Normálny': 'Normal',
  'Nový komentár': 'New comment', 'Náhľad': 'Preview', 'Názov': 'Title', 'Názov dokumentu': 'Document name', 'Obdĺžnik': 'Rectangle', 'Obálka': 'Envelope',
  'Odkaz': 'Link', 'Odrážky': 'Bullets', 'Odsadenie': 'Indent', 'Odsek': 'Paragraph', 'Odstrániť odkaz': 'Remove link', 'Ohraničenie a tieňovanie odseku': 'Paragraph borders and shading',
  'Ohraničenie strany': 'Page border', 'Okraje': 'Margins', 'Orientácia': 'Orientation', 'Otváram Word dokument…': 'Opening Word document…', 'Ozdobné': 'Decorative',
  'Označ aspoň dva odseky alebo položky': 'Select at least two paragraphs or items', 'Označ text, ku ktorému chceš pridať komentár': 'Select the text you want to comment on',
  'Označ viac buniek (potiahni prstom cez bunky)': 'Select several cells (drag your finger across them)', 'Podnadpis': 'Subtitle', 'Položka': 'Item',
  'Pravopis': 'Spelling', 'Pravítko': 'Ruler', 'Predsadenie': 'Hanging', 'Predvolené písmo dokumentu': 'Default document font', 'Pridať komentár': 'Add comment',
  'Pripravujem Word dokument…': 'Preparing Word document…', 'Prvý riadok': 'First line', 'Pätkové': 'Serif', 'Písmo – všetky nastavenia': 'Font – all settings',
  'Revízia': 'Review', 'Riadkovanie': 'Line spacing', 'Rozdeliť': 'Split', 'Rozloženie': 'Layout', 'Rozloženie strany': 'Page layout', 'Rozostup znakov': 'Character spacing',
  'Rozšírené': 'Expanded', 'Zúžené': 'Condensed', 'Rámček okolo odseku': 'Border around paragraph', 'Skryté': 'Hidden', 'Sprava': 'From right', 'Zľava': 'From left',
  'Strany sa budú číslovať v päte': 'Pages will be numbered in the footer', 'Strojové': 'Typewriter', 'Stĺpce': 'Columns', 'stĺpce': 'columns', 'stĺpec': 'column',
  'Tabuľky': 'Tables', 'Tabuľka 3 × 3': 'Table 3 × 3', 'Text vodoznaku': 'Watermark text', 'Text zo skenu': 'Text from scan', 'Text zo skenu vložený': 'Text from scan inserted',
  'Textové pole': 'Text box', 'Tieň': 'Shadow', 'Tieňovanie': 'Shading', 'Trojuholník': 'Triangle', 'Tvary': 'Shapes', 'VEĽKÉ PÍSMENÁ': 'UPPERCASE',
  'Veľkosť': 'Size', 'Veľkosť papiera': 'Paper size', 'Veľké Začiatočné Písmená': 'Capitalize Each Word', 'Vlastnosti': 'Properties', 'Vlastná veľkosť': 'Custom size',
  'Vlastné okraje': 'Custom margins', 'Vlastné…': 'Custom…', 'Vlastný text…': 'Custom text…', 'Vlnovka': 'Wavy', 'Vložené': 'Inserted', 'Vložiť odkaz': 'Insert link',
  'Vodorovná čiara': 'Horizontal line', 'Vodoznak': 'Watermark', 'Všetko veľkými': 'All caps', 'Všetky': 'All', 'Všetky písma': 'All fonts',
  'Word dokument (.docx)': 'Word document (.docx)', 'Zaoblený': 'Rounded', 'Začni písať…': 'Start typing…', 'Zlom strany': 'Page break', 'Zlúčiť': 'Merge',
  'Zmeniť veľkosť písmen': 'Change case', 'Značky odsekov ¶': 'Paragraph marks ¶', 'Zobrazenie strany – priblíž si text lupou alebo prstami': 'Page view – zoom in with the magnifier or your fingers',
  'Zobrazený text': 'Text to display', 'Zobraziť stranu': 'Show page', 'Zoradia sa označené odseky alebo položky zoznamu.': 'The selected paragraphs or list items will be sorted.',
  'Zoradiť A → Z': 'Sort A → Z', 'Zoradiť Z → A': 'Sort Z → A', 'Zoradiť odseky': 'Sort paragraphs', 'Zoznam úloh': 'Checklist', 'Zvýraznenie textu': 'Text highlight',
  'bez formátovania': 'without formatting', 'malé písmená': 'lowercase', 'nastav sám': 'set your own', 'potiahni prstom pre veľkosť': 'drag to resize', 'tabuľku': 'table',
  'text odkazu': 'link text', 'Úzke': 'Narrow', 'Široké': 'Wide', 'Čiara': 'Line', 'Čiarkované': 'Dashed', 'Čistý text (.txt)': 'Plain text (.txt)', 'Číslo strany': 'Page number',
  'Číslovanie': 'Numbering', 'Číslovanie strán vypnuté': 'Page numbering off', 'Číslovať strany v päte': 'Number pages in the footer', 'Ďalšie nastavenia písma…': 'More font settings…',
  'Štýl písma': 'Font style', 'Štýly': 'Styles', 'Šípka': 'Arrow', 'Žiadne písmo nenájdené': 'No font found', 'SCANKO Text': 'SCANKO Text', 'Mobilné zobrazenie': 'Mobile view',
  'Súbor': 'File', 'Späť': 'Undo', 'Znova': 'Redo', 'Kopírovať': 'Copy', 'Vystrihnúť': 'Cut', 'Prilepiť': 'Paste', 'Vybrať všetko': 'Select all',

  // ---- SCANKO Sheets ----
  '(Vybrať všetko)': '(Select all)', '(prázdne)': '(blanks)', '(vymazať)': '(clear)', 'Automatický súčet': 'AutoSum', 'Bez okrajov': 'No borders', 'Bodový': 'Scatter',
  'Bunka neobsahuje vzorec': 'The cell has no formula', 'Bunky': 'Cells', 'Bunky, riadky a stĺpce': 'Cells, rows and columns', 'Desatinné miesta': 'Decimal places',
  'Dnešný dátum': "Today's date", 'Dolný okraj': 'Bottom border', 'Horný okraj': 'Top border', 'Duplicitné hodnoty': 'Duplicate values', 'Duplikovať hárok': 'Duplicate sheet',
  'Filter': 'Filter', 'Filter vypnutý': 'Filter off', 'Filter zapnutý – ťukni na ▾ v hlavičke stĺpca': 'Filter on – tap ▾ in a column header',
  'Farebná škála (červená → zelená)': 'Color scale (red → green)', 'Formát buniek': 'Format cells', 'Formát buniek…': 'Format cells…', 'Formát čísla': 'Number format',
  'Funkcia': 'Function', 'Graf': 'Chart', 'Graf vložený – ťukni naň a potiahni ho alebo zmeň veľkosť': 'Chart inserted – tap it to move or resize',
  'Grafy – z označenej oblasti': 'Charts – from the selected range', 'Hodnota': 'Value', 'Hrubý vonkajší': 'Thick outside', 'Hárok': 'Sheet',
  'Hľadať funkciu, napr. „zaokrúhliť“…': 'Search functions, e.g. “round”…', 'Hľadať funkciu…': 'Search functions…', 'Hľadať v hárku…': 'Search in sheet…',
  'Knižnica funkcií': 'Function library', 'Koláčový': 'Pie', 'Kombinovaný': 'Combo', 'Maximum': 'Maximum', 'Minimum': 'Minimum', 'Medzi…': 'Between…',
  'Menšie ako…': 'Less than…', 'Väčšie ako…': 'Greater than…', 'Rovná sa…': 'Equal to…', 'Text obsahuje…': 'Text contains…', 'Možnosti oddelené bodkočiarkou': 'Options separated by semicolons',
  'Mriežka': 'Gridlines', 'Nadpis grafu': 'Chart title', 'Najprv označ údaje pre graf (potiahni krúžok výberu)': 'First select the data for the chart (drag the selection handle)',
  'Najväčších N hodnôt': 'Top N values', 'Nenašli sa žiadne duplicity': 'No duplicates found', 'Nový hárok': 'New sheet', 'Názov hárku': 'Sheet name', 'Názov tabuľky': 'Spreadsheet name',
  'Oblasť:': 'Range:', 'Oddeľovač tisícov': 'Thousands separator', 'Odstránené duplicity:': 'Duplicates removed:', 'Odstrániť duplicity': 'Remove duplicates',
  'Odstrániť graf': 'Delete chart', 'Odstrániť hárok': 'Delete sheet', 'Odstrániť riadok': 'Delete row', 'Odstrániť stĺpec': 'Delete column', 'Ohraničenie': 'Borders',
  'Overenie údajov': 'Data validation', 'Označ oblasť, ktorú chceš vyplniť (potiahni krúžok výberu)': 'Select the range to fill (drag the selection handle)',
  'Označ oblasť, v ktorej chceš odstrániť duplicity': 'Select the range to remove duplicates from', 'Plošný': 'Area', 'Podmienené formátovanie': 'Conditional formatting',
  'Posunúť doprava →': 'Move right →', '← Posunúť doľava': '← Move left', 'Počet čísel': 'Count numbers', 'Prejsť na bunku (napr. B12)': 'Go to cell (e.g. B12)',
  'Premenovať hárok': 'Rename sheet', 'Prepočítané': 'Recalculated', 'Prepočítať': 'Recalculate', 'Priemer': 'Average', 'Prilepiť iba hodnoty': 'Paste values only',
  'Pripravujem .xlsx…': 'Preparing .xlsx…', 'Prispôsobiť obsahu': 'Fit to content', 'Prstencový': 'Doughnut', 'Prázdna': 'Blank', 'Písmo a zarovnanie': 'Font and alignment',
  'Rad': 'Series', 'Rozbaľovací zoznam': 'Dropdown list', 'SCANKO Sheets': 'SCANKO Sheets', 'Schránka je prázdna': 'The clipboard is empty', 'Stĺpcový': 'Column',
  'Súčet': 'Sum', 'Tabuľka Excel (.xlsx)': 'Excel spreadsheet (.xlsx)', 'Tip: tabuľku si priblížiš aj dvoma prstami.': 'Tip: you can also zoom the sheet with two fingers.',
  'Tlačiť hárok': 'Print sheet', 'Typ grafu': 'Chart type', 'Ukotviť horný riadok': 'Freeze top row', 'Ukotviť nad a vľavo od': 'Freeze above and left of',
  'Ukotviť priečky': 'Freeze panes', 'Ukotviť prvý stĺpec': 'Freeze first column', 'Vlastná': 'Custom', 'Vložiť funkciu': 'Insert function', 'Vložiť riadok nad': 'Insert row above',
  'Vložiť stĺpec vľavo': 'Insert column left', 'Vodorovne': 'Horizontal', 'Zvisle': 'Vertical', 'Vonkajšie okraje': 'Outside borders', 'Všetky okraje': 'All borders',
  'Vyber hodnotu': 'Pick a value', 'Vymazať formát': 'Clear formatting', 'Vymazať obsah': 'Clear contents', 'Vymazať všetko': 'Clear all', 'Vyplniť doprava': 'Fill right',
  'Vyplniť nadol': 'Fill down', 'Vystrihnuté': 'Cut', 'Vzorce': 'Formulas', 'Výplň bunky': 'Cell fill', 'Výška riadka': 'Row height', 'Všeobecné': 'General',
  'Zalomiť text': 'Wrap text', 'Zobraziť hodnoty': 'Show values', 'Zobraziť vzorec': 'Show formula', 'Zoradené A → Z': 'Sorted A → Z', 'Zoradené Z → A': 'Sorted Z → A',
  'Zrušiť ukotvenie': 'Unfreeze', 'Zrušiť zoznam': 'Remove list', 'a (pri „medzi“)': 'and (for “between”)', 'aktuálny hárok ako text': 'current sheet as text',
  'aktuálny hárok na tlač': 'current sheet for printing', 'Údaje': 'Data', 'Údajové pruhy': 'Data bars', 'Čiarový': 'Line', 'Číslo (mena, percentá, dátum…)': 'Number (currency, percent, date…)',
  'Číslo a úpravy': 'Number and editing', 'Šírka stĺpca': 'Column width', 'vľavo': 'left', 'Údaje:': 'Data:',
  // formáty čísel
  'Číslo': 'Number', 'Mena': 'Currency', 'Účtovnícky': 'Accounting', 'Dátum': 'Date', 'Dlhý dátum': 'Long date', 'Čas': 'Time', 'Percentá': 'Percent', 'Zlomok': 'Fraction', 'Vedecký': 'Scientific',
  // kategórie a funkcie
  'Najpoužívanejšie': 'Most used', 'Matematické': 'Math', 'Logické': 'Logical', 'Vyhľadávanie': 'Lookup', 'Štatistické': 'Statistical', 'Finančné': 'Financial',
  'Súčet čísel': 'Sum of numbers', 'Najväčšia hodnota': 'Largest value', 'Najmenšia hodnota': 'Smallest value', 'Podmienka': 'Condition', 'Zaokrúhlenie': 'Round',
  'Vyhľadanie v stĺpci': 'Look up in a column', 'Súčet podľa podmienky': 'Sum by condition', 'Súčet podľa viacerých podmienok': 'Sum by several conditions', 'Súčet súčinov': 'Sum of products',
  'Zaokrúhliť nahor': 'Round up', 'Zaokrúhliť nadol': 'Round down', 'Zaokrúhliť na násobok': 'Round to a multiple', 'Absolútna hodnota': 'Absolute value', 'Mocnina': 'Power',
  'Odmocnina': 'Square root', 'Zvyšok po delení': 'Remainder', 'Celá časť': 'Integer part', 'Súčin': 'Product', 'Ak': 'If', 'Viac podmienok': 'Several conditions',
  'A zároveň': 'And', 'Alebo': 'Or', 'Negácia': 'Not', 'Ak chyba': 'If error', 'Prepínač hodnôt': 'Switch', 'Výlučné alebo': 'Exclusive or', 'Spojiť text': 'Join text',
  'Spojiť s oddeľovačom': 'Join with a delimiter', 'Znaky zľava': 'Characters from the left', 'Znaky sprava': 'Characters from the right', 'Znaky zo stredu': 'Characters from the middle',
  'Dĺžka textu': 'Text length', 'VEĽKÉ písmená': 'UPPERCASE', 'Veľké začiatočné': 'Capitalize', 'Odstrániť medzery': 'Trim spaces', 'Nahradiť text': 'Substitute text',
  'Číslo na text': 'Number to text', 'Teraz': 'Now', 'Dátum z čísel': 'Date from numbers', 'Deň': 'Day', 'Mesiac': 'Month', 'Rok': 'Year', 'Deň v týždni': 'Weekday',
  'Rozdiel dátumov': 'Date difference', 'Koniec mesiaca': 'End of month', 'Posun o mesiace': 'Shift by months', 'Pracovné dni': 'Working days', 'Pracovný deň po N dňoch': 'Workday after N days',
  'Moderné vyhľadanie': 'Modern lookup', 'Zvislé vyhľadanie': 'Vertical lookup', 'Vodorovné vyhľadanie': 'Horizontal lookup', 'Hodnota na pozícii': 'Value at position',
  'Pozícia hodnoty': 'Position of value', 'Výber z možností': 'Choose from options', 'Počet podľa podmienky': 'Count by condition', 'Počet podľa viacerých podmienok': 'Count by several conditions',
  'Počet neprázdnych': 'Count non-empty', 'Počet prázdnych': 'Count blanks', 'Priemer podľa podmienky': 'Average by condition', 'Medián': 'Median', 'K-tá najväčšia': 'K-th largest',
  'K-tá najmenšia': 'K-th smallest', 'Poradie': 'Rank', 'Smerodajná odchýlka': 'Standard deviation', 'Splátka úveru': 'Loan payment', 'Úrok v splátke': 'Interest in payment',
  'Istina v splátke': 'Principal in payment', 'Budúca hodnota': 'Future value', 'Súčasná hodnota': 'Present value', 'Čistá súčasná hodnota': 'Net present value',
  'Vnútorné výnosové percento': 'Internal rate of return', 'Úroková sadzba': 'Interest rate', 'Počet období': 'Number of periods', 'Lineárny odpis': 'Straight-line depreciation',
  // šablóny (obsah novej tabuľky)
  'Rozpočet stavby': 'Construction budget', 'Výkaz výmer': 'Bill of quantities', 'Dochádzka': 'Attendance', 'Faktúra': 'Invoice', 'Výkaz': 'Quantities', 'Rozpočet': 'Budget',
  'MJ': 'Unit', 'Množstvo': 'Quantity', 'Cena/MJ': 'Unit price', 'Spolu': 'Total', 'DPH 23 %': 'VAT 23 %', 'Na úhradu': 'Amount due', 'Príchod': 'Arrival', 'Odchod': 'Departure',
  'Prestávka (min)': 'Break (min)', 'Odpracované (h)': 'Hours worked', 'FAKTÚRA č. 2026___': 'INVOICE No. 2026___', 'Odberateľ:': 'Customer:', 'Dátum vystavenia:': 'Issue date:',
  'Splatnosť:': 'Due date:', 'Búracie práce': 'Demolition', 'Materiál – obklad': 'Material – wall tiles', 'Materiál – dlažba': 'Material – floor tiles', 'Lepidlo a škárovačka': 'Adhesive and grout',
  'Inštalácie voda/elektro': 'Plumbing / electrical', 'Práca – obklad a dlažba': 'Labour – tiling', 'Práca – zateplenie': 'Labour – insulation', 'Sklotextilná mriežka': 'Fibreglass mesh',
  'Hmoždinky Ejot 160 mm': 'Ejot anchors 160 mm', 'Lepidlo Baumit StarContact': 'Baumit StarContact adhesive', 'Omietka Baumit Silikon': 'Baumit Silikon render', 'Hárok1': 'Sheet1',
  'hod': 'hr', 'ks': 'pcs', 'bal': 'pack', 'kpl': 'set',

  // ---- SCANKO PDF ----
  'Kresli prstom · dvoma prstami posúvaš stránku': 'Draw with your finger · move the page with two fingers', 'Najprv sa podpíš prstom do rámčeka': 'Sign with your finger in the box first',
  'Napíš poznámku k tomuto miestu…': 'Write a note for this spot…', 'Načítavam…': 'Loading…', 'Neuložené zmeny': 'Unsaved changes', 'Obrázok presuň prstom, rohom zmeníš veľkosť': 'Move the image with your finger, resize it by the corner',
  'Otváram PDF…': 'Opening PDF…', 'PDF sa nepodarilo otvoriť:': 'Could not open the PDF:', 'Pero': 'Pen', 'Podpis presuň prstom na správne miesto, rohom zmeníš veľkosť': 'Drag the signature to the right place, resize it by the corner',
  'Potiahni prstom cez text, ktorý chceš zvýrazniť': 'Drag your finger over the text you want to highlight', 'SCANKO PDF': 'SCANKO PDF', 'Ukladám úpravy do PDF…': 'Saving changes to the PDF…',
  'Zahodiť neuložené úpravy': 'Discard unsaved changes', 'aby sa dalo v PDF hľadať a kopírovať': 'so you can search and copy text in the PDF', 'otočiť, zmazať, presunúť, vybrať strany': 'rotate, delete, move, extract pages',
  'vráti PDF do posledného uloženia': 'returns the PDF to the last save', 'Ťukni na miesto, ku ktorému chceš pridať poznámku': 'Tap the spot where you want to add a note',
  'Ťukni tam, kam chceš písať': 'Tap where you want to type', 'Formulár': 'Form', 'Kresliť': 'Draw', 'Podpísať': 'Sign', 'Pridať text': 'Add text', 'Hrúbka': 'Thickness',
  'Nový podpis': 'New signature', 'Uložené podpisy': 'Saved signatures', 'Podpíš sa prstom': 'Sign with your finger', 'Zahodiť': 'Discard',

  // ---- SCANKO Scan ----
  'Okraje papiera som nenašiel isto – skontroluj ich cez „Okraje“': 'I could not find the paper edges for sure – check them with “Margins”',
  'Originál': 'Original', 'Otočiť': 'Rotate', 'Potiahni rohy presne na okraje papiera': 'Drag the corners exactly onto the edges of the paper', 'Pridať stranu': 'Add page',
  'SCANKO Scan': 'SCANKO Scan', 'Sivá': 'Grey', 'Uložiť PDF': 'Save PDF', 'Uložiť PDF (1 strana)': 'Save PDF (1 page)', 'Upraviť skeny': 'Edit scans', 'Vylepšené': 'Enhanced',
  'Čiernobiela': 'Black & white', 'Auto': 'Auto', 'Filter dokumentu': 'Document filter',
};

const unit = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const PAGES = '(strana|strany|strán)';
const PATTERNS: [RegExp, (...m: string[]) => string][] = [
  [new RegExp(`^(\\d+) ${PAGES}$`), (n) => unit(+n, 'page', 'pages')],
  [/^(\d+) (hárok|hárky|hárkov)$/, (n) => unit(+n, 'sheet', 'sheets')],
  [/^(\d+) slov$/, (n) => unit(+n, 'word', 'words')],
  [/^(\d+) znakov$/, (n) => unit(+n, 'character', 'characters')],
  [/^strana (\d+) z (\d+)$/, (a, b) => `page ${a} of ${b}`],
  [/^Strana (\d+) z (\d+)$/, (a, b) => `Page ${a} of ${b}`],
  [/^Strana (\d+)$/, (a) => `Page ${a}`],
  [/^Toto PDF je formulár \((\d+) (?:polia|polí)\)\. Ťukni do modrých polí a vyplň ich\.$/, (n) => `This PDF is a form (${n} ${+n === 1 ? 'field' : 'fields'}). Tap the blue fields to fill them in.`],
  [new RegExp(`^Uložiť PDF \\((\\d+) ${PAGES}\\)$`), (n) => `Save PDF (${unit(+n, 'page', 'pages')})`],
  [/^Spracúvam (\d+) \/ (\d+)…$/, (a, b) => `Processing ${a} / ${b}…`],
  [/^Skopírované \((\d+) × (\d+)\)$/, (a, b) => `Copied (${a} × ${b})`],
  [/^počet (\d+)$/, (n) => `count ${n}`],
  [/^Odstrániť hárok „(.*)“\?$/, (n) => `Delete sheet “${n}”?`],
  [/^(\d+)\+ najpoužívanejších, spolu viac ako 170$/, (n) => `${n}+ most used, over 170 in total`],
  [/^Filter: (.*)$/, (x) => `Filter: ${x}`],
  [/^Existujúce pravidlá \((\d+)\)$/, (n) => `Existing rules (${n})`],
  [/^Bunky (.*) budú mať zoznam na výber\.$/, (x) => `Cells ${x} will get a dropdown list.`],
  [/^Odstránené duplicity: (\d+)$/, (n) => `Duplicates removed: ${n}`],
  [/^Nahradené: (\d+)×$/, (n) => `Replaced: ${n}×`],
  [/^Komentáre \((\d+)\)$/, (n) => `Comments (${n})`],
  [/^Údaje: (.*)$/, (x) => `Data: ${x}`],
  [/^Oblasť: (.*)$/, (x) => `Range: ${x}`],
  [/^Chyba: (.*)$/s, (x) => `Error: ${x}`],
  [/^Súbor sa nepodarilo otvoriť: (.*)$/s, (x) => `Could not open the file: ${x}`],
  [/^PDF sa nepodarilo otvoriť: (.*)$/s, (x) => `Could not open the PDF: ${x}`],
  [/^Chyba pri vytváraní \.docx: (.*)$/s, (x) => `Error creating .docx: ${x}`],
  [/^(.*) cm všade$/, (x) => `${x} cm all round`],
  [/^(.*) cm zľava\/sprava$/, (x) => `${x} cm left/right`],
  [/^Hárok (\d+): ([\s\S]*)$/, (n, x) => `Sheet ${n}: ${tr(x)}`],
  [/^Dokument (\d+)$/, (n) => `Document ${n}`],
  [/^Tabuľka (\d+)$/, (n) => `Spreadsheet ${n}`],
  [/^Hárok(\d+)$/, (n) => `Sheet${n}`],
];

const nCS = (n: string, a: string, b: string, c: string) => `${n} ${+n === 1 ? a : +n >= 2 && +n <= 4 ? b : c}`;
const nPL = (n: string, a: string, b: string, c: string) => {
  const k = +n;
  return `${n} ${k === 1 ? a : k % 10 >= 2 && k % 10 <= 4 && (k % 100 < 12 || k % 100 > 14) ? b : c}`;
};
type Pat = [RegExp, (...m: string[]) => string][];
const PATTERNS_CS: Pat = [
  [new RegExp(`^(\\d+) ${PAGES}$`), (n) => nCS(n, 'strana', 'strany', 'stran')],
  [/^(\d+) (hárok|hárky|hárkov)$/, (n) => nCS(n, 'list', 'listy', 'listů')],
  [/^(\d+) slov$/, (n) => `${n} slov`],
  [/^(\d+) znakov$/, (n) => `${n} znaků`],
  [/^strana (\d+) z (\d+)$/, (a, b) => `strana ${a} z ${b}`],
  [/^Strana (\d+) z (\d+)$/, (a, b) => `Strana ${a} z ${b}`],
  [/^Strana (\d+)$/, (a) => `Strana ${a}`],
  [/^Toto PDF je formulár \((\d+) (?:polia|polí)\)\. Ťukni do modrých polí a vyplň ich\.$/, (n) => `Toto PDF je formulář (${nCS(n, 'pole', 'pole', 'polí')}). Ťukni do modrých polí a vyplň je.`],
  [new RegExp(`^Uložiť PDF \\((\\d+) ${PAGES}\\)$`), (n) => `Uložit PDF (${nCS(n, 'strana', 'strany', 'stran')})`],
  [/^Spracúvam (\d+) \/ (\d+)…$/, (a, b) => `Zpracovávám ${a} / ${b}…`],
  [/^Skopírované \((\d+) × (\d+)\)$/, (a, b) => `Zkopírováno (${a} × ${b})`],
  [/^počet (\d+)$/, (n) => `počet ${n}`],
  [/^Odstrániť hárok „(.*)“\?$/, (n) => `Odstranit list „${n}“?`],
  [/^(\d+)\+ najpoužívanejších, spolu viac ako 170$/, (n) => `${n}+ nejpoužívanějších, celkem přes 170`],
  [/^Filter: (.*)$/, (x) => `Filtr: ${x}`],
  [/^Existujúce pravidlá \((\d+)\)$/, (n) => `Existující pravidla (${n})`],
  [/^Bunky (.*) budú mať zoznam na výber\.$/, (x) => `Buňky ${x} budou mít seznam na výběr.`],
  [/^Odstránené duplicity: (\d+)$/, (n) => `Odstraněné duplicity: ${n}`],
  [/^Nahradené: (\d+)×$/, (n) => `Nahrazeno: ${n}×`],
  [/^Komentáre \((\d+)\)$/, (n) => `Komentáře (${n})`],
  [/^Údaje: (.*)$/, (x) => `Data: ${x}`],
  [/^Oblasť: (.*)$/, (x) => `Oblast: ${x}`],
  [/^Chyba: (.*)$/s, (x) => `Chyba: ${x}`],
  [/^Súbor sa nepodarilo otvoriť: (.*)$/s, (x) => `Soubor se nepodařilo otevřít: ${x}`],
  [/^PDF sa nepodarilo otvoriť: (.*)$/s, (x) => `PDF se nepodařilo otevřít: ${x}`],
  [/^Chyba pri vytváraní \.docx: (.*)$/s, (x) => `Chyba při vytváření .docx: ${x}`],
  [/^(.*) cm všade$/, (x) => `${x} cm všude`],
  [/^(.*) cm zľava\/sprava$/, (x) => `${x} cm zleva/zprava`],
  [/^Hárok (\d+): ([\s\S]*)$/, (n, x) => `List ${n}: ${tr(x)}`],
  [/^Dokument (\d+)$/, (n) => `Dokument ${n}`],
  [/^Tabuľka (\d+)$/, (n) => `Tabulka ${n}`],
  [/^Hárok(\d+)$/, (n) => `List${n}`],
  [/^snímka (\d+) z (\d+)$/, (a, b) => `snímek ${a} z ${b}`],
  [/^Snímka (\d+)$/, (a) => `Snímek ${a}`],
];
const PATTERNS_PL: Pat = [
  [new RegExp(`^(\\d+) ${PAGES}$`), (n) => nPL(n, 'strona', 'strony', 'stron')],
  [/^(\d+) (hárok|hárky|hárkov)$/, (n) => nPL(n, 'arkusz', 'arkusze', 'arkuszy')],
  [/^(\d+) slov$/, (n) => nPL(n, 'słowo', 'słowa', 'słów')],
  [/^(\d+) znakov$/, (n) => nPL(n, 'znak', 'znaki', 'znaków')],
  [/^strana (\d+) z (\d+)$/, (a, b) => `strona ${a} z ${b}`],
  [/^Strana (\d+) z (\d+)$/, (a, b) => `Strona ${a} z ${b}`],
  [/^Strana (\d+)$/, (a) => `Strona ${a}`],
  [/^Toto PDF je formulár \((\d+) (?:polia|polí)\)\. Ťukni do modrých polí a vyplň ich\.$/, (n) => `Ten PDF jest formularzem (${nPL(n, 'pole', 'pola', 'pól')}). Stuknij niebieskie pola i wypełnij je.`],
  [new RegExp(`^Uložiť PDF \\((\\d+) ${PAGES}\\)$`), (n) => `Zapisz PDF (${nPL(n, 'strona', 'strony', 'stron')})`],
  [/^Spracúvam (\d+) \/ (\d+)…$/, (a, b) => `Przetwarzam ${a} / ${b}…`],
  [/^Skopírované \((\d+) × (\d+)\)$/, (a, b) => `Skopiowano (${a} × ${b})`],
  [/^počet (\d+)$/, (n) => `liczba ${n}`],
  [/^Odstrániť hárok „(.*)“\?$/, (n) => `Usunąć arkusz „${n}”?`],
  [/^(\d+)\+ najpoužívanejších, spolu viac ako 170$/, (n) => `${n}+ najczęściej używanych, łącznie ponad 170`],
  [/^Filter: (.*)$/, (x) => `Filtr: ${x}`],
  [/^Existujúce pravidlá \((\d+)\)$/, (n) => `Istniejące reguły (${n})`],
  [/^Bunky (.*) budú mať zoznam na výber\.$/, (x) => `Komórki ${x} otrzymają listę wyboru.`],
  [/^Odstránené duplicity: (\d+)$/, (n) => `Usunięte duplikaty: ${n}`],
  [/^Nahradené: (\d+)×$/, (n) => `Zamieniono: ${n}×`],
  [/^Komentáre \((\d+)\)$/, (n) => `Komentarze (${n})`],
  [/^Údaje: (.*)$/, (x) => `Dane: ${x}`],
  [/^Oblasť: (.*)$/, (x) => `Zakres: ${x}`],
  [/^Chyba: (.*)$/s, (x) => `Błąd: ${x}`],
  [/^Súbor sa nepodarilo otvoriť: (.*)$/s, (x) => `Nie udało się otworzyć pliku: ${x}`],
  [/^PDF sa nepodarilo otvoriť: (.*)$/s, (x) => `Nie udało się otworzyć PDF: ${x}`],
  [/^Chyba pri vytváraní \.docx: (.*)$/s, (x) => `Błąd tworzenia .docx: ${x}`],
  [/^(.*) cm všade$/, (x) => `${x} cm wszędzie`],
  [/^(.*) cm zľava\/sprava$/, (x) => `${x} cm z lewej/prawej`],
  [/^Hárok (\d+): ([\s\S]*)$/, (n, x) => `Arkusz ${n}: ${tr(x)}`],
  [/^Dokument (\d+)$/, (n) => `Dokument ${n}`],
  [/^Tabuľka (\d+)$/, (n) => `Arkusz ${n}`],
  [/^Hárok(\d+)$/, (n) => `Arkusz${n}`],
  [/^snímka (\d+) z (\d+)$/, (a, b) => `slajd ${a} z ${b}`],
  [/^Snímka (\d+)$/, (a) => `Slajd ${a}`],
];

export let lang: 'sk' | 'en' | 'cs' | 'pl' = 'sk';
let DICT: Record<string, string> = EN;
let PATS = PATTERNS;

/** Preloží jeden text (presná zhoda, časti oddelené „ · “ alebo vzor). */
export function tr(s: string): string {
  if (lang === 'sk' || !s) return s;
  const lead = s.match(/^\s*/)![0],
    trail = s.match(/\s*$/)![0];
  const core = s.trim();
  if (!core) return s;
  const one = (x: string): string | null => {
    if (DICT[x] !== undefined) return DICT[x];
    for (const [re, f] of PATS) {
      const m = x.match(re);
      if (m) return f(...m.slice(1));
    }
    return null;
  };
  let out = one(core);
  if (out === null && core.includes(' · ')) {
    const parts = core.split(' · ').map((p) => one(p.trim()) ?? p);
    out = parts.join(' · ');
  }
  return out === null ? s : lead + out + trail;
}

let skip = '';
const ATTRS = ['title', 'placeholder', 'aria-label', 'data-tip'];
const done = new WeakMap<Node, string>();

function walk(root: Node) {
  if (root.nodeType === 3) return textNode(root as Text);
  if (root.nodeType !== 1) return;
  const el = root as Element;
  if (skip && el.closest(skip)) return;
  if (el.tagName === 'SCRIPT' || el.tagName === 'STYLE' || (el as HTMLElement).isContentEditable) return;
  attrs(el);
  const tw = document.createTreeWalker(el, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
    acceptNode: (n) => {
      if (n.nodeType === 1) {
        const e = n as HTMLElement;
        if (e.tagName === 'SCRIPT' || e.tagName === 'STYLE' || e.isContentEditable || (skip && e.matches(skip))) return NodeFilter.FILTER_REJECT;
      }
      return NodeFilter.FILTER_ACCEPT;
    },
  });
  let n: Node | null;
  while ((n = tw.nextNode())) n.nodeType === 3 ? textNode(n as Text) : attrs(n as Element);
}
function textNode(t: Text) {
  const v = t.nodeValue ?? '';
  if (!/[A-Za-zÁ-ž]/.test(v) || done.get(t) === v) return;
  const p = t.parentElement;
  if (p && (p.isContentEditable || (skip && p.closest(skip)))) return;
  const o = tr(v);
  done.set(t, o);
  if (o !== v) t.nodeValue = o;
}
function attrs(el: Element) {
  for (const a of ATTRS) {
    const v = el.getAttribute(a);
    if (v) {
      const o = tr(v);
      if (o !== v) el.setAttribute(a, o);
    }
  }
  if (el.tagName === 'INPUT' && ((el as HTMLInputElement).type === 'button' || (el as HTMLInputElement).type === 'submit')) {
    const i = el as HTMLInputElement;
    const o = tr(i.value);
    if (o !== i.value) i.value = o;
  }
}

/**
 * Zapne preklad celého rozhrania. `exclude` = CSS selektor oblastí s obsahom dokumentu,
 * ktoré sa prekladať nesmú (text dokumentu, bunky tabuľky, strany PDF).
 */
export function setLang(l: string | undefined, exclude = '', extra: Record<string, string> = {}, extraByLang: Partial<Record<'cs' | 'pl', Record<string, string>>> = {}) {
  if ((l !== 'en' && l !== 'cs' && l !== 'pl') || lang !== 'sk') return;
  lang = l;
  if (l === 'en') Object.assign(EN, extra);
  else {
    DICT = { ...(l === 'cs' ? CS : PL), ...(extraByLang[l] ?? {}) };
    PATS = l === 'cs' ? PATTERNS_CS : PATTERNS_PL;
  }
  skip = exclude;
  document.documentElement.lang = l;
  walk(document.body);
  new MutationObserver((list) => {
    for (const m of list) {
      if (m.type === 'characterData') textNode(m.target as Text);
      else if (m.type === 'attributes') attrs(m.target as Element);
      else m.addedNodes.forEach((n) => walk(n));
    }
  }).observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  const w = window as any;
  const p = w.prompt.bind(w),
    c = w.confirm.bind(w),
    a = w.alert.bind(w);
  w.prompt = (m?: string, d?: string) => p(tr(m ?? ''), d);
  w.confirm = (m?: string) => c(tr(m ?? ''));
  w.alert = (m?: string) => a(tr(String(m ?? '')));
}
