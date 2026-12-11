# Phase-2-Bericht: Physische Netzwerktechnik

## Umsetzung

- Vollständige Portmodelle für RJ45, SFP, SFP+, SFP28, QSFP und QSFP28.
- Kabelkatalog für Cat.5e, Cat.6, Cat.6a, OS2, OM3, OM4 und passives DAC.
- Kabelbestand, Kauf, Verkauf, Ersatz, Entfernung, Bezeichnung und Länge.
- Quell-Port → Kabel → Ziel-Port mit Vorschau und konkreten Fehlermeldungen.
- Verlinkte Kabelwege, Link-Geschwindigkeit, Vollduplex und Kabelzustände.
- RJ45-/SFP-Patchfelder sowie SFP28-Switch im bestehenden Gestellmodell.
- Bidirektionale Portverbindung und Topologie-Diagnose.
- Migration von Spielstand v1 auf v2 und anschließend auf v3.

## Geänderte Bereiche

- `src/types.ts`
- `src/catalog.ts`
- `src/network.ts`
- `src/store.ts`
- `src/App.tsx`
- `src/styles.css`
- Deutsche und englischfreie Browser-/Unit-Tests

## Validierung

- Unit-Tests: 58 gesamt
- Produktionsbuild: erfolgreich
- Browser-Tests: 3/3 erfolgreich

## Screenshots

- [Kabelshop](test-results/phase2-shop-cables.png)
- [Verkabeltes Netz](test-results/phase2-network.png)
- [Beschädigtes Kabel](test-results/phase2-cable-broken.png)
- [Topologie-Diagnose](test-results/phase2-diagnostics.png)
