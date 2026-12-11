# DATACENTER MANAGER - 1D

Ein deutschsprachiges Browser-Spiel zur Verwaltung eines Rechenzentrums. Die Oberfläche,
Hardwarelisten, Meldungen, Netzwerkwerkzeuge, Terminalausgaben und Spielstände sind auf
Deutsch. Die Standardsprache ist dauerhaft `de-DE`.

## Enthaltene Bereiche

- 12 Bereiche: Rechenzentrum, Shop, Inventar, Netzwerk, Server, Speicher, Überwachung,
  Kunden, Forschung, Ereignisse, Terminal und Spielstände.
- PixiJS-Anlagenraster mit Gestellplatzierung und Kollisionsprüfung.
- Hardware- und Kabelshop mit verkaufsfähigem Inventar.
- Physische Ethernet-/Glasfaser-/DAC-Verbindungen mit Kompatibilitätsprüfung.
- Schnittstellen, IPv4/IPv6, Subnetze, VLANs, DHCP, DNS, ARP/NDP, Routing und Diagnose.
- Terminalbefehle für Ping, Traceroute, DNS, ARP, VLAN, MAC, DHCP und Konfiguration.
- Drei IndexedDB-Speicherplätze, Automatisches Speichern, Export/Import und v3-Save-Migration.

## Visuelle Seitenansicht

- Detaillierte PixiJS-Seitenansicht mit realistischen Gestellen, 1-/2-/3-/4-HE-Fronten,
  Lüfter-, LED-, Port-, Kabelkanal-, Kühl-, Tür-, Licht- und Schattenelementen.
- Auswahl, Kontextmenü, Neustart, Reparatur, Konfiguration, Umbenennung und Stilllegung.
- Inventar per Drag-and-Drop in freie Gestellpositionen.
- Mausrad-Zoom, Kameraverschiebung, Werkzeugleisten-Zoom, Pause/Geschwindigkeit und Undo.
- Logische Netzübersicht auf dem realen Engine-Zustand mit Klick auf die Rechenzentrumposition.
- Professioneller Rahmen mit Statusleiste, Seitenleiste, Weltansicht, Objektinspektor und Ereignisleiste.

## Start

```bash
npm install
npm run dev
```

Die lokale Adresse lautet standardmäßig `http://127.0.0.1:4173`.

## Tests

```bash
npm test
npm run build
npm run test:e2e
```

Die Browser-Tests prüfen deutsche Beschriftungen und die dauerhafte Speicherung der Sprache.

## Bekannte Grenzen

- IPv6 ist vollständig in Daten und Validierung abgebildet, aber IPv4-Ping besitzt die
  vollständigere Paketstrecke.
- DHCP-Leases laufen noch nicht über einen echten Echtzeittakt ab.
- Das Netzwerk bietet ICMP-/Firewall-Hooks; ein vollständiges zustandsbehaftetes
  TCP/UDP-Regelwerk gehört zu einer späteren Phase.
- Speicher, virtuelle Maschinen, Strom/Kühlung, Wirtschaft und Ereignisse bleiben
  durch die bereits dokumentierten offenen Aufgaben begrenzt.
