# SYNAPSE ⚡

Ein schnelles Zwei-Spieler-Reflex-Wortspiel fürs Smartphone. Eine Kategorie („eine Stadt") plus ein zufälliger Buchstabe erscheinen – wer zuerst ein passendes Wort ruft, tippt sich auf seiner Bildschirmseite einen Punkt. Sieg bei 20 Punkten (10/20/30 einstellbar).

Eigenständiges Projekt. Reine statische Single-File-App – kein Build, keine Abhängigkeiten, alles in einer `index.html`.

## Features
- Zwei tippbare Punkte-Säulen links/rechts (für zwei Daumen an einem Handy)
- **Ein Punkt pro Frage** – nach der Vergabe ist die Runde gesperrt (Minus-Button gibt sie zur Korrektur wieder frei)
- **Auto-Weiter:** 2 Sekunden nach einem Punkt kommt automatisch die nächste Kategorie – ohne Klick
- **Lösung auf Knopfdruck (💡):** kennt keiner ein Wort, zeigt ein Beispiel für Kategorie + Buchstaben (nur bei objektiv lösbaren „Klassiker"-Fragen)
- Großer Katalog aus **über 480 Kategorien**, per lokalem Qwen-Modell (Ollama) generiert: Klassiker (Stadt, Land, Tier …) **und** witzig-soziale Fragen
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

## Live & Deployen (GitHub Pages)

**Live:** https://robbin82.github.io/synapse/

Gehostet über **GitHub Pages** (Quelle: `main` / Root). Deployen ist einfach:

```bash
cd ~/Developer/synapse
git add -A && git commit -m "…" && git push
```

Ein Push auf `main` löst automatisch einen Pages-Build aus (~30–60 s), danach ist die neue Version live. Kein Build-Schritt, kein Login, kein Token.

Auf dem iPhone: Live-URL öffnen → Teilen → „Zum Home-Bildschirm" für die volle Vollbild-App-Erfahrung.

---

© 2026 nexus-void
