# Rechenzentrum-Skalierungsbericht

## Umsetzung

- Zentrale Renderer-Konfiguration in `src/renderer-config.ts`.
- Weltgroesse auf 1600 x 720 erweitert.
- Vier Gestellpositionen mit 210 Pixel Breite und 430 Pixel Hoehe.
- 42 klare HE-Marken in jeder Gestellfront.
- Server-/Switch-/Patch-/USV-/PDU-/Speicherfronten sind breiter und detailreicher.
- Deutlichere Fans, Laufwerke, LEDs, Ports, Labels, Schatten und Kollisionsraster.
- Hallenboden, Kabelkanal, Deckenlicht, Lueftungsmodule, Tuer und Kabelpfade vergroessert.
- Standardzoom auf 82 Prozent; Zoombereich von 55 bis 180 Prozent.
- Rechenzentrumbereich in Browserpruefung bei 1440 x 900 getestet.

## Zustandskopplung

- LEDs folgen Laufzeit, Gesundheit und Temperatur.
- Fans folgen Last und Laufzeit.
- Laufwerke folgen Server-/Speicheraktivitaet.
- Kabelaktivitaet folgt Linkstatus und Geschwindigkeit.
- Warnfarben, Funken und Luftstrom folgen den bestehenden realen Zustandsdaten.

## Tests

- 70 Vitest-Szenarien bestehen.
- Produktionsbuild besteht.
- Playwright: 3 Browserfluesse bestehen.
- Die Phase-1-Seitenansicht prueft Mindesthoehe, Werkzeugmodus, Inventarleiste,
  responsive Viewportgroesse und Seitenfehler.

## Screenshots

- [Rechenzentrum-Seitenansicht](test-results/phase1-datacenter.png)
- [Hardware-Shop](test-results/phase1-shop.png)
- [Kabelansicht](test-results/phase2-network.png)
- [Netzwerkverwaltung](test-results/phase3-network-management.png)

## Restliche Grafikpunkte

- Einzelne Hochauflosungstexturen fuer historische/isolierte Rackgeraete koennen
  spaeter ersetzt werden.
- Kabelpfade koennen in mehreren Ebenen weiter geometrisch verfeinert werden.
- Sehr kleine Viewports koennen weiterhin horizontal scrollen, statt alle Gestelle
  skaliert zu komprimieren.
