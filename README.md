# SYNAPSE ⚡

Ein schnelles Reflex-Wortspiel für 2–4 Spieler an einem Smartphone. Eine Kategorie („eine Stadt“) und ein zufälliger Buchstabe erscheinen – wer zuerst ein passendes Wort hat, tippt auf sein Feld. Sieg bei 20 Punkten (5 bis 50 einstellbar).

Eigenständiges Projekt. Reine statische App – kein Build, keine Abhängigkeiten, alles in einer `index.html`; `sw.js` sorgt nur für den Offline-Start.

## Features
- **2 Spieler:** nebeneinander (Säulen links/rechts) oder **gegenüber** (Handy liegt flach, obere Hälfte gedreht). Antippen = Punkt
- **3–4 Spieler:** Handy in die Mitte, zwei sitzen sich je gegenüber. Jede Hälfte zeigt Frage und Buchstabe, jeder hat einen gleich großen Buzzer am Rand. Drücken hält das Spiel an: 3 s zum Aussprechen, dann stimmen die anderen mit ✓/✗ ab. Angenommen +1, abgelehnt −1 (nie unter 0) und grau bis zur nächsten Frage
- **Tempo ab 3 Spielern:** Drückt 5 s niemand, erscheint der Knopf „Lösen“. Er zeigt die Lösung und wird zu „Weiter“ (mit Auto-Timer geht beides von allein)
- **Krone:** Der Sieger bekommt eine Krone auf seinen Buzzer und behält sie klein, bis jemand anders gewinnt
- **Auto-Weiter:** 2 Sekunden nach einem Punkt kommt die nächste Kategorie
- **Keine Wiederholung,** bis alle Kategorien dran waren
- **Lösung auf Knopfdruck (💡)** bei objektiv lösbaren „Klassikern“; diese ziehen nur Buchstaben, zu denen es eine geprüfte Lösung gibt
- **465 Kategorien** (324 Klassiker, 141 witzig-soziale Fragen), Lösungen vom lokalen Sprachmodell vorgeschlagen, zweifach geprüft und von Hand durchgesehen
- **Sechs Sprachen:** Deutsch, Englisch, Spanisch, Französisch, Italienisch, Türkisch, umschaltbar auf dem Startbildschirm. Jede Sprache hat ihren eigenen Katalog mit 465 Kategorien; die fünf Fremdsprachen sind von Claude geschrieben und noch nicht von Muttersprachlern geprüft
- Wahlweise **Auto-Timer** (8/10/15 s), Töne für Start, Punkt und „Zonk“ (abschaltbar), Vibration, Bildschirm bleibt wach
- Einstellungen bleiben auf dem Gerät gespeichert, nichts wird übertragen

## Tests
```bash
node --test tests/*.test.mjs
```

## Lokal testen
```bash
cd ~/Developer/synapse
python3 -m http.server 8000
# http://localhost:8000 im Browser
```

## Live & Deployen (Vercel)

**Live:** https://synapse-wortspiel.vercel.app

```bash
vercel deploy --prod
```

Auf dem iPhone: Live-URL öffnen → Teilen → „Zum Home-Bildschirm" für die volle Vollbild-App-Erfahrung.

---

© 2026 Rob O’Liva · [RobOLiva.com](https://roboliva.com)
