# Rechenzentrums-Assets

Diese Assets sind modulare SVG-Sprites für die bestehende PixiJS-Seitenansicht.
Sie dienen als kleine, wiederverwendbare Grafikelemente und ersetzen kein Zustandssystem.

- `datacenter/`: Gestell und Kühlung
- `servers/`: 1-HE-, 2-HE- und 4-HE-Serverfronten
- `network/`: Switches, Router, Firewalls, Patchfelder, Speicher, USV/PDU und Kabel
- `effects/`: Lüfter-, Funken-, Warn- und Luftstromeffekte
- `indicators/`: Grün-, Gelb- und Rotindikatoren
- `ui/`: Server-, Netz-, Strom- und Temperaturicons
- `buildings/`: Türen und Gebäudeelemente
- `decorations/`: Verkleidung, Leitungen und Lüftungsgitter
- `backgrounds/`: modulare Boden- und Hintergrunddetails

Der Asset-Manager lädt diese Dateien über Pixi `Assets`. Wenn eine Datei nicht geladen
werden kann, bleibt das bestehende Grafikraster als deterministischer Fallback sichtbar.
