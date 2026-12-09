import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';

mkdirSync('shots', { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 480, height: 800 } });
const base = 'http://localhost:5173';

const scan = async (code) => {
  const input = page.getByTestId('scan-input');
  await input.fill(code);
  await input.press('Enter');
};

await page.goto(base);
await page.waitForSelector('text=PICK-0001');
await page.screenshot({ path: 'shots/1-list.png' });

await page.getByRole('button', { name: /Начать отбор/ }).click();
await page.waitForSelector('[data-testid=scan-input]');
await page.screenshot({ path: 'shots/2-pick-product.png' });

await scan('4600000000015');
await scan('A-01-01-01');
await page.keyboard.press('F2');
await page.waitForSelector('role=dialog');
await page.screenshot({ path: 'shots/3-qty-dialog.png' });
await page.keyboard.press('Escape');

await page.getByRole('button', { name: 'Пропустить' }).click();
await page.waitForSelector('role=dialog');
await page.screenshot({ path: 'shots/4-reason-dialog.png' });
await page.keyboard.press('Escape');

await page.keyboard.press('Enter');
await scan('T-02');
await scan('4600000000022');
await scan('A-01-02-03');
await page.keyboard.press('Enter');
await scan('T-02');
await scan('4600000000039');
await scan('A-02-01-01');
await page.keyboard.press('Enter');
await scan('T-02');
await scan('4600000000046');
await scan('A-02-02-01');
await page.keyboard.press('Enter');
await scan('T-02');
await page.waitForSelector('text=Итог задания');
await page.screenshot({ path: 'shots/5-summary.png' });

await browser.close();
console.log('screenshots done');