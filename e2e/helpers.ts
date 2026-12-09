import { expect, type Page } from '@playwright/test';

export async function scan(page: Page, code: string): Promise<void> {
  const input = page.getByTestId('scan-input');
  await input.fill(code);
  await input.press('Enter');
}

export async function enterQty(page: Page, qty: number): Promise<void> {
  const input = page.getByTestId('scan-input');
  await input.fill(String(qty));
  await input.press('Enter');
}

export async function pickLine(
  page: Page,
  barcode: string,
  cell: string,
  qty: number,
  dest: string,
): Promise<void> {
  await scan(page, barcode);
  await scan(page, cell);
  await enterQty(page, qty);
  await scan(page, dest);
}

export async function openPick(page: Page, taskId: string): Promise<void> {
  await page.goto(`/pick/${taskId}`);
  await expect(page.getByTestId('scan-input')).toBeVisible();
}