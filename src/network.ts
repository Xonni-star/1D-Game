import { CABLE_CATALOG } from './catalog';
import type {
  CableCatalogItem,
  Cable,
  DeviceInstance,
  GameState,
  Port,
  PortKind,
  PortMedia,
} from './types';

export interface ConnectionPreview {
  ok: boolean;
  error: string;
  speedMbps: number;
  duplex: 'full';
  cableId: string;
}

export function mediaForPort(kind: PortKind): PortMedia {
  if (kind === 'RJ45') return 'copper';
  if (kind === 'QSFP' || kind === 'QSFP28') return 'dac';
  return 'fiber';
}

export function getPortKind(
  kind: PortKind | undefined,
): PortKind {
  return kind ?? 'RJ45';
}

export function validateConnection(
  state: GameState,
  aDeviceId: string,
  aPortId: string,
  bDeviceId: string,
  bPortId: string,
  cableCatalogId: string,
  lengthM: number,
): ConnectionPreview {
  const failed = (error: string, cableId = cableCatalogId): ConnectionPreview => ({
    ok: false,
    error,
    speedMbps: 0,
    duplex: 'full',
    cableId,
  });

  if (aDeviceId === bDeviceId) return failed('Quelle und Ziel müssen verschiedene Geräte sein.');
  const cable = CABLE_CATALOG[cableCatalogId];
  if (!cable) return failed('Unbekannter Kabelkatalogeintrag.');
  if (!Number.isFinite(lengthM) || lengthM <= 0) return failed('Die Kabellänge muss größer als null sein.');
  if (lengthM > cable.maxLengthM) {
    return failed(`${cable.name} unterstützt höchstens ${cable.maxLengthM} m.`);
  }

  const deviceA = state.devices.find((device) => device.id === aDeviceId);
  const deviceB = state.devices.find((device) => device.id === bDeviceId);
  if (!deviceA || !deviceB) return failed('Ein oder beide Endpunkte existieren nicht mehr.');
  if (deviceA.status !== 'online' || deviceB.status !== 'online') {
    return failed('Beide Endpunkte müssen online sein.');
  }

  const portA = deviceA.ports.find((port) => port.id === aPortId);
  const portB = deviceB.ports.find((port) => port.id === bPortId);
  if (!portA || !portB) return failed('Wähle einen gültigen Quell- und Ziel-Port.');
  if (!portA.enabled || !portB.enabled) return failed('Ein oder beide Ports sind deaktiviert.');

  const occupied = state.cables.some((cableEntry) =>
    (cableEntry.a.deviceId === aDeviceId && cableEntry.a.portId === aPortId) ||
    (cableEntry.b.deviceId === aDeviceId && cableEntry.b.portId === aPortId) ||
    (cableEntry.a.deviceId === bDeviceId && cableEntry.a.portId === bPortId) ||
    (cableEntry.b.deviceId === bDeviceId && cableEntry.b.portId === bPortId),
  );
  if (occupied) return failed('Auf einem oder beiden Ports liegt bereits ein physisches Kabel.');

  if (mediaForPort(portA.kind) !== cable.media ||
      mediaForPort(portB.kind) !== cable.media) {
    return failed(`Das Medium ${cable.media} von ${cable.name} ist nicht mit den Ports ${portA.kind}/${portB.kind} kompatibel.`);
  }
  if (!cable.connectors.includes(portA.kind as never) ||
      !cable.connectors.includes(portB.kind as never)) {
    return failed(`Die Stecker von ${cable.name} passen nicht zu ${portA.kind} und ${portB.kind}.`);
  }

  const speedMbps = Math.min(portA.maxSpeedMbps, portB.maxSpeedMbps, cable.maxSpeedMbps);
  if (speedMbps <= 0) return failed('Die ausgewählten Ports können keine positive Verbindungsgeschwindigkeit aushandeln.');

  return {
    ok: true,
    error: `${portA.kind} ↔ ${portB.kind}: ausgehandelt ${formatSpeed(speedMbps)}, Vollduplex.`,
    speedMbps,
    duplex: 'full',
    cableId: cable.id,
  };
}

export function formatSpeed(speedMbps: number): string {
  if (speedMbps >= 1000) {
    const gbps = speedMbps / 1000;
    return `${Number.isInteger(gbps) ? gbps : gbps.toFixed(1)} Gbit/s`;
  }
  return `${speedMbps} Mbit/s`;
}

export interface TopologyDiagnostic {
  severity: 'ok' | 'warning' | 'error';
  code: string;
  message: string;
  cableId?: string;
  deviceId?: string;
  portId?: string;
}

export function diagnoseTopology(state: GameState): TopologyDiagnostic[] {
  const diagnostics: TopologyDiagnostic[] = [];
  const connectionMap = new Map<string, Cable>();

  for (const cable of state.cables) {
    connectionMap.set(`${cable.a.deviceId}:${cable.a.portId}`, cable);
    connectionMap.set(`${cable.b.deviceId}:${cable.b.portId}`, cable);

    const deviceA = state.devices.find((device) => device.id === cable.a.deviceId);
    const deviceB = state.devices.find((device) => device.id === cable.b.deviceId);
    const portA = deviceA?.ports.find((port) => port.id === cable.a.portId);
    const portB = deviceB?.ports.find((port) => port.id === cable.b.portId);

    if (!deviceA || !deviceB || !portA || !portB) {
      diagnostics.push({
        severity: 'error',
        code: 'ORPHANED_ENDPOINT',
        message: `${cable.label} hat einen fehlenden Geräte- oder Port-Endpunkt.`,
        cableId: cable.id,
      });
      continue;
    }
    if (!portA.enabled || !portB.enabled) {
      diagnostics.push({
        severity: 'warning',
        code: 'PORT_DISABLED',
        message: `${cable.label} ist ausgefallen, weil ein Endpunkt-Port deaktiviert ist.`,
        cableId: cable.id,
      });
      continue;
    }
    if (deviceA.status !== 'online' || deviceB.status !== 'online') {
      diagnostics.push({
        severity: 'warning',
        code: 'DEVICE_OFFLINE',
        message: `${cable.label} ist ausgefallen, weil ein Endpunkt offline ist.`,
        cableId: cable.id,
      });
      continue;
    }
    if (cable.status === 'broken') {
      diagnostics.push({
        severity: 'error',
        code: 'CABLE_BREAK',
        message: `${cable.label} ist beschädigt und hat keinen Verbindungszustand.`,
        cableId: cable.id,
      });
      continue;
    }
    if (cable.status === 'down') {
      diagnostics.push({
        severity: 'warning',
        code: 'LINK_DOWN',
        message: `${cable.label} ist administrativ deaktiviert.`,
        cableId: cable.id,
      });
      continue;
    }
    diagnostics.push({
      severity: 'ok',
      code: 'LINK_UP',
      message: `${cable.label}: ${formatSpeed(cable.linkSpeedMbps)} Vollduplex.`,
      cableId: cable.id,
    });
  }

  for (const device of state.devices) {
    for (const port of device.ports) {
      if (!port.enabled) {
        diagnostics.push({
          severity: 'warning',
          code: 'PORT_DISABLED',
          message: `${device.name} ${port.label || port.name} ist administrativ deaktiviert.`,
          deviceId: device.id,
          portId: port.id,
        });
      }
      if (port.connectedTo) {
        const reverse = connectionMap.get(`${port.connectedTo.deviceId}:${port.connectedTo.portId}`);
        if (!reverse) {
          diagnostics.push({
            severity: 'error',
            code: 'UNIDIRECTIONAL_CONNECTION',
            message: `${device.name} ${port.label || port.name} verweist auf einen fehlenden Gegenendpunkt.`,
            deviceId: device.id,
            portId: port.id,
          });
        }
      }
    }
  }

  if (diagnostics.length === 0) {
    diagnostics.push({
      severity: 'ok',
      code: 'NO_LINKS',
      message: 'Derzeit sind keine physischen Verbindungen installiert.',
    });
  }
  return diagnostics;
}
