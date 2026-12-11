import { describe, expect, it } from 'vitest';
import { CABLE_CATALOG, CABLE_CATALOG_LIST } from '../../src/catalog';
import { diagnoseTopology, validateConnection } from '../../src/network';
import { createInitialState, migrateSaveState } from '../../src/store';
import type { DeviceInstance, GameState, Port } from '../../src/types';

function port(id: string, kind: Port['kind'], maxSpeedMbps: number): Port {
  return {
    id,
    name: id,
    type: 'ethernet',
    kind,
    media: kind === 'RJ45' ? 'copper' : kind === 'QSFP' || kind === 'QSFP28' ? 'dac' : 'fiber',
    maxSpeedMbps,
    enabled: true,
    label: id,
  };
}

function device(id: string, kind: Port['kind'], maxSpeedMbps: number): DeviceInstance {
  return {
    id,
    catalogId: kind === 'RJ45' ? 'server_1u' : 'switch_sfp28_12',
    name: id,
    status: 'online',
    health: 100,
    ports: [port('p1', kind, maxSpeedMbps)],
    load: 10,
  };
}

describe('Phase 2 physical network scenarios', () => {
  it('1. publishes all seven required cable families', () => {
    expect(CABLE_CATALOG_LIST).toHaveLength(7);
    expect(Object.keys(CABLE_CATALOG)).toEqual(expect.arrayContaining([
      'cat5e', 'cat6', 'cat6a', 'os2', 'om3', 'om4', 'dac',
    ]));
  });

  it('2. accepts Cat5e on two RJ45 ports at 1 GbE', () => {
    const state = createInitialState();
    const preview = validateConnection(state, 'server-alpha', 'eth1', 'switch-core', 'eth1', 'cat5e', 3);
    expect(preview.ok).toBe(true);
    expect(preview.speedMbps).toBe(1000);
  });

  it('3. negotiates Cat6 at 10 GbE', () => {
    const state: GameState = {
      ...createInitialState(),
      devices: [device('cat6-a', 'RJ45', 10000), device('cat6-b', 'RJ45', 10000)],
      cables: [],
    };
    const preview = validateConnection(state, 'cat6-a', 'p1', 'cat6-b', 'p1', 'cat6', 5);
    expect(preview.ok).toBe(true);
    expect(preview.speedMbps).toBe(10000);
  });

  it('4. accepts Cat6a on RJ45 ports', () => {
    const state: GameState = {
      ...createInitialState(),
      devices: [device('cat6a-a', 'RJ45', 10000), device('cat6a-b', 'RJ45', 10000)],
      cables: [],
    };
    const preview = validateConnection(state, 'cat6a-a', 'p1', 'cat6a-b', 'p1', 'cat6a', 20);
    expect(preview.ok).toBe(true);
  });

  it('5. accepts OS2 fiber for SFP-family ports', () => {
    const state: GameState = {
      ...createInitialState(),
      devices: [device('sfp-a', 'SFP28', 25000), device('sfp-b', 'SFP28', 25000)],
      cables: [],
    };
    const preview = validateConnection(state, 'sfp-a', 'p1', 'sfp-b', 'p1', 'os2', 100);
    expect(preview.ok).toBe(true);
  });

  it('6. accepts OM3 fiber within the 300 m limit', () => {
    const state: GameState = {
      ...createInitialState(),
      devices: [device('om-a', 'SFP_PLUS', 10000), device('om-b', 'SFP_PLUS', 10000)],
      cables: [],
    };
    const preview = validateConnection(state, 'om-a', 'p1', 'om-b', 'p1', 'om3', 300);
    expect(preview.ok).toBe(true);
  });

  it('7. accepts OM4 fiber and 100 GbE endpoints', () => {
    const state: GameState = {
      ...createInitialState(),
      devices: [device('om4-a', 'SFP28', 100000), device('om4-b', 'SFP28', 100000)],
      cables: [],
    };
    const preview = validateConnection(state, 'om4-a', 'p1', 'om4-b', 'p1', 'om4', 400);
    expect(preview.ok).toBe(true);
  });

  it('8. accepts passive DAC for QSFP28 ports', () => {
    const state: GameState = {
      ...createInitialState(),
      devices: [device('dac-a', 'QSFP28', 100000), device('dac-b', 'QSFP28', 100000)],
      cables: [],
    };
    const preview = validateConnection(state, 'dac-a', 'p1', 'dac-b', 'p1', 'dac', 7);
    expect(preview.ok).toBe(true);
  });

  it('9. rejects copper cable on fiber ports', () => {
    const state: GameState = {
      ...createInitialState(),
      devices: [device('fiber-a', 'SFP28', 25000), device('fiber-b', 'SFP28', 25000)],
      cables: [],
    };
    expect(validateConnection(state, 'fiber-a', 'p1', 'fiber-b', 'p1', 'cat6a', 3).ok).toBe(false);
  });

  it('10. rejects cable length above catalog maximum', () => {
    const state = createInitialState();
    const preview = validateConnection(state, 'server-alpha', 'eth1', 'switch-core', 'eth1', 'cat6', 56);
    expect(preview.error).toContain('höchstens');
  });

  it('11. rejects occupied ports with concrete endpoint guidance', () => {
    const state = createInitialState();
    const preview = validateConnection(state, 'server-alpha', 'eth0', 'switch-core', 'eth0', 'cat5e', 3);
    expect(preview.error).toContain('bereits');
  });

  it('12. rejects disabled ports', () => {
    const state = createInitialState();
    state.devices = state.devices.map((device) =>
      device.id === 'server-alpha'
        ? { ...device, ports: device.ports.map((port) => port.id === 'eth1' ? { ...port, enabled: false } : port) }
        : device,
    );
    const preview = validateConnection(state, 'server-alpha', 'eth1', 'switch-core', 'eth1', 'cat5e', 3);
    expect(preview.error).toContain('deaktiviert');
  });

  it('13. rejects offline endpoints', () => {
    const state = createInitialState();
    state.devices = state.devices.map((device) =>
      device.id === 'server-alpha' ? { ...device, status: 'offline' } : device,
    );
    const preview = validateConnection(state, 'server-alpha', 'eth1', 'switch-core', 'eth1', 'cat5e', 3);
    expect(preview.error).toContain('online');
  });

  it('14. rejects source and target on the same device', () => {
    const state = createInitialState();
    expect(validateConnection(state, 'server-alpha', 'eth1', 'server-alpha', 'eth2', 'cat5e', 3).ok).toBe(false);
  });

  it('15. diagnostics report bidirectional LINK_UP state', () => {
    const state = createInitialState();
    const diagnostics = diagnoseTopology(state);
    expect(diagnostics.some((item) => item.code === 'LINK_UP')).toBe(true);
  });

  it('16. diagnostics report cable breaks', () => {
    const state = createInitialState();
    state.cables = state.cables.map((cable) => ({ ...cable, status: 'broken', linkSpeedMbps: 0 }));
    const diagnostics = diagnoseTopology(state);
    expect(diagnostics.some((item) => item.code === 'CABLE_BREAK')).toBe(true);
  });

  it('17. migrates a Phase 1 v1 save while preserving installed devices', () => {
    const v1 = createInitialState();
    v1.version = 1;
    (v1 as GameState & { cableInventory?: unknown }).cableInventory = undefined;
    v1.devices = v1.devices.map((device) => ({
      ...device,
      ports: device.ports.map(({ kind: _kind, media: _media, maxSpeedMbps: _speed, enabled: _enabled, label: _label, ...port }) => port),
    })) as DeviceInstance[];
    v1.cables = v1.cables.map(({ catalogId: _catalog, label: _label, lengthM: _length, status: _status, linkSpeedMbps: _speed, linkDuplex: _duplex, ...cable }) => cable) as typeof v1.cables;
    const migrated = migrateSaveState(v1, 1);
    expect(migrated?.version).toBe(3);
    expect(migrated?.devices).toHaveLength(3);
    expect(migrated?.devices.find((device) => device.id === 'rack-main')).toBeDefined();
    expect(migrated?.cableInventory.length).toBeGreaterThan(0);
  });
});
