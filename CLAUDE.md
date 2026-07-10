# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Was das ist

**SYNAPSE** – ein Zwei-Spieler-Reflex-Wortspiel fürs Smartphone. Kategorie + zufälliger Buchstabe erscheinen; wer zuerst ein passendes Wort ruft, tippt sich auf seiner Bildschirmseite einen Punkt. Sieg bei 10/20/30 Punkten.

Reine **statische Single-File-App**: die gesamte App (HTML, CSS, JS, Icons als data-URIs) steckt in `index.html`. **Kein Build, keine Abhängigkeiten, kein Framework, kein Package-Manager.** Alle sonstigen Dateien sind Doku (`README.md`) oder Deploy-Metadaten (`.vercel/`, gitignored).

## Befehle

```bash
# Lokal testen (kein Build nötig)
python3 -m http.server 8000    # → http://localhost:8000

# Deploy: Auto-Deploy via Vercel bei jedem Push auf main (GitHub-Integration)
git push                        # löst Production-Deploy aus
vercel --prod                   # alternativ manuell (falls vercel-CLI genutzt)
```

Es gibt **keine Tests, keinen Linter und keinen Build-Schritt.** Verifikation läuft ausschließlich durch Öffnen von `index.html` im Browser (bevorzugt mobile Viewport / iPhone Safari).

## Architektur (index.html)

Alles spielt sich in einer Datei ab; die drei Bereiche sind `<style>`, `<body>`-Markup und `<script>`.

- **Screen-Modell**: Drei `<section class="screen">` (`#start`, `#game`, `#win`) plus ein `#overlay` (In-Game-Einstellungen). `show(name)` blendet per `.hidden`-Klasse genau einen Screen ein. Kein Routing.

- **Zentraler `state`** (ein Objekt, Zeile ~451): `goal`, `timerOn`, `seconds`, `score1/2`, `round`, `phase`, `lastCat`, `awardedTo`. Es gibt **keinen reaktiven State** – jede Änderung wird per `sync*()`-Funktion manuell ins DOM geschrieben (`syncScores`, `syncTimerUI`, `syncSeg`).

- **Rundenzyklus** (`newRound`): Kategorie erscheint sofort, der Buchstabe aber erst nach **2 s** (`setTimeout` → `letterTimeout`) als Spannungsaufbau. Bei aktivem Auto-Timer startet danach `startCountdown()` mit SVG-Ring und `autoTimeout` für die nächste Runde. Beim Verlassen jeder Runde **immer `clearTimers()`** aufrufen, um verwaiste Timeouts zu vermeiden.

- **Punktelogik (Kern-Invariante)**: `phase` durchläuft `idle → showing-cat → showing-letter → done`. `addPoint()` zählt nur, wenn `phase==="showing-letter"` **und** `awardedTo===null` – also **ein Punkt pro Frage**. `state.awardedTo` sperrt danach beide Säulen; der `−`-Button (`removePoint`) gibt genau diesen Punkt zur Korrektur wieder frei. `setStage(mode, winner)` spiegelt diese Zustände visuell auf die zwei `.pillar`-Säulen (`idle`/`waiting`/`open`/`scored`).

- **Spielinhalt**: `CATEGORIES` (~150 Strings, „Klassiker" + „witzig & sozial") und `LETTERS` (Pool ohne Q/X/Y). Neue Fragen → einfach Strings zum Array hinzufügen.

- **Einstellungen doppelt**: Segment-Buttons/Toggles existieren auf dem Start-Screen **und** im Overlay (IDs `…Live`). `bindSegment()` verdrahtet beide auf denselben `state`; Änderungen im Overlay müssen über `syncTimerUI`/`.goalNum` zurückgespiegelt werden.

## Mobile-/iPhone-Spezifika (nicht aus Versehen kaputtmachen)

Die App ist auf iPhone-Vollbild optimiert; diese Dinge sind bewusst so und beim Editieren zu erhalten:
- `viewport-fit=cover` + `env(safe-area-inset-*)`-CSS-Variablen (`--st/--sb/--sl/--sr`) für Notch/Home-Indicator
- `100dvh`, `position:fixed`, `overscroll-behavior:none` gegen Scroll-Bounce/Zoom
- `apple-mobile-web-app-*` Meta-Tags für „Zum Home-Bildschirm hinzufügen" als Vollbild-App
- `navigator.vibrate` (haptisches Feedback) und `navigator.wakeLock` (`keepAwake`) – beide defensiv in try/catch, da nicht überall verfügbar

## Hinweise

- Interner Alt-Titel im Code-Kommentar ist „Nenn was!"; das ausgelieferte Produkt heißt überall **SYNAPSE**.
- UI-Text und Kommentare sind durchgehend **deutsch** – dabei bleiben.
