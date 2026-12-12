import { expect, test } from '@playwright/test';

test('Phase 3 deutsche Netzwerkverwaltung, DHCP, DNS, Diagnose, CLI und Spielstand', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: '04 Netzwerk', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Kabelverwaltung' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Logische Netzübersicht' })).toBeVisible();
  await page.getByRole('button', { name: 'Rechner Alpha auswählen' }).click();
  await expect(page.getByRole('heading', { name: 'Rechenzentrum' })).toBeVisible();
  await page.getByRole('button', { name: '04 Netzwerk', exact: true }).click();

  await page.getByRole('button', { name: 'IP', exact: true }).click();
  await page.locator('.interface-config').getByLabel('IPv4-CIDR').fill('10.10.10.11/24');
  await page.getByRole('button', { name: 'Schnittstelle speichern' }).click();

  await page.getByRole('button', { name: 'VLAN', exact: true }).click();
  await page.getByLabel('VLAN-ID').fill('30');
  await page.getByLabel('Name').fill('BENUTZER');
  await page.getByLabel('IPv4-Subnetz').fill('10.30.0.0/24');
  await page.getByLabel('Gateway').fill('10.30.0.1');
  await page.getByRole('button', { name: 'VLAN speichern' }).click();
  await expect(page.getByText(/VLAN 30 BENUTZER/i)).toBeVisible();

  await page.getByRole('button', { name: 'DHCP', exact: true }).click();
  await page.getByLabel('Pool-ID').fill('dhcp-vlan30');
  await page.getByLabel('VLAN-ID').fill('30');
  await page.getByLabel('Start-IP').fill('10.30.0.50');
  await page.getByLabel('End-IP').fill('10.30.0.99');
  await page.getByRole('button', { name: 'Pool speichern' }).click();
  await page.getByRole('button', { name: 'Discover', exact: true }).click();
  await expect(page.getByRole('status')).toContainText(/DHCP-ANGEBOT/i);

  await page.getByRole('button', { name: 'DNS', exact: true }).click();
  await page.locator('.network-form-grid').getByRole('textbox', { name: 'Name', exact: true }).fill('host.datacenter.local');
  await page.locator('.network-form-grid').getByRole('combobox', { name: 'Typ', exact: true }).selectOption('A');
  await page.locator('.network-form-grid').getByRole('textbox', { name: 'Wert', exact: true }).fill('10.30.0.10');
  await page.getByRole('button', { name: 'DNS-Eintrag hinzufügen' }).click();
  await expect(page.locator('.table-row').getByText('host.datacenter.local', { exact: true })).toBeVisible();

  await page.getByRole('button', { name: 'Routing', exact: true }).click();
  await page.getByLabel('Zielsubnetz').fill('10.40.0.0/24');
  await page.getByLabel('Nächster Hop').fill('10.10.10.1');
  await page.getByRole('button', { name: 'Route speichern' }).click();
  await expect(page.getByRole('status')).toContainText(/Route .* gespeichert/i);

  await page.getByRole('button', { name: 'Firewall', exact: true }).click();
  await page.getByLabel('Aktion').selectOption('deny');
  await page.locator('.network-form-grid').getByLabel('Quelle').fill('10.30.0.0/24');
  await page.locator('.network-form-grid').getByRole('textbox', { name: 'Ziel', exact: true }).fill('10.10.10.0/24');
  await page.getByRole('button', { name: 'Firewallregel speichern' }).click();
  await expect(page.getByRole('status')).toContainText(/Firewallregel .* gespeichert/i);
  await page.screenshot({ path: 'test-results/phase3-network-management.png', fullPage: true });

  await page.getByRole('button', { name: 'Diagnose', exact: true }).click();
  await page.getByRole('button', { name: 'Netzwerkdiagnose starten' }).click();
  await expect(page.getByRole('status')).toContainText(/Netzwerkdiagnose/i);
  await page.screenshot({ path: 'test-results/phase3-diagnostics.png', fullPage: true });

  await page.getByRole('button', { name: '11 Terminal', exact: true }).click();
  await page.getByLabel('Terminalbefehl').fill('ping 10.10.10.2');
  await page.getByRole('button', { name: 'Ausführen' }).click();
  await expect(page.locator('.terminal-output pre').filter({ hasText: /^PING 10\.10\.10\.2:/ })).toBeVisible();

  await page.getByLabel('Terminalbefehl').fill('show vlan');
  await page.getByRole('button', { name: 'Ausführen' }).click();
  await expect(page.locator('.terminal-output pre').filter({ hasText: /^VLAN 10/ })).toBeVisible();

  await page.getByLabel('Terminalbefehl').fill('nslookup server.datacenter.local A');
  await page.getByRole('button', { name: 'Ausführen' }).click();
  await expect(page.locator('.terminal-output pre').filter({ hasText: /^A server\.datacenter\.local -> 10\.10\.10\.11/ })).toBeVisible();
  await page.screenshot({ path: 'test-results/phase3-terminal.png', fullPage: true });

  await page.getByRole('button', { name: '12 Spielstände', exact: true }).click();
  await page.getByRole('article').filter({ hasText: 'Platz 3' }).getByRole('button', { name: 'Speichern' }).click();
  await expect(page.getByText(/Speicherplatz 3 gespeichert/i)).toBeVisible();
});
