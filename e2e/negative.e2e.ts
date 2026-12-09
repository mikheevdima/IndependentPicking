import { expect, test } from '@playwright/test';
import { enterQty, openPick, scan } from './helpers';

test.beforeEach(async ({ page }) => {
  await openPick(page, 'task-2');
  await scan(page, 'T-01');
  await expect(page.getByText('Сканируйте товар')).toBeVisible();
});

test('неверный товар блокирует и не переводит шаг', async ({ page }) => {
  await scan(page, '4600000000022');
  await expect(page.getByRole('alert')).toContainText('Отсканирован другой товар');
  await expect(page.getByText('Сканируйте товар')).toBeVisible();
  await scan(page, '4600000000053');
  await expect(page.getByText('Сканируйте ячейку')).toBeVisible();
});

test('неверная ячейка блокирует, верная проходит', async ({ page }) => {
  await scan(page, '4600000000053');
  await scan(page, 'A-99-99-99');
  await expect(page.getByRole('alert')).toContainText('Неверная ячейка-источник');
  await expect(page.getByText('Сканируйте ячейку')).toBeVisible();
  await scan(page, 'A-01-01-02');
  await expect(page.getByText('Введите количество')).toBeVisible();
});

test('количество 0 и больше плана блокируются', async ({ page }) => {
  await scan(page, '4600000000053');
  await scan(page, 'A-01-01-02');
  await enterQty(page, 0);
  await expect(page.getByRole('alert')).toContainText('Количество должно быть целым');
  await enterQty(page, 3);
  await expect(page.getByRole('alert')).toContainText('Количество должно быть целым');
  await expect(page.getByText('Введите количество')).toBeVisible();
});

test('двойной Enter на количестве не удваивает подтверждение', async ({ page }) => {
  await scan(page, '4600000000053');
  await scan(page, 'A-01-01-02');
  const input = page.getByTestId('scan-input');
  await input.fill('2');
  await input.press('Enter');
  await page.keyboard.press('Enter');
  await expect(page.getByText('Строка 2/3')).toBeVisible();

  await expect
    .poll(
      async () => {
        const res = await page.request.get('http://localhost:3000/api/tasks/task-2');
        const task = (await res.json()) as { lines: { qtyPicked: number; status: string }[] };
        return `${task.lines[0].qtyPicked}:${task.lines[0].status}:${task.lines[1].status}`;
      },
      { timeout: 15_000 },
    )
    .toBe('2:picked:pending');
});