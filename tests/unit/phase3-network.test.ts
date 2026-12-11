import { describe, expect, it } from 'vitest';
import {
  calculateSubnet,
  isValidIPv4,
  isValidIPv6,
  ipv4InSubnet,
  splitIPv4Subnet,
  createInitialNetworkState,
  NetworkEngine,
  fakeMAC,
} from '../../src/network-engine';
import { createInitialState, migrateSaveState } from '../../src/store';
import type { DNSRecord } from '../../src/types';

describe('Phase 3 network engine scenarios', () => {
  it('1. validates IPv4 addresses', () => {
    expect(isValidIPv4('10.20.30.40')).toBe(true);
    expect(isValidIPv4('10.20.300.40')).toBe(false);
  });

  it('2. validates IPv6 addresses', () => {
    expect(isValidIPv6('2001:db8:10::11')).toBe(true);
    expect(isValidIPv6('2001:::db8')).toBe(false);
  });

  it('3. calculates IPv4 subnet network and broadcast', () => {
    const subnet = calculateSubnet('10.20.13.55/24');
    expect(subnet.valid).toBe(true);
    expect(subnet.network).toBe('10.20.13.0');
    expect(subnet.broadcast).toBe('10.20.13.255');
  });

  it('4. reports usable host range', () => {
    const subnet = calculateSubnet('10.20.0.0/24');
    expect(subnet.usableStart).toBe('10.20.0.1');
    expect(subnet.usableEnd).toBe('10.20.0.254');
    expect(subnet.hostCount).toBe(254);
  });

  it('5. splits a subnet into two equal networks', () => {
    const split = splitIPv4Subnet('10.20.0.0/24', 2);
    expect(split.map((entry) => `${entry.network}/${entry.prefix}`)).toEqual(['10.20.0.0/25', '10.20.0.128/25']);
  });

  it('6. rejects invalid split prefix sizes', () => {
    expect(splitIPv4Subnet('10.20.0.0/31', 4)).toEqual([]);
  });

  it('7. checks IPv4 membership', () => {
    expect(ipv4InSubnet('10.20.30.40', '10.20.30.0/24')).toBe(true);
    expect(ipv4InSubnet('10.20.31.40', '10.20.30.0/24')).toBe(false);
  });

  it('8. seeds VLAN 10 management and VLAN 20 servers', () => {
    const game = createInitialState();
    const state = createInitialNetworkState(game);
    expect(state.vlans.map((vlan) => vlan.id)).toEqual(expect.arrayContaining([10, 20]));
  });

  it('9. configures access and trunk interfaces', () => {
    const game = createInitialState();
    const state = createInitialNetworkState(game);
    expect(state.interfaces.some((entry) => entry.vlanMode === 'access' && entry.accessVlan === 10)).toBe(true);
    expect(state.interfaces.some((entry) => entry.vlanMode === 'trunk' && entry.allowedVlans.includes(20))).toBe(true);
  });

  it('10. rejects native VLAN outside allowed trunk VLANs through diagnostics', () => {
    const game = createInitialState();
    const engine = new NetworkEngine(game);
    engine.upsertInterface({
      id: 'bad-trunk',
      deviceId: 'switch-core',
      portId: 'eth9',
      vlanMode: 'trunk',
      nativeVlan: 99,
      allowedVlans: [10, 20],
    });
    expect(engine.diagnose().some((item) => item.code === 'TRUNK_NATIVE_NOT_ALLOWED')).toBe(true);
  });

  it('11. performs DHCP discover offer', () => {
    const game = createInitialState();
    const engine = new NetworkEngine(game);
    const result = engine.dhcpDiscover('dhcp-vlan10', '02:aa:bb:cc:dd:01', 'client-one');
    expect(result.ok).toBe(true);
    expect(result.message).toContain('10.10.10.');
  });

  it('12. completes DHCP request ack', () => {
    const game = createInitialState();
    const engine = new NetworkEngine(game);
    const offer = engine.dhcpDiscover('dhcp-vlan10', '02:aa:bb:cc:dd:02', 'client-two');
    const ip = offer.lease?.ip ?? '';
    expect(engine.dhcpRequest('dhcp-vlan10', '02:aa:bb:cc:dd:02', ip).ok).toBe(true);
  });

  it('13. renews a bound DHCP lease', () => {
    const game = createInitialState();
    const engine = new NetworkEngine(game);
    const offer = engine.dhcpDiscover('dhcp-vlan10', '02:aa:bb:cc:dd:03', 'client-three');
    engine.dhcpRequest('dhcp-vlan10', '02:aa:bb:cc:dd:03', offer.lease?.ip ?? '');
    expect(engine.dhcpRenew('dhcp-vlan10', '02:aa:bb:cc:dd:03').ok).toBe(true);
  });

  it('14. releases a DHCP lease', () => {
    const game = createInitialState();
    const engine = new NetworkEngine(game);
    engine.dhcpDiscover('dhcp-vlan10', '02:aa:bb:cc:dd:04', 'client-four');
    expect(engine.dhcpRelease('dhcp-vlan10', '02:aa:bb:cc:dd:04').ok).toBe(true);
  });

  it('15. records DHCP decline', () => {
    const game = createInitialState();
    const engine = new NetworkEngine(game);
    const offer = engine.dhcpDiscover('dhcp-vlan10', '02:aa:bb:cc:dd:05', 'client-five');
    expect(engine.dhcpDecline('dhcp-vlan10', '02:aa:bb:cc:dd:05', offer.lease?.ip ?? '').ok).toBe(true);
  });

  it('16. detects DHCP pool exhaustion', () => {
    const game = createInitialState();
    const engine = new NetworkEngine(game);
    const pool = engine.state.dhcpPools[0];
    pool.startIP = '10.10.10.50';
    pool.endIP = '10.10.10.50';
    pool.reservations = [{ mac: '02:reserved', ip: '10.10.10.50', hostname: 'reserved' }];
    engine.upsertDhcpPool(pool);
    expect(engine.dhcpDiscover(pool.id, '02:client', 'client').ok).toBe(false);
  });

  it('17. reserves DHCP address and offers it', () => {
    const game = createInitialState();
    const engine = new NetworkEngine(game);
    const pool = engine.state.dhcpPools[0];
    pool.reservations.push({ mac: '02:reserved:01', ip: '10.10.10.88', hostname: 'fixed' });
    engine.upsertDhcpPool(pool);
    const result = engine.dhcpDiscover(pool.id, '02:reserved:01', 'fixed');
    expect(result.lease?.ip).toBe('10.10.10.88');
  });

  it('18. resolves A DNS records', () => {
    const engine = new NetworkEngine(createInitialState());
    expect(engine.resolveDNS('server.datacenter.local', 'A').answer).toBe('10.10.10.11');
  });

  it('19. resolves AAAA DNS records', () => {
    const engine = new NetworkEngine(createInitialState());
    expect(engine.resolveDNS('server.datacenter.local', 'AAAA').answer).toBe('2001:db8:10::11');
  });

  it('20. caches DNS answers', () => {
    const engine = new NetworkEngine(createInitialState());
    engine.resolveDNS('server.datacenter.local', 'A');
    expect(engine.resolveDNS('server.datacenter.local', 'A').cached).toBe(true);
  });

  it('21. produces negative DNS answers', () => {
    const engine = new NetworkEngine(createInitialState());
    expect(engine.resolveDNS('missing.datacenter.local', 'A').ok).toBe(false);
  });

  it('22. adds NS/MX/TXT/PTR/CNAME record types', () => {
    const engine = new NetworkEngine(createInitialState());
    const records: DNSRecord[] = [
      { id: 'mx', name: 'datacenter.local', type: 'MX', value: '10 mail.datacenter.local', ttl: 300 },
      { id: 'txt', name: 'datacenter.local', type: 'TXT', value: 'verification', ttl: 300 },
      { id: 'ptr', name: '11.10.10.10.in-addr.arpa', type: 'PTR', value: 'server.datacenter.local', ttl: 300 },
      { id: 'cname', name: 'www.datacenter.local', type: 'CNAME', value: 'server.datacenter.local', ttl: 300 },
    ];
    records.forEach((record) => engine.addDnsRecord('datacenter.local', record));
    expect(engine.state.dnsZones[0].records).toEqual(expect.arrayContaining(records));
  });

  it('23. learns ARP and neighbor entries during ping', () => {
    const game = createInitialState();
    const engine = new NetworkEngine(game);
    engine.ping('server-alpha', '10.10.10.2');
    expect(engine.state.arpTable.some((entry) => entry.ip === '10.10.10.2')).toBe(true);
  });

  it('24. learns MAC entries', () => {
    const engine = new NetworkEngine(createInitialState());
    engine.learnMac('switch-core', 'eth0', 10);
    expect(engine.state.macTable.some((entry) => entry.deviceId === 'switch-core' && entry.vlanId === 10)).toBe(true);
  });

  it('25. generates deterministic fake MAC addresses', () => {
    expect(fakeMAC('server-alpha')).toBe(fakeMAC('server-alpha'));
  });

  it('26. pings a reachable installed device', () => {
    const engine = new NetworkEngine(createInitialState());
    expect(engine.ping('server-alpha', '10.10.10.2').ok).toBe(true);
  });

  it('27. rejects ping when physical topology is broken', () => {
    const game = createInitialState();
    game.cables = game.cables.map((cable) => ({ ...cable, status: 'broken' }));
    const engine = new NetworkEngine(game);
    expect(engine.ping('server-alpha', '10.10.10.2').detail).toContain('Physischer Verbindungsfehler');
  });

  it('28. isolates VLAN traffic', () => {
    const game = createInitialState();
    const engine = new NetworkEngine(game);
    engine.upsertInterface({
      id: 'server-alpha:eth0',
      deviceId: 'server-alpha',
      portId: 'eth0',
      ipv4: '10.10.10.11/24',
      vlanMode: 'access',
      accessVlan: 20,
      nativeVlan: 20,
      allowedVlans: [20],
    });
    const ping = engine.ping('server-alpha', '10.10.10.2');
    expect(ping.ok).toBe(false);
  });

  it('29. traceroute returns ordered hops', () => {
    const engine = new NetworkEngine(createInitialState());
    const result = engine.traceroute('server-alpha', '10.10.10.2');
    expect(result.ok).toBe(true);
    expect(result.hops.length).toBeGreaterThanOrEqual(2);
  });

  it('30. migrates v1/v2 saves and preserves devices with network v3 state', () => {
    const v1 = createInitialState();
    v1.version = 1;
    delete (v1 as Partial<typeof v1>).network;
    const migrated1 = migrateSaveState(v1, 1);
    expect(migrated1?.version).toBe(3);
    expect(migrated1?.devices).toHaveLength(3);
    expect(migrated1?.network.version).toBe(3);

    const v2 = createInitialState();
    v2.version = 2;
    delete (v2 as Partial<typeof v2>).network;
    const migrated2 = migrateSaveState(v2, 2);
    expect(migrated2?.network.interfaces.length).toBeGreaterThan(0);
  });

  it('31. executes ping, vlan, route, dhcp, dns and running-config CLI commands', () => {
    const engine = new NetworkEngine(createInitialState());
    expect(engine.runCommand('ping 10.10.10.2')).toContain('PING');
    expect(engine.runCommand('show vlan')).toContain('VLAN');
    expect(engine.runCommand('show routes')).toContain('10.10.10.');
    expect(engine.runCommand('show dhcp')).toContain('dhcp-vlan10');
    expect(engine.runCommand('nslookup server.datacenter.local A')).toContain('10.10.10.11');
    expect(engine.runCommand('show running-config')).toContain('NETZWERKKONFIGURATION');
  });

  it('32. diagnoses invalid subnet and physical cable failures', () => {
    const game = createInitialState();
    game.cables = game.cables.map((cable) => ({ ...cable, status: 'broken' }));
    const engine = new NetworkEngine(game);
    engine.upsertVlan({ id: 99, name: 'BAD', ipv4Subnet: 'not-a-subnet', gatewayIPv4: 'bad' });
    const diagnostics = engine.diagnose();
    expect(diagnostics.some((item) => item.code === 'INVALID_VLAN_SUBNET')).toBe(true);
    expect(diagnostics.some((item) => item.code === 'PHYSICAL_LINK_FAILURE')).toBe(true);
  });

  it('33. applies a firewall deny hook to ICMP', () => {
    const game = createInitialState();
    const engine = new NetworkEngine(game);
    engine.state.firewallRules.push({
      id: 'deny-server-icmp',
      enabled: true,
      action: 'deny',
      source: '10.10.10.0/24',
      destination: '10.10.10.0/24',
      protocol: 'icmp',
    });
    const result = engine.ping('server-alpha', '10.10.10.2');
    expect(result.detail).toContain('Firewall');
  });
});
