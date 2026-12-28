# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Was das ist

**SYNAPSE** – ein Reflex-Wortspiel für 2–4 Spieler an einem Smartphone. Kategorie + zufälliger Buchstabe erscheinen; wer zuerst ein passendes Wort hat, tippt auf sein Feld. Sieg bei 5 bis 50 Punkten (Vorgabe 20).

Die **ausgelieferte App ist eine statische, self-contained `index.html`** (HTML, CSS, JS, Katalog, Icons als data-URIs) — **kein Build, keine Runtime-Abhängigkeiten, kein Framework.** Einzige weitere Laufzeitdatei ist `sw.js` (Offline-Start; ein Service Worker muss eine eigene Datei sein).

Der **Fragenkatalog wird vorab per lokalem Sprachmodell (Ollama, fester Name `lokaleki`) erzeugt und geprüft** — reines Dev-Werkzeug, **keine Laufzeit-Abhängigkeit**. Die App selbst ruft nie ein LLM auf.

## Befehle

```bash
# Lokal testen (kein Build nötig)
python3 -m http.server 8000    # → http://localhost:8000

# Tests (Node, keine Pakete): Spielregeln und eingebetteter Katalog
node --test tests/*.test.mjs
SYNAPSE_HTML=pfad/alt.html node --test tests/spiel.test.mjs   # gegen eine andere Fassung, z. B. einen alten Stand

# Fragenkatalog prüfen/erweitern (Ollama muss laufen, Modell `lokaleki`)
node tools/generate-catalog.mjs --embed     # Klassiker prüfen, Lücken füllen, in index.html einbetten
node tools/generate-catalog.mjs --gen 30    # zusätzlich je 30 neue Klassiker und soziale Fragen
node tools/generate-catalog.mjs --limit 3   # Probelauf → tools/catalog.preview.js, Katalog bleibt unberührt
#   Geprüftes liegt in tools/.verified-cache.json (Re-Run macht dort weiter, --fresh ignoriert ihn).

# Fremdsprachige Kataloge (tools/sprachen/<kürzel>.txt) prüfen bzw. einbetten
node tools/sprachen.mjs en
node tools/sprachen.mjs --embed

# Deploy: von Hand nach Vercel (git push veröffentlicht nichts)
vercel deploy --prod
```

Kein Linter. Layout zusätzlich im Browser prüfen (390×844 und 375×667, alle Sitzvarianten) und in Safari im iPhone-Simulator (dort gab es Zeichenfehler, die Chrome nicht zeigt). Alle Funktionen und `state` sind im globalen Scope erreichbar.

### Deployment

- **Hosting: Vercel** (seit 2026-12-28). Live-URL: **`https://synapse-wortspiel.vercel.app`**, Projekt `synapse-wortspiel` im Team `team-91aa`. Deploy von Hand mit `vercel deploy --prod`; ein `git push` veröffentlicht nichts.
- `.vercelignore` lässt nur `index.html`, `sw.js` und `vercel.json` durch; neue Laufzeitdateien dort freigeben. `vercel.json` setzt eine strenge CSP: Externe Quellen brauchen dort einen Eintrag.
- Verifizieren: Prüfsumme der Live-URL gegen die lokale `index.html` vergleichen.
- Das Repo `robbin82/synapse` ist **öffentlich**.
- **Historie:** Von 2026-07-12 bis 2026-12-28 lief die App auf GitHub Pages (`robbin82.github.io/synapse`), auf Robbins Wunsch abgeschaltet. Das frühere Vercel-Konto wurde 2026-07-12 gelöscht; dessen URLs (`synapse-delta-two`, `synapse-silk-three`) sind tot.

## Architektur (index.html)

Alles spielt sich in einer Datei ab; die drei Bereiche sind `<style>`, `<body>`-Markup und `<script>`.

- **Screen-Modell**: Drei `<section class="screen">` (`#start`, `#game`, `#win`) plus `#overlay` (Menü). `show(name)` blendet genau einen Screen ein. Kein Routing.

- **Drei Layouts** (`layout()`): `side` (2 Spieler nebeneinander), `facing` (2 gegenüber, obere Hälfte 180° gedreht), `table` (3–4 Spieler: Ansicht wie `facing`, dazu je ein Buzzer aus `buzzerMarkup()`; Blau/Pink oben, Grün/Lila unten, alle gleich groß). Frage und Buchstabe existieren zweimal: `views("letter")` liefert `#letter` und `#letterMirror`. **Nie nur ein Element beschreiben, immer über `views()`.** Schriftgrößen sind in allen Feldern bewusst identisch (gleiche Lesechance).

- **Zentraler `state`**, kein reaktiver State: Änderungen über `sync*()`/`render*()`/`setStage()` ins DOM schreiben. Alle Timer stehen in `clearTimers()`.

- **Einstellungen**: `SETTING_OPTIONS` ist die einzige Liste erlaubter Werte (erster = Vorgabe). Ändern nur über `changeSetting()` (speichert in `localStorage` und ruft `renderSettings()`, das Start-Screen und Menü abgleicht).

- **Rundenzyklus**: `newRound()` → Kategorie (`drawCategory`, ohne Wiederholung, gemerkt unter `synapse.seen`) → nach 2 s bzw. 3 s (`table`) `revealLetter()`. Klassiker ziehen nur Buchstaben mit Lösung (`lettersFor`).

- **Punktelogik**: `phase` = `idle → showing-cat → showing-letter → done`. Ein Punkt pro Frage (`isOpen()`, `awardedTo`). Zu zweit punktet das Antippen sofort (`addPoint`). Im `table`-Layout: `buzz()` → `speaking` (3 s) → `voting` (`castVote`, `voteResult`; Gleichstand und fehlende Stimmen gelten als ✓) → Punkt oder `rejected` (−1, `out`, 1 s Pause gegen versehentliches Drücken) → `showing-letter`.

- **Tempo im `table`-Layout**: `startAnswerTime()` bietet bei Klassikern nach `OFFER_SOLUTION_MS` den Knopf „Lösen“ an; Tippen zeigt die Lösung (Phase `solution`), der Knopf wird zu „Weiter“. `finishQuestion()` wartet auf „Weiter“, nur mit Auto-Timer geht es von allein weiter. Soziale Fragen haben keine Lösung und bleiben offen.

- **Krone**: `state.champion` überlebt `startGame()` (Revanche/„Neue Runde“) und wird nur beim Start vom Startbildschirm gelöscht. Im `table`-Layout bleibt das Spielfeld beim Sieg stehen (`celebrateOnTable`), zu zweit kommt der Sieg-Screen.

- **Menü hält alles an**: Öffnen ruft `clearTimers()`, Schließen `resumeRound()`. **Neue Phasen mit Timer dort eintragen.**

- **Tippen** läuft über `pointerdown`, nicht `click`: Es zählt, wer zuerst tippt, nicht wer zuerst loslässt.

- **Katalog**: `CATEGORIES` = `{c:"eine Stadt", s:{A:"Aachen",…}}`; ohne `s` ist es eine soziale Frage ohne Lösung. **Nicht von Hand editieren.** Falsche Lösung gefunden → Wort in `tools/gesperrt.json` eintragen und `--embed` laufen lassen. Geschlossene Listen (Monate, Bundesländer …) stehen in `tools/katalog.mjs`. `LETTERS` = Pool ohne J/Q/X/Y.

- **Sprachen** (`state.lang`: de, en, es, fr, it, tr; beim ersten Start die des Geräts): Oberflächentexte nur in `TEXTS`, im Markup über `data-t` / `data-t-label`, im Code über `t(key)`. **Nie Text fest ins Spiel schreiben.** Fremde Kataloge stehen in `FOREIGN` (erzeugt aus `tools/sprachen/*.txt`, dort ändern, dann `--embed`), Zugriff immer über `currentCatalog()`. Jede Sprache hat ihren Buchstabenvorrat und eigene gespielte Fragen (`synapse.seen.<kürzel>`).

- **`sw.js`** liefert die App sofort aus dem Cache und lädt die neue Fassung im Hintergrund: Nach einem Deploy sieht man sie **erst beim zweiten Öffnen**. Nur Caches mit Präfix `synapse-` anfassen.

## Mobile-/iPhone-Spezifika (nicht aus Versehen kaputtmachen)

Die App ist auf iPhone-Vollbild optimiert; diese Dinge sind bewusst so und beim Editieren zu erhalten:
- `viewport-fit=cover` + `env(safe-area-inset-*)`-CSS-Variablen (`--st/--sb/--sl/--sr`) für Notch/Home-Indicator
- `100dvh`, `position:fixed`, `overscroll-behavior:none` gegen Scroll-Bounce/Zoom
- `apple-mobile-web-app-*` Meta-Tags für „Zum Home-Bildschirm hinzufügen" als Vollbild-App
- `navigator.vibrate`, `navigator.wakeLock` (`keepAwake`) und WebAudio (`playSound`, Klänge in `SOUNDS`) – nicht überall verfügbar, daher vor Gebrauch prüfen

## Hinweise

- UI-Text und Kommentare sind durchgehend **deutsch** – dabei bleiben.
- Urheber ist hier **Rob O’Liva** mit Website RobOLiva.com, nicht nexus-void (Robbin, 28.12.2026; Ausnahme von der allgemeinen Copyright-Regel).
