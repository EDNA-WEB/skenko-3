# SCANKO

Kancelária vo vrecku – Android appka (Expo / React Native).

- **SCANKO Scan** – skenovanie do PDF, rozpoznanie textu (offline), nástroje PDF
- **SCANKO Text** – textový editor ako Word, ukladá .docx a PDF
- **SCANKO Sheets** – tabuľky (pripravuje sa)

Každý push do `main` zostaví APK cez GitHub Actions a zverejní ho v sekcii **Releases**.

Webové editory sa zostavujú príkazom `node tools/build-editors.mjs` (výsledok je v `src/web/`).

Developed by Matúš Bereš
