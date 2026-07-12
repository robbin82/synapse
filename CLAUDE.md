# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Was das ist

**SYNAPSE** – ein Zwei-Spieler-Reflex-Wortspiel fürs Smartphone. Kategorie + zufälliger Buchstabe erscheinen; wer zuerst ein passendes Wort ruft, tippt sich auf seiner Bildschirmseite einen Punkt. Sieg bei 10/20/30 Punkten.

Die **ausgelieferte App ist eine statische, self-contained `index.html`** (HTML, CSS, JS, Katalog, Icons als data-URIs) — **kein Build, keine Runtime-Abhängigkeiten, kein Framework, offline-/unterwegs-spielbar.**

Der **Fragenkatalog wird jedoch vorab per lokalem Qwen (Ollama) generiert** — siehe `tools/generate-catalog.mjs`. Qwen ist ein reines Dev-/Generierungs-Tool, **keine Laufzeit-Abhängigkeit**: die generierten Kategorien + Lösungswörter werden fest in `index.html` eingebettet. Die App selbst ruft nie ein LLM auf.

## Befehle

```bash
# Lokal testen (kein Build nötig)
python3 -m http.server 8000    # → http://localhost:8000

# Fragenkatalog per lokalem Qwen neu generieren (Ollama muss laufen: qwen3.6:35b-mlx)
node tools/generate-catalog.mjs            # bestehende Kategorien + Qwen-Lösungen + ~25 neue je Sorte
node tools/generate-catalog.mjs --gen 0    # nur Lösungen, keine neuen Kategorien
node tools/generate-catalog.mjs --limit 3  # Schnelltest (nur 3 Klassiker)
#   → schreibt tools/catalog.generated.js; danach den CATEGORIES-Block zwischen den
#     /* CATALOG:START */ … /* CATALOG:END */-Markern in index.html damit ersetzen.
#   Fortschritt wird in tools/.solutions-cache.json gecacht → Re-Run macht dort weiter.

# Deploy: git push auf main → GitHub Pages baut & deployt automatisch
git push
```

Es gibt **keine Tests und keinen Linter.** Verifikation läuft durch Öffnen von `index.html` im Browser (bevorzugt mobile Viewport / iPhone Safari) bzw. der Live-URL. Die Spiel-Logik lässt sich im Browser gut programmatisch testen — `state`, `CATEGORIES` und alle Funktionen (`startGame`, `newRound`, `addPoint`, `renderSolve` …) sind im globalen Scope erreichbar.

### Deployment

- **Hosting: GitHub Pages.** Live-URL: **`https://robbin82.github.io/synapse/`**. Quelle: `main` / Root. Ein `git push` auf `main` löst automatisch einen Pages-Build aus (~30–60 s), danach ist die neue `index.html` live. Kein Login, kein Token, kein Build-Schritt.
- Das Repo `robbin82/synapse` ist **öffentlich** (Pages ist für private Repos nur mit GitHub Pro; ein Wortspiel ohne Secrets darf öffentlich sein).
- Verifizieren: Body der Live-URL auf einen bekannten `CATEGORIES`-Marker greppen (Cache-Buster-Query anhängen, GitHub-CDN cacht kurz).
- **Historie:** Früher lief das Hosting über Vercel; das Vercel-Konto wurde 2026-07-12 gelöscht (nach anhaltenden „Blocked"-Deploys wegen Konto-/Team-Chaos). Es gibt kein Vercel mehr — keine `.vercel/`, kein `vercel`-CLI-Deploy.
- **Die aktuelle Live-URL NICHT annehmen** — Vercels Auto-Alias-Namen (`synapse-<wort>-<wort>.vercel.app`) sind nicht stabil. Immer über `vercel project ls` → Spalte „Latest Production URL" holen. (Stand 2026-07-10: `synapse-delta-two.vercel.app`; die frühere `synapse-silk-three` ist gelöscht → 404.)
- **Live-Version prüfen:** Body der aktuellen Production-URL auf einen bekannten neuen `CATEGORIES`-Marker greppen; Response-Header `x-vercel-cache`/`age`/`last-modified` verraten, ob ein neuer Deploy angekommen ist.
- Auto-Deploy kann **spürbar verzögert** sein, und Builds stehen zwischenzeitlich lange auf „building"/`UNKNOWN` — das ist **nicht** automatisch ein Fehler; erst über die echte Production-URL gegenchecken, bevor man auf einen „Stau" schließt oder Deployments löscht.
- Bei manuellem `vercel --prod`: Ausgabe **nicht** durch `| tail` pipen (puffert bis zum Ende → wirkt fälschlich „hängend"); in eine Logdatei umleiten und lesen.

## Architektur (index.html)

Alles spielt sich in einer Datei ab; die drei Bereiche sind `<style>`, `<body>`-Markup und `<script>`.

- **Screen-Modell**: Drei `<section class="screen">` (`#start`, `#game`, `#win`) plus ein `#overlay` (In-Game-Einstellungen). `show(name)` blendet per `.hidden`-Klasse genau einen Screen ein. Kein Routing.

- **Zentraler `state`** (ein Objekt, im `<script>` direkt nach dem `CATEGORIES`/`LETTERS`-Block): `goal`, `timerOn`, `seconds`, `score1/2`, `round`, `phase`, `lastCat`, `awardedTo`, `curCat`, `curLetter`, `solved`. Es gibt **keinen reaktiven State** – jede Änderung wird per `sync*()`/`render*()`-Funktion manuell ins DOM geschrieben (`syncScores`, `syncTimerUI`, `syncSeg`, `renderSolve`). Drei Timer-Handles: `letterTimeout`, `autoTimeout` (Auto-Timer), `autoNextTimeout` (Auto-Weiter nach Punkt) — alle in `clearTimers()`.

- **Rundenzyklus** (`newRound`): Kategorie erscheint sofort, der Buchstabe erst nach **2 s** (`letterTimeout`) als Spannungsaufbau. Bei aktivem Auto-Timer startet danach `startCountdown()` (SVG-Ring, `autoTimeout`). Beim Verlassen jeder Runde **immer `clearTimers()`**.

- **Punktelogik (Kern-Invariante)**: `phase` durchläuft `idle → showing-cat → showing-letter → done`. `addPoint()` zählt nur, wenn `phase==="showing-letter"` **und** `awardedTo===null` – also **ein Punkt pro Frage**. `state.awardedTo` sperrt danach beide Säulen. Nach einem Punkt startet **automatisch** (falls kein Sieg) `autoNextTimeout` → nach 2 s die nächste Runde, ohne „Nächste Frage"-Klick. Der `−`-Button (`removePoint`) gibt den Punkt zur Korrektur frei **und bricht den Auto-Weiter-Timer ab**. `checkWin()` gibt `true/false` zurück (steuert, ob Auto-Weiter armiert wird).

- **Spielinhalt & Lösungs-Feature**: `CATEGORIES` ist ein **Objekt-Array** (kein String-Array mehr!), eingebettet zwischen `/* CATALOG:START */`…`/* CATALOG:END */`. Format: `{c:"eine Stadt", s:{A:"Aachen",…}}` — `s` = pro Buchstabe ein Lösungswort (nur „Klassiker"/objektiv lösbar); **fehlt `s`, ist es eine witzig/soziale Frage ohne Lösung**. `renderSolve()` zeigt den 💡-Lösungs-Button nur, wenn `state.curCat.s[state.curLetter]` existiert und die Runde offen ist (`awardedTo===null`); Klick auf `#solveBtn` setzt `state.solved` und blendet das Wort ein. `LETTERS` = Pool ohne Q/X/Y. **Den Katalog nicht von Hand editieren** — über `tools/generate-catalog.mjs` regenerieren (siehe Befehle).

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
