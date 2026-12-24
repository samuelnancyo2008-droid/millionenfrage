# MILLIONENFRAGE – Online-Hosting & Smartphone-PWA-Anleitung

Damit du **MILLIONENFRAGE** jederzeit mit Freunden im **Online-Show-Duell** spielen und wie eine native Vollbild-App auf iPhone oder Android installieren kannst, ist das Projekt als **Single-Origin-Anwendung** (Frontend + Echtzeit-Multiplayer-Server unter einer HTTPS-URL) vorbereitet.

---

## 1. Kostenloses 24/7-Hosting (Render oder Railway)

### Option A: Render.com (Blueprint)
1. Lade den Ordner `millionenfrage/` in ein GitHub-Repository hoch.
2. Wähle auf [render.com](https://render.com) **New → Blueprint** und verbinde das Repository.
3. Render erkennt automatisch `render.yaml` und baut das `Dockerfile`.
4. *(Optional für KI-Themenpacks)*: Trage unter **Environment** die Variable `GEMINI_API_KEY` ein.
5. Fertig — du erhältst eine HTTPS-URL (z. B. `https://millionenfrage.onrender.com`), die du direkt mit Freunden teilen kannst!

### Option B: Railway
1. Neues Projekt auf [railway.app](https://railway.app) aus deinem GitHub-Repo erstellen.
2. `railway.json` und `Dockerfile` werden automatisch erkannt.
3. Unter **Settings → Networking → Generate Domain** eine öffentliche HTTPS-Domain erzeugen.

### Option C: Eigener Docker-Host / VPS
```bash
docker build -t millionenfrage .
docker run -p 3001:3001 -e PORT=3001 millionenfrage
```

---

## 2. Auf dem iPhone als Vollbild-App installieren (PWA)

1. Öffne deine HTTPS-URL im **Safari-Browser** auf dem iPhone.
2. Tippe unten in der Leiste auf das **Teilen-Symbol** (Quadrat mit Pfeil nach oben).
3. Scrolle nach unten und tippe auf **„Zum Home-Bildschirm“**.
4. Bestätige den Namen **MILLIONENFRAGE** → die App erscheint mit eigenem Gold-/Saphir-Icon und startet im echten Vollbildmodus ohne Safari-Adressleiste (inkl. Offline-Solo-Modus!).

## 3. Auf Android als App installieren

1. Öffne die URL in **Chrome**.
2. Tippe oben rechts auf das Menü (`⋮`) → **„App installieren“** / **„Zum Startbildschirm hinzufügen“**.

---

## 4. Mit Freunden spielen (Einladungslink)

1. Tippe auf **„Neue Show-Lobby erstellen“**.
2. Tippe oben rechts auf **„Einladungslink“** (kopiert automatisch `https://deine-url/?room=XXXXXX`).
3. Schicke den Link per WhatsApp / iMessage an bis zu 5 Freunde — beim Öffnen ist der Raum-Code direkt vorausgefüllt!
