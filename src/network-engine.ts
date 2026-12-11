import type {
  DeviceInstance,
  GameState,
  InterfaceConfig,
  VLANConfig,
  DHCPPool,
  DHCPLease,
  DNSRecord,
  DNSZone,
  RouteEntry,
  NetworkState,
  NetworkDiagnostic,
  PacketEvent,
} from './types';

export function isValidIPv4(value: string): boolean {
  const parts = value.split('.');
  if (parts.length !== 4) return false;
  return parts.every((part) => /^\d+$/.test(part) && Number(part) >= 0 && Number(part) <= 255);
}

export function isValidIPv6(value: string): boolean {
  if (!value.includes(':')) return false;
  if (value.length > 45) return false;
  const withoutZone = value.split('%')[0];
  if (!/^[0-9a-fA-F:.]+$/.test(withoutZone)) return false;
  if (withoutZone.includes(':::')) return false;
  if (withoutZone.split('::').length > 2) return false;
  if (withoutZone.includes('::')) {
    const [left, right] = withoutZone.split('::');
    const leftCount = left ? left.split(':').filter(Boolean).length : 0;
    const rightCount = right ? right.split(':').filter(Boolean).length : 0;
    return leftCount + rightCount < 8;
  }
  const groups = withoutZone.split(':');
  return groups.length === 8 && groups.every((group) => /^[0-9a-fA-F]{1,4}$/.test(group));
}

export function ipv4ToLong(ip: string): number {
  return ip.split('.').reduce((value, octet) => ((value * 256) + Number(octet)) >>> 0, 0) >>> 0;
}

export function longToIPv4(value: number): string {
  return [
    (value >>> 24) & 255,
    (value >>> 16) & 255,
    (value >>> 8) & 255,
    value & 255,
  ].join('.');
}

export interface SubnetInfo {
  input: string;
  network: string;
  broadcast: string;
  prefix: number;
  hostCount: number;
  usableStart: string;
  usableEnd: string;
  valid: boolean;
  error: string;
}

export function calculateSubnet(cidr: string): SubnetInfo {
  const [ip, prefixText, ...extra] = cidr.trim().split('/');
  const prefix = Number(prefixText);
  if (extra.length || !isValidIPv4(ip) || !Number.isInteger(prefix) || prefix < 0 || prefix > 32) {
    return {
      input: cidr,
      network: '',
      broadcast: '',
      prefix: Number.isInteger(prefix) ? prefix : 0,
      hostCount: 0,
      usableStart: '',
      usableEnd: '',
      valid: false,
      error: 'IPv4-CIDR eingeben, zum Beispiel 10.20.0.0/24.',
    };
  }
  const mask = prefix === 0 ? 0 : (0xffffffff << (32 - prefix)) >>> 0;
  const ipValue = ipv4ToLong(ip);
  const networkValue = (ipValue & mask) >>> 0;
  const broadcastValue = (networkValue | (~mask >>> 0)) >>> 0;
  const hostCount = prefix >= 31 ? 0 : Math.max(0, broadcastValue - networkValue - 1);
  return {
    input: cidr,
    network: longToIPv4(networkValue),
    broadcast: longToIPv4(broadcastValue),
    prefix,
    hostCount,
    usableStart: prefix >= 31 ? longToIPv4(networkValue) : longToIPv4(networkValue + 1),
    usableEnd: prefix >= 31 ? longToIPv4(broadcastValue) : longToIPv4(broadcastValue - 1),
    valid: true,
    error: '',
  };
}

export function splitIPv4Subnet(cidr: string, parts: number): SubnetInfo[] {
  const base = calculateSubnet(cidr);
  if (!base.valid || parts < 1 || parts > 256) return [];
  const usableExponent = Math.ceil(Math.log2(parts));
  const newPrefix = base.prefix + usableExponent;
  if (newPrefix > 30) return [];
  const networkValue = ipv4ToLong(base.network);
  const blockSize = 2 ** (32 - newPrefix);
  return Array.from({ length: 2 ** usableExponent }, (_, index) =>
    calculateSubnet(`${longToIPv4(networkValue + index * blockSize)}/${newPrefix}`),
  ).slice(0, parts);
}

export function ipv4InSubnet(ip: string, cidr: string): boolean {
  const [networkIp, prefixText] = cidr.split('/');
  if (!isValidIPv4(ip) || !isValidIPv4(networkIp)) return false;
  const prefix = Number(prefixText);
  if (!Number.isInteger(prefix) || prefix < 0 || prefix > 32) return false;
  const mask = prefix === 0 ? 0 : (0xffffffff << (32 - prefix)) >>> 0;
  return ((ipv4ToLong(ip) & mask) >>> 0) === ((ipv4ToLong(networkIp) & mask) >>> 0);
}

export function incrementIPv4(ip: string): string {
  return longToIPv4((ipv4ToLong(ip) + 1) >>> 0);
}

export function fakeMAC(deviceId: string): string {
  const hash = Array.from(deviceId).reduce((value, char) => ((value * 31) + char.charCodeAt(0)) >>> 0, 7);
  return `02:${((hash >>> 16) & 255).toString(16).padStart(2, '0')}:${((hash >>> 8) & 255).toString(16).padStart(2, '0')}:${(hash & 255).toString(16).padStart(2, '0')}:00:01`;
}

export function createInitialNetworkState(game: GameState): NetworkState {
  const server = game.devices.find((device) => device.catalogId === 'server_1u');
  const switchDevice = game.devices.find((device) => device.catalogId === 'switch_24p');
  const interfaces: InterfaceConfig[] = [];
  if (server) {
    interfaces.push({
      id: `${server.id}:eth0`,
      deviceId: server.id,
      portId: 'eth0',
      ipv4: '10.10.10.11/24',
      ipv6: '2001:db8:10::11/64',
      vlanMode: 'access',
      accessVlan: 10,
      nativeVlan: 10,
      allowedVlans: [10],
    });
  }
  if (switchDevice) {
    interfaces.push({
      id: `${switchDevice.id}:eth0`,
      deviceId: switchDevice.id,
      portId: 'eth0',
      ipv4: '10.10.10.2/24',
      ipv6: '2001:db8:10::2/64',
      vlanMode: 'access',
      accessVlan: 10,
      nativeVlan: 10,
      allowedVlans: [10],
    });
    interfaces.push({
      id: `${switchDevice.id}:eth1`,
      deviceId: switchDevice.id,
      portId: 'eth1',
      vlanMode: 'trunk',
      nativeVlan: 10,
      allowedVlans: [10, 20],
    });
  }

  const routes: RouteEntry[] = [
    ...(server ? [{
      id: `${server.id}-connected-10`,
      deviceId: server.id,
      destination: '10.10.10.0/24',
      metric: 0,
      protocol: 'connected' as const,
    }] : []),
    ...(switchDevice ? [{
      id: `${switchDevice.id}-connected-10`,
      deviceId: switchDevice.id,
      destination: '10.10.10.0/24',
      metric: 0,
      protocol: 'connected' as const,
    }] : []),
  ];

  return {
    version: 3,
    interfaces,
    vlans: [
      { id: 10, name: 'VERWALTUNG', ipv4Subnet: '10.10.10.0/24', ipv6Subnet: '2001:db8:10::/64', gatewayIPv4: '10.10.10.1', gatewayIPv6: '2001:db8:10::1' },
      { id: 20, name: 'SERVER', ipv4Subnet: '10.20.0.0/24', ipv6Subnet: '2001:db8:20::/64', gatewayIPv4: '10.20.0.1', gatewayIPv6: '2001:db8:20::1' },
    ],
    dhcpPools: [{
      id: 'dhcp-vlan10',
      vlanId: 10,
      ipv4Subnet: '10.10.10.0/24',
      startIP: '10.10.10.50',
      endIP: '10.10.10.99',
      gateway: '10.10.10.1',
      dnsServers: ['10.10.10.2'],
      reservations: [],
      leases: [],
      exhausted: false,
    }],
    dnsZones: [{
      id: 'zone-datacenter',
      name: 'datacenter.local',
      records: [
        { id: 'dns-server-a', name: 'server.datacenter.local', type: 'A', value: '10.10.10.11', ttl: 300 },
        { id: 'dns-switch-a', name: 'switch.datacenter.local', type: 'A', value: '10.10.10.2', ttl: 300 },
        { id: 'dns-server-aaaa', name: 'server.datacenter.local', type: 'AAAA', value: '2001:db8:10::11', ttl: 300 },
        { id: 'dns-zone-ns', name: 'datacenter.local', type: 'NS', value: 'dns.datacenter.local', ttl: 3600 },
      ],
    }],
    dnsCache: {},
    negativeCache: {},
    arpTable: [],
    neighborTable: [],
    macTable: [],
    routes,
    firewallRules: [{
      id: 'allow-established',
      enabled: true,
      action: 'allow',
      source: '10.10.10.0/24',
      destination: '10.10.10.0/24',
      protocol: 'any',
    }],
    packetEvents: [{
      id: 'network-seed',
      tick: game.tick,
      protocol: 'ARP',
      phase: 'broadcast',
      source: 'kern',
      destination: 'rundruf',
      vlanId: 10,
      detail: 'Das Netz wurde initialisiert.',
    }],
    diagnostics: [{
      severity: 'ok',
      code: 'NETWORK_INITIALIZED',
      message: 'Verwaltungs-VLAN 10 und Server-VLAN 20 sind verfügbar.',
    }],
  };
}

export class NetworkEngine {
  state: NetworkState;
  game: GameState;

  constructor(game: GameState, state?: NetworkState) {
    this.game = game;
    this.state = state ?? createInitialNetworkState(game);
  }

  private event(protocol: PacketEvent['protocol'], phase: PacketEvent['phase'], source: string, destination: string, detail: string, vlanId?: number) {
    const event: PacketEvent = {
      id: `packet-${Date.now()}-${this.state.packetEvents.length}`,
      tick: this.game.tick,
      protocol,
      phase,
      source,
      destination,
      vlanId,
      detail,
    };
    this.state.packetEvents = [event, ...this.state.packetEvents].slice(0, 100);
  }

  upsertInterface(config: InterfaceConfig) {
    const index = this.state.interfaces.findIndex((entry) => entry.id === config.id);
    if (index >= 0) this.state.interfaces[index] = config;
    else this.state.interfaces.push(config);
  }

  upsertVlan(vlan: VLANConfig) {
    const index = this.state.vlans.findIndex((entry) => entry.id === vlan.id);
    if (index >= 0) this.state.vlans[index] = vlan;
    else this.state.vlans.push(vlan);
  }

  upsertDhcpPool(pool: DHCPPool) {
    const index = this.state.dhcpPools.findIndex((entry) => entry.id === pool.id);
    pool.exhausted = this.isPoolExhausted(pool);
    if (index >= 0) this.state.dhcpPools[index] = pool;
    else this.state.dhcpPools.push(pool);
  }

  addDnsRecord(zoneName: string, record: DNSRecord) {
    let zone = this.state.dnsZones.find((entry) => entry.name === zoneName);
    if (!zone) {
      zone = { id: `zone-${zoneName}`, name: zoneName, records: [] };
      this.state.dnsZones.push(zone);
    }
    zone.records = [...zone.records.filter((entry) => entry.id !== record.id), record];
  }

  private isPoolExhausted(pool: DHCPPool): boolean {
    if (!isValidIPv4(pool.startIP) || !isValidIPv4(pool.endIP)) return true;
    let current = pool.startIP;
    while (ipv4ToLong(current) <= ipv4ToLong(pool.endIP)) {
      const reserved = pool.reservations.some((entry) => entry.ip === current);
      const leased = pool.leases.some((entry) => entry.ip === current && entry.state !== 'offered');
      if (!reserved && !leased) return false;
      current = incrementIPv4(current);
      if (ipv4ToLong(current) > 0xffffffff) break;
    }
    return true;
  }

  dhcpDiscover(poolId: string, mac: string, hostname: string, deviceId?: string) {
    const pool = this.state.dhcpPools.find((entry) => entry.id === poolId);
    if (!pool) {
      this.event('DHCP', 'decline', mac, 'broadcast', 'DHCP-Pool nicht gefunden.');
      return { phase: 'discover' as const, ok: false, message: 'DHCP-Pool nicht gefunden.' };
    }
    const existingReservation = pool.reservations.find((entry) => entry.mac.toLowerCase() === mac.toLowerCase());
    let candidate = existingReservation?.ip;
    if (!candidate) {
      candidate = pool.startIP;
      while (ipv4ToLong(candidate) <= ipv4ToLong(pool.endIP)) {
        const occupied = pool.leases.some((lease) => lease.ip === candidate && lease.state === 'bound');
        const reserved = pool.reservations.some((entry) => entry.ip === candidate);
        if (!occupied && !reserved) break;
        candidate = incrementIPv4(candidate);
      }
      if (ipv4ToLong(candidate) > ipv4ToLong(pool.endIP)) {
        pool.exhausted = true;
        this.event('DHCP', 'decline', mac, 'broadcast', 'DHCP-Pool erschöpft.', pool.vlanId);
        return { phase: 'discover' as const, ok: false, message: `DHCP-Pool ${pool.id} ist erschöpft.` };
      }
    }
    const lease: DHCPLease = {
      ip: candidate,
      mac,
      hostname,
      deviceId,
      expiresAt: this.game.tick + 360,
      state: 'offered',
    };
    pool.leases = pool.leases.filter((entry) => entry.mac !== mac);
    pool.leases.push(lease);
    pool.exhausted = this.isPoolExhausted(pool);
    this.event('DHCP', 'discover', mac, 'broadcast', `DHCP-DISCOVER für ${hostname}`, pool.vlanId);
    this.event('DHCP', 'offer', pool.gateway, mac, `Biete ${candidate} an`, pool.vlanId);
    return { phase: 'offer' as const, ok: true, message: `DHCP-ANGEBOT ${candidate}`, lease };
  }

  dhcpRequest(poolId: string, mac: string, ip: string) {
    const pool = this.state.dhcpPools.find((entry) => entry.id === poolId);
    if (!pool) return { ok: false, message: 'DHCP-Pool nicht gefunden.' };
    const lease = pool.leases.find((entry) => entry.mac === mac && entry.ip === ip);
    if (!lease) {
      this.event('DHCP', 'decline', mac, 'broadcast', `DHCP-REQUEST für ${ip} abgelehnt`, pool.vlanId);
      return { ok: false, message: `DHCP-ACK für ${ip} nicht möglich: Es wurde kein Angebot erstellt.` };
    }
    lease.state = 'bound';
    lease.expiresAt = this.game.tick + 360;
    this.event('DHCP', 'request', mac, pool.gateway, `DHCP-REQUEST für ${ip}`, pool.vlanId);
    this.event('DHCP', 'ack', pool.gateway, mac, `DHCP-ACK ${ip}`, pool.vlanId);
    return { ok: true, message: `DHCP-ACK ${ip}` };
  }

  dhcpRenew(poolId: string, mac: string) {
    const pool = this.state.dhcpPools.find((entry) => entry.id === poolId);
    if (!pool) return { ok: false, message: 'DHCP-Pool nicht gefunden.' };
    const lease = pool.leases.find((entry) => entry.mac === mac);
    if (!lease) return { ok: false, message: 'Keine aktive DHCP-Lease zum Erneuern.' };
    lease.state = 'bound';
    lease.expiresAt = this.game.tick + 360;
    this.event('DHCP', 'renew', mac, pool.gateway, `DHCP-RENEW ${lease.ip}`, pool.vlanId);
    return { ok: true, message: `DHCP-Lease erneuert: ${lease.ip}` };
  }

  dhcpRelease(poolId: string, mac: string) {
    const pool = this.state.dhcpPools.find((entry) => entry.id === poolId);
    if (!pool) return { ok: false, message: 'DHCP-Pool nicht gefunden.' };
    const lease = pool.leases.find((entry) => entry.mac === mac);
    if (!lease) return { ok: false, message: 'Keine DHCP-Lease zum Freigeben.' };
    pool.leases = pool.leases.filter((entry) => entry.mac !== mac);
    pool.exhausted = this.isPoolExhausted(pool);
    this.event('DHCP', 'release', mac, pool.gateway, `DHCP-RELEASE ${lease.ip}`, pool.vlanId);
    return { ok: true, message: `DHCP-Lease freigegeben: ${lease.ip}` };
  }

  dhcpDecline(poolId: string, mac: string, ip: string) {
    const pool = this.state.dhcpPools.find((entry) => entry.id === poolId);
    if (!pool) return { ok: false, message: 'DHCP-Pool nicht gefunden.' };
    pool.leases = pool.leases.filter((entry) => !(entry.mac === mac && entry.ip === ip));
    this.event('DHCP', 'decline', mac, pool.gateway, `DHCP-DECLINE ${ip}`, pool.vlanId);
    return { ok: true, message: `DHCP-Ablehnung für ${ip} erfasst.` };
  }

  resolveDNS(name: string, type: 'A' | 'AAAA' | 'CNAME' | 'MX' | 'PTR' | 'TXT' | 'NS' = 'A') {
    const cacheKey = `${type}:${name.toLowerCase()}`;
    const negative = this.state.negativeCache[cacheKey];
    if (negative && negative.expiresAt > this.game.tick) {
      return { ok: false, answer: negative.message, cached: true };
    }
    const cached = this.state.dnsCache[cacheKey];
    if (cached && cached.expiresAt > this.game.tick) {
      return { ok: true, answer: cached.value, cached: true };
    }
    for (const zone of this.state.dnsZones) {
      const record = zone.records.find((entry) =>
        entry.name.toLowerCase() === name.toLowerCase() && entry.type === type,
      );
      if (record) {
        this.state.dnsCache[cacheKey] = { value: record.value, expiresAt: this.game.tick + record.ttl };
        this.event('DNS', 'resolve', 'client', 'dns', `${type} ${name} -> ${record.value}`);
        return { ok: true, answer: record.value, cached: false };
      }
      const cname = zone.records.find((entry) =>
        entry.name.toLowerCase() === name.toLowerCase() && entry.type === 'CNAME',
      );
      if (cname) {
        this.state.dnsCache[cacheKey] = { value: cname.value, expiresAt: this.game.tick + cname.ttl };
        this.event('DNS', 'resolve', 'client', 'dns', `CNAME ${name} -> ${cname.value}`);
        return { ok: true, answer: cname.value, cached: false };
      }
    }
    const message = `Nicht gefunden (NXDOMAIN): ${name} ${type}`;
    this.state.negativeCache[cacheKey] = { message, expiresAt: this.game.tick + 60 };
    this.event('DNS', 'resolve', 'client', 'dns', message);
    return { ok: false, answer: message, cached: false };
  }

  private findInterfaceDevice(ip: string): InterfaceConfig | undefined {
    return this.state.interfaces.find((entry) => {
      if (entry.ipv4 && entry.ipv4.split('/')[0] === ip) return true;
      if (entry.ipv6 && entry.ipv6.split('/')[0] === ip) return true;
      return false;
    });
  }

  private physicalReachable(sourceDeviceId: string, targetDeviceId: string): boolean {
    if (sourceDeviceId === targetDeviceId) return true;
    const visited = new Set<string>();
    const queue = [sourceDeviceId];
    while (queue.length) {
      const current = queue.shift()!;
      if (current === targetDeviceId) return true;
      if (visited.has(current)) continue;
      visited.add(current);
      for (const cable of this.game.cables) {
        if (cable.status !== 'up') continue;
        if (cable.a.deviceId === current) queue.push(cable.b.deviceId);
        if (cable.b.deviceId === current) queue.push(cable.a.deviceId);
      }
    }
    return false;
  }

  private vlanForInterface(entry: InterfaceConfig): number | undefined {
    return entry.vlanMode === 'access' ? entry.accessVlan : entry.nativeVlan;
  }

  ping(sourceDeviceId: string, target: string, count = 4) {
    let resolvedTarget = target;
    if (!isValidIPv4(target) && !isValidIPv6(target)) {
      const resolved = this.resolveDNS(target, 'A');
      if (!resolved.ok || !isValidIPv4(resolved.answer)) {
        return { ok: false, packetsSent: 0, packetsReceived: 0, hops: [], detail: `Host nicht gefunden: ${target}` };
      }
      resolvedTarget = resolved.answer;
    }
    const sourceInterface = this.state.interfaces.find((entry) => entry.deviceId === sourceDeviceId);
    const targetInterface = this.findInterfaceDevice(resolvedTarget);
    if (!sourceInterface) {
      return { ok: false, packetsSent: count, packetsReceived: 0, hops: [], detail: 'Das Quellgerät hat keine IP-Schnittstelle.' };
    }
    if (!targetInterface) {
      return { ok: false, packetsSent: count, packetsReceived: 0, hops: [], detail: `Das Ziel ${resolvedTarget} hat keine zugewiesene Schnittstelle.` };
    }
    if (!this.physicalReachable(sourceDeviceId, targetInterface.deviceId)) {
      return { ok: false, packetsSent: count, packetsReceived: 0, hops: [], detail: 'Physischer Verbindungsfehler: Kein erreichbarer Kabelpfad.' };
    }
    const sourceSubnet = sourceInterface.ipv4?.split('/')[1];
    const targetSubnet = targetInterface.ipv4?.split('/')[1];
    const sourceVlan = this.vlanForInterface(sourceInterface);
    const targetVlan = this.vlanForInterface(targetInterface);
    if (sourceSubnet === targetSubnet && sourceVlan !== targetVlan) {
      return { ok: false, packetsSent: count, packetsReceived: 0, hops: [], detail: `VLAN-Isolation: VLAN ${sourceVlan} kann VLAN ${targetVlan} nicht erreichen.` };
    }
    const sourceIP = sourceInterface.ipv4?.split('/')[0] ?? 'unbekannt';
    const targetDevice = this.game.devices.find((device) => device.id === targetInterface.deviceId);
    if (targetDevice?.status !== 'online') {
      return { ok: false, packetsSent: count, packetsReceived: 0, hops: [], detail: 'Das Zielgerät ist offline.' };
    }
    const addressMatchesRule = (ruleValue: string, address: string) =>
      ruleValue === 'any' ||
      ruleValue === address ||
      (ruleValue.includes('/') && isValidIPv4(address) && ipv4InSubnet(address, ruleValue));
    const denied = this.state.firewallRules.find((rule) =>
      rule.enabled &&
      rule.action === 'deny' &&
      (rule.protocol === 'any' || rule.protocol === 'icmp') &&
      addressMatchesRule(rule.source, sourceIP) &&
      addressMatchesRule(rule.destination, resolvedTarget),
    );
    if (denied) {
      this.event('ICMP', 'deny', sourceIP, resolvedTarget, `Firewallregel ${denied.id} hat die Verbindung abgewiesen`, targetVlan);
      return { ok: false, packetsSent: count, packetsReceived: 0, hops: [], detail: `Firewall hat ICMP abgewiesen: Regel ${denied.id}.` };
    }
    const targetRoute = this.state.routes.find((route) => route.destination.includes(resolvedTarget) ||
      (route.destination.includes('/') && ipv4InSubnet(resolvedTarget, route.destination)));
    const sourceIPForSubnet = sourceInterface.ipv4 ?? '';
    const sameSubnet = sourceIPForSubnet && ipv4InSubnet(resolvedTarget, sourceIPForSubnet);
    const hops = sameSubnet
      ? [sourceIP, resolvedTarget]
      : [sourceIP, targetRoute?.nextHop ?? '10.10.10.1', resolvedTarget];
    this.learnARP(sourceInterface, targetInterface);
    this.learnMac(sourceInterface.deviceId, sourceInterface.portId, targetVlan ?? 1);
    this.learnMac(targetInterface.deviceId, targetInterface.portId, targetVlan ?? 1);
    this.event('ICMP', 'reply', resolvedTarget, sourceIP, `ICMP-Echoantwort von ${resolvedTarget}`, targetVlan);
    return {
      ok: true,
      packetsSent: count,
      packetsReceived: count,
      hops,
      detail: `${count} Antworten von ${resolvedTarget}: TTL=${hops.length}`,
    };
  }

  traceroute(sourceDeviceId: string, target: string) {
    const ping = this.ping(sourceDeviceId, target, 1);
    if (!ping.ok) return ping;
    return { ok: true, packetsSent: 1, packetsReceived: 1, hops: ping.hops, detail: ping.detail };
  }

  private learnARP(source: InterfaceConfig, target: InterfaceConfig) {
    if (!source.ipv4 || !target.ipv4) return;
    const vlanId = this.vlanForInterface(source) ?? 1;
    const sourceIP = source.ipv4.split('/')[0];
    const targetIP = target.ipv4.split('/')[0];
    this.state.arpTable = [
      ...this.state.arpTable.filter((entry) => entry.ip !== targetIP),
      { ip: targetIP, mac: fakeMAC(target.deviceId), vlanId, state: 'resolved' as const },
    ].slice(0, 200);
    this.state.neighborTable = [
      ...this.state.neighborTable.filter((entry) => entry.ip !== sourceIP),
      { ip: sourceIP, mac: fakeMAC(source.deviceId), vlanId, state: 'reachable' as const },
    ].slice(0, 200);
    this.event('ARP', 'reply', targetIP, sourceIP, `ARP löste ${targetIP} zu ${fakeMAC(target.deviceId)} auf`, vlanId);
  }

  learnMac(deviceId: string, portId: string, vlanId: number) {
    const mac = fakeMAC(deviceId);
    this.state.macTable = [
      ...this.state.macTable.filter((entry) => !(entry.deviceId === deviceId && entry.portId === portId && entry.vlanId === vlanId)),
      { mac, deviceId, portId, vlanId, learnedAt: this.game.tick },
    ].slice(0, 200);
  }

  diagnose(): NetworkDiagnostic[] {
    const diagnostics: NetworkDiagnostic[] = [];
    for (const vlan of this.state.vlans) {
      const subnet = calculateSubnet(vlan.ipv4Subnet);
      if (!subnet.valid) {
        diagnostics.push({ severity: 'error', code: 'INVALID_VLAN_SUBNET', message: `VLAN ${vlan.id} ${vlan.name} hat ein ungültiges IPv4-Subnetz ${vlan.ipv4Subnet}.` });
      }
    }
    for (const entry of this.state.interfaces) {
      if (entry.ipv4) {
        const [ip, prefix] = entry.ipv4.split('/');
        if (!isValidIPv4(ip) || !/^\d+$/.test(prefix) || Number(prefix) > 32) {
          diagnostics.push({ severity: 'error', code: 'INVALID_INTERFACE_IP', message: `Schnittstelle ${entry.id} hat eine ungültige IPv4-Konfiguration.` });
        }
      }
      if (entry.ipv6 && !isValidIPv6(entry.ipv6.split('/')[0])) {
        diagnostics.push({ severity: 'error', code: 'INVALID_INTERFACE_IPV6', message: `Schnittstelle ${entry.id} hat eine ungültige IPv6-Konfiguration.` });
      }
      if (entry.vlanMode === 'trunk' && (!entry.allowedVlans || entry.allowedVlans.length === 0)) {
        diagnostics.push({ severity: 'warning', code: 'TRUNK_NO_VLANS', message: `Trunk ${entry.id} erlaubt keine VLANs.` });
      }
      if (entry.nativeVlan && !entry.allowedVlans.includes(entry.nativeVlan)) {
        diagnostics.push({ severity: 'warning', code: 'TRUNK_NATIVE_NOT_ALLOWED', message: `Das native VLAN ${entry.nativeVlan} von Trunk ${entry.id} ist nicht erlaubt.` });
      }
    }
    for (const pool of this.state.dhcpPools) {
      if (!isValidIPv4(pool.startIP) || !isValidIPv4(pool.endIP)) {
        diagnostics.push({ severity: 'error', code: 'INVALID_DHCP_RANGE', message: `DHCP-Pool ${pool.id} hat einen ungültigen Bereich.` });
      } else if (pool.exhausted) {
        diagnostics.push({ severity: 'warning', code: 'DHCP_POOL_EXHAUSTED', message: `DHCP-Pool ${pool.id} ist erschöpft.` });
      }
    }
    for (const cable of this.game.cables) {
      if (cable.status !== 'up') {
        diagnostics.push({ severity: 'error', code: 'PHYSICAL_LINK_FAILURE', message: `Das physische Kabel ${cable.label} ist ${cable.status === 'broken' ? 'beschädigt' : 'deaktiviert'}.` });
      }
    }
    if (diagnostics.length === 0) {
      diagnostics.push({ severity: 'ok', code: 'NETWORK_HEALTHY', message: 'Keine Netzwerkkonfigurationsfehler gefunden.' });
    }
    this.state.diagnostics = diagnostics;
    return diagnostics;
  }

  runCommand(command: string): string {
    const [verb, ...args] = command.trim().split(/\s+/);
    const rest = args.join(' ');
    const lower = command.trim().toLowerCase();
    if (!lower) return '';
    if (lower === 'help') return 'Befehle: ping <IP|Name> | traceroute <IP|Name> | ip addr | ip route | nslookup <Name> [A|AAAA] | arp | show vlan | show mac | show routes | show dhcp | show running-config';
    if (lower === 'ip addr') {
      return this.state.interfaces.map((entry) => `${entry.id}: ${entry.ipv4 ?? 'kein IPv4'} ${entry.ipv6 ?? 'kein IPv6'} vlan=${entry.vlanMode === 'access' ? entry.accessVlan : `trunk/${entry.nativeVlan}`}`).join('\n');
    }
    if (lower === 'ip route' || lower === 'show routes') {
      return this.state.routes.map((route) => `${route.destination} über ${route.nextHop ?? 'direkt'} Gerät=${route.deviceId} Protokoll=${route.protocol} Metrik=${route.metric}`).join('\n') || 'Keine Routen konfiguriert.';
    }
    if (lower.startsWith('ping ')) {
      const target = rest.replace(/^ping\s+/i, '').trim();
      const result = this.ping(this.game.devices.find((device) => device.catalogId === 'server_1u')?.id ?? this.game.devices[0]?.id ?? '', target);
      return result.ok
        ? `PING ${target}: ${result.packetsReceived}/${result.packetsSent} Antworten; Hops=${result.hops.join(' -> ')}`
        : `PING ${target}: ${result.detail}`;
    }
    if (lower.startsWith('traceroute ')) {
      const target = rest.replace(/^traceroute\s+/i, '').trim();
      const result = this.traceroute(this.game.devices.find((device) => device.catalogId === 'server_1u')?.id ?? this.game.devices[0]?.id ?? '', target);
      return result.ok ? result.hops.map((hop, index) => `${index + 1} ${hop}`).join('\n') : result.detail;
    }
    if (lower.startsWith('nslookup ')) {
      const parts = rest.replace(/^nslookup\s+/i, '').trim().split(/\s+/);
      const name = parts[0];
      const type = (parts[1]?.toUpperCase() ?? 'A') as 'A' | 'AAAA';
      const result = this.resolveDNS(name, type);
      return result.ok ? `${type} ${name} -> ${result.answer}${result.cached ? ' (Zwischenspeicher)' : ''}` : result.answer;
    }
    if (lower === 'arp') {
      return this.state.arpTable.map((entry) => `${entry.ip} ${entry.mac} VLAN=${entry.vlanId} ${entry.state}`).join('\n') || 'ARP-Tabelle ist leer.';
    }
    if (lower === 'show vlan') {
      return this.state.vlans.map((vlan) => `VLAN ${vlan.id} ${vlan.name} ${vlan.ipv4Subnet} gw=${vlan.gatewayIPv4}`).join('\n');
    }
    if (lower === 'show mac') {
      return this.state.macTable.map((entry) => `${entry.mac} VLAN=${entry.vlanId} Gerät=${entry.deviceId} Port=${entry.portId}`).join('\n') || 'MAC-Tabelle ist leer.';
    }
    if (lower === 'show dhcp') {
      return this.state.dhcpPools.map((pool) =>
        `${pool.id} VLAN=${pool.vlanId} Bereich=${pool.startIP}-${pool.endIP} erschöpft=${pool.exhausted} Leases=${pool.leases.map((lease) => `${lease.ip}:${lease.mac}:${lease.state}`).join(',') || 'keine'}`,
      ).join('\n');
    }
    if (lower === 'show running-config') {
      const interfaceConfig = this.state.interfaces.map((entry) =>
        `Schnittstelle ${entry.id}\n  ${entry.ipv4 ? `IPv4-Adresse ${entry.ipv4}` : 'keine IPv4-Adresse'}\n  Switchport-Modus ${entry.vlanMode}\n  ${entry.vlanMode === 'access' ? `Switchport-Zugang VLAN ${entry.accessVlan ?? 1}` : `Switchport-Trunk natives VLAN ${entry.nativeVlan ?? 1}`}`,
      ).join('\n');
      const vlanConfig = this.state.vlans.map((vlan) => `VLAN ${vlan.id}\n Name ${vlan.name}`).join('\n');
      return `! DATACENTER-NETZWERKKONFIGURATION\n${vlanConfig}\n${interfaceConfig}`;
    }
    if (lower === 'status') {
      return `${this.state.interfaces.length} Schnittstellen, ${this.state.vlans.length} VLANs, ${this.state.dhcpPools.length} DHCP-Pools`;
    }
    return `Unbekannter Netzwerkbefehl: ${verb}`;
  }
}
