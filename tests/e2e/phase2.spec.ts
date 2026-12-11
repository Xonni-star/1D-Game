import { expect, test } from '@playwright/test';

test('Phase 2 deutscher Kabelkatalog, Vorschau, Verkabelung und Diagnose', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Rechenzentrum' })).toBeVisible();

  await page.getByRole('button', { name: '03 Inventar' }).click();
  await expect(page.getByRole('heading', { name: 'Inventar', level: 2 })).toBeVisible();

  await page.getByRole('button', { name: '02 Shop', exact: true }).click();
  const cat6Card = page.getByRole('article').filter({ hasText: 'Cat.6-Patchkabel' });
  await cat6Card.getByRole('spinbutton').fill('2');
  await cat6Card.getByRole('button', { name: /Kaufen/ }).click();
  await expect(page.getByRole('status')).toContainText(/Kabelbestand verschoben/i);
  await page.screenshot({ path: 'test-results/phase2-shop-cables.png', fullPage: true });

  await page.getByRole('button', { name: '04 Netzwerk', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Kabelverwaltung' })).toBeVisible();

  await page.getByLabel('Quellgerät').selectOption('switch-core');
  await page.getByLabel('Quell-Port').selectOption('eth1');
  await page.getByLabel('Zielgerät').selectOption('server-alpha');
  await page.getByLabel('Ziel-Port').selectOption('eth1');
  await page.locator('.cable-form select').nth(4).selectOption('cat6');
  await page.locator('.cable-form input[type="number"]').fill('5');
  await page.locator('.cable-form input:not([type])').fill('P2-LINK');

  await expect(page.getByText(/GÜLTIGE VERBINDUNG/i)).toBeVisible();
  await page.getByRole('button', { name: 'Kabel verbinden' }).click();
  await expect(page.getByText(/P2-LINK verbunden/i)).toBeVisible();
  await page.screenshot({ path: 'test-results/phase2-network.png', fullPage: true });

  await page.locator('.cable-row').filter({ hasText: 'P2-LINK' }).click();
  const editor = page.locator('.cable-editor');
  await editor.getByLabel('Bezeichnung').fill('P2-LINK-UPDATED');
  await editor.getByLabel('Länge').fill('12');
  await editor.getByRole('button', { name: 'Bezeichnung speichern' }).click();
  await editor.getByRole('button', { name: 'Länge setzen' }).click();
  await expect(page.locator('.cable-row').filter({ hasText: 'P2-LINK-UPDATED' })).toBeVisible();

  await editor.getByRole('button', { name: 'Kabel beschädigen' }).click();
  await expect(page.getByText(/Kabelbruch simuliert/i)).toBeVisible();
  await page.screenshot({ path: 'test-results/phase2-cable-broken.png', fullPage: true });

  await editor.getByRole('button', { name: 'Reparieren' }).click();
  await expect(page.getByRole('status')).toContainText(/repariert/i);

  await page.locator('.diagnostics-panel').screenshot({ path: 'test-results/phase2-diagnostics.png' });
  await page.getByRole('button', { name: '12 Spielstände', exact: true }).click();
  await page.getByRole('article').filter({ hasText: 'Platz 2' }).getByRole('button', { name: 'Speichern' }).click();
  await expect(page.getByText(/Speicherplatz 2 gespeichert/i)).toBeVisible();
});
