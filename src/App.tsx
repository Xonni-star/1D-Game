import { useEffect, useMemo, useRef, useState } from 'react';
import { CATALOG, CATALOG_LIST, CABLE_CATALOG, CABLE_CATALOG_LIST } from './catalog';
import { diagnoseTopology, formatSpeed, validateConnection } from './network';
import { calculateSubnet, isValidIPv4, isValidIPv6, splitIPv4Subnet, NetworkEngine } from './network-engine';
import { DatacenterCanvas } from './components/DatacenterCanvas';
import { useGameStore } from './store';
import { de } from './i18n';

const AREAS = [
  de.datacenter,
  de.shop,
  de.inventory,
  de.network,
  de.servers,
  de.storage,
  de.monitoring,
  de.customers,
  de.research,
  de.events,
  de.terminal,
  de.saves,
] as const;

function formatMoney(value: number) {
  return `${value.toLocaleString('de-DE')} €`;
}

function formatCategory(category: string): string {
  const labels: Record<string, string> = {
    rack: 'Gestell',
    server: 'Server',
    network: 'Netzwerk',
    storage: 'Speicher',
    power: 'Stromversorgung',
    cooling: 'Kühlung',
    router: 'Router',
    firewall: 'Firewall',
    pdu: 'PDU',
  };
  return labels[category] ?? category;
}

function formatMedia(media: string): string {
  const labels: Record<string, string> = {
    copper: 'Kupfer',
    fiber: 'Glasfaser',
    dac: 'DAC',
  };
  return labels[media] ?? media;
}

function catalogAssetUrl(catalogId: string): string {
  const item = CATALOG[catalogId];
  if (!item?.assetKey) return '/assets/ui/icon-server.svg';
  if (item.assetKey === 'rack') return '/assets/datacenter/rack.svg';
  if (item.assetKey === 'cooling') return '/assets/datacenter/cooling.svg';
  if (item.assetKey === 'server-1u' || item.assetKey === 'server-2u' || item.assetKey === 'server-4u') {
    return `/assets/servers/${item.assetKey}.svg`;
  }
  return `/assets/network/${item.assetKey}.svg`;
}

type WorldToolMode =
  | 'select'
  | 'build'
  | 'shop'
  | 'inventory'
  | 'cable'
  | 'power'
  | 'network'
  | 'info'
  | 'destroy';

export function App() {
  const game = useGameStore((store) => store.game);
  const notice = useGameStore((store) => store.notice);
  const activeArea = useGameStore((store) => store.activeArea);
  const savedSlots = useGameStore((store) => store.savedSlots);
  const setActiveArea = useGameStore((store) => store.setActiveArea);
  const setNotice = useGameStore((store) => store.setNotice);
  const newGame = useGameStore((store) => store.newGame);
  const buyItem = useGameStore((store) => store.buyItem);
  const buyItemQuantity = useGameStore((store) => store.buyItemQuantity);
  const buyCableQuantity = useGameStore((store) => store.buyCableQuantity);
  const buyCable = useGameStore((store) => store.buyCable);
  const sellCable = useGameStore((store) => store.sellCable);
  const sellInventoryItem = useGameStore((store) => store.sellInventoryItem);
  const placeDevice = useGameStore((store) => store.placeDevice);
  const setPlacementMode = useGameStore((store) => store.setPlacementMode);
  const decommissionDevice = useGameStore((store) => store.decommissionDevice);
  const setSelectedDevice = useGameStore((store) => store.setSelectedDevice);
  const setDeviceStatus = useGameStore((store) => store.setDeviceStatus);
  const addCable = useGameStore((store) => store.addCable);
  const removeCable = useGameStore((store) => store.removeCable);
  const replaceCable = useGameStore((store) => store.replaceCable);
  const updateCableLabel = useGameStore((store) => store.updateCableLabel);
  const setCableLength = useGameStore((store) => store.setCableLength);
  const breakCable = useGameStore((store) => store.breakCable);
  const repairCable = useGameStore((store) => store.repairCable);
  const setPortEnabled = useGameStore((store) => store.setPortEnabled);
  const setPortLabel = useGameStore((store) => store.setPortLabel);
  const upsertInterface = useGameStore((store) => store.upsertInterface);
  const upsertVlan = useGameStore((store) => store.upsertVlan);
  const upsertDhcpPool = useGameStore((store) => store.upsertDhcpPool);
  const addDnsRecord = useGameStore((store) => store.addDnsRecord);
  const runDhcpAction = useGameStore((store) => store.runDhcpAction);
  const runNetworkCommand = useGameStore((store) => store.runNetworkCommand);
  const diagnoseNetwork = useGameStore((store) => store.diagnoseNetwork);
  const upsertFirewallRule = useGameStore((store) => store.upsertFirewallRule);
  const upsertRoute = useGameStore((store) => store.upsertRoute);
  const removeRoute = useGameStore((store) => store.removeRoute);
  const saveSlot = useGameStore((store) => store.saveSlot);
  const loadSlot = useGameStore((store) => store.loadSlot);
  const deleteSlot = useGameStore((store) => store.deleteSlot);
  const refreshSlots = useGameStore((store) => store.refreshSlots);
  const exportSave = useGameStore((store) => store.exportSave);
  const importSave = useGameStore((store) => store.importSave);
  const setAutoSave = useGameStore((store) => store.setAutoSave);
  const advanceTick = useGameStore((store) => store.advanceTick);
  const togglePause = useGameStore((store) => store.togglePause);
  const setSimulationSpeed = useGameStore((store) => store.setSimulationSpeed);
  const undoLastAction = useGameStore((store) => store.undoLastAction);
  const restartDevice = useGameStore((store) => store.restartDevice);
  const repairDevice = useGameStore((store) => store.repairDevice);
  const configureDevice = useGameStore((store) => store.configureDevice);
  const renameDevice = useGameStore((store) => store.renameDevice);
  const renameRack = useGameStore((store) => store.renameRack);
  const moveRack = useGameStore((store) => store.moveRack);

  useEffect(() => {
    void refreshSlots();
  }, [refreshSlots]);

  useEffect(() => {
    if (!game.autoSave) return;
    const timer = window.setInterval(() => {
      void saveSlot(3);
    }, 30000);
    return () => window.clearInterval(timer);
  }, [game.autoSave, saveSlot]);

  useEffect(() => {
    if (game.paused) return;
    const timer = window.setInterval(() => {
      advanceTick();
    }, 1000 / game.speed);
    return () => window.clearInterval(timer);
  }, [game.paused, game.speed, advanceTick]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return;
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') {
        event.preventDefault();
        undoLastAction();
      } else if (event.key.toLowerCase() === 'p') {
        togglePause();
      } else if (event.key === '1') {
        setSimulationSpeed(1);
      } else if (event.key === '2') {
        setSimulationSpeed(2);
      } else if (event.key === '4') {
        setSimulationSpeed(4);
      } else if (event.key.toLowerCase() === 'b') {
        setWorldTool('build');
        setPlacementMode('rack');
      } else if (event.key.toLowerCase() === 'i') {
        setWorldTool('inventory');
        setActiveArea(de.inventory);
      } else if (event.key.toLowerCase() === 'k') {
        setWorldTool('cable');
      } else if (event.key.toLowerCase() === 'n') {
        setWorldTool('network');
        setActiveArea(de.network);
      } else if (event.key === 'Escape') {
        setWorldTool('select');
        setPlacementMode(undefined);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [togglePause, setSimulationSpeed, undoLastAction]);

  const racks = game.devices.filter((device) => CATALOG[device.catalogId]?.category === 'rack');
  const selected = game.devices.find((device) => device.id === game.selectedDeviceId);
  const mountedCount = (rackId: string) =>
    game.devices.filter((device) => device.rackId === rackId).length;
  const [shopQuantity, setShopQuantity] = useState<Record<string, number>>({});
  const [shopCategory, setShopCategory] = useState<string>('alle');
  const [worldTool, setWorldTool] = useState<WorldToolMode>('select');
  const [inspectorCollapsed, setInspectorCollapsed] = useState(false);

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <button className="brand" onClick={() => setActiveArea(de.datacenter)} aria-label={de.openDatacenter}>
          <span className="brand-mark"><img src="/assets/ui/icon-server.svg" alt="" /></span>
          <span>
            <strong>RECHENZENTRUM</strong>
            <small>VERWALTUNG · 1D</small>
          </span>
        </button>
        <nav className="nav-list" aria-label="Spielbereiche">
          {AREAS.map((area) => (
            <button
              key={area}
              className={activeArea === area ? 'nav-item active' : 'nav-item'}
              onClick={() => setActiveArea(area)}
            >
              <span>{String(AREAS.indexOf(area) + 1).padStart(2, '0')}</span>
              {area}
            </button>
          ))}
        </nav>
      </aside>

      <main className="main">
        <header className="topbar">
          <div>
            <p className="eyebrow">{de.site.toUpperCase()} {game.name.toUpperCase()}</p>
            <h1>{activeArea}</h1>
          </div>
          <div className="stats">
            <Metric label={de.cash} value={formatMoney(game.cash)} />
            <Metric label={de.day} value={String(game.day)} />
            <Metric label={de.reputation} value={`${game.reputation}%`} />
            <Metric label={de.racks} value={String(racks.length)} />
            <button
              className="button tiny simulation-control"
              onClick={togglePause}
              aria-label={game.paused ? de.resumeSimulation : de.pauseSimulation}
              title={`${de.pauseSimulation} (P)`}
            >
              {game.paused ? '▶' : 'Ⅱ'}
            </button>
            <select
              className="speed-control"
              value={game.speed}
              onChange={(event) => setSimulationSpeed(Number(event.target.value) as 1 | 2 | 4)}
              aria-label="Simulationsgeschwindigkeit"
            >
              <option value="1">1× {de.normalSpeed}</option>
              <option value="2">2× {de.fastSpeed}</option>
              <option value="4">4× {de.fastestSpeed}</option>
            </select>
            <button className="button tiny" onClick={undoLastAction} aria-label={de.undo}>{de.undo}</button>
          </div>
        </header>

        <div className="notice" role="status" aria-live="polite">
          <span className="status-dot" />
          {notice}
        </div>

        <section className="content">
          {activeArea === de.datacenter && (
            <div className="datacenter-layout">
              <aside className="world-tool-rail" aria-label="Weltwerkzeuge">
                {([
                  ['select', 'Auswahl', 'A'],
                  ['build', 'Bauen', 'B'],
                  ['shop', 'Shop', 'S'],
                  ['inventory', 'Inventar', 'I'],
                  ['cable', 'Kabel', 'K'],
                  ['power', 'Strom', 'P'],
                  ['network', 'Netz', 'N'],
                  ['info', 'Info', '?'],
                  ['destroy', 'Entfernen', 'E'],
                ] as const).map(([mode, label, shortcut]) => (
                  <button
                    type="button"
                    key={mode}
                    className={worldTool === mode ? 'world-tool active' : 'world-tool'}
                    title={`${label} (${shortcut})`}
                    aria-label={label}
                    onClick={() => {
                      setWorldTool(mode);
                      if (mode === 'shop') setActiveArea(de.shop);
                      else if (mode === 'inventory') setActiveArea(de.inventory);
                      else if (mode === 'network') setActiveArea(de.network);
                      else if (mode === 'build') setPlacementMode('rack');
                      else setPlacementMode(undefined);
                    }}
                  >
                    <span>{shortcut}</span>
                    <small>{label}</small>
                  </button>
                ))}
              </aside>
              <div className="panel floor-panel">
                <div className="panel-header">
                  <div>
                    <p className="eyebrow">{de.facilityGrid}</p>
                    <h2>{de.raisedFloor}</h2>
                  </div>
                  {game.placementMode === 'rack' && (
                    <button className="button ghost" onClick={() => setPlacementMode(undefined)}>{de.cancelPlacement}</button>
                  )}
                </div>
                {game.placementHint && <div className="placement-banner">{game.placementHint}</div>}
                <div className="world-inventory-strip" aria-label="Inventar zum Einbauen">
                  <span>Inventar</span>
                  {game.inventory.filter((id) => CATALOG[id]?.rackable).slice(0, 8).map((catalogId, index) => (
                    <button
                      type="button"
                      key={`${catalogId}-${index}`}
                      className="world-inventory-chip"
                      draggable
                      onDragStart={(event) => {
                        event.dataTransfer.setData('text/catalog-id', catalogId);
                        event.dataTransfer.effectAllowed = 'copy';
                      }}
                      onClick={() => setWorldTool('build')}
                      title={CATALOG[catalogId]?.name}
                    >
                      <img src={catalogAssetUrl(catalogId)} alt="" />
                      <small>{CATALOG[catalogId]?.name}</small>
                    </button>
                  ))}
                </div>
                <div className="canvas-scroll">
                  <DatacenterCanvas
                    toolMode={worldTool}
                    onCableConnect={(aDeviceId, aPortId, bDeviceId, bPortId, catalogId, lengthM, label) =>
                      addCable(aDeviceId, aPortId, bDeviceId, bPortId, catalogId, lengthM, label)
                    }
                    onCableRemove={removeCable}
                  />
                </div>
              </div>

              <aside className={inspectorCollapsed ? 'right-stack collapsed' : 'right-stack'}>
                <div className="panel inspector">
                  <div className="panel-header compact">
                    <h3>{de.deviceInspector}</h3>
                    <button
                      type="button"
                      className="button tiny ghost"
                      onClick={() => setInspectorCollapsed((collapsed) => !collapsed)}
                      aria-label={inspectorCollapsed ? 'Inspektor anzeigen' : 'Inspektor einklappen'}
                    >
                      {inspectorCollapsed ? '‹' : '›'}
                    </button>
                  </div>
                  {selected ? (
                    <DeviceInspector
                      device={selected}
                      onStatus={setDeviceStatus}
                      onDecommission={decommissionDevice}
                      onRestart={restartDevice}
                      onRepair={repairDevice}
                      onConfigure={configureDevice}
                      onRename={renameDevice}
                    />
                  ) : (
                    <p className="muted">{de.selectDevice}</p>
                  )}
                </div>

                <div className="panel">
                  <div className="panel-header compact">
                    <h3>{de.rackList}</h3>
                    <button
                      className="button small"
                      disabled={!game.inventory.includes('rack_42u')}
                      onClick={() => setPlacementMode('rack')}
                    >
                      {de.placeRack}
                    </button>
                  </div>
                  {racks.map((rack) => (
                    <button
                      key={rack.id}
                      className={rack.id === game.selectedDeviceId ? 'rack-row selected' : 'rack-row'}
                      onClick={() => setSelectedDevice(rack.id)}
                    >
                      <span>{rack.name}</span>
                      <span>{mountedCount(rack.id)}/42U</span>
                    </button>
                  ))}
                  {selected && CATALOG[selected.catalogId]?.category === 'rack' && (
                    <div className="rack-actions">
                      <button className="button tiny" onClick={() => {
                        const name = window.prompt('Neuer Gestellname', selected.name);
                        if (name) renameRack(selected.id, name);
                      }}>{de.rename}</button>
                      <button className="button tiny" onClick={() => moveRack(selected.id, Math.max(0, (selected.rackX ?? 0) - 1), selected.rackY ?? 0)}>← Gestell</button>
                      <button className="button tiny" onClick={() => moveRack(selected.id, Math.min(11, (selected.rackX ?? 0) + 1), selected.rackY ?? 0)}>Gestell →</button>
                      <button className="button tiny danger" onClick={() => {
                        if (window.confirm(`${selected.name} wirklich entfernen?`)) decommissionDevice(selected.id);
                      }}>{de.remove}</button>
                    </div>
                  )}
                </div>
              </aside>
            </div>
          )}

          {activeArea === de.shop && (
            <div>
              <div className="section-heading">
                <div>
                  <p className="eyebrow">{de.procurement}</p>
                  <h2>{de.hardwareShop}</h2>
                </div>
                <div className="budget">{formatMoney(game.cash)} {de.available}</div>
              </div>
              <div className="shop-categories" aria-label="Hardwarekategorien">
                {[
                  ['alle', 'Alle'],
                  ['rack', 'Gestelle'],
                  ['server', 'Server'],
                  ['network', 'Netzwerk'],
                  ['router', 'Router'],
                  ['firewall', 'Firewall'],
                  ['storage', 'Speicher'],
                  ['power', 'Strom'],
                  ['pdu', 'PDU'],
                  ['cooling', 'Kühlung'],
                ].map(([id, label]) => (
                  <button
                    type="button"
                    key={id}
                    className={shopCategory === id ? 'shop-category active' : 'shop-category'}
                    onClick={() => setShopCategory(id)}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div className="shop-grid">
                {CATALOG_LIST.filter((item) => shopCategory === 'alle' || item.category === shopCategory).map((item) => (
                  <article className="hardware-card" key={item.id}>
                    <div className="hardware-icon">
                      <img
                        src={
                          item.category === 'network' || item.category === 'router' || item.category === 'firewall'
                            ? '/assets/ui/icon-network.svg'
                            : item.category === 'power' || item.category === 'pdu'
                              ? '/assets/ui/icon-power.svg'
                              : item.category === 'cooling'
                                ? '/assets/ui/icon-temperature.svg'
                                : '/assets/ui/icon-server.svg'
                        }
                        alt=""
                      />
                    </div>
                    <p className="category">{formatCategory(item.category)}</p>
                    <h3>{item.name}</h3>
                    <p>{item.description}</p>
                    <dl>
                      {item.units > 0 && <><dt>{de.size}</dt><dd>{item.units} HE</dd></>}
                      {item.watts > 0 && <><dt>{de.draw}</dt><dd>{item.watts} W</dd></>}
                      {item.ports > 0 && <><dt>{de.ports}</dt><dd>{item.ports}</dd></>}
                    </dl>
                    <label className="purchase-count">
                      Anzahl
                      <input
                        type="number"
                        min="1"
                        max="99"
                        value={shopQuantity[item.id] ?? 1}
                        onChange={(event) => setShopQuantity((current) => ({
                          ...current,
                          [item.id]: Math.max(1, Math.min(99, Number(event.target.value))),
                        }))}
                      />
                    </label>
                    <button
                      className="button primary"
                      onClick={() => buyItemQuantity(item.id, shopQuantity[item.id] ?? 1)}
                      disabled={game.cash < item.price * (shopQuantity[item.id] ?? 1)}
                    >
                      {de.buy} · {formatMoney(item.price * (shopQuantity[item.id] ?? 1))}
                    </button>
                  </article>
                ))}
              </div>
              <div className="section-heading phase2-section-heading">
                <div>
                  <p className="eyebrow">{de.physicalMedia}</p>
                  <h2>{de.cableCatalog}</h2>
                </div>
                <div className="budget">{game.cableInventory.length} {de.inCableInventory}</div>
              </div>
              <div className="shop-grid">
                {CABLE_CATALOG_LIST.map((item) => (
                  <article className="hardware-card cable-card" key={item.id}>
                    <div className="hardware-icon">
                      <img
                        src={
                          item.media === 'fiber' ? '/assets/network/cable-fiber.svg'
                            : item.media === 'dac' ? '/assets/network/cable-dac.svg'
                              : '/assets/network/cable-rj45.svg'
                        }
                        alt=""
                      />
                    </div>
                    <p className="category">{item.category} · {formatMedia(item.media)}</p>
                    <h3>{item.name}</h3>
                    <p>{item.description}</p>
                    <dl>
                      <dt>{de.speed}</dt><dd>{formatSpeed(item.maxSpeedMbps)}</dd>
                      <dt>{de.maxLength}</dt><dd>{item.maxLengthM} m</dd>
                    </dl>
                    <label className="purchase-count">
                      Anzahl
                      <input
                        type="number"
                        min="1"
                        max="99"
                        value={shopQuantity[item.id] ?? 1}
                        onChange={(event) => setShopQuantity((current) => ({
                          ...current,
                          [item.id]: Math.max(1, Math.min(99, Number(event.target.value))),
                        }))}
                      />
                    </label>
                    <button
                      className="button primary"
                      onClick={() => buyCableQuantity(item.id, shopQuantity[item.id] ?? 1, Math.min(3, item.maxLengthM))}
                      disabled={game.cash < item.price * (shopQuantity[item.id] ?? 1)}
                    >
                      {de.buy} · {formatMoney(item.price * (shopQuantity[item.id] ?? 1))}
                    </button>
                  </article>
                ))}
              </div>
              {game.cableInventory.length > 0 && (
                <div className="panel cable-inventory-panel">
                  <div className="panel-header compact"><h3>{de.cableInventory}</h3><span>{game.cableInventory.length}</span></div>
                  {game.cableInventory.map((entry) => {
                    const item = CABLE_CATALOG[entry.catalogId];
                    return (
                      <div className="cable-inventory-row" key={entry.id}>
                        <span><strong>{entry.label}</strong><small>{item?.name} · {entry.lengthM} m</small></span>
                        <button className="button ghost" onClick={() => sellCable(entry.id)}>{de.sell70}</button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {activeArea === de.inventory && (
            <InventoryPanel
              racks={racks}
              inventory={game.inventory}
              onSell={sellInventoryItem}
              onPlace={placeDevice}
              onNotice={setNotice}
            />
          )}

          {activeArea === de.network && (
            <NetworkPanel
              game={game}
              devices={game.devices}
              cables={game.cables}
              cableInventory={game.cableInventory}
              onAddCable={addCable}
              onRemoveCable={removeCable}
              onReplaceCable={replaceCable}
              onUpdateCableLabel={updateCableLabel}
              onSetCableLength={setCableLength}
              onBreakCable={breakCable}
              onRepairCable={repairCable}
              onSetPortEnabled={setPortEnabled}
              onSetPortLabel={setPortLabel}
              onUpsertInterface={upsertInterface}
              onUpsertVlan={upsertVlan}
              onUpsertDhcpPool={upsertDhcpPool}
              onAddDnsRecord={addDnsRecord}
              onRunDhcpAction={runDhcpAction}
              onDiagnoseNetwork={diagnoseNetwork}
              onUpsertFirewallRule={upsertFirewallRule}
              onUpsertRoute={upsertRoute}
              onRemoveRoute={removeRoute}
              onJumpToDevice={(deviceId) => {
                setSelectedDevice(deviceId);
                setActiveArea(de.datacenter);
              }}
            />
          )}

          {activeArea === de.servers && (
            <ServersPanel
              devices={game.devices}
              onStatus={setDeviceStatus}
              onSelect={(deviceId) => {
                setSelectedDevice(deviceId);
                setActiveArea(de.datacenter);
              }}
            />
          )}

          {activeArea === de.storage && (
            <div className="panel wide-panel">
              <div className="section-heading">
                <div>
                  <p className="eyebrow">{de.tierCapacity}</p>
                  <h2>{de.storagePools}</h2>
                </div>
                <button className="button" onClick={() => setNotice('Keine Speicherarrays sind installiert. Kaufe Speicherhardware in einer späteren Beschaffungserweiterung.')}>
                  {de.addPool}
                </button>
              </div>
              <div className="empty-state">
                <strong>{de.noStoragePools}</strong>
                <span>{de.noStorageHint}</span>
              </div>
            </div>
          )}

          {activeArea === de.monitoring && <MonitoringPanel game={game} />}

          {activeArea === de.customers && (
            <div className="panel wide-panel">
              <div className="section-heading">
                <div>
                  <p className="eyebrow">{de.contracts}</p>
                  <h2>{de.customerOrders}</h2>
                </div>
              </div>
              <div className="objective-grid">
                <ObjectiveCard
                  title="Grundinfrastruktur"
                  detail="Gestell und Kernswitch sind installiert"
                  complete={racks.length > 0 && game.devices.some((device) => CATALOG[device.catalogId]?.category === 'network')}
                />
                <ObjectiveCard
                  title="Erster Serverbetrieb"
                  detail="Mindestens ein Server ist online"
                  complete={game.devices.some((device) => CATALOG[device.catalogId]?.category === 'server' && device.status === 'online')}
                />
                <ObjectiveCard
                  title="Physische Verbindung"
                  detail="Mindestens eine aktive Kabelverbindung"
                  complete={game.cables.some((cable) => cable.status === 'up')}
                />
                <ObjectiveCard
                  title="DHCP-Betrieb"
                  detail="Mindestens eine DHCP-Lease oder Reservierung"
                  complete={game.network.dhcpPools.some((pool) => pool.leases.length > 0 || pool.reservations.length > 0)}
                />
              </div>
              <div className="contract-grid">
                <ContractCard
                  title="LokalePixel GmbH"
                  reward="2.400 € / Monat"
                  requirements="1 Compute-Server · 99 % Verfügbarkeit"
                  onAccept={() => setNotice('Vertrag geprüft. Das Akzeptieren von Serviceverträgen benötigt eine spätere Wirtschaftsphase.')}
                />
                <ContractCard
                  title="Nordwind Analytics"
                  reward="4.800 € / Monat"
                  requirements="2 Compute-Server · eigener Switch"
                  onAccept={() => setNotice('Anforderungen geprüft: Der Vertrag bleibt verfügbar, bis die erforderliche Kapazität eingebaut ist.')}
                />
              </div>
            </div>
          )}

          {activeArea === de.research && (
            <div className="panel wide-panel">
              <div className="section-heading">
                <div>
                  <p className="eyebrow">{de.innovation}</p>
                  <h2>{de.researchQueue}</h2>
                </div>
                <div className="budget">{game.research} RP</div>
              </div>
              <div className="research-grid">
                {[
                  ['Effiziente Gestellkühlung', 'Wärmelast um 10 % reduzieren', 120],
                  ['Virtualisierungskern', 'Serverdichte erhöhen', 180],
                  ['Intelligente PDU', 'Energiemessung verbessern', 140],
                ].map(([title, detail, cost]) => (
                  <article className="hardware-card" key={String(title)}>
                    <p className="category">{de.research}</p>
                    <h3>{title}</h3>
                    <p>{detail}</p>
                    <button className="button" onClick={() => setNotice(`${title} mit ${cost} Forschungspunkten eingereiht; der Forschungsfortschritt wird in dieser Phase nicht simuliert.`)}>
                      {de.queue} · {String(cost)} FP
                    </button>
                  </article>
                ))}
              </div>
            </div>
          )}

          {activeArea === de.events && (
            <div className="panel wide-panel">
              <div className="section-heading">
                <div>
                  <p className="eyebrow">{de.operationsLog}</p>
                  <h2>{de.facilityEvents}</h2>
                </div>
                <button className="button ghost" onClick={() => setNotice('Das Ereignisprotokoll ist aktuell; keine Ereignisse wurden gelöscht.')}>
                  {de.checkLatest}
                </button>
              </div>
              <div className="event-list">
                {game.eventLog.map((event, index) => (
                  <div className="event-row" key={`${event}-${index}`}>
                    <span>{de.day.toUpperCase()} {String(game.day).padStart(2, '0')}</span>
                    <p>{event}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeArea === de.terminal && (
            <TerminalPanel
              gameName={game.name}
              devices={game.devices}
              network={game.network}
              onRunNetworkCommand={runNetworkCommand}
              onNotice={setNotice}
            />
          )}

          {activeArea === de.saves && (
            <SavesPanel
              savedSlots={savedSlots}
              autoSave={game.autoSave}
              onSave={saveSlot}
              onLoad={loadSlot}
              onDelete={deleteSlot}
              onExport={exportSave}
              onImport={importSave}
              onNewGame={newGame}
              onNotice={setNotice}
              onAutoSave={setAutoSave}
            />
          )}
        </section>
        <div className="bottom-events" aria-label={de.bottomEvents}>
          <span>{de.bottomEvents}</span>
          <div>
            {game.eventLog.slice(0, 3).map((event, index) => (
              <p key={`${event}-${index}`}>{event}</p>
            ))}
          </div>
        </div>
      </main>
    </div>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="metric">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

function DeviceInspector({
  device,
  onStatus,
  onDecommission,
  onRestart,
  onRepair,
  onConfigure,
  onRename,
}: {
  device: import('./types').DeviceInstance;
  onStatus: (deviceId: string, status: 'online' | 'offline') => void;
  onDecommission: (deviceId: string) => void;
  onRestart: (deviceId: string) => void;
  onRepair: (deviceId: string) => void;
  onConfigure: (deviceId: string) => void;
  onRename: (deviceId: string, name: string) => void;
}) {
  const item = CATALOG[device.catalogId];
  return (
    <div className="inspector-body">
      <div className="inspector-title">
        <strong>{device.name}</strong>
        <span className={`badge ${device.status}`}>{device.status}</span>
      </div>
      <dl className="detail-grid">
        <dt>{de.model}</dt><dd>{item?.name}</dd>
        <dt>{de.health}</dt><dd>{device.health}%</dd>
        <dt>{de.power}</dt><dd>{item?.watts ?? 0} W</dd>
        {device.unitStart !== undefined && <><dt>{de.position}</dt><dd>HE {device.unitStart}</dd></>}
        {device.ip && <><dt>{de.address}</dt><dd>{device.ip}</dd></>}
      </dl>
      <div className="port-list">
        <p className="eyebrow">{de.ports}</p>
        {device.ports.length ? device.ports.map((port) => (
          <div className="port-row" key={port.id}>
            <span>{port.name}</span>
            <span>{port.connectedTo ? de.linked : de.open}</span>
          </div>
        )) : <p className="muted">{de.noNetworkPorts}</p>}
      </div>
      <div className="button-row">
        {device.status === 'online' ? (
          <button className="button ghost" onClick={() => onStatus(device.id, 'offline')}>{de.powerOff}</button>
        ) : (
          <button className="button" onClick={() => onStatus(device.id, 'online')}>{de.powerOn}</button>
        )}
        <button className="button" onClick={() => onRestart(device.id)}>{de.restart}</button>
        <button className="button" onClick={() => onConfigure(device.id)}>{de.configure}</button>
        <button className="button" onClick={() => onRepair(device.id)}>{de.repair}</button>
        <button className="button ghost" onClick={() => {
          const name = window.prompt('Neuer Gerätename', device.name);
          if (name) onRename(device.id, name);
        }}>{de.rename}</button>
        <button className="button danger" onClick={() => {
          if (window.confirm(`${device.name} wirklich stilllegen?`)) onDecommission(device.id);
        }}>{de.decommission}</button>
      </div>
    </div>
  );
}

function InventoryPanel({
  racks,
  inventory,
  onSell,
  onPlace,
  onNotice,
}: {
  racks: import('./types').DeviceInstance[];
  inventory: string[];
  onSell: (id: string) => void;
  onPlace: (inventoryId: string, rackId: string, unitStart: number) => boolean;
  onNotice: (message: string) => void;
}) {
  const [catalogId, setCatalogId] = useState(inventory.find((id) => CATALOG[id]?.rackable) ?? inventory[0] ?? '');
  const [rackId, setRackId] = useState(racks[0]?.id ?? '');
  const [unitStart, setUnitStart] = useState(1);

  useEffect(() => {
    if (!catalogId && inventory.length) setCatalogId(inventory[0]);
  }, [inventory, catalogId]);

  const counts = inventory.reduce<Record<string, number>>((result, id) => {
    result[id] = (result[id] ?? 0) + 1;
    return result;
  }, {});

  return (
    <div className="inventory-layout">
      <div className="panel wide-panel">
        <div className="section-heading">
          <div>
            <p className="eyebrow">{de.installedHardware}</p>
            <h2>{de.inventory}</h2>
          </div>
          <span className="budget">{inventory.length} {de.items}</span>
        </div>
        {inventory.length ? (
          <div className="inventory-list">
            {Object.entries(counts).map(([id, count]) => {
              const item = CATALOG[id];
              return (
                <div
                  className="inventory-row"
                  key={id}
                  draggable
                  onDragStart={(event) => {
                    event.dataTransfer.setData('text/catalog-id', id);
                    event.dataTransfer.effectAllowed = 'copy';
                  }}
                >
                  <div>
                    <strong>{item.name}</strong>
                    <span>{item.category} · {item.units}U · Qty {count}</span>
                  </div>
                  <button className="button ghost" onClick={() => onSell(id)}>{de.sell70}</button>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="empty-state"><strong>{de.inventoryEmpty}</strong><span>{de.inventoryEmptyHint}</span></div>
        )}
      </div>

      <div className="panel mount-panel">
        <div className="panel-header compact"><h3>{de.mountHardware}</h3></div>
        <label>
          {de.inventoryItem}
          <select value={catalogId} onChange={(event) => setCatalogId(event.target.value)}>
            {inventory.filter((id) => CATALOG[id]?.rackable).map((id) => (
              <option key={id} value={id}>{CATALOG[id].name}</option>
            ))}
          </select>
        </label>
        <label>
          {de.targetRack}
          <select value={rackId} onChange={(event) => setRackId(event.target.value)}>
            {racks.map((rack) => <option key={rack.id} value={rack.id}>{rack.name}</option>)}
          </select>
        </label>
        <label>
          {de.startUnit}
          <input type="number" min="1" max="42" value={unitStart} onChange={(event) => setUnitStart(Number(event.target.value))} />
        </label>
        <button
          className="button primary"
          disabled={!catalogId || !rackId}
          onClick={() => {
            if (!onPlace(catalogId, rackId, unitStart)) onNotice('Einbau abgelehnt. Bitte Gestellbelegung prüfen.');
          }}
        >
          {de.mountInRack}
        </button>
      </div>
    </div>
  );
}

function LogicalNetworkOverview({
  game,
  devices,
  cables,
  onJumpToDevice,
}: {
  game: import('./types').GameState;
  devices: import('./types').DeviceInstance[];
  cables: import('./types').Cable[];
  onJumpToDevice: (deviceId: string) => void;
}) {
  const nodes = devices.filter((device) => device.ports.length > 0 || CATALOG[device.catalogId]?.category === 'router');
  const positions = new Map<string, { x: number; y: number }>();
  nodes.forEach((node, index) => {
    positions.set(node.id, {
      x: 150 + (index % 4) * 210,
      y: 80 + Math.floor(index / 4) * 150,
    });
  });
  return (
    <div className="panel logical-network-panel">
      <div className="panel-header compact">
        <h3>{de.logicalOverview}</h3>
        <span>{nodes.length} Geräte · {cables.length} Links</span>
      </div>
      <div className="logical-network-canvas">
        <svg viewBox="0 0 900 240" role="img" aria-label="Logische Netzübersicht">
          {cables.map((cable) => {
            const a = positions.get(cable.a.deviceId);
            const b = positions.get(cable.b.deviceId);
            if (!a || !b) return null;
            return (
              <line
                key={cable.id}
                x1={a.x}
                y1={a.y}
                x2={b.x}
                y2={b.y}
                className={cable.status === 'up' ? 'logical-link up' : 'logical-link down'}
              />
            );
          })}
          {nodes.map((node) => {
            const position = positions.get(node.id)!;
            const iface = game.network.interfaces.find((entry) => entry.deviceId === node.id);
            const vlan = iface?.vlanMode === 'access' ? iface.accessVlan : iface?.nativeVlan;
            return (
              <g
                key={node.id}
                className={`logical-node ${node.status}`}
                transform={`translate(${position.x - 58}, ${position.y - 35})`}
                onClick={() => onJumpToDevice(node.id)}
                role="button"
                aria-label={`${node.name} auswählen`}
              >
                <rect x="0" y="0" width="116" height="70" rx="8" />
                <circle cx="18" cy="18" r="5" className={node.status === 'online' ? 'node-led online' : 'node-led offline'} />
                <text x="30" y="23" className="logical-node-title">{node.name}</text>
                <text x="12" y="43" className="logical-node-detail">{iface?.ipv4 ?? 'Keine IP'}</text>
                <text x="12" y="59" className="logical-node-detail">VLAN {vlan ?? '-'}</text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}

function NetworkPanel({
  game,
  devices,
  cables,
  cableInventory,
  onAddCable,
  onRemoveCable,
  onReplaceCable,
  onUpdateCableLabel,
  onSetCableLength,
  onBreakCable,
  onRepairCable,
  onSetPortEnabled,
  onSetPortLabel,
  onUpsertInterface,
  onUpsertVlan,
  onUpsertDhcpPool,
  onAddDnsRecord,
  onRunDhcpAction,
  onDiagnoseNetwork,
  onJumpToDevice,
  onUpsertFirewallRule,
  onUpsertRoute,
  onRemoveRoute,
}: {
  game: import('./types').GameState;
  devices: import('./types').DeviceInstance[];
  cables: import('./types').Cable[];
  cableInventory: import('./types').CableInventoryItem[];
  onAddCable: (aDeviceId: string, aPortId: string, bDeviceId: string, bPortId: string, catalogId?: string, lengthM?: number, label?: string) => boolean;
  onRemoveCable: (cableId: string) => void;
  onReplaceCable: (cableId: string, catalogId: string, lengthM: number, label: string) => boolean;
  onUpdateCableLabel: (cableId: string, label: string) => void;
  onSetCableLength: (cableId: string, lengthM: number) => boolean;
  onBreakCable: (cableId: string) => void;
  onRepairCable: (cableId: string) => void;
  onSetPortEnabled: (deviceId: string, portId: string, enabled: boolean) => void;
  onSetPortLabel: (deviceId: string, portId: string, label: string) => void;
  onUpsertInterface: (config: import('./types').InterfaceConfig) => void;
  onUpsertVlan: (vlan: import('./types').VLANConfig) => void;
  onUpsertDhcpPool: (pool: import('./types').DHCPPool) => void;
  onAddDnsRecord: (zoneName: string, record: import('./types').DNSRecord) => void;
  onRunDhcpAction: (action: 'discover' | 'request' | 'renew' | 'release' | 'decline', poolId: string, mac: string, ip?: string, hostname?: string) => string;
  onDiagnoseNetwork: () => void;
  onJumpToDevice: (deviceId: string) => void;
  onUpsertFirewallRule: (rule: import('./types').FirewallRule) => void;
  onUpsertRoute: (route: import('./types').RouteEntry) => void;
  onRemoveRoute: (routeId: string) => void;
}) {
  const networkDevices = devices.filter((device) => device.ports.length > 0);
  const [aDevice, setADevice] = useState(networkDevices[0]?.id ?? '');
  const [aPort, setAPort] = useState(networkDevices[0]?.ports[0]?.id ?? '');
  const [bDevice, setBDevice] = useState(networkDevices[1]?.id ?? '');
  const [bPort, setBPort] = useState(networkDevices[1]?.ports[0]?.id ?? '');
  const [catalogId, setCatalogId] = useState(cableInventory[0]?.catalogId ?? 'cat5e');
  const [lengthM, setLengthM] = useState(3);
  const [cableLabel, setCableLabel] = useState('Patch 01');
  const [selectedCableId, setSelectedCableId] = useState(cables[0]?.id ?? '');
  const [selectedLabel, setSelectedLabel] = useState(cables[0]?.label ?? '');
  const [selectedLength, setSelectedLength] = useState(cables[0]?.lengthM ?? 3);
  const [replacementCatalogId, setReplacementCatalogId] = useState(cables[0] ? CABLE_CATALOG[cables[0].catalogId]?.id : 'cat6');
  const [networkTab, setNetworkTab] = useState<'IP' | 'VLAN' | 'DHCP' | 'DNS' | 'Routing' | 'Firewall' | 'Diagnostics'>('IP');
  const [subnetCidr, setSubnetCidr] = useState('10.20.0.0/24');
  const [splitCount, setSplitCount] = useState(2);
  const [interfaceDeviceId, setInterfaceDeviceId] = useState(game.network.interfaces[0]?.deviceId ?? '');
  const [interfacePortId, setInterfacePortId] = useState(game.network.interfaces[0]?.portId ?? '');
  const [interfaceIPv4, setInterfaceIPv4] = useState(game.network.interfaces[0]?.ipv4 ?? '');
  const [interfaceIPv6, setInterfaceIPv6] = useState(game.network.interfaces[0]?.ipv6 ?? '');
  const [interfaceMode, setInterfaceMode] = useState<'access' | 'trunk'>(game.network.interfaces[0]?.vlanMode ?? 'access');
  const [interfaceVlan, setInterfaceVlan] = useState(game.network.interfaces[0]?.accessVlan ?? 10);
  const [vlanId, setVlanId] = useState(30);
  const [vlanName, setVlanName] = useState('USERS');
  const [vlanSubnet, setVlanSubnet] = useState('10.30.0.0/24');
  const [vlanGateway, setVlanGateway] = useState('10.30.0.1');
  const [dhcpPoolId, setDhcpPoolId] = useState('dhcp-vlan30');
  const [dhcpStart, setDhcpStart] = useState('10.30.0.50');
  const [dhcpEnd, setDhcpEnd] = useState('10.30.0.99');
  const [dhcpMac, setDhcpMac] = useState('02:aa:bb:cc:dd:01');
  const [dnsName, setDnsName] = useState('host.datacenter.local');
  const [dnsType, setDnsType] = useState<import('./types').DNSRecordType>('A');
  const [dnsValue, setDnsValue] = useState('10.30.0.10');
  const [routeDestination, setRouteDestination] = useState('10.30.0.0/24');
  const [routeNextHop, setRouteNextHop] = useState('10.10.10.1');
  const [firewallSource, setFirewallSource] = useState('10.30.0.0/24');
  const [firewallDestination, setFirewallDestination] = useState('10.10.10.0/24');
  const [firewallAction, setFirewallAction] = useState<'allow' | 'deny'>('allow');

  const deviceA = networkDevices.find((device) => device.id === aDevice);
  const deviceB = networkDevices.find((device) => device.id === bDevice);
  const portA = deviceA?.ports.find((port) => port.id === aPort);
  const portB = deviceB?.ports.find((port) => port.id === bPort);
  const selectedCable = cables.find((cable) => cable.id === selectedCableId);

  useEffect(() => {
    if (!selectedCable) return;
    setSelectedLabel(selectedCable.label);
    setSelectedLength(selectedCable.lengthM);
  }, [selectedCable]);

  const preview = useMemo(
    () => validateConnection(game, aDevice, aPort, bDevice, bPort, catalogId, lengthM),
    [game, aDevice, aPort, bDevice, bPort, catalogId, lengthM],
  );
  const diagnostics = diagnoseTopology(game);
  const subnetInfo = calculateSubnet(subnetCidr);
  const splitSubnets = splitIPv4Subnet(subnetCidr, splitCount);

  return (
    <div className="network-phase2">
      <LogicalNetworkOverview game={game} devices={devices} cables={cables} onJumpToDevice={onJumpToDevice} />
      <div className="network-layout">
        <div className="panel cable-panel">
          <div className="section-heading">
            <div>
              <p className="eyebrow">{de.physicalLayer}</p>
              <h2>{de.cableManager}</h2>
            </div>
            <span className="budget">{cableInventory.length} {de.cableItems}</span>
          </div>
          <div className="cable-form">
            <label>
              {de.sourceDevice}
              <select value={aDevice} onChange={(event) => {
                const next = event.target.value;
                setADevice(next);
                setAPort(networkDevices.find((device) => device.id === next)?.ports[0]?.id ?? '');
              }}>
                {networkDevices.map((device) => <option value={device.id} key={device.id}>{device.name}</option>)}
              </select>
            </label>
            <label>
              {de.sourcePort}
              <select value={aPort} onChange={(event) => setAPort(event.target.value)}>
                {deviceA?.ports.map((port) => <option value={port.id} key={port.id}>{port.label || port.name} · {port.kind}</option>)}
              </select>
            </label>
            <label>
              {de.targetDevice}
              <select value={bDevice} onChange={(event) => {
                const next = event.target.value;
                setBDevice(next);
                setBPort(networkDevices.find((device) => device.id === next)?.ports[0]?.id ?? '');
              }}>
                {networkDevices.map((device) => <option value={device.id} key={device.id}>{device.name}</option>)}
              </select>
            </label>
            <label>
              {de.targetPort}
              <select value={bPort} onChange={(event) => setBPort(event.target.value)}>
                {deviceB?.ports.map((port) => <option value={port.id} key={port.id}>{port.label || port.name} · {port.kind}</option>)}
              </select>
            </label>
            <label>
              {de.cable}
              <select value={catalogId} onChange={(event) => setCatalogId(event.target.value)}>
                {CABLE_CATALOG_LIST.map((item) => (
                  <option value={item.id} key={item.id}>{item.name}</option>
                ))}
              </select>
            </label>
            <label>
              {de.length}
              <input type="number" min="1" max={CABLE_CATALOG[catalogId]?.maxLengthM ?? 100} value={lengthM} onChange={(event) => setLengthM(Number(event.target.value))} />
            </label>
            <label className="cable-label-field">
              {de.label}
              <input value={cableLabel} onChange={(event) => setCableLabel(event.target.value)} />
            </label>
          </div>
          <div className={preview.ok ? 'connection-preview ok' : 'connection-preview error'}>
            <span>{preview.ok ? de.validLink : de.connectionError}</span>
            <strong>{preview.error}</strong>
          </div>
          <div className="endpoint-preview">
            <div className={portA?.connectedTo ? 'endpoint-card linked' : 'endpoint-card'}>
              <span>{de.source}</span><strong>{deviceA?.name}</strong>
              <small>{portA?.label || portA?.name} · {portA?.kind} · {portA?.enabled ? de.enabled : de.disabled}</small>
              {portA && (
                <div className="button-row">
                  <button className="button tiny ghost" onClick={() => onSetPortLabel(aDevice, aPort, `${portA.label || portA.name}-A`)}>{de.relabel}</button>
                  <button className="button tiny" onClick={() => onSetPortEnabled(aDevice, aPort, !portA.enabled)}>
                    {portA.enabled ? de.disablePort : de.enablePort}
                  </button>
                </div>
              )}
            </div>
            <span className={preview.ok ? 'preview-link active' : 'preview-link'} />
            <div className={portB?.connectedTo ? 'endpoint-card linked' : 'endpoint-card'}>
              <span>{de.target}</span><strong>{deviceB?.name}</strong>
              <small>{portB?.label || portB?.name} · {portB?.kind} · {portB?.enabled ? de.enabled : de.disabled}</small>
              {portB && (
                <div className="button-row">
                  <button className="button tiny ghost" onClick={() => onSetPortLabel(bDevice, bPort, `${portB.label || portB.name}-B`)}>{de.relabel}</button>
                  <button className="button tiny" onClick={() => onSetPortEnabled(bDevice, bPort, !portB.enabled)}>
                    {portB.enabled ? de.disablePort : de.enablePort}
                  </button>
                </div>
              )}
            </div>
          </div>
          <button
            className="button primary"
            onClick={() => onAddCable(aDevice, aPort, bDevice, bPort, catalogId, lengthM, cableLabel)}
            disabled={!preview.ok}
          >
            {de.connectCable}
          </button>
        </div>

        <div className="panel cable-list-panel">
          <div className="panel-header compact"><h3>{de.routedCables}</h3><span>{cables.length}</span></div>
          {cables.map((cable) => {
            const a = devices.find((device) => device.id === cable.a.deviceId);
            const b = devices.find((device) => device.id === cable.b.deviceId);
            const aPort = a?.ports.find((port) => port.id === cable.a.portId);
            const bPort = b?.ports.find((port) => port.id === cable.b.portId);
            return (
              <button
                className={cable.id === selectedCableId ? 'cable-row selected' : 'cable-row'}
                key={cable.id}
                onClick={() => setSelectedCableId(cable.id)}
              >
                <span><strong>{cable.label}</strong><small>{a?.name}:{aPort?.label || aPort?.name}</small></span>
                <span className={`cable-line ${cable.status}`} />
                <span><strong>{formatSpeed(cable.linkSpeedMbps)}</strong><small>{b?.name}:{bPort?.label || bPort?.name}</small></span>
                <span className={`badge ${cable.status}`}>{cable.status}</span>
              </button>
            );
          })}
        </div>
      </div>

      {selectedCable && (
        <div className="panel cable-editor">
          <div className="panel-header compact"><h3>{de.cableEditor}</h3><span>{CABLE_CATALOG[selectedCable.catalogId]?.name}</span></div>
          <div className="cable-editor-grid">
            <label>{de.label}<input value={selectedLabel} onChange={(event) => setSelectedLabel(event.target.value)} /></label>
            <label>{de.length} (m)<input type="number" min="1" max={CABLE_CATALOG[selectedCable.catalogId]?.maxLengthM ?? 100} value={selectedLength} onChange={(event) => setSelectedLength(Number(event.target.value))} /></label>
            <label>{de.replacement}<select value={replacementCatalogId} onChange={(event) => setReplacementCatalogId(event.target.value)}>
              {CABLE_CATALOG_LIST.map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}
            </select></label>
            <div className="cable-editor-actions">
              <button className="button" onClick={() => onUpdateCableLabel(selectedCable.id, selectedLabel)}>{de.saveLabel}</button>
              <button className="button" onClick={() => onSetCableLength(selectedCable.id, selectedLength)}>{de.setLength}</button>
              <button className="button" onClick={() => onReplaceCable(selectedCable.id, replacementCatalogId, selectedLength, selectedLabel)}>{de.replaceCable}</button>
              {selectedCable.status === 'broken' ? (
                <button className="button" onClick={() => onRepairCable(selectedCable.id)}>{de.repair}</button>
              ) : (
                <button className="button danger" onClick={() => onBreakCable(selectedCable.id)}>{de.breakCable}</button>
              )}
              <button className="button danger" onClick={() => onRemoveCable(selectedCable.id)}>{de.remove}</button>
            </div>
          </div>
        </div>
      )}

      <div className="panel network-management-panel">
        <div className="panel-header compact">
          <h3>{de.networkManagement}</h3>
          <span>{game.network.interfaces.length} {de.interfaces}</span>
        </div>
        <div className="network-tabs" role="tablist">
          {([
            ['IP', 'IP'],
            ['VLAN', 'VLAN'],
            ['DHCP', 'DHCP'],
            ['DNS', 'DNS'],
            ['Routing', 'Routing'],
            ['Firewall', 'Firewall'],
            ['Diagnostics', 'Diagnose'],
          ] as const).map(([tab, label]) => (
            <button
              key={tab}
              className={networkTab === tab ? 'network-tab active' : 'network-tab'}
              onClick={() => setNetworkTab(tab)}
            >
              {label}
            </button>
          ))}
        </div>

        {networkTab === 'IP' && (
          <div className="network-tab-content">
            <div className="subnet-calculator">
              <label>{de.ipv4Cidr}<input value={subnetCidr} onChange={(event) => setSubnetCidr(event.target.value)} /></label>
              <label>{de.splitCount}<input type="number" min="1" max="256" value={splitCount} onChange={(event) => setSplitCount(Number(event.target.value))} /></label>
              <div className={subnetInfo.valid ? 'subnet-result valid' : 'subnet-result error'}>
                {subnetInfo.valid ? (
                  <>
                    <strong>{subnetInfo.network}/{subnetInfo.prefix}</strong>
                    <span>{de.hosts}={subnetInfo.hostCount} {de.usable}={subnetInfo.usableStart}-{subnetInfo.usableEnd}</span>
                  </>
                ) : <strong>{subnetInfo.error}</strong>}
              </div>
              {splitSubnets.length > 0 && (
                <div className="split-list">
                  {splitSubnets.map((subnet) => <span key={subnet.network}>{subnet.network}/{subnet.prefix}</span>)}
                </div>
              )}
            </div>
            <div className="interface-config">
              <label>
                {de.interface}
                <select value={`${interfaceDeviceId}:${interfacePortId}`} onChange={(event) => {
                  const [deviceId, portId] = event.target.value.split(':');
                  const entry = game.network.interfaces.find((item) => item.deviceId === deviceId && item.portId === portId);
                  setInterfaceDeviceId(deviceId);
                  setInterfacePortId(portId);
                  setInterfaceIPv4(entry?.ipv4 ?? '');
                  setInterfaceIPv6(entry?.ipv6 ?? '');
                  setInterfaceMode(entry?.vlanMode ?? 'access');
                  setInterfaceVlan(entry?.accessVlan ?? entry?.nativeVlan ?? 10);
                }}>
                  {game.network.interfaces.map((entry) => (
                    <option value={`${entry.deviceId}:${entry.portId}`} key={entry.id}>{entry.id}</option>
                  ))}
                </select>
              </label>
              <label>{de.ipv4Cidr}<input value={interfaceIPv4} onChange={(event) => setInterfaceIPv4(event.target.value)} /></label>
              <label>{de.ipv6Cidr}<input value={interfaceIPv6} onChange={(event) => setInterfaceIPv6(event.target.value)} /></label>
              <label>{de.vlanMode}<select value={interfaceMode} onChange={(event) => setInterfaceMode(event.target.value as 'access' | 'trunk')}>
                <option value="access">{de.access}</option>
                <option value="trunk">{de.trunk}</option>
              </select></label>
              <label>{de.accessNativeVlan}<input type="number" min="1" max="4094" value={interfaceVlan} onChange={(event) => setInterfaceVlan(Number(event.target.value))} /></label>
              <button
                className="button"
                disabled={Boolean(interfaceIPv4 && !isValidIPv4(interfaceIPv4.split('/')[0])) ||
                  Boolean(interfaceIPv6 && !isValidIPv6(interfaceIPv6.split('/')[0]))}
                onClick={() => onUpsertInterface({
                  id: `${interfaceDeviceId}:${interfacePortId}`,
                  deviceId: interfaceDeviceId,
                  portId: interfacePortId,
                  ipv4: interfaceIPv4 || undefined,
                  ipv6: interfaceIPv6 || undefined,
                  vlanMode: interfaceMode,
                  accessVlan: interfaceMode === 'access' ? interfaceVlan : undefined,
                  nativeVlan: interfaceMode === 'trunk' ? interfaceVlan : interfaceVlan,
                  allowedVlans: interfaceMode === 'trunk' ? [10, 20, interfaceVlan] : [interfaceVlan],
                })}
              >
                {de.saveInterface}
              </button>
            </div>
          </div>
        )}

        {networkTab === 'VLAN' && (
          <div className="network-tab-content">
            <div className="table-list">
              {game.network.vlans.map((vlan) => (
                <div className="table-row" key={vlan.id}>
                  <strong>VLAN {vlan.id}</strong><span>{vlan.name}</span><span>{vlan.ipv4Subnet}</span><span>{de.gateway} {vlan.gatewayIPv4}</span>
                </div>
              ))}
            </div>
            <div className="network-form-grid">
              <label>{de.vlanId}<input type="number" min="1" max="4094" value={vlanId} onChange={(event) => setVlanId(Number(event.target.value))} /></label>
              <label>{de.name}<input value={vlanName} onChange={(event) => setVlanName(event.target.value)} /></label>
              <label>{de.ipv4Subnet}<input value={vlanSubnet} onChange={(event) => setVlanSubnet(event.target.value)} /></label>
              <label>{de.gateway}<input value={vlanGateway} onChange={(event) => setVlanGateway(event.target.value)} /></label>
              <button
                className="button"
                disabled={!isValidIPv4(vlanGateway) || !calculateSubnet(vlanSubnet).valid}
                onClick={() => onUpsertVlan({
                  id: vlanId,
                  name: vlanName,
                  ipv4Subnet: vlanSubnet,
                  gatewayIPv4: vlanGateway,
                })}
              >
                {de.saveVlan}
              </button>
            </div>
          </div>
        )}

        {networkTab === 'DHCP' && (
          <div className="network-tab-content">
            <div className="table-list">
              {game.network.dhcpPools.map((pool) => (
                <div className="table-row" key={pool.id}>
                  <strong>{pool.id}</strong><span>VLAN {pool.vlanId}</span><span>{pool.startIP}-{pool.endIP}</span><span>{pool.exhausted ? de.exhausted : de.availablePool}</span>
                  {pool.leases.map((lease) => <small key={`${pool.id}-${lease.mac}`}>{lease.ip} {lease.mac} {lease.state}</small>)}
                </div>
              ))}
            </div>
            <div className="network-form-grid">
              <label>{de.poolId}<input value={dhcpPoolId} onChange={(event) => setDhcpPoolId(event.target.value)} /></label>
              <label>{de.vlanId}<input type="number" value={vlanId} onChange={(event) => setVlanId(Number(event.target.value))} /></label>
              <label>{de.startIp}<input value={dhcpStart} onChange={(event) => setDhcpStart(event.target.value)} /></label>
              <label>{de.endIp}<input value={dhcpEnd} onChange={(event) => setDhcpEnd(event.target.value)} /></label>
              <button
                className="button"
                disabled={!isValidIPv4(dhcpStart) || !isValidIPv4(dhcpEnd)}
                onClick={() => onUpsertDhcpPool({
                  id: dhcpPoolId,
                  vlanId,
                  ipv4Subnet: vlanSubnet,
                  startIP: dhcpStart,
                  endIP: dhcpEnd,
                  gateway: vlanGateway,
                  dnsServers: ['10.10.10.2'],
                  reservations: [],
                  leases: [],
                  exhausted: false,
                })}
              >
                {de.savePool}
              </button>
            </div>
            <div className="dhcp-actions">
              <label>{de.clientMac}<input value={dhcpMac} onChange={(event) => setDhcpMac(event.target.value)} /></label>
              {([
                ['discover', de.discover],
                ['request', de.request],
                ['renew', de.renew],
                ['release', de.release],
                ['decline', de.decline],
              ] as const).map(([action, label]) => (
                <button
                  key={action}
                  className="button tiny"
                  onClick={() => onRunDhcpAction(action, dhcpPoolId, dhcpMac, dhcpStart, 'phase3-client')}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        )}

        {networkTab === 'DNS' && (
          <div className="network-tab-content">
            <div className="table-list">
              {game.network.dnsZones
                .flatMap((zone) => zone.records)
                .map((record) => (
                <div className="table-row" key={record.id}>
                  <strong>{record.name}</strong><span>{record.type}</span><span>{record.value}</span><span>TTL {record.ttl}</span>
                </div>
              ))}
            </div>
            <div className="network-form-grid">
              <label>{de.name}<input value={dnsName} onChange={(event) => setDnsName(event.target.value)} /></label>
              <label>{de.type}<select value={dnsType} onChange={(event) => setDnsType(event.target.value as import('./types').DNSRecordType)}>
                {(['A','AAAA','CNAME','MX','PTR','TXT','NS'] as const).map((type) => <option key={type} value={type}>{type}</option>)}
              </select></label>
              <label>{de.value}<input value={dnsValue} onChange={(event) => setDnsValue(event.target.value)} /></label>
              <button
                className="button"
                onClick={() => onAddDnsRecord('datacenter.local', {
                  id: `dns-${crypto.randomUUID()}`,
                  name: dnsName,
                  type: dnsType,
                  value: dnsValue,
                  ttl: 300,
                })}
              >
                {de.addDnsRecord}
              </button>
            </div>
          </div>
        )}

        {networkTab === 'Routing' && (
          <div className="network-tab-content">
            <div className="table-list">
              {game.network.routes.map((route) => (
                <div className="table-row" key={route.id}>
                  <strong>{route.destination}</strong>
                  <span>über {route.nextHop ?? 'direkt'}</span>
                  <span>{route.protocol}</span>
                  <button className="button tiny danger" onClick={() => onRemoveRoute(route.id)}>Entfernen</button>
                </div>
              ))}
            </div>
            <div className="network-form-grid">
              <label>Zielsubnetz<input value={routeDestination} onChange={(event) => setRouteDestination(event.target.value)} /></label>
              <label>Nächster Hop<input value={routeNextHop} onChange={(event) => setRouteNextHop(event.target.value)} /></label>
              <button
                className="button"
                onClick={() => onUpsertRoute({
                  id: `route-${crypto.randomUUID()}`,
                  deviceId: game.devices.find((device) => CATALOG[device.catalogId]?.category === 'router')?.id ?? 'switch-core',
                  destination: routeDestination,
                  nextHop: routeNextHop,
                  metric: 10,
                  protocol: 'static',
                })}
              >
                Route speichern
              </button>
            </div>
          </div>
        )}

        {networkTab === 'Firewall' && (
          <div className="network-tab-content">
            <div className="table-list">
              {game.network.firewallRules.map((rule) => (
                <div className="table-row" key={rule.id}>
                  <strong>{rule.action === 'allow' ? 'ERLAUBEN' : 'VERWEIGERN'}</strong>
                  <span>{rule.source}</span>
                  <span>{rule.destination}</span>
                  <button
                    className={rule.enabled ? 'button tiny danger' : 'button tiny'}
                    onClick={() => onUpsertFirewallRule({ ...rule, enabled: !rule.enabled })}
                  >
                    {rule.enabled ? 'Deaktivieren' : 'Aktivieren'}
                  </button>
                </div>
              ))}
            </div>
            <div className="network-form-grid">
              <label>Aktion<select value={firewallAction} onChange={(event) => setFirewallAction(event.target.value as 'allow' | 'deny')}>
                <option value="allow">Erlauben</option>
                <option value="deny">Verweigern</option>
              </select></label>
              <label>Quelle<input value={firewallSource} onChange={(event) => setFirewallSource(event.target.value)} /></label>
              <label>Ziel<input value={firewallDestination} onChange={(event) => setFirewallDestination(event.target.value)} /></label>
              <button
                className="button"
                onClick={() => onUpsertFirewallRule({
                  id: `fw-${crypto.randomUUID()}`,
                  enabled: true,
                  action: firewallAction,
                  source: firewallSource,
                  destination: firewallDestination,
                  protocol: 'icmp',
                })}
              >
                Firewallregel speichern
              </button>
            </div>
          </div>
        )}

        {networkTab === 'Diagnostics' && (
          <div className="network-tab-content">
            <button className="button" onClick={onDiagnoseNetwork}>{de.runDiagnostics}</button>
            <div className="diagnostics-list">
              {game.network.diagnostics.map((item, index) => (
                <div className={`diagnostic-row ${item.severity}`} key={`${item.code}-${index}`}>
                  <span>{item.code}</span><p>{item.message}</p>
                </div>
              ))}
            </div>
            <div className="diagnostics-list">
              {game.network.packetEvents.slice(0, 12).map((event) => (
                <div className="packet-row" key={event.id}>
                  <span>{event.protocol}/{event.phase}</span><p>{event.source} → {event.destination}: {event.detail}</p>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="panel diagnostics-panel">
        <div className="panel-header compact"><h3>{de.topologyDiagnostics}</h3><span>{diagnostics.filter((item) => item.severity === 'error').length} {de.errors}</span></div>
        <div className="diagnostics-list">
          {diagnostics.map((item, index) => (
            <div className={`diagnostic-row ${item.severity}`} key={`${item.code}-${index}`}>
              <span>{item.code}</span><p>{item.message}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function ServersPanel({
  devices,
  onStatus,
  onSelect,
}: {
  devices: import('./types').DeviceInstance[];
  onStatus: (deviceId: string, status: 'online' | 'offline') => void;
  onSelect: (deviceId: string) => void;
}) {
  const servers = devices.filter((device) => CATALOG[device.catalogId]?.category === 'server');
  return (
    <div className="panel wide-panel">
      <div className="section-heading">
        <div><p className="eyebrow">{de.computeFleet}</p><h2>{de.servers}</h2></div>
        <span className="budget">{servers.filter((server) => server.status === 'online').length} {de.online}</span>
      </div>
      {servers.length ? (
        <div className="server-table">
          {servers.map((server) => (
            <div className="server-row" key={server.id}>
              <button className="server-name" onClick={() => onSelect(server.id)}>
                <strong>{server.name}</strong>
                <span>{server.ip ?? de.noAddress} · {server.load}% Auslastung</span>
              </button>
              <span className={`badge ${server.status}`}>{server.status}</span>
              <button
                className="button ghost"
                onClick={() => onStatus(server.id, server.status === 'online' ? 'offline' : 'online')}
              >
                {server.status === 'online' ? de.powerOff : de.powerOn}
              </button>
              <button className="button" onClick={() => onSelect(server.id)}>{de.inspect}</button>
            </div>
          ))}
        </div>
      ) : (
        <div className="empty-state"><strong>{de.noServersMounted}</strong><span>{de.noServersMountedHint}</span></div>
      )}
    </div>
  );
}

function MonitoringPanel({ game }: { game: import('./types').GameState }) {
  const online = game.devices.filter((device) => device.status === 'online').length;
  const watts = game.devices.reduce((total, device) => total + (CATALOG[device.catalogId]?.watts ?? 0), 0);
  const heat = game.devices.reduce((total, device) => total + (CATALOG[device.catalogId]?.heat ?? 0), 0);
  return (
    <div className="monitor-grid">
      <div className="panel metric-panel"><p className="eyebrow">{de.fleetStatus}</p><strong>{online}/{game.devices.length}</strong><span>{de.devicesOnline}</span></div>
      <div className="panel metric-panel"><p className="eyebrow">{de.powerDraw}</p><strong>{watts} W</strong><span>{de.estimatedLoad}</span></div>
      <div className="panel metric-panel"><p className="eyebrow">{de.heatOutput}</p><strong>{Math.max(0, heat)} BTU/h</strong><span>{heat > 4000 ? 'Kühlungswarnung' : 'innerhalb der Schätzung'}</span></div>
      <div className="panel metric-panel"><p className="eyebrow">{de.cableInventory}</p><strong>{game.cables.length}</strong><span>{de.physicalLinks}</span></div>
    </div>
  );
}

function ObjectiveCard({
  title,
  detail,
  complete,
}: {
  title: string;
  detail: string;
  complete: boolean;
}) {
  return (
    <article className={complete ? 'objective-card complete' : 'objective-card'}>
      <span>{complete ? 'ERFÜLLT' : 'OFFEN'}</span>
      <strong>{title}</strong>
      <p>{detail}</p>
    </article>
  );
}

function ContractCard({
  title,
  reward,
  requirements,
  onAccept,
}: {
  title: string;
  reward: string;
  requirements: string;
  onAccept: () => void;
}) {
  return (
    <article className="hardware-card">
      <p className="category">{de.availableContract}</p>
      <h3>{title}</h3>
      <dl><dt>{de.reward}</dt><dd>{reward}</dd></dl>
      <p>{requirements}</p>
      <button className="button" onClick={onAccept}>{de.reviewContract}</button>
    </article>
  );
}

function TerminalPanel({
  gameName,
  devices,
  network,
  onRunNetworkCommand,
  onNotice,
}: {
  gameName: string;
  devices: import('./types').DeviceInstance[];
  network: import('./types').NetworkState;
  onRunNetworkCommand: (command: string) => string;
  onNotice: (message: string) => void;
}) {
  const [command, setCommand] = useState('');
  const [history, setHistory] = useState<string[]>([
    `DATACENTER OS v1.0 / ${gameName}`,
    '„help“ eingeben, um Befehle anzuzeigen.',
  ]);

  const run = () => {
    const trimmed = command.trim();
    if (!trimmed) return;
    const [verb, ...args] = trimmed.toLowerCase().split(/\s+/);
    let response = '';
    if (verb === 'clear') {
      setHistory([]);
      setCommand('');
      return;
    }
    const networkCommands = [
      'ping ', 'traceroute ', 'ip addr', 'ip route', 'nslookup ', 'arp',
      'show vlan', 'show mac', 'show routes', 'show dhcp', 'show running-config',
    ];
    const lower = trimmed.toLowerCase();
    if (networkCommands.some((prefix) => lower === prefix.trim() || lower.startsWith(prefix))) {
      response = onRunNetworkCommand(trimmed);
    } else if (verb === 'help') response = de.terminalHelp;
    else if (verb === 'status') response = `${devices.filter((device) => device.status === 'online').length} von ${devices.length} Geräten online`;
    else if (verb === 'devices') response = devices.map((device) => `${device.name} [${device.status === 'online' ? de.online : de.offline}]`).join('\n');
    else response = `${de.commandNotFound}: ${trimmed}`;
    setHistory((current) => [...current, `$ ${trimmed}`, response]);
    setCommand('');
    onNotice(de.terminalCommandExecuted);
  };

  return (
    <div className="panel terminal-panel">
      <div className="terminal-header"><span /><span /><span /><strong>operator@{gameName.toLowerCase()}:~</strong></div>
      <div className="terminal-output" aria-live="polite">
        {history.map((line, index) => <pre key={`${line}-${index}`}>{line}</pre>)}
      </div>
      <form className="terminal-input" onSubmit={(event) => { event.preventDefault(); run(); }}>
        <span>$</span>
        <input
          aria-label="Terminalbefehl"
          value={command}
          onChange={(event) => setCommand(event.target.value)}
          autoComplete="off"
          placeholder={de.enterCommand}
        />
        <button className="button tiny" type="submit">{de.run}</button>
      </form>
    </div>
  );
}

function SavesPanel({
  savedSlots,
  autoSave,
  onSave,
  onLoad,
  onDelete,
  onExport,
  onImport,
  onNewGame,
  onNotice,
  onAutoSave,
}: {
  savedSlots: number[];
  autoSave: boolean;
  onSave: (slot: number) => Promise<boolean>;
  onLoad: (slot: number) => Promise<boolean>;
  onDelete: (slot: number) => Promise<void>;
  onExport: () => void;
  onImport: (text: string) => boolean;
  onNewGame: () => void;
  onNotice: (message: string) => void;
  onAutoSave: (enabled: boolean) => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  return (
    <div className="save-layout">
      <div className="panel wide-panel">
        <div className="section-heading">
          <div><p className="eyebrow">IndexedDB</p><h2>{de.saveSlots}</h2></div>
          <button className="button danger" onClick={() => {
            if (window.confirm(de.newGameConfirm)) onNewGame();
          }}>{de.newGame}</button>
        </div>
        <div className="save-slots">
          {[1, 2, 3].map((slot) => {
            const occupied = savedSlots.includes(slot);
            return (
              <article className="save-slot" key={slot}>
                <div><span>{de.slot} {slot}</span><strong>{occupied ? de.savedGame : de.empty}</strong></div>
                <div className="button-row">
                  <button className="button" onClick={() => void onSave(slot)}>{de.save}</button>
                  <button className="button ghost" disabled={!occupied} onClick={() => void onLoad(slot)}>{de.load}</button>
                  <button className="button tiny danger" disabled={!occupied} onClick={() => void onDelete(slot)}>{de.delete}</button>
                </div>
              </article>
            );
          })}
        </div>
      </div>

      <div className="panel export-panel">
        <div className="panel-header compact"><h3>{de.transfer}</h3></div>
        <p>Exportiere einen versionierten Spielstand als JSON oder importiere einen kompatiblen DATACENTER MANAGER-Spielstand.</p>
        <button className="button" onClick={onExport}>{de.exportSave}</button>
        <input
          ref={fileRef}
          type="file"
          accept=".json,application/json"
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (!file) return;
            void file.text().then((text) => onImport(text));
            event.target.value = '';
          }}
          hidden
        />
        <button className="button primary" onClick={() => fileRef.current?.click()}>{de.importSave}</button>
        <p className="muted">{de.autosave}: {autoSave ? de.enabled : de.disabled}.</p>
        <button className="button ghost" onClick={() => onAutoSave(!autoSave)}>
          {autoSave ? de.disableAutosave : de.enableAutosave}
        </button>
      </div>
    </div>
  );
}
