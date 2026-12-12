# UI-Redesign-Bericht

## Umsetzung

- World-first-Layout mit kompakter Statusleiste, 78-Pixel-Seitenwerkzeugleiste,
  großer Pixi-Seitenansicht, einklappbarem Objektinspektor und Ereignisstreifen.
- Werkzeugmodi Auswahl, Bauen, Shop, Inventar, Kabel, Strom, Netzwerk, Info und Entfernen.
- Tastenkürzel für Werkzeugwechsel, Pause/Geschwindigkeit und Rückgängig.
- Integrierte Inventarleiste in der Rechenzentrumsansicht für Drag-and-Drop in das Pixi-Raster.
- Gestell- und Geräteauswahl über Pixelobjekte; Kontextaktionen bleiben über echte Store-Aktionen verdrahtet.
- Kabelmodus mit Quell-Portauswahl und Zielgerät; Kabel können in der Welt ausgewählt und entfernt werden.
- Routing- und Firewall-Tabs verwenden die bestehenden Netzwerkzustände für echte Routen und Regeln.
- Shop-Kategorien, Mengenfelder und direkte Inventarbewegung bleiben erhalten.
- Detaillierte Panels bleiben erreichbar, während die Hauptansicht überwiegend visuell ist.

## Zentrale Aktionen

Die UI verwendet bestehende Store-Aktionen für Kaufen, Einbauen, Verschieben, Umbenennen,
Einschalten, Ausschalten, Neustarten, Reparieren, Konfigurieren, Stilllegen, Kabeln,
Routen und Firewallregeln. Die Werkzeugauswahl selbst ist lokale Oberflächenzustandsverwaltung
und verändert keinen direkten Kernzustand.

## Tests

- 69 Vitest-Szenarien bestehen.
- Produktionsbuild mit TypeScript und Vite besteht.
- 3/3 Chromium-Playwright-Flüsse bestehen.
- Browserprüfungen decken Werkzeugmodus, Inspektor, Server-Drag, Kabel, Save/Reload,
  Routing und Firewall ab.

## Screenshots

- [Rechenzentrum-Seitenansicht](test-results/phase1-datacenter.png)
- [Hardware- und Kabelshop](test-results/phase2-shop-cables.png)
- [Logische und physische Netzansicht](test-results/phase3-network-management.png)
- [Netzwerkdiagnose](test-results/phase3-diagnostics.png)
- [Terminal](test-results/phase3-terminal.png)

## Bekannte Grenzen

- Das Kabelziehen unterstützt derzeit den ersten freien Port des gewählten Geräts; eine
  grafische Einzelport-Auswahl pro Mausgeste ist noch nicht implementiert.
- Der Drag-in-Rack-Test und die bestehende HE-Einbauprüfung verwenden die erste freie
  zusammenhängende HE-Position.
- Routing-/Firewall-UI wirkt auf den vorhandenen realen Netzwerkzustand, bildet aber keine
  laufende Paketweiterleitung oder umfangreiche NAT-Regelengine.
