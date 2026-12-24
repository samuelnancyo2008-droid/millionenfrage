# MILLIONENFRAGE – Primetime Allgemeinwissen-Quizshow

Moderne, minimalistische Allgemeinwissen-Quizshow im **Editorial Navy · Creme · Koralle**-Design – responsiv als **Desktop-Web-App & Smartphone-PWA**, mit **Solo-Modus (Klassisch & Risiko)**, **Online-Show-Duell gegen 2–6 Freunde**, **inszenierten Charakter-Jokern**, **630 kuratierten deutschen Fragen** und optionaler **Gemini-API-Themenpack-Erweiterung**.

---

## Highlights

- **Minimalistisches Navy · Creme · Koralle Design:** Tiefes Navyblau, warmes Creme und lebendige Koralle-Akzente mit großen Buttons, reduzierter großer Typografie, Hineinzoomen- & Fokus-Zoom-Animationen sowie prozeduralem Web-Audio-Sounddesign + Haptik.
- **Solo-Modus (100 % offline-fähig):** 15 Stufen (50 € – 1.000.000 €), Wahl zwischen **Klassisch** (3 Joker, Sicherheitsstufen 500 € & 16.000 €) und **Risiko-Variante** (4 Joker, nur 500 € sicher), Aussteigen jederzeit, „Wusstest du schon?“-Fakten und Anti-Wiederholungs-Verlauf.
- **Online-Show-Duell (2–6 Freunde per Raum-Code):** Alle spielen synchron alle 15 Fragen durch (niemand scheidet frustriert aus!), inkl. wählbarem Runden-Timer, privaten Jokern, Serien-Multiplikator, Tempo-Bonus, Live-Rangliste und Sieger-Podium.
- **Inszenierte Charakter-Joker:** 50:50, Publikumsjoker mit animiertem Balkendiagramm, Telefonjoker mit 4 wählbaren Fachgebiets-Experten (*Dr. Clara Brandt*, *Prof. Lukas Weber*, *Elena Rossi*, *Jonas Richter*) sowie 4. Risiko-Joker (**Zusatzjoker** oder optional **Frage tauschen**).
- **Hybrid-Fragenbank:** 630 handgeprüfte deutsche Allgemeinwissen-Fragen (42 je Stufe über 10 Kategorien) plus optionaler **Gemini API**-Generator (`GEMINI_API_KEY`) für beliebige Wunsch-Themenpacks.
- **Karriere & Statistiken (ohne Login):** Lokales Profil mit 8 Studio-Emblemen, Trefferquote je Kategorie und 7 freischaltbaren Medaillen.

---

## Lokal starten

```powershell
cd millionenfrage
npm install
npm run dev
```

- **Frontend (Browser & Handy im WLAN):** `http://localhost:5173`
- **Multiplayer- & KI-Server:** `http://localhost:3001` (Health-Check: `http://localhost:3001/api/health`)

Optionaler KI-Themenpack-Generator lokal aktivieren (PowerShell):
```powershell
$env:GEMINI_API_KEY="DEIN_KEY"
npm run dev
```

## Tests & Produktions-Build

```powershell
npm run typecheck
npm test
npm run start:prod
```

## Online hosten & als Smartphone-App installieren

Siehe **[DEPLOY_AND_PWA.md](./DEPLOY_AND_PWA.md)** für Render, Railway, Docker sowie iPhone- & Android-Homescreen-Installation.
