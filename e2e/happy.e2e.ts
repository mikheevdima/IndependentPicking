import { expect, test } from '@playwright/test';
import { pickLine } from './helpers';

test('happy path: задание целиком, итог, завершение, повторный вход запрещён', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /Начать отбор/ }).click();
  await expect(page).toHaveURL(/\/pick\/task-1/);
  await expect(page.getByText('Строка 1/4')).toBeVisible();

  await pickLine(page, '4600000000015', 'A-01-01-01', 6, 'T-02');
  await expect(page.getByText('Строка 2/4')).toBeVisible();
  await pickLine(page, '4600000000022', 'A-01-02-03', 4, 'T-02');
  await expect(page.getByText('Строка 3/4')).toBeVisible();
  await pickLine(page, '4600000000039', 'A-02-01-01', 2, 'T-02');
  await pickLine(page, '4600000000046', 'A-02-02-01', 3, 'T-02');

  await expect(page.getByText('Итог задания')).toBeVisible();
  await expect(page.getByText('15 / 15')).toBeVisible();

  const finish = page.getByRole('button', { name: 'Завершить задание' });
  await expect(finish).toBeEnabled({ timeout: 15_000 });
  await finish.click();
  await expect(page.getByText('Задание завершено')).toBeVisible();
  await expect(page.getByText('Время')).toBeVisible();

  await page.getByRole('button', { name: 'К списку заданий' }).click();
  await expect(page.getByText('PICK-0001')).toHaveCount(0);

  await page.goto('/pick/task-1');
  await expect(page.getByText('Задание уже завершено')).toBeVisible();
});