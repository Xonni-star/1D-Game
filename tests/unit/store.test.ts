import { beforeEach, describe, expect, it } from 'vitest';
import { canPlaceInRack, canPlaceRack, createInitialState, useGameStore } from '../../src/store';
import { LOCALE, LANGUAGE_STORAGE_KEY, de } from '../../src/i18n';
import { CATALOG } from '../../src/catalog';
import { ASSET_MANIFEST, getAssetUrl, getCableVisualState, getDeviceVisualState } from '../../src/asset-manager';
import { SCENE_CONFIG } from '../../src/renderer-config';

describe('Phase 1 rack and placement rules', () => {
  it('uses the German-only locale and exposes the persistence key', () => {
    expect(LOCALE).toBe('de-DE');
    expect(LANGUAGE_STORAGE_KEY).toBe('datacenter-manager-language');
    expect(de.datacenter).toBe('Rechenzentrum');
    expect(de.saveSlots).toBe('Speicherplätze');
  });

  beforeEach(() => {
    useGameStore.getState().newGame();
  });

  it('loads a playable demo seed', () => {
    const state = createInitialState();
    expect(state.cash).toBeGreaterThan(0);
    expect(state.devices.filter((device) => device.catalogId === 'rack_42u')).toHaveLength(1);
    expect(state.devices.filter((device) => device.catalogId === 'server_1u')).toHaveLength(1);
    expect(state.devices.filter((device) => device.catalogId === 'switch_24p')).toHaveLength(1);
    expect(state.cables).toHaveLength(1);
  });

  it('rejects occupied rack positions and accepts open positions', () => {
    const state = createInitialState();
    expect(canPlaceRack(state, 2, 2)).toContain('belegt');
    expect(canPlaceRack(state, 5, 4)).toBeNull();
  });

  it('rejects rack-unit overlap', () => {
    const state = createInitialState();
    expect(canPlaceInRack(state, 'rack-main', 'server_1u', 37)).toContain('überlappen');
    expect(canPlaceInRack(state, 'rack-main', 'server_2u', 39)).toContain('überlappen');
  });

  it('allows a valid server mount and reserves rack units', () => {
    const state = createInitialState();
    expect(canPlaceInRack(state, 'rack-main', 'server_2u', 34)).toBeNull();
  });

  it('rejects floor placement outside the 12 by 8 grid', () => {
    const state = createInitialState();
    expect(canPlaceRack(state, 12, 4)).toContain('Außerhalb');
    expect(canPlaceRack(state, 4, 8)).toContain('Außerhalb');
  });

  it('buys hardware and moves it into inventory', () => {
    const store = useGameStore.getState();
    const startingCash = store.game.cash;
    expect(store.buyItem('switch_24p')).toBe(true);
    expect(useGameStore.getState().game.cash).toBe(startingCash - 900);
    expect(useGameStore.getState().game.inventory).toContain('switch_24p');
  });

  it('rejects cable connections with occupied ports', () => {
    const store = useGameStore.getState();
    expect(store.addCable('server-alpha', 'eth0', 'switch-core', 'eth0')).toBe(false);
  });

  it('offers 3U and 4U servers and infrastructure categories', () => {
    expect(CATALOG.server_3u?.units).toBe(3);
    expect(CATALOG.server_4u?.units).toBe(4);
    expect(CATALOG.router_1u?.category).toBe('router');
    expect(CATALOG.firewall_1u?.category).toBe('firewall');
    expect(CATALOG.storage_4u?.category).toBe('storage');
    expect(CATALOG.pdu_1u?.category).toBe('pdu');
  });

  it('buys multiple hardware items with one balance transaction', () => {
    const store = useGameStore.getState();
    const startingCash = store.game.cash;
    expect(store.buyItemQuantity('server_3u', 2)).toBe(true);
    const state = useGameStore.getState().game;
    expect(state.cash).toBe(startingCash - CATALOG.server_3u.price * 2);
    expect(state.inventory.filter((id) => id === 'server_3u')).toHaveLength(2);
  });

  it('pauses, resumes and changes simulation speed', () => {
    const store = useGameStore.getState();
    store.togglePause();
    expect(useGameStore.getState().game.paused).toBe(true);
    store.setSimulationSpeed(4);
    expect(useGameStore.getState().game.speed).toBe(4);
    store.togglePause();
    expect(useGameStore.getState().game.paused).toBe(false);
  });

  it('renames, restarts, repairs and configures a server', () => {
    const store = useGameStore.getState();
    store.renameDevice('server-alpha', 'Alpha-Produktiv');
    store.restartDevice('server-alpha');
    store.repairDevice('server-alpha');
    store.configureDevice('server-alpha');
    const state = useGameStore.getState().game;
    expect(state.devices.find((device) => device.id === 'server-alpha')?.name).toBe('Alpha-Produktiv');
    expect(state.devices.find((device) => device.id === 'server-alpha')?.health).toBe(100);
    expect(state.devices.find((device) => device.id === 'server-alpha')?.status).toBe('online');
  });

  it('moves a rack only to an open floor position', () => {
    const store = useGameStore.getState();
    expect(store.moveRack('rack-main', 5, 4)).toBe(true);
    expect(useGameStore.getState().game.devices.find((device) => device.id === 'rack-main')?.rackX).toBe(5);
  });

  it('supports undo for suitable build actions', () => {
    const store = useGameStore.getState();
    const before = store.game.inventory.length;
    expect(store.placeRack(5, 4)).toBe(true);
    expect(useGameStore.getState().undoStack.length).toBeGreaterThan(0);
    useGameStore.getState().undoLastAction();
    expect(useGameStore.getState().game.inventory.length).toBe(before);
  });

  it('creates and removes real routing entries', () => {
    const store = useGameStore.getState();
    store.upsertRoute({
      id: 'route-test',
      deviceId: 'switch-core',
      destination: '10.30.0.0/24',
      nextHop: '10.10.10.1',
      metric: 10,
      protocol: 'static',
    });
    expect(useGameStore.getState().game.network.routes.some((route) => route.id === 'route-test')).toBe(true);
    useGameStore.getState().removeRoute('route-test');
    expect(useGameStore.getState().game.network.routes.some((route) => route.id === 'route-test')).toBe(false);
  });

  it('adds and toggles a real firewall rule', () => {
    const store = useGameStore.getState();
    store.upsertFirewallRule({
      id: 'fw-test',
      enabled: true,
      action: 'deny',
      source: '10.30.0.0/24',
      destination: '10.10.10.0/24',
      protocol: 'icmp',
    });
    const rule = useGameStore.getState().game.network.firewallRules.find((entry) => entry.id === 'fw-test');
    expect(rule?.enabled).toBe(true);
    useGameStore.getState().upsertFirewallRule({ ...rule!, enabled: false });
    expect(useGameStore.getState().game.network.firewallRules.find((entry) => entry.id === 'fw-test')?.enabled).toBe(false);
  });

  it('registers modular rack, server, network and effect assets', () => {
    expect(ASSET_MANIFEST.length).toBeGreaterThanOrEqual(20);
    expect(getAssetUrl('rack')).toBe('/assets/datacenter/rack.svg');
    expect(getAssetUrl('server-1u')).toBe('/assets/servers/server-1u.svg');
    expect(getAssetUrl('switch')).toBe('/assets/network/switch.svg');
    expect(getAssetUrl('indicator-red')).toBe('/assets/indicators/indicator-red.svg');
  });

  it('derives device LED, fan and warning state from simulation values', () => {
    const state = createInitialState();
    const server = state.devices.find((device) => device.id === 'server-alpha')!;
    const healthy = getDeviceVisualState(state, server);
    expect(healthy.led).toBe('green');
    const faultState = {
      ...state,
      devices: state.devices.map((device) =>
        device.id === server.id ? { ...device, health: 20, status: 'offline' as const, load: 95 } : device,
      ),
    };
    const fault = getDeviceVisualState(faultState, faultState.devices.find((device) => device.id === server.id)!);
    expect(fault.led).toBe('red');
    expect(fault.fan).toBe('off');
  });

  it('derives cable color and activity from real cable status', () => {
    const state = createInitialState();
    const up = getCableVisualState(state, state.cables[0]);
    expect(up.active).toBe(true);
    expect(up.color).toBe('cyan');
    const broken = getCableVisualState(state, { ...state.cables[0], status: 'broken' });
    expect(broken.active).toBe(false);
    expect(broken.color).toBe('red');
  });

  it('uses a larger central rack and viewport renderer configuration', () => {
    expect(SCENE_CONFIG.worldWidth).toBeGreaterThanOrEqual(1600);
    expect(SCENE_CONFIG.worldHeight).toBeGreaterThanOrEqual(720);
    expect(SCENE_CONFIG.rackWidth).toBeGreaterThanOrEqual(200);
    expect(SCENE_CONFIG.rackHeight).toBeGreaterThanOrEqual(420);
    expect(SCENE_CONFIG.rackSlots).toHaveLength(4);
    expect(SCENE_CONFIG.unitHeight).toBeGreaterThan(8);
    expect(SCENE_CONFIG.defaultScale).toBeGreaterThan(0);
  });
});
