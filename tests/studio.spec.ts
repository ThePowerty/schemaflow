import { expect, test } from '@playwright/test';

test('edits a schema, undoes changes, and restores persisted data after reload', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('.');
  await expect(page.locator('.diagram-node')).toHaveCount(4);
  await page.getByRole('button', { name: 'Nueva tabla', exact: true }).click();
  await page.getByLabel('Nombre de tabla').fill('coupons');
  await page.getByLabel('Esquema', { exact: true }).fill('marketing');
  await page.getByRole('button', { name: 'Guardar', exact: true }).click();
  await expect(page.locator('.node-header', { hasText: 'coupons' })).toBeVisible();
  await page.getByRole('button', { name: 'Añadir columna' }).click();
  await page.getByLabel('Nombre de columna').fill('amount');
  await page.getByLabel('Tipo de dato').selectOption('NUMERIC');
  await page.getByLabel('Precisión').fill('8');
  await page.getByLabel('Escala').fill('2');
  await page.getByRole('button', { name: 'Guardar', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Editar columna amount' })).toBeVisible();
  await expect(page.locator('.sql-code')).toContainText('"amount" NUMERIC(8, 2)');
  await page.getByRole('button', { name: 'Deshacer', exact: true }).click();
  await expect(page.locator('.sql-code')).not.toContainText('"amount"');
  await page.getByRole('button', { name: 'Rehacer', exact: true }).click();
  await expect(page.getByText('Guardado', { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.locator('.sql-code')).toContainText('"amount" NUMERIC(8, 2)');
  expect(errors).toEqual([]);
});

test('loads Monaco locally and provides SQL and SVG downloads', async ({ page }) => {
  await page.goto('.');
  await page.getByRole('button', { name: 'Editar SQL', exact: true }).click();
  await expect(page.locator('.monaco-editor')).toBeVisible();
  const [sql] = await Promise.all([
    page.waitForEvent('download'), page.getByRole('button', { name: 'Descargar SQL' }).click(),
  ]);
  expect(sql.suggestedFilename()).toBe('E-commerce.sql');
  await page.getByRole('button', { name: 'Exportar', exact: true }).click();
  const [svg] = await Promise.all([
    page.waitForEvent('download'), page.getByRole('button', { name: /Diagrama SVG/ }).click(),
  ]);
  expect(svg.suggestedFilename()).toBe('E-commerce.svg');
});

test('creates, exports, and reimports an independent project', async ({ page }) => {
  await page.goto('./#/projects');
  await page.getByRole('button', { name: 'Nuevo proyecto' }).click();
  await page.getByLabel('Nombre del proyecto').fill('Inventario');
  await page.getByRole('button', { name: 'Crear proyecto', exact: true }).click();
  await expect(page.getByText('Tu diagrama empieza aquí')).toBeVisible();
  await page.getByRole('link', { name: 'Todos los proyectos' }).click();
  const [data] = await Promise.all([
    page.waitForEvent('download'), page.getByRole('button', { name: 'Exportar Inventario' }).click(),
  ]);
  const stream = await data.createReadStream();
  if (!stream) throw new Error('Download stream is unavailable');
  const chunks = [];
  for await (const value of stream) chunks.push(value);
  await page.locator('input[type=file]').setInputFiles({ name: 'Inventario.json', mimeType: 'application/json', buffer: Buffer.concat(chunks) });
  await expect(page.getByRole('link', { name: 'Inventario', exact: true })).toHaveCount(2);
});

test('mobile exposes both drawers and switches language and theme', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('.');
  await page.getByRole('button', { name: 'Mostrar explorador' }).click();
  await expect(page.getByRole('complementary', { name: 'Explorador' })).toBeVisible();
  await page.getByRole('button', { name: 'Plegar explorador' }).click();
  await page.getByRole('button', { name: 'Mostrar propiedades' }).click();
  await expect(page.getByRole('button', { name: 'Editar columna email' })).toBeVisible();
  await page.getByRole('button', { name: 'Plegar propiedades' }).click();
  await page.getByRole('button', { name: 'Cambiar tema' }).click();
  await page.getByRole('button', { name: 'Cambiar idioma' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.getByRole('button', { name: 'New table', exact: true })).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
  expect(overflow).toBe(false);
});

test('creates a many-to-many junction and adjusts panel size by keyboard', async ({ page }) => {
  await page.goto('.');
  const divider = page.getByRole('separator', { name: 'Redimensionar explorador' });
  await divider.focus();
  await page.keyboard.press('ArrowRight');
  await expect(divider).toHaveAttribute('aria-valuenow', '246');
  await page.getByRole('button', { name: 'Nueva relación', exact: true }).click();
  await page.getByLabel('Cardinalidad').selectOption('many-many');
  await page.getByLabel('Nombre de la tabla intermedia').fill('customer_products');
  await page.getByLabel('Destino (clave)').selectOption({ label: 'public.products' });
  await page.getByRole('button', { name: 'Guardar', exact: true }).click();
  await expect(page.locator('.diagram-node')).toHaveCount(5);
  await expect(page.locator('.sql-code')).toContainText('PRIMARY KEY ("customers_id", "products_id")');
  await expect(page.locator('.sql-code')).toContainText('REFERENCES "public"."products" ("id")');
});

test('drags a table and persists its layout independently of generated SQL', async ({ page }) => {
  await page.goto('.');
  const header = page.locator('.node-header', { hasText: 'customers' });
  await expect(header).toBeVisible();
  const node = page.locator('.diagram-node', { has: header });
  const original = await node.evaluate(element => (element as HTMLElement).style.left);
  const sql = page.locator('.sql-code');
  const originalSql = await sql.textContent();
  const rect = (await header.boundingBox())!;
  await page.mouse.move(rect.x + rect.width / 2, rect.y + rect.height / 2);
  await page.mouse.down();
  await page.mouse.move(rect.x + rect.width / 2 + 42, rect.y + rect.height / 2 + 25, { steps: 6 });
  await page.mouse.up();
  const moved = await node.evaluate(element => (element as HTMLElement).style.left);
  expect(moved).not.toBe(original);
  expect(await sql.textContent()).toBe(originalSql);
  await expect(page.getByText('Guardado', { exact: true })).toBeVisible();
  await page.reload();
  await expect(node).toHaveCSS('left', moved);
});
