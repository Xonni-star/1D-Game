# Phase-3-Bericht: Netzwerksimulation

## Umsetzung

- Unabhängige `NetworkEngine`-Architektur für IPv4/IPv6, Subnetze, VLAN, DHCP, DNS,
  ARP/NDP, MAC-Lernen, Routen, Paketereignisse und Firewall-Hooks.
- IPv4-/IPv6-Validierung, CIDR-Rechner und Subnetzaufteilung.
- Zugriffstrunk-/Natives-VLAN-Konfiguration auf realen installierten Geräten.
- DHCP-DISCOVER/OFFER/REQUEST/ACK/DECLINE/RELEASE/RENEW, Reservierungen und Erschöpfung.
- DNS A/AAAA/CNAME/MX/PTR/TXT/NS mit Zwischenspeicher und Negativantworten.
- Echt simulierbare Ping-, Traceroute-, nslookup-, ARP-, MAC-, Route-, DHCP- und
  Laufkonfigurationsbefehle.
- Zentrales Netzwerkverwaltungsfenster mit IP, VLAN, DHCP, DNS und Diagnose.
- Spielstand v3 mit Migration älterer v1/v2-Spielstände.

## Architektur

- `src/network-engine.ts`: unabhängige Netzwerk- und Protokollsimulation.
- `src/network.ts`: bestehende physische Kabel-/Port-Kompatibilität.
- `src/types.ts`: alle Netzwerk- und Paketdaten.
- `src/store.ts`: Zustand, Speicherung und Migration.
- `src/App.tsx`: deutsche Managementoberfläche und Terminaleingabe.

## Validierung

- Unit-Tests: 58 gesamt
- Produktionsbuild: erfolgreich
- Chromium-Browserfluss: 3/3 erfolgreich
- Deutsche Sprache und `de-DE`-HTML-Sprache geprüft
- Lokales `datacenter-manager-language=de` geprüft und nach Reload bestätigt

## Screenshots

- [Netzwerkverwaltung](test-results/phase3-network-management.png)
- [Netzwerkdiagnose](test-results/phase3-diagnostics.png)
- [Netzwerkterminal](test-results/phase3-terminal.png)

## Bekannte Grenzen

- IPv6 ist modelliert; die IPv4-Paketstrecke ist vollständiger.
- DHCP-Ablauf wird noch nicht über einen Echtzeittakt ausgeführt.
- Firewall-Hooks sind für ICMP vorbereitet; kein vollständiger zustandsbehafteter
  TCP/UDP-Paketfilter.
- MAC-/ARP-Lernen ist ereignisbasiert statt kontinuierlich in einem eigenen Tick.
