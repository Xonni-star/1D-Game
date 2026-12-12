import { expect, test } from '@playwright/test';

test('Phase 1 deutscher Start, Shop, Inventar, Netz, Terminal und Spielstand', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const pageErrors: string[] = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  await page.goto('/');
  expect(await page.evaluate(() => fetch('/assets/servers/server-1u.svg').then((response) => response.ok))).toBe(true);
  await expect(page.locator('html')).toHaveAttribute('lang', 'de');
  await expect(page.getByRole('button', { name: 'Rechenzentrum öffnen' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Rechenzentrum' })).toBeVisible();
  await expect(page.getByLabel('Rechenzentrum-Seitenansicht')).toBeVisible();
  await expect(page.getByLabel('Rechenzentrum-Seitenansicht')).toHaveCSS('min-height', '720px');
  await expect(page.locator('.world-inventory-strip')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Auswahl' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Kabel' })).toBeVisible();
  await page.getByRole('button', { name: 'Inspektor einklappen' }).click();
  await expect(page.getByRole('button', { name: 'Inspektor anzeigen' })).toBeVisible();
  await page.getByRole('button', { name: 'Inspektor anzeigen' }).click();
  const serverChip = page.locator('.world-inventory-chip').filter({ hasText: 'Servermodul 2 HE' });
  const dataTransfer = await page.evaluateHandle(() => new DataTransfer());
  await serverChip.dispatchEvent('dragstart', { dataTransfer });
  await page.getByLabel('Rechenzentrum-Seitenansicht').dispatchEvent('drop', { dataTransfer });
  await expect(page.getByRole('status')).toContainText(/eingebaut/i);
  await page.getByRole('button', { name: 'Simulation anhalten' }).click();
  await expect(page.getByRole('status')).toContainText(/angehalten/i);
  await page.getByRole('button', { name: 'Simulation fortsetzen' }).click();
  await page.getByRole('button', { name: '＋' }).click();
  await expect.poll(() => page.evaluate(() => localStorage.getItem('datacenter-manager-language'))).toBe('de');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('lang', 'de');
  await expect(page.getByRole('heading', { name: 'Rechenzentrum' })).toBeVisible();
  await page.screenshot({ path: 'test-results/phase1-datacenter.png', fullPage: true });

  await page.getByRole('button', { name: '02 Shop', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Hardware-Shop' })).toBeVisible();
  await page.screenshot({ path: 'test-results/phase1-shop.png', fullPage: true });

  const rackCard = page.getByRole('article').filter({ hasText: 'Standardgestell 42 HE' });
  await rackCard.getByRole('button', { name: /Kaufen/ }).click();
  await expect(page.getByText(/Inventar verschoben|in das Inventar/i)).toBeVisible();

  await page.getByRole('button', { name: '01 Rechenzentrum', exact: true }).click();
  await page.getByRole('button', { name: 'Gestell platzieren' }).click();
  await page.getByLabel('Rechenzentrum-Seitenansicht').locator('canvas').click({ position: { x: 418, y: 220 } });
  await expect(page.getByText(/erfolgreich platziert/)).toBeVisible();

  await page.getByRole('button', { name: '03 Inventar', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Inventar', level: 2 })).toBeVisible();
  await page.getByLabel('Startposition').fill('34');
  await page.getByRole('button', { name: 'In Gestell einbauen' }).click();
  await expect(page.getByRole('status')).toContainText(/eingebaut|abgelehnt/i);

  await page.getByRole('button', { name: '04 Netzwerk', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Kabelverwaltung' })).toBeVisible();
  await page.getByLabel('Quell-Port').selectOption('eth1');
  await page.getByLabel('Zielgerät').selectOption('server-alpha');
  await page.getByLabel('Ziel-Port').selectOption('eth1');
  await page.getByRole('button', { name: 'Kabel verbinden' }).click();
  await expect(page.getByRole('status')).toContainText(/verbunden|bereits/i);

  await page.getByRole('button', { name: '11 Terminal', exact: true }).click();
  await page.getByLabel('Terminalbefehl').fill('status');
  await page.getByRole('button', { name: 'Ausführen' }).click();
  await expect(page.getByText(/Geräten online/)).toBeVisible();

  await page.getByRole('button', { name: '05 Server', exact: true }).click();
  await page.getByRole('button', { name: 'Ausschalten' }).first().click();
  await expect(page.locator('.server-row').first().getByText('offline', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Einschalten' }).first().click();
  await expect(page.locator('.server-row').first().getByText('online', { exact: true })).toBeVisible();

  await page.getByRole('button', { name: '12 Spielstände', exact: true }).click();
  await page.getByRole('article').filter({ hasText: 'Platz 1' }).getByRole('button', { name: 'Speichern' }).click();
  await expect(page.getByText(/Speicherplatz 1 gespeichert/i)).toBeVisible();
  expect(pageErrors).toEqual([]);
  await page.screenshot({ path: 'test-results/phase1-saves.png', fullPage: true });
});
