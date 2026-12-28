# SYNAPSE ⚡

Ein schnelles Reflex-Wortspiel für 2–4 Spieler an einem Smartphone. Eine Kategorie („eine Stadt“) und ein zufälliger Buchstabe erscheinen – wer zuerst ein passendes Wort hat, tippt auf sein Feld. Sieg bei 20 Punkten (5 bis 50 einstellbar).

Eigenständiges Projekt. Reine statische App – kein Build, keine Abhängigkeiten, alles in einer `index.html`; `sw.js` sorgt nur für den Offline-Start.

## Features
- **2 Spieler:** nebeneinander (Säulen links/rechts) oder **gegenüber** (Handy liegt flach, obere Hälfte gedreht). Antippen = Punkt
- **3–4 Spieler:** Handy in die Mitte, jeder hat ein eigenes Feld und dreht es vor der ersten Frage zu sich. Antippen hält das Spiel an: 3 s zum Aussprechen, dann stimmen die anderen mit ✓/✗ ab. Angenommen +1, abgelehnt −1 (nie unter 0) und raus für diese Frage
- **Auto-Weiter:** 2 Sekunden nach einem Punkt kommt die nächste Kategorie
- **Keine Wiederholung,** bis alle Kategorien dran waren
- **Lösung auf Knopfdruck (💡)** bei objektiv lösbaren „Klassikern“; diese ziehen nur Buchstaben, zu denen es eine geprüfte Lösung gibt
- **465 Kategorien** (324 Klassiker, 141 witzig-soziale Fragen), Lösungen vom lokalen Sprachmodell vorgeschlagen, zweifach geprüft und von Hand durchgesehen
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

## Live & Deployen (GitHub Pages)

**Live:** https://synapse-wortspiel.vercel.app · https://robbin82.github.io/synapse/

Gehostet über **GitHub Pages** (Quelle: `main` / Root). Deployen ist einfach:

```bash
cd ~/Developer/synapse
git add -A && git commit -m "…" && git push
```

Ein Push auf `main` löst automatisch einen Pages-Build aus (~30–60 s), danach ist die neue Version live. Kein Build-Schritt, kein Login, kein Token.

Auf dem iPhone: Live-URL öffnen → Teilen → „Zum Home-Bildschirm" für die volle Vollbild-App-Erfahrung.

---

© 2026 nexus-void
