# SYNAPSE ⚡

Ein schnelles Zwei-Spieler-Reflex-Wortspiel fürs Smartphone. Eine Kategorie („eine Stadt") plus ein zufälliger Buchstabe erscheinen – wer zuerst ein passendes Wort ruft, tippt sich auf seiner Bildschirmseite einen Punkt. Sieg bei 20 Punkten (10/20/30 einstellbar).

Eigenständiges Projekt. Reine statische Single-File-App – kein Build, keine Abhängigkeiten, alles in einer `index.html`.

## Features
- Zwei tippbare Punkte-Säulen links/rechts (für zwei Daumen an einem Handy)
- **Ein Punkt pro Frage** – nach der Vergabe ist die Runde gesperrt (Minus-Button gibt sie zur Korrektur wieder frei)
- Großer Katalog aus ~150 Kategorien: Klassiker (Stadt, Land, Tier …) **und** witzig-soziale Fragen
- Zufälliger Buchstabe, der erst **2 Sekunden** nach der Kategorie erscheint (Spannungsaufbau)
- Wahlweise **Auto-Timer** (8/10/15 s mit Countdown-Ring) oder manueller „Nächste Frage"-Button
- Haptisches Feedback (Vibration), Bildschirm bleibt wach
- Perfekt für iPhone: Safe-Area/Notch, `100dvh`, kein Zoom/Bounce, „Zum Home-Bildschirm hinzufügen" als Vollbild-App

## Lokal testen
```bash
cd ~/Developer/synapse
python3 -m http.server 8000
# http://localhost:8000 im Browser
```

## Deployen (Vercel)

**Variante A – ohne Git (am schnellsten):**
```bash
npm i -g vercel      # einmalig
cd ~/Developer/synapse
vercel               # Fragen mit Enter bestätigen
vercel --prod        # Live-URL
```

**Variante B – über GitHub (Auto-Deploy bei jedem Push):**
1. Repo pushen (`git init` ist bereits erledigt)
2. Auf vercel.com → „New Project" → Repo importieren
3. Framework Preset: **Other** (statisch) → Deploy

Danach die URL auf dem iPhone öffnen → Teilen → „Zum Home-Bildschirm" für die volle App-Erfahrung.

<!-- Auto-Deploy-Test 2026-07-09 12:19 -->
