import { Assets, Texture } from 'pixi.js';
import type { Cable, DeviceInstance, GameState } from './types';
import { CATALOG } from './catalog';

export type DatacenterAssetKey =
  | 'rack'
  | 'server-1u'
  | 'server-2u'
  | 'server-4u'
  | 'switch'
  | 'router'
  | 'firewall'
  | 'patchpanel'
  | 'storage'
  | 'ups'
  | 'pdu'
  | 'cooling'
  | 'door'
  | 'floor'
  | 'cable-rj45'
  | 'cable-fiber'
  | 'cable-dac'
  | 'indicator-green'
  | 'indicator-amber'
  | 'indicator-red'
  | 'effect-spark'
  | 'effect-airflow'
  | 'effect-warning'
  | 'ui-server'
  | 'ui-network'
  | 'ui-power'
  | 'ui-temperature';

export interface AssetDefinition {
  key: DatacenterAssetKey;
  url: string;
  category: 'datacenter' | 'servers' | 'network' | 'effects' | 'indicators' | 'ui' | 'buildings' | 'decorations' | 'backgrounds';
}

export const ASSET_MANIFEST: AssetDefinition[] = [
  { key: 'rack', url: '/assets/datacenter/rack.svg', category: 'datacenter' },
  { key: 'server-1u', url: '/assets/servers/server-1u.svg', category: 'servers' },
  { key: 'server-2u', url: '/assets/servers/server-2u.svg', category: 'servers' },
  { key: 'server-4u', url: '/assets/servers/server-4u.svg', category: 'servers' },
  { key: 'switch', url: '/assets/network/switch.svg', category: 'network' },
  { key: 'router', url: '/assets/network/router.svg', category: 'network' },
  { key: 'firewall', url: '/assets/network/firewall.svg', category: 'network' },
  { key: 'patchpanel', url: '/assets/network/patchpanel.svg', category: 'network' },
  { key: 'storage', url: '/assets/network/storage.svg', category: 'network' },
  { key: 'ups', url: '/assets/network/ups.svg', category: 'network' },
  { key: 'pdu', url: '/assets/network/pdu.svg', category: 'network' },
  { key: 'cooling', url: '/assets/datacenter/cooling.svg', category: 'datacenter' },
  { key: 'door', url: '/assets/buildings/door.svg', category: 'buildings' },
  { key: 'floor', url: '/assets/backgrounds/floor.svg', category: 'backgrounds' },
  { key: 'cable-rj45', url: '/assets/network/cable-rj45.svg', category: 'network' },
  { key: 'cable-fiber', url: '/assets/network/cable-fiber.svg', category: 'network' },
  { key: 'cable-dac', url: '/assets/network/cable-dac.svg', category: 'network' },
  { key: 'indicator-green', url: '/assets/indicators/indicator-green.svg', category: 'indicators' },
  { key: 'indicator-amber', url: '/assets/indicators/indicator-amber.svg', category: 'indicators' },
  { key: 'indicator-red', url: '/assets/indicators/indicator-red.svg', category: 'indicators' },
  { key: 'effect-spark', url: '/assets/effects/spark.svg', category: 'effects' },
  { key: 'effect-airflow', url: '/assets/effects/airflow.svg', category: 'effects' },
  { key: 'effect-warning', url: '/assets/effects/warning.svg', category: 'effects' },
  { key: 'ui-server', url: '/assets/ui/icon-server.svg', category: 'ui' },
  { key: 'ui-network', url: '/assets/ui/icon-network.svg', category: 'ui' },
  { key: 'ui-power', url: '/assets/ui/icon-power.svg', category: 'ui' },
  { key: 'ui-temperature', url: '/assets/ui/icon-temperature.svg', category: 'ui' },
];

let loadingPromise: Promise<void> | null = null;

export async function loadDatacenterAssets(): Promise<void> {
  if (loadingPromise) return loadingPromise;
  loadingPromise = Promise.all(
    ASSET_MANIFEST.map(async (asset) => {
      try {
        await Assets.load(asset.url);
      } catch {
        // The Graphics fallback remains intentional for missing or blocked assets.
      }
    }),
  ).then(() => undefined);
  return loadingPromise;
}

export function getAssetTexture(key: DatacenterAssetKey): Texture | null {
  const definition = ASSET_MANIFEST.find((asset) => asset.key === key);
  if (!definition) return null;
  return (Assets.get(definition.url) as Texture | undefined) ?? null;
}

export function getAssetUrl(key: DatacenterAssetKey): string | null {
  return ASSET_MANIFEST.find((asset) => asset.key === key)?.url ?? null;
}

export interface DeviceVisualState {
  led: 'green' | 'amber' | 'red';
  fan: 'off' | 'slow' | 'normal' | 'fast';
  warning: boolean;
  sparks: boolean;
  temperature: number;
  activity: number;
}

export function getDeviceVisualState(game: GameState, device: DeviceInstance): DeviceVisualState {
  const load = Math.max(0, Math.min(100, device.load));
  const health = Math.max(0, Math.min(100, device.health));
  const coolingCount = game.devices.filter((entry) => entry.catalogId === 'cooler_4kw' && entry.status === 'online').length;
  const heatLoad = game.devices.reduce((total, entry) => {
    const watts = CATALOG[entry.catalogId]?.watts ?? 80;
    return total + watts;
  }, 0);
  const coolingEffect = coolingCount * 2200;
  const temperature = Math.max(18, Math.min(72,
    22 + (heatLoad / 1000) * 2.2 - (coolingEffect / 1000) * 0.8 + load * 0.12,
  ));
  let led: DeviceVisualState['led'] = 'green';
  if (device.status === 'offline') led = 'red';
  else if (health < 70 || temperature >= 38) led = 'amber';
  if (health < 35 || temperature >= 55) led = 'red';

  const fan: DeviceVisualState['fan'] = device.status !== 'online'
    ? 'off'
    : load >= 80
      ? 'fast'
      : load >= 45
        ? 'normal'
        : 'slow';

  return {
    led,
    fan,
    warning: led !== 'green',
    sparks: led === 'red' && (game.tick % 6 === 0),
    temperature,
    activity: load,
  };
}

export function getCableVisualState(game: GameState, cable: Cable) {
  const broken = cable.status === 'broken';
  const down = cable.status === 'down';
  const sourceLink = cable.linkSpeedMbps >= 10000;
  return {
    color: broken ? 'red' : down ? 'amber' : sourceLink ? 'green' : 'cyan',
    active: cable.status === 'up' && !game.paused,
    pulseOffset: game.tick % 12,
  };
}
