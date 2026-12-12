# Visueller Upgrade-Bericht

## Implementiert

- Deutsche 2D-PixiJS-Seitenansicht mit Gestellen, 1-/2-/3-/4-HE-Gerätefronten,
  Lüfteranimationen, Status-LEDs, Switch-Ports, Patchports, Kabelkanälen,
  Kühlmodulen, Tür, Beleuchtung, Schatten und Bodenperspektive.
- Auswahl durch Klick und Kontextmenü; Neu starten, Reparieren, Konfigurieren,
  Umbenennen, Verschieben und Stilllegen sind über den bestehenden Store verbunden.
- Drag-and-Drop vom Inventar in freie HE-Positionen mit echter Kollisionsprüfung.
- Hardwarekategorien für Gestelle, Server, Netzwerk, Router, Firewall, Speicher,
  Stromversorgung, PDU und Kühlung; Kaufstücke und Mengen werden real abgebucht.
- Realer Simulationstakt mit Pause, 1×/2×/4× und Undo für geeignete Bauaktionen.
- Mausrad-Zoom, Kameraverschiebung, Zoom-Werkzeugleiste und Tastenkürzel P/1/2/4/Ctrl-Z.
- Separate logische Netzübersicht mit echten Geräte-, Kabel-, VLAN-, IP- und Statusdaten.
- Objektinspektor, Konsolenaktionen, Ereignisleiste und real erfüllbare Auftragsstatus.
- Permanente deutsche Oberfläche und persistenter Speicherwert
  `datacenter-manager-language=de`.
- Modulare Assetstruktur mit separaten Rack-, Server-, Netzwerk-, Effekte-, UI-,
  Gebäude-, Dekorations- und Hintergrundleisten.
- Pixi-Asset-Manager mit Registry, verzögertem Laden und Grafik-Fallback.

## Geänderte Dateien

- `src/components/DatacenterCanvas.tsx`
- `src/asset-manager.ts`
- `public/assets/`
- `src/App.tsx`
- `src/styles.css`
- `src/store.ts`
- `src/types.ts`
- `src/catalog.ts`
- `src/i18n.ts`
- `tests/unit/store.test.ts`
- `tests/e2e/phase1.spec.ts`
- `tests/e2e/phase2.spec.ts`
- `tests/e2e/phase3.spec.ts`
- `README.md`
- `VISUAL_UPGRADE_REPORT.md`

## Browser-Screenshots

- [Rechenzentrum-Seitenansicht](test-results/phase1-datacenter.png)
- [Hardware- und Kabelshop](test-results/phase2-shop-cables.png)
- [Logische/physische Netzwerkansicht](test-results/phase3-network-management.png)
- [Netzwerkdiagnose](test-results/phase3-diagnostics.png)
- [Netzwerkterminal](test-results/phase3-terminal.png)

## Verifikation

- `npm test`: 64/64 Unit-Tests erfolgreich.
- `npm run build`: TypeScript/Vite-Produktionsbuild erfolgreich.
- `npm run test:e2e`: 3/3 Chromium-Browserflüsse erfolgreich.
- Geprüft: deutsche HTML-Sprache, lokal gespeicherte Standardsprache,
  Rechenzentrumsansicht, Kaufmenge, Inventareinbau, Serverbetrieb,
  Kabelverbindung, Netzkonfiguration, Spielstand und Reload.

## Bekannte Grenzen

- Rack-Kameraverschiebung bewegt die vollständige Welt, ohne eine eigene Simulationskarte
  oder ein zweites Spielobjekt einzuführen.
- Lüfter und LEDs werden durch `game.tick` und Gerätezustand aktualisiert, nicht durch
  unabhängige kosmetische Renderzeiten.
- Der Drag-and-Drop-Einbau findet die erste freie zusammenhängende HE-Position im ausgewählten
  Gestell; eine freie-Position-Auswahl per Pointer ist in der Seitenansicht noch nicht feinpositioniert.
- Die logische Übersicht zeigt reale Geräte und Kabel, aber noch keine vollständige Paketanimation.
- Die Auftragskarten decken die vorhandene Infrastruktur ab; keine unbelegte Wirtschaftslogik
  wird als erfüllt gemeldet.
