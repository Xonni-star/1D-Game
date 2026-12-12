import { create } from 'zustand';
import { get as idbGet, set as idbSet, del, keys } from 'idb-keyval';
import { CATALOG, CABLE_CATALOG } from './catalog';
import { diagnoseTopology, validateConnection, formatSpeed, mediaForPort } from './network';
import { createInitialNetworkState, NetworkEngine } from './network-engine';
import { de } from './i18n';
import type {
  CatalogItem,
  GameState,
  SaveEnvelope,
  DeviceInstance,
  Cable,
  Port,
  NetworkState,
  InterfaceConfig,
  VLANConfig,
  DHCPPool,
  DNSRecord,
  DNSRecordType,
  FirewallRule,
  RouteEntry,
} from './types';

export const SAVE_VERSION = 3;

export interface Store {
  game: GameState;
  notice: string;
  activeArea: string;
  savedSlots: number[];
  undoStack: GameState[];
  newGame: () => void;
  setNotice: (notice: string) => void;
  setActiveArea: (area: string) => void;
  setAutoSave: (enabled: boolean) => void;
  advanceTick: () => void;
  togglePause: () => void;
  setSimulationSpeed: (speed: 1 | 2 | 4) => void;
  undoLastAction: () => void;
  updateNetworkState: (network: NetworkState) => void;
  upsertInterface: (config: InterfaceConfig) => void;
  upsertVlan: (vlan: VLANConfig) => void;
  upsertDhcpPool: (pool: DHCPPool) => void;
  addDnsRecord: (zoneName: string, record: DNSRecord) => void;
  upsertFirewallRule: (rule: FirewallRule) => void;
  upsertRoute: (route: RouteEntry) => void;
  removeRoute: (routeId: string) => void;
  runDhcpAction: (action: 'discover' | 'request' | 'renew' | 'release' | 'decline', poolId: string, mac: string, ip?: string, hostname?: string) => string;
  runNetworkCommand: (command: string) => string;
  diagnoseNetwork: () => void;
  buyItem: (catalogId: string) => boolean;
  buyItemQuantity: (catalogId: string, count: number) => boolean;
  buyCableQuantity: (catalogId: string, count: number, lengthM: number) => boolean;
  buyCable: (catalogId: string, lengthM: number, label: string) => boolean;
  sellCable: (inventoryId: string) => void;
  sellInventoryItem: (inventoryId: string) => void;
  placeRack: (x: number, y: number) => boolean;
  placeDevice: (inventoryId: string, rackId: string, unitStart: number) => boolean;
  decommissionDevice: (deviceId: string) => void;
  restartDevice: (deviceId: string) => void;
  repairDevice: (deviceId: string) => void;
  configureDevice: (deviceId: string) => void;
  renameDevice: (deviceId: string, name: string) => void;
  renameRack: (rackId: string, name: string) => void;
  moveRack: (rackId: string, x: number, y: number) => boolean;
  setSelectedDevice: (deviceId?: string) => void;
  setDeviceStatus: (deviceId: string, status: 'online' | 'offline') => void;
  setPlacementMode: (mode?: 'rack') => void;
  addCable: (aDeviceId: string, aPortId: string, bDeviceId: string, bPortId: string, catalogId?: string, lengthM?: number, label?: string) => boolean;
  removeCable: (cableId: string) => void;
  replaceCable: (cableId: string, catalogId: string, lengthM: number, label: string) => boolean;
  updateCableLabel: (cableId: string, label: string) => void;
  setCableLength: (cableId: string, lengthM: number) => boolean;
  breakCable: (cableId: string) => void;
  repairCable: (cableId: string) => void;
  setPortEnabled: (deviceId: string, portId: string, enabled: boolean) => void;
  setPortLabel: (deviceId: string, portId: string, label: string) => void;
  saveSlot: (slot: number) => Promise<boolean>;
  loadSlot: (slot: number) => Promise<boolean>;
  deleteSlot: (slot: number) => Promise<void>;
  refreshSlots: () => Promise<void>;
  exportSave: () => void;
  importSave: (text: string) => boolean;
  resetPlacement: () => void;
}

function makePorts(catalogId: string, deviceId: string): DeviceInstance['ports'] {
  const item = CATALOG[catalogId];
  const kind = item.portKinds?.[0] ?? 'RJ45';
  const media = mediaForPort(kind);
  const maxSpeedMbps = item.portMaxSpeedMbps ?? (kind === 'RJ45' ? 1000 : 10000);
  return Array.from({ length: item.ports }, (_, index) => ({
    id: `eth${index}`,
    name: index === 0 ? 'MGMT' : `ETH${index}`,
    type: 'ethernet' as const,
    kind,
    media,
    maxSpeedMbps,
    enabled: true,
    label: index === 0 ? 'MGMT' : `ETH${index}`,
  }));
}

export function createInitialState(): GameState {
  const rack: DeviceInstance = {
    id: 'rack-main',
    catalogId: 'rack_42u',
    name: 'Gestell A1',
    status: 'online',
    health: 100,
    rackX: 2,
    rackY: 2,
    ports: [],
    load: 28,
  };
  const switchDevice: DeviceInstance = {
    id: 'switch-core',
    catalogId: 'switch_24p',
    name: 'Kernswitch 01',
    status: 'online',
    health: 100,
    rackId: 'rack-main',
    unitStart: 39,
    ports: makePorts('switch_24p', 'switch-core'),
    load: 18,
  };
  const server: DeviceInstance = {
    id: 'server-alpha',
    catalogId: 'server_1u',
    name: 'Rechner Alpha',
    status: 'online',
    health: 100,
    rackId: 'rack-main',
    unitStart: 37,
    ports: makePorts('server_1u', 'server-alpha'),
    load: 42,
    ip: '10.10.10.11',
  };
  switchDevice.ports[0].connectedTo = { deviceId: 'server-alpha', portId: 'eth0' };
  server.ports[0].connectedTo = { deviceId: 'switch-core', portId: 'eth0' };
  const state: GameState = {
    version: SAVE_VERSION,
    name: 'Metro-01',
    day: 1,
    tick: 0,
    cash: 50000,
    reputation: 40,
    research: 0,
    devices: [rack, switchDevice, server],
    inventory: ['rack_42u', 'server_1u', 'server_2u'],
    cables: [{
      id: 'seed-cable',
      a: { deviceId: 'server-alpha', portId: 'eth0' },
      b: { deviceId: 'switch-core', portId: 'eth0' },
      type: 'ethernet',
      catalogId: 'cat5e',
      label: 'MGMT-1',
      lengthM: 3,
      status: 'up',
      linkSpeedMbps: 1000,
      linkDuplex: 'full',
    }],
    cableInventory: [
      { id: 'cable-stock-1', catalogId: 'cat5e', label: 'Cat.5e-Ersatz', lengthM: 3 },
      { id: 'cable-stock-2', catalogId: 'cat6', label: 'Cat.6-Ersatz', lengthM: 5 },
      { id: 'cable-stock-3', catalogId: 'cat6a', label: 'Cat.6a-Ersatz', lengthM: 10 },
      { id: 'cable-stock-4', catalogId: 'om3', label: 'OM3-Ersatz', lengthM: 20 },
      { id: 'cable-stock-5', catalogId: 'dac', label: 'DAC-Ersatz', lengthM: 3 },
    ],
    rackCount: 1,
    autoSave: true,
    eventLog: ['Neuer Standort Metro-01 wurde initialisiert.', 'Kernswitch 01 und Rechner Alpha sind online.'],
    network: {} as GameState['network'],
    paused: false,
    speed: 1,
  };
  state.network = createInitialNetworkState(state);
  return state;
}

export function canPlaceRack(state: GameState, x: number, y: number): string | null {
  if (x < 0 || y < 0 || x > 11 || y > 7) return 'Außerhalb des Rechenzentrumsbodens.';
  const occupied = state.devices.some(
    (device) => CATALOG[device.catalogId]?.category === 'rack' &&
      device.rackX === x && device.rackY === y,
  );
  return occupied ? 'Diese Bodenposition ist bereits belegt.' : null;
}

export function canPlaceInRack(
  state: GameState,
  rackId: string,
  catalogId: string,
  unitStart: number,
): string | null {
  const rack = state.devices.find((device) => device.id === rackId);
  const item = CATALOG[catalogId];
  if (!rack || CATALOG[rack.catalogId]?.category !== 'rack') return 'Wähle ein gültiges Gestell.';
  if (!item?.rackable) return 'Diese Hardware kann nicht in ein Gestell eingebaut werden.';
  if (unitStart < 1 || unitStart + item.units - 1 > 42) return 'Der HE-Bereich liegt außerhalb des Gestells.';
  const unitEnd = unitStart + item.units - 1;
  const overlap = state.devices.some((device) => {
    if (device.rackId !== rackId || device.unitStart === undefined) return false;
    const mounted = CATALOG[device.catalogId];
    if (!mounted) return false;
    const deviceEnd = device.unitStart + mounted.units - 1;
    return unitStart <= deviceEnd && unitEnd >= device.unitStart;
  });
  return overlap ? `Die HE-Positionen ${unitStart}-${unitEnd} überlappen eingebaute Hardware.` : null;
}

export function migrateSaveState(raw: unknown, sourceVersion = 1): GameState | null {
  if (!raw || typeof raw !== 'object') return null;
  const candidate = raw as Partial<GameState>;
  if (!Array.isArray(candidate.devices) || !Array.isArray(candidate.inventory) ||
      !Array.isArray(candidate.cables) || !Array.isArray(candidate.eventLog)) return null;
  if (typeof candidate.cash !== 'number' || typeof candidate.version !== 'number') return null;
  const migratedDevices = candidate.devices.map((device) => {
    const item = CATALOG[device.catalogId];
    const kind = item?.portKinds?.[0] ?? 'RJ45';
    const media = mediaForPort(kind);
    const maxSpeedMbps = item?.portMaxSpeedMbps ?? (kind === 'RJ45' ? 1000 : 10000);
    return {
      ...device,
      ports: device.ports.map((port, index) => ({
        ...port,
        kind: port.kind ?? kind,
        media: port.media ?? media,
        maxSpeedMbps: port.maxSpeedMbps ?? maxSpeedMbps,
        enabled: port.enabled ?? true,
        label: port.label ?? port.name ?? `Port ${index + 1}`,
      })),
    };
  });
  const migratedCables = candidate.cables.map((cable, index) => ({
    ...cable,
    catalogId: cable.catalogId ?? 'cat5e',
    label: cable.label ?? `Kabel ${index + 1}`,
    lengthM: cable.lengthM ?? 3,
    status: cable.status ?? 'up',
    linkSpeedMbps: cable.linkSpeedMbps ?? 1000,
    linkDuplex: cable.linkDuplex ?? 'full',
  })) as Cable[];
  const cableInventory = Array.isArray(candidate.cableInventory)
    ? candidate.cableInventory
    : [
        { id: 'migrated-cat5e', catalogId: 'cat5e', label: 'Migrierter Cat.5e-Ersatz', lengthM: 3 },
        { id: 'migrated-cat6', catalogId: 'cat6', label: 'Migrierter Cat.6-Ersatz', lengthM: 5 },
      ];
  const migratedNetwork = candidate.network && typeof candidate.network === 'object'
    ? { ...candidate.network, version: 3 }
    : createInitialNetworkState({
        ...candidate,
        network: {} as GameState['network'],
      } as GameState);
  return {
    ...candidate,
    version: SAVE_VERSION,
    devices: migratedDevices,
    cables: migratedCables,
    cableInventory,
    network: migratedNetwork,
    paused: typeof candidate.paused === 'boolean' ? candidate.paused : false,
    speed: candidate.speed === 2 || candidate.speed === 4 ? candidate.speed : 1,
  } as GameState;
}

export const useGameStore = create<Store>((set, get) => ({
  game: createInitialState(),
  notice: 'Phase-1-Teststand geladen: Gestell, Switch und Computeserver sind bereit.',
  activeArea: de.datacenter,
  savedSlots: [],
  undoStack: [],

  newGame: () => set({
    game: createInitialState(),
    notice: 'Neues Rechenzentrum Metro-01 wurde erstellt.',
  }),
  setNotice: (notice) => set({ notice }),
  setActiveArea: (activeArea) => set({ activeArea }),
  setAutoSave: (enabled) => set((store) => ({
    game: { ...store.game, autoSave: enabled },
    notice: `Automatisches Speichern ${enabled ? 'aktiviert' : 'deaktiviert'}.`,
  })),
  advanceTick: () => set((store) => {
    if (store.game.paused) return {};
    return {
      game: { ...store.game, tick: store.game.tick + store.game.speed },
    };
  }),
  togglePause: () => set((store) => ({
    game: { ...store.game, paused: !store.game.paused },
    notice: store.game.paused ? 'Simulation fortgesetzt.' : 'Simulation angehalten.',
  })),
  setSimulationSpeed: (speed) => set((store) => ({
    game: { ...store.game, speed },
    notice: `Simulationsgeschwindigkeit ${speed}×.`,
  })),
  undoLastAction: () => set((store) => {
    const previous = store.undoStack.at(-1);
    if (!previous) {
      return { notice: 'Keine Aktion zum Rückgängig machen.' };
    }
    return {
      game: previous,
      undoStack: store.undoStack.slice(0, -1),
      notice: 'Letzte Gebäudaktion rückgängig gemacht.',
    };
  }),
  updateNetworkState: (network) => set((store) => ({
    game: { ...store.game, network },
  })),
  upsertInterface: (config) => set((store) => {
    const engine = new NetworkEngine(store.game, store.game.network);
    engine.upsertInterface(config);
    return {
      game: { ...store.game, network: engine.state },
      notice: `Schnittstelle ${config.id} aktualisiert.`,
    };
  }),
  upsertVlan: (vlan) => set((store) => {
    const engine = new NetworkEngine(store.game, store.game.network);
    engine.upsertVlan(vlan);
    return {
      game: { ...store.game, network: engine.state },
      notice: `VLAN ${vlan.id} ${vlan.name} gespeichert.`,
    };
  }),
  upsertDhcpPool: (pool) => set((store) => {
    const engine = new NetworkEngine(store.game, store.game.network);
    engine.upsertDhcpPool(pool);
    return {
      game: { ...store.game, network: engine.state },
      notice: `DHCP-Pool ${pool.id} aktualisiert.`,
    };
  }),
  addDnsRecord: (zoneName, record) => set((store) => {
    const engine = new NetworkEngine(store.game, store.game.network);
    engine.addDnsRecord(zoneName, record);
    return {
      game: { ...store.game, network: engine.state },
      notice: `DNS-Eintrag ${record.name} ${record.type} gespeichert.`,
    };
  }),
  upsertFirewallRule: (rule) => set((store) => {
    const rules = store.game.network.firewallRules.some((entry) => entry.id === rule.id)
      ? store.game.network.firewallRules.map((entry) => entry.id === rule.id ? rule : entry)
      : [...store.game.network.firewallRules, rule];
    return {
      game: {
        ...store.game,
        network: { ...store.game.network, firewallRules: rules },
        eventLog: [`Firewallregel ${rule.id} gespeichert.`, ...store.game.eventLog].slice(0, 30),
      },
      notice: `Firewallregel ${rule.id} gespeichert.`,
    };
  }),
  upsertRoute: (route) => set((store) => {
    const routes = store.game.network.routes.some((entry) => entry.id === route.id)
      ? store.game.network.routes.map((entry) => entry.id === route.id ? route : entry)
      : [...store.game.network.routes, route];
    return {
      game: {
        ...store.game,
        network: { ...store.game.network, routes },
        eventLog: [`Route ${route.destination} gespeichert.`, ...store.game.eventLog].slice(0, 30),
      },
      notice: `Route ${route.destination} gespeichert.`,
    };
  }),
  removeRoute: (routeId) => set((store) => ({
    game: {
      ...store.game,
      network: {
        ...store.game.network,
        routes: store.game.network.routes.filter((entry) => entry.id !== routeId),
      },
      eventLog: ['Route entfernt.', ...store.game.eventLog].slice(0, 30),
    },
    notice: 'Route entfernt.',
  })),
  runDhcpAction: (action, poolId, mac, ip, hostname) => {
    const store = get();
    const engine = new NetworkEngine(store.game, store.game.network);
    let result: { ok: boolean; message: string };
    if (action === 'discover') {
      result = engine.dhcpDiscover(poolId, mac, hostname ?? 'phase3-client');
    } else if (action === 'request') {
      result = engine.dhcpRequest(poolId, mac, ip ?? '');
    } else if (action === 'renew') {
      result = engine.dhcpRenew(poolId, mac);
    } else if (action === 'release') {
      result = engine.dhcpRelease(poolId, mac);
    } else {
      result = engine.dhcpDecline(poolId, mac, ip ?? '');
    }
    set({
      game: { ...store.game, network: engine.state },
      notice: result.message,
    });
    return result.message;
  },
  runNetworkCommand: (command) => {
    const store = get();
    const engine = new NetworkEngine(store.game, store.game.network);
    const response = engine.runCommand(command);
    set({
      game: { ...store.game, network: engine.state },
      notice: 'Netzwerkbefehl ausgeführt.',
    });
    return response;
  },
  diagnoseNetwork: () => set((store) => {
    const engine = new NetworkEngine(store.game, store.game.network);
    const diagnostics = engine.diagnose();
    return {
      game: { ...store.game, network: engine.state },
      notice: `${diagnostics.length} Netzwerkdiagnose(n) geprüft.`,
    };
  }),

  buyCableQuantity: (catalogId, count, lengthM) => {
    const item = CABLE_CATALOG[catalogId];
    const state = get().game;
    const quantity = Math.max(1, Math.min(99, Math.floor(count)));
    if (!item) {
      set({ notice: 'Unbekannter Kabelkatalogeintrag.' });
      return false;
    }
    if (!Number.isFinite(lengthM) || lengthM <= 0 || lengthM > item.maxLengthM) {
      set({ notice: `Die Länge muss 1-${item.maxLengthM} m betragen.` });
      return false;
    }
    const total = item.price * quantity;
    if (state.cash < total) {
      set({ notice: `Unzureichendes Guthaben. ${quantity} × ${item.name} kostet ${total.toLocaleString('de-DE')} €.` });
      return false;
    }
    const entries = Array.from({ length: quantity }, () => ({
      id: `cable-stock-${crypto.randomUUID()}`,
      catalogId,
      label: item.name,
      lengthM,
    }));
    set({
      game: {
        ...state,
        cash: state.cash - total,
        cableInventory: [...state.cableInventory, ...entries],
        eventLog: [`${quantity} × ${item.name} gekauft.`, ...state.eventLog].slice(0, 30),
      },
      undoStack: [...get().undoStack, state].slice(-20),
      notice: `${quantity} × ${item.name} in den Kabelbestand verschoben.`,
    });
    return true;
  },

  buyItemQuantity: (catalogId, count) => {
    const item = CATALOG[catalogId];
    const state = get().game;
    const quantity = Math.max(1, Math.min(99, Math.floor(count)));
    if (!item) {
      set({ notice: 'Unbekannter Kataloggegenstand.' });
      return false;
    }
    const total = item.price * quantity;
    if (state.cash < total) {
      set({ notice: `Unzureichendes Guthaben. ${quantity} × ${item.name} kostet ${total.toLocaleString('de-DE')} €.` });
      return false;
    }
    set({
      game: {
        ...state,
        cash: state.cash - total,
        inventory: [...state.inventory, ...Array.from({ length: quantity }, () => catalogId)],
        eventLog: [`${quantity} × ${item.name} gekauft.`, ...state.eventLog].slice(0, 30),
      },
      undoStack: [...get().undoStack, state].slice(-20),
      notice: `${quantity} × ${item.name} in das Inventar verschoben.`,
    });
    return true;
  },

  buyCable: (catalogId, lengthM, label) => {
    const item = CABLE_CATALOG[catalogId];
    const state = get().game;
    if (!item) {
      set({ notice: 'Unbekannter Kabelkatalogeintrag.' });
      return false;
    }
    if (!Number.isFinite(lengthM) || lengthM <= 0 || lengthM > item.maxLengthM) {
      set({ notice: `Die Länge von ${item.name} muss 1-${item.maxLengthM} m betragen.` });
      return false;
    }
    if (state.cash < item.price) {
      set({ notice: `Unzureichendes Guthaben. ${item.name} kostet ${item.price.toLocaleString('de-DE')} €.` });
      return false;
    }
    set({
      game: {
        ...state,
        cash: state.cash - item.price,
        cableInventory: [
          ...state.cableInventory,
          {
            id: `cable-stock-${crypto.randomUUID()}`,
            catalogId,
            label: label.trim() || item.name,
            lengthM,
          },
        ],
        eventLog: [`${item.name} (${lengthM} m) gekauft.`, ...state.eventLog].slice(0, 30),
      },
      notice: `${item.name} in den Kabelbestand verschoben.`,
    });
    return true;
  },

  sellCable: (inventoryId) => {
    const state = get().game;
    const entry = state.cableInventory.find((item) => item.id === inventoryId);
    if (!entry) return;
    const item = CABLE_CATALOG[entry.catalogId];
    if (!item) return;
    set({
      game: {
        ...state,
        cash: state.cash + Math.floor(item.price * 0.7),
        cableInventory: state.cableInventory.filter((itemEntry) => itemEntry.id !== inventoryId),
        eventLog: [`Kabelbestand ${entry.label} verkauft.`, ...state.eventLog].slice(0, 30),
      },
      notice: `${entry.label} verkauft.`,
    });
  },

  buyItem: (catalogId) => {
    const item = CATALOG[catalogId];
    const state = get().game;
    if (!item) {
      set({ notice: 'Unbekannter Kataloggegenstand.' });
      return false;
    }
    if (state.cash < item.price) {
      set({ notice: `Unzureichendes Guthaben. ${item.name} kostet ${item.price.toLocaleString('de-DE')} €.` });
      return false;
    }
    set({
      game: {
        ...state,
        cash: state.cash - item.price,
        inventory: [...state.inventory, catalogId],
        eventLog: [`${item.name} gekauft.`, ...state.eventLog].slice(0, 30),
      },
      notice: `${item.name} in das Inventar verschoben.`,
    });
    return true;
  },

  sellInventoryItem: (inventoryId) => {
    const state = get().game;
    const index = state.inventory.findIndex((id, position) => id === inventoryId && position >= 0);
    if (index < 0) return;
    const catalogId = state.inventory[index];
    const item = CATALOG[catalogId];
    if (!item) return;
    const inventory = [...state.inventory];
    inventory.splice(index, 1);
    set({
      game: {
        ...state,
        cash: state.cash + Math.floor(item.price * 0.7),
        inventory,
        eventLog: [`Inventargegenstand ${item.name} für ${Math.floor(item.price * 0.7).toLocaleString('de-DE')} € verkauft.`, ...state.eventLog].slice(0, 30),
      },
      notice: `${item.name} verkauft.`,
    });
  },

  placeRack: (x, y) => {
    const state = get().game;
    const rackIndex = state.inventory.indexOf('rack_42u');
    if (rackIndex < 0) {
      set({ notice: 'Kaufe zuerst ein Gestell.' });
      return false;
    }
    const error = canPlaceRack(state, x, y);
    if (error) {
      set({ notice: error });
      return false;
    }
    const inventory = [...state.inventory];
    inventory.splice(rackIndex, 1);
    const rackNumber = state.rackCount + 1;
    const rack: DeviceInstance = {
      id: `rack-${crypto.randomUUID()}`,
      catalogId: 'rack_42u',
      name: `Gestell ${String.fromCharCode(64 + rackNumber)}${rackNumber}`,
      status: 'online',
      health: 100,
      rackX: x,
      rackY: y,
      ports: [],
      load: 0,
    };
    set({
      game: {
        ...state,
        inventory,
        devices: [...state.devices, rack],
        rackCount: rackNumber,
        placementMode: undefined,
        placementHint: undefined,
        eventLog: [`${rack.name} wurde auf Bodenposition ${x + 1},${y + 1} platziert.`, ...state.eventLog].slice(0, 30),
      },
      undoStack: [...get().undoStack, state].slice(-20),
      notice: `${rack.name} erfolgreich platziert.`,
    });
    return true;
  },

  placeDevice: (inventoryId, rackId, unitStart) => {
    const state = get().game;
    const inventoryIndex = state.inventory.findIndex((id) => id === inventoryId);
    if (inventoryIndex < 0) {
      set({ notice: 'Der Inventargegenstand ist nicht mehr verfügbar.' });
      return false;
    }
    const catalogId = state.inventory[inventoryIndex];
    const item = CATALOG[catalogId];
    if (!item) return false;
    const error = canPlaceInRack(state, rackId, catalogId, unitStart);
    if (error) {
      set({ notice: error });
      return false;
    }
    const inventory = [...state.inventory];
    inventory.splice(inventoryIndex, 1);
    const deviceId = `${catalogId}-${crypto.randomUUID()}`;
    const device: DeviceInstance = {
      id: deviceId,
      catalogId,
      name: `${item.name} ${state.devices.filter((entry) => entry.catalogId === catalogId).length + 1}`,
      status: 'online',
      health: 100,
      rackId,
      unitStart,
      ports: makePorts(catalogId, deviceId),
      load: 0,
      ip: item.category === 'server' ? `10.10.10.${20 + state.devices.length}` : undefined,
    };
    set({
      game: {
        ...state,
        inventory,
        devices: [...state.devices, device],
        selectedDeviceId: deviceId,
        eventLog: [`${device.name} wurde in HE ${unitStart}-${unitStart + item.units - 1} eingebaut.`, ...state.eventLog].slice(0, 30),
      },
      undoStack: [...get().undoStack, state].slice(-20),
      notice: `${device.name} in das Gestell eingebaut.`,
    });
    return true;
  },

  decommissionDevice: (deviceId) => {
    const state = get().game;
    const device = state.devices.find((entry) => entry.id === deviceId);
    if (!device) return;
    const item = CATALOG[device.catalogId];
    if (!item) return;
    if (device.catalogId === 'rack_42u') {
      const mounted = state.devices.some((entry) => entry.rackId === deviceId);
      if (mounted) {
        set({ notice: 'Entferne eingebaute Hardware, bevor dieses Gestell stillgelegt wird.' });
        return;
      }
    }
    const cables = state.cables.filter(
      (cable) => cable.a.deviceId !== deviceId && cable.b.deviceId !== deviceId,
    );
    set({
      game: {
        ...state,
        cash: state.cash + Math.floor(item.price * 0.3),
        devices: state.devices.filter((entry) => entry.id !== deviceId),
        cables,
        selectedDeviceId: undefined,
        rackCount: device.catalogId === 'rack_42u' ? Math.max(0, state.rackCount - 1) : state.rackCount,
        eventLog: [`${device.name} wurde stillgelegt.`, ...state.eventLog].slice(0, 30),
      },
      undoStack: [...get().undoStack, state].slice(-20),
      notice: `${device.name} stillgelegt.`,
    });
  },

  restartDevice: (deviceId) => set((store) => {
    const state = store.game;
    const device = state.devices.find((entry) => entry.id === deviceId);
    if (!device) return { notice: 'Gerät nicht gefunden.' };
    return {
      game: {
        ...state,
        devices: state.devices.map((entry) => entry.id === deviceId
          ? { ...entry, status: 'online', health: Math.max(entry.health, 70) }
          : entry),
        eventLog: [`${device.name} wurde neu gestartet.`, ...state.eventLog].slice(0, 30),
      },
      undoStack: [...store.undoStack, state].slice(-20),
      notice: `${device.name} wurde neu gestartet.`,
    };
  }),

  repairDevice: (deviceId) => set((store) => {
    const state = store.game;
    const device = state.devices.find((entry) => entry.id === deviceId);
    if (!device) return { notice: 'Gerät nicht gefunden.' };
    return {
      game: {
        ...state,
        devices: state.devices.map((entry) => entry.id === deviceId
          ? { ...entry, health: 100 }
          : entry),
        eventLog: [`${device.name} wurde repariert.`, ...state.eventLog].slice(0, 30),
      },
      undoStack: [...store.undoStack, state].slice(-20),
      notice: `${device.name} repariert.`,
    };
  }),

  configureDevice: (deviceId) => set((store) => {
    const state = store.game;
    const device = state.devices.find((entry) => entry.id === deviceId);
    if (!device) return { notice: 'Gerät nicht gefunden.' };
    const next = 20 + state.devices.filter((entry) => entry.ip).length;
    const ip = device.catalogId === 'server_1u' || device.catalogId === 'server_2u'
      || device.catalogId === 'server_3u' || device.catalogId === 'server_4u'
      ? `10.10.10.${next}`
      : device.ip;
    const interfaces = state.network.interfaces.map((entry) =>
      entry.deviceId === deviceId
        ? { ...entry, ipv4: ip ? `${ip}/24` : entry.ipv4 }
        : entry,
    );
    return {
      game: {
        ...state,
        devices: state.devices.map((entry) => entry.id === deviceId
          ? { ...entry, ip }
          : entry),
        network: { ...state.network, interfaces },
        eventLog: [`${device.name} wurde neu konfiguriert${ip ? `: ${ip}` : ''}.`, ...state.eventLog].slice(0, 30),
      },
      undoStack: [...store.undoStack, state].slice(-20),
      notice: ip ? `${device.name} konfiguriert: ${ip}` : `${device.name} gespeichert.`,
    };
  }),

  renameDevice: (deviceId, name) => set((store) => {
    const state = store.game;
    const device = state.devices.find((entry) => entry.id === deviceId);
    if (!device || !name.trim()) return { notice: 'Ungültiger Gerätename.' };
    return {
      game: {
        ...state,
        devices: state.devices.map((entry) => entry.id === deviceId
          ? { ...entry, name: name.trim() }
          : entry),
        eventLog: [`Gerät umbenannt: ${name.trim()}.`, ...state.eventLog].slice(0, 30),
      },
      undoStack: [...store.undoStack, state].slice(-20),
      notice: `Gerät umbenannt in ${name.trim()}.`,
    };
  }),

  renameRack: (rackId, name) => set((store) => {
    const state = store.game;
    if (!name.trim()) return { notice: 'Ungültiger Gestellname.' };
    return {
      game: {
        ...state,
        devices: state.devices.map((entry) => entry.id === rackId
          ? { ...entry, name: name.trim() }
          : entry),
        eventLog: [`Gestell umbenannt: ${name.trim()}.`, ...state.eventLog].slice(0, 30),
      },
      undoStack: [...store.undoStack, state].slice(-20),
      notice: `Gestell umbenannt in ${name.trim()}.`,
    };
  }),

  moveRack: (rackId, x, y) => {
    const state = get().game;
    if (x < 0 || y < 0 || x > 11 || y > 7) {
      set({ notice: 'Die Zielposition liegt außerhalb des Bodens.' });
      return false;
    }
    const occupied = state.devices.some((entry) =>
      entry.id !== rackId &&
      CATALOG[entry.catalogId]?.category === 'rack' &&
      entry.rackX === x &&
      entry.rackY === y,
    );
    if (occupied) {
      set({ notice: 'Die Zielposition ist bereits belegt.' });
      return false;
    }
    set({
      game: {
        ...state,
        devices: state.devices.map((entry) => entry.id === rackId
          ? { ...entry, rackX: x, rackY: y }
          : entry),
        eventLog: ['Gestell wurde verschoben.', ...state.eventLog].slice(0, 30),
      },
      undoStack: [...get().undoStack, state].slice(-20),
      notice: 'Gestell verschoben.',
    });
    return true;
  },

  setSelectedDevice: (selectedDeviceId) => set((store) => ({
    game: { ...store.game, selectedDeviceId },
  })),
  setDeviceStatus: (deviceId, status) => set((store) => ({
    game: {
      ...store.game,
      devices: store.game.devices.map((device) => device.id === deviceId ? { ...device, status } : device),
      eventLog: [`${store.game.devices.find((device) => device.id === deviceId)?.name ?? 'Gerät'} wurde ${status === 'online' ? 'eingeschaltet' : 'ausgeschaltet'}.`, ...store.game.eventLog].slice(0, 30),
    },
  })),
  setPlacementMode: (placementMode) => set((store) => ({
    game: {
      ...store.game,
      placementMode,
      placementHint: placementMode ? 'Wähle eine freie Bodenfläche für das Gestell.' : undefined,
    },
  })),

  addCable: (aDeviceId, aPortId, bDeviceId, bPortId, catalogId = 'cat5e', lengthM = 3, label = 'Patchkabel') => {
    const state = get().game;
    const preview = validateConnection(
      state,
      aDeviceId,
      aPortId,
      bDeviceId,
      bPortId,
      catalogId,
      lengthM,
    );
    if (!preview.ok) {
      set({ notice: preview.error });
      return false;
    }
    const stockIndex = state.cableInventory.findIndex((entry) => entry.catalogId === catalogId);
    if (stockIndex < 0) {
      set({ notice: `Kein ${CABLE_CATALOG[catalogId]?.name ?? catalogId} ist im Kabelbestand.` });
      return false;
    }
    const stock = state.cableInventory[stockIndex];
    const cableInventory = [...state.cableInventory];
    cableInventory.splice(stockIndex, 1);
    const deviceA = state.devices.find((device) => device.id === aDeviceId)!;
    const deviceB = state.devices.find((device) => device.id === bDeviceId)!;
    const portA = deviceA.ports.find((port) => port.id === aPortId)!;
    const portB = deviceB.ports.find((port) => port.id === bPortId)!;
    const cable: Cable = {
      id: `cable-${crypto.randomUUID()}`,
      a: { deviceId: aDeviceId, portId: aPortId },
      b: { deviceId: bDeviceId, portId: bPortId },
      type: 'ethernet',
      catalogId,
      label: label.trim() || stock.label,
      lengthM,
      status: 'up',
      linkSpeedMbps: preview.speedMbps,
      linkDuplex: preview.duplex,
    };
    set({
      game: {
        ...state,
        cables: [...state.cables, cable],
        cableInventory,
        devices: state.devices.map((device) => {
          if (device.id === aDeviceId) {
            return {
              ...device,
              ports: device.ports.map((port) => port.id === aPortId
                ? {
                    ...port,
                    connectedTo: { deviceId: bDeviceId, portId: bPortId },
                    linkSpeedMbps: preview.speedMbps,
                    linkDuplex: preview.duplex,
                  }
                : port),
            };
          }
          if (device.id === bDeviceId) {
            return {
              ...device,
              ports: device.ports.map((port) => port.id === bPortId
                ? {
                    ...port,
                    connectedTo: { deviceId: aDeviceId, portId: aPortId },
                    linkSpeedMbps: preview.speedMbps,
                    linkDuplex: preview.duplex,
                  }
                : port),
            };
          }
          return device;
        }),
        eventLog: [`${deviceA.name}:${portA.name} wurde mit ${deviceB.name}:${portB.name} verkabelt.`, ...state.eventLog].slice(0, 30),
      },
      notice: `${cable.label} verbunden — ${formatSpeed(preview.speedMbps)} Vollduplex.`,
    });
    return true;
  },

  removeCable: (cableId) => set((store) => {
    const cable = store.game.cables.find((entry) => entry.id === cableId);
    const cableInventory = cable
      ? [
          ...store.game.cableInventory,
          {
            id: `returned-cable-${crypto.randomUUID()}`,
            catalogId: cable.catalogId,
            label: cable.label,
            lengthM: cable.lengthM,
          },
        ]
      : store.game.cableInventory;
    return {
      game: {
        ...store.game,
        cables: store.game.cables.filter((entry) => entry.id !== cableId),
        cableInventory,
        devices: cable ? store.game.devices.map((device) => {
          if (device.id !== cable.a.deviceId && device.id !== cable.b.deviceId) return device;
          return {
            ...device,
            ports: device.ports.map((port) => {
              if (
                (device.id === cable.a.deviceId && port.id === cable.a.portId) ||
                (device.id === cable.b.deviceId && port.id === cable.b.portId)
              ) {
                const {
                  connectedTo: _connectedTo,
                  linkSpeedMbps: _linkSpeedMbps,
                  linkDuplex: _linkDuplex,
                  ...openPort
                } = port;
                return openPort;
              }
              return port;
            }),
          };
        }) : store.game.devices,
        eventLog: ['Ein physisches Ethernetkabel wurde entfernt.', ...store.game.eventLog].slice(0, 30),
      },
      notice: 'Kabel entfernt.',
    };
  }),

  replaceCable: (cableId, catalogId, lengthM, label) => {
    const state = get().game;
    const existing = state.cables.find((cable) => cable.id === cableId);
    if (!existing) {
      set({ notice: 'Das Kabel existiert nicht mehr.' });
      return false;
    }
    const stockIndex = state.cableInventory.findIndex((entry) => entry.catalogId === catalogId);
    if (stockIndex < 0) {
      set({ notice: `Kein ${CABLE_CATALOG[catalogId]?.name ?? catalogId} ist im Kabelbestand.` });
      return false;
    }
    const stateWithoutCable: GameState = {
      ...state,
      cables: state.cables.filter((cable) => cable.id !== cableId),
    };
    const preview = validateConnection(
      stateWithoutCable,
      existing.a.deviceId,
      existing.a.portId,
      existing.b.deviceId,
      existing.b.portId,
      catalogId,
      lengthM,
    );
    if (!preview.ok) {
      set({ notice: preview.error });
      return false;
    }
    const cableInventory = [...state.cableInventory];
    cableInventory.splice(stockIndex, 1);
    cableInventory.push({
      id: `returned-cable-${crypto.randomUUID()}`,
      catalogId: existing.catalogId,
      label: existing.label,
      lengthM: existing.lengthM,
    });
    set({
      game: {
        ...state,
        cableInventory,
        cables: state.cables.map((cable) => cable.id === cableId
          ? {
              ...cable,
              catalogId,
              label: label.trim() || existing.label,
              lengthM,
              status: 'up',
              linkSpeedMbps: preview.speedMbps,
              linkDuplex: preview.duplex,
            }
          : cable),
        eventLog: [`${existing.label} wurde durch ${CABLE_CATALOG[catalogId]?.name ?? catalogId} ersetzt.`, ...state.eventLog].slice(0, 30),
      },
      notice: `Kabel ersetzt — ${formatSpeed(preview.speedMbps)} Vollduplex.`,
    });
    return true;
  },

  updateCableLabel: (cableId, label) => set((store) => ({
    game: {
      ...store.game,
      cables: store.game.cables.map((cable) => cable.id === cableId
        ? { ...cable, label: label.trim() || cable.label }
        : cable),
    },
    notice: 'Kabelbezeichnung aktualisiert.',
  })),

  setCableLength: (cableId, lengthM) => {
    const state = get().game;
    const cable = state.cables.find((entry) => entry.id === cableId);
    if (!cable) {
      set({ notice: 'Das Kabel existiert nicht mehr.' });
      return false;
    }
    const catalog = CABLE_CATALOG[cable.catalogId];
    if (!catalog || !Number.isFinite(lengthM) || lengthM <= 0 || lengthM > catalog.maxLengthM) {
      set({ notice: `Die Länge muss für ${catalog?.name ?? 'dieses Kabel'} 1-${catalog?.maxLengthM ?? 0} m betragen.` });
      return false;
    }
    set({
      game: {
        ...state,
        cables: state.cables.map((entry) => entry.id === cableId ? { ...entry, lengthM } : entry),
        eventLog: [`Die Länge von ${cable.label} wurde auf ${lengthM} m gesetzt.`, ...state.eventLog].slice(0, 30),
      },
      notice: `Die Länge von ${cable.label} wurde auf ${lengthM} m gesetzt.`,
    });
    return true;
  },

  breakCable: (cableId) => set((store) => ({
    game: {
      ...store.game,
      cables: store.game.cables.map((cable) => cable.id === cableId
        ? { ...cable, status: 'broken', linkSpeedMbps: 0 }
        : cable),
      devices: store.game.devices.map((device) => ({
        ...device,
        ports: device.ports.map((port) => {
          const cable = store.game.cables.find((entry) => entry.id === cableId);
          if (!cable) return port;
          if (
            (device.id === cable.a.deviceId && port.id === cable.a.portId) ||
            (device.id === cable.b.deviceId && port.id === cable.b.portId)
          ) {
            return { ...port, linkSpeedMbps: 0 };
          }
          return port;
        }),
      })),
      eventLog: ['Ein physisches Kabel wurde als beschädigt markiert.', ...store.game.eventLog].slice(0, 30),
    },
    notice: 'Kabelbruch simuliert.',
  })),

  repairCable: (cableId) => set((store) => {
    const cable = store.game.cables.find((entry) => entry.id === cableId);
    if (!cable) return { notice: 'Das Kabel existiert nicht mehr.' };
    const deviceA = store.game.devices.find((device) => device.id === cable.a.deviceId);
    const deviceB = store.game.devices.find((device) => device.id === cable.b.deviceId);
    const portA = deviceA?.ports.find((port) => port.id === cable.a.portId);
    const portB = deviceB?.ports.find((port) => port.id === cable.b.portId);
    const catalog = CABLE_CATALOG[cable.catalogId];
    const repairedSpeed = portA && portB && catalog
      ? Math.min(portA.maxSpeedMbps, portB.maxSpeedMbps, catalog.maxSpeedMbps)
      : 1000;
    const repairedDevices = store.game.devices.map((device) => ({
      ...device,
      ports: device.ports.map((port) => {
        if (
          (device.id === cable.a.deviceId && port.id === cable.a.portId) ||
          (device.id === cable.b.deviceId && port.id === cable.b.portId)
        ) {
          return { ...port, linkSpeedMbps: repairedSpeed, linkDuplex: 'full' as const };
        }
        return port;
      }),
    }));
    return {
      game: {
        ...store.game,
        cables: store.game.cables.map((entry) => entry.id === cableId
          ? { ...entry, status: 'up', linkSpeedMbps: repairedSpeed, linkDuplex: 'full' }
          : entry),
        devices: repairedDevices,
        eventLog: [`${cable.label} wurde repariert.`, ...store.game.eventLog].slice(0, 30),
      },
      notice: `${cable.label} repariert.`,
    };
  }),

  setPortEnabled: (deviceId, portId, enabled) => set((store) => ({
    game: {
      ...store.game,
      devices: store.game.devices.map((device) => device.id === deviceId
        ? {
            ...device,
            ports: device.ports.map((port) => port.id === portId
              ? { ...port, enabled }
              : port),
          }
        : device),
      eventLog: [`Port ${portId} von ${store.game.devices.find((device) => device.id === deviceId)?.name ?? 'Gerät'} wurde ${enabled ? 'aktiviert' : 'deaktiviert'}.`, ...store.game.eventLog].slice(0, 30),
    },
    notice: `Port ${portId} ${enabled ? 'aktiviert' : 'deaktiviert'}.`,
  })),

  setPortLabel: (deviceId, portId, label) => set((store) => ({
    game: {
      ...store.game,
      devices: store.game.devices.map((device) => device.id === deviceId
        ? {
            ...device,
            ports: device.ports.map((port) => port.id === portId
              ? { ...port, label: label.trim() || port.name }
              : port),
          }
        : device),
    },
    notice: 'Portbezeichnung aktualisiert.',
  })),

  saveSlot: async (slot) => {
    const envelope: SaveEnvelope = {
      version: SAVE_VERSION,
      savedAt: new Date().toISOString(),
      state: get().game,
    };
    await idbSet(`save-slot-${slot}`, envelope);
    await get().refreshSlots();
    set({ notice: `In Speicherplatz ${slot} gespeichert.` });
    return true;
  },
  loadSlot: async (slot) => {
    const envelope = await idbGet<SaveEnvelope>(`save-slot-${slot}`);
    if (!envelope) {
      set({ notice: `Speicherplatz ${slot} ist leer.` });
      return false;
    }
    if (![1, 2, SAVE_VERSION].includes(envelope.version)) {
      set({ notice: `Speicherplatz ${slot} verwendet die nicht unterstützte Version ${envelope.version}.` });
      return false;
    }
    const state = migrateSaveState(envelope.state, envelope.version);
    if (!state) {
      set({ notice: `Speicherplatz ${slot} enthält ungültige Daten.` });
      return false;
    }
    set({ game: state, notice: `Speicherplatz ${slot} geladen.` });
    return true;
  },
  deleteSlot: async (slot) => {
    await del(`save-slot-${slot}`);
    await get().refreshSlots();
    set({ notice: `Speicherplatz ${slot} gelöscht.` });
  },
  refreshSlots: async () => {
    const allKeys = await keys();
    const slotIds = allKeys
      .map((key) => typeof key === 'string' ? /^save-slot-(\d+)$/.exec(key)?.[1] : undefined)
      .filter((slot): slot is string => Boolean(slot))
      .map(Number);
    set({ savedSlots: slotIds });
  },

  exportSave: () => {
    const envelope: SaveEnvelope = {
      version: SAVE_VERSION,
      savedAt: new Date().toISOString(),
      state: get().game,
    };
    const blob = new Blob([JSON.stringify(envelope, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `datacenter-manager-${new Date().toISOString().slice(0, 10)}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
    set({ notice: 'Spielstand exportiert.' });
  },
  importSave: (text) => {
    try {
      const envelope = JSON.parse(text) as Partial<SaveEnvelope>;
      if (typeof envelope.version !== 'number' || ![1, 2, SAVE_VERSION].includes(envelope.version)) {
        set({ notice: `Nicht unterstützte Spielstandversion ${String(envelope.version)}.` });
        return false;
      }
      const state = migrateSaveState(envelope.state, envelope.version);
      if (!state) {
        set({ notice: 'Die importierte Datei ist kein gültiger DATACENTER MANAGER-Spielstand.' });
        return false;
      }
      set({ game: state, notice: 'Importierter Spielstand geladen.' });
      return true;
    } catch {
      set({ notice: 'Die importierte Datei konnte nicht gelesen werden.' });
      return false;
    }
  },
  resetPlacement: () => set((store) => ({
    game: { ...store.game, placementMode: undefined, placementHint: undefined },
  })),
}));
