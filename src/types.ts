export type DeviceCategory =
  | 'rack'
  | 'server'
  | 'network'
  | 'storage'
  | 'power'
  | 'cooling'
  | 'router'
  | 'firewall'
  | 'pdu';

export type PortKind =
  | 'RJ45'
  | 'SFP'
  | 'SFP_PLUS'
  | 'SFP28'
  | 'QSFP'
  | 'QSFP28';

export type PortMedia = 'copper' | 'fiber' | 'dac';
export type LinkDuplex = 'half' | 'full';
export type CableStatus = 'up' | 'down' | 'broken';

export interface CatalogItem {
  id: string;
  name: string;
  category: DeviceCategory;
  assetKey?: string;
  description: string;
  price: number;
  units: number;
  watts: number;
  heat: number;
  ports: number;
  capacity: number;
  rackable: boolean;
  portKinds?: PortKind[];
  portMaxSpeedMbps?: number;
}

export interface Port {
  id: string;
  name: string;
  type: 'ethernet' | 'power';
  kind: PortKind;
  media: PortMedia;
  maxSpeedMbps: number;
  enabled: boolean;
  label: string;
  linkSpeedMbps?: number;
  linkDuplex?: LinkDuplex;
  connectedTo?: { deviceId: string; portId: string };
}

export type CableMedia = 'copper' | 'fiber' | 'dac';
export type CableConnector = 'RJ45' | 'SFP' | 'SFP_PLUS' | 'SFP28' | 'QSFP' | 'QSFP28';

export interface CableCatalogItem {
  id: string;
  name: string;
  category: 'Cat5e' | 'Cat6' | 'Cat6a' | 'OS2' | 'OM3' | 'OM4' | 'DAC';
  description: string;
  price: number;
  media: CableMedia;
  connectors: CableConnector[];
  maxLengthM: number;
  maxSpeedMbps: number;
}

export interface CableInventoryItem {
  id: string;
  catalogId: string;
  label: string;
  lengthM: number;
}

export interface DeviceInstance {
  id: string;
  catalogId: string;
  name: string;
  status: 'online' | 'offline';
  health: number;
  rackId?: string;
  unitStart?: number;
  rackX?: number;
  rackY?: number;
  ports: Port[];
  load: number;
  ip?: string;
}

export interface Cable {
  id: string;
  a: { deviceId: string; portId: string };
  b: { deviceId: string; portId: string };
  type: 'ethernet';
  catalogId: string;
  label: string;
  lengthM: number;
  status: CableStatus;
  linkSpeedMbps: number;
  linkDuplex: LinkDuplex;
}

export interface GameState {
  version: number;
  name: string;
  day: number;
  tick: number;
  cash: number;
  reputation: number;
  research: number;
  devices: DeviceInstance[];
  inventory: string[];
  cableInventory: CableInventoryItem[];
  cables: Cable[];
  rackCount: number;
  autoSave: boolean;
  eventLog: string[];
  selectedDeviceId?: string;
  placementMode?: 'rack';
  placementHint?: string;
  network: NetworkState;
  paused: boolean;
  speed: 1 | 2 | 4;
}

export interface SaveEnvelope {
  version: number;
  savedAt: string;
  state: GameState;
}

export type IPFamily = 'ipv4' | 'ipv6';

export interface InterfaceConfig {
  id: string;
  deviceId: string;
  portId: string;
  ipv4?: string;
  ipv6?: string;
  vlanMode: 'access' | 'trunk';
  accessVlan?: number;
  nativeVlan?: number;
  allowedVlans: number[];
}

export interface VLANConfig {
  id: number;
  name: string;
  ipv4Subnet: string;
  ipv6Subnet?: string;
  gatewayIPv4: string;
  gatewayIPv6?: string;
}

export interface DHCPReservation {
  mac: string;
  ip: string;
  hostname: string;
}

export interface DHCPLease {
  ip: string;
  mac: string;
  hostname: string;
  deviceId?: string;
  expiresAt: number;
  state: 'offered' | 'bound' | 'reserved';
}

export interface DHCPPool {
  id: string;
  vlanId: number;
  ipv4Subnet: string;
  startIP: string;
  endIP: string;
  gateway: string;
  dnsServers: string[];
  reservations: DHCPReservation[];
  leases: DHCPLease[];
  exhausted: boolean;
}

export type DNSRecordType = 'A' | 'AAAA' | 'CNAME' | 'MX' | 'PTR' | 'TXT' | 'NS';

export interface DNSRecord {
  id: string;
  name: string;
  type: DNSRecordType;
  value: string;
  ttl: number;
}

export interface DNSZone {
  id: string;
  name: string;
  records: DNSRecord[];
}

export interface ARPEntry {
  ip: string;
  mac: string;
  vlanId: number;
  state: 'resolved' | 'pending';
}

export interface NeighborEntry {
  ip: string;
  mac: string;
  vlanId: number;
  state: 'reachable' | 'stale';
}

export interface MACEntry {
  mac: string;
  deviceId: string;
  portId: string;
  vlanId: number;
  learnedAt: number;
}

export interface RouteEntry {
  id: string;
  deviceId: string;
  destination: string;
  nextHop?: string;
  metric: number;
  protocol: 'connected' | 'static' | 'dhcp';
}

export interface FirewallRule {
  id: string;
  enabled: boolean;
  action: 'allow' | 'deny';
  source: string;
  destination: string;
  protocol: 'any' | 'icmp' | 'tcp' | 'udp';
  destinationPort?: number;
}

export interface PacketEvent {
  id: string;
  tick: number;
  protocol: 'ARP' | 'NDP' | 'DHCP' | 'DNS' | 'ICMP' | 'TCP' | 'UDP';
  phase: 'discover' | 'offer' | 'request' | 'ack' | 'decline' | 'release' | 'renew' |
    'request' | 'reply' | 'resolve' | 'flood' | 'broadcast' | 'route' | 'deny' | 'allow';
  source: string;
  destination: string;
  vlanId?: number;
  detail: string;
}

export interface NetworkDiagnostic {
  severity: 'ok' | 'warning' | 'error';
  code: string;
  message: string;
}

export interface NetworkState {
  version: number;
  interfaces: InterfaceConfig[];
  vlans: VLANConfig[];
  dhcpPools: DHCPPool[];
  dnsZones: DNSZone[];
  dnsCache: Record<string, { value: string; expiresAt: number }>;
  negativeCache: Record<string, { message: string; expiresAt: number }>;
  arpTable: ARPEntry[];
  neighborTable: NeighborEntry[];
  macTable: MACEntry[];
  routes: RouteEntry[];
  firewallRules: FirewallRule[];
  packetEvents: PacketEvent[];
  diagnostics: NetworkDiagnostic[];
}
