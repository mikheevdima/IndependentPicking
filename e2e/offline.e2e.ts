import { expect, test } from '@playwright/test';
import { pickLine } from './helpers';

test('offline: задание проходится локально, после сети очередь синхронизируется без дублей', async ({
  page,
  context,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: /^PICK-0003/ }).click();
  await expect(page.getByText('Строка 1/5')).toBeVisible();

  await context.setOffline(true);
  await page.getByRole('button', { name: 'Выход' }).click();
  await expect(page.getByText('Нет сети')).toBeVisible();
  await expect(page.getByText('Данные из кэша (нет сети)')).toBeVisible();

  await page.getByRole('button', { name: /^PICK-0003/ }).click();
  await expect(page.getByText('Строка 1/5')).toBeVisible();

  await pickLine(page, '4600000000084', 'A-01-02-01', 5, 'T-03');
  await pickLine(page, '4600000000091', 'A-02-02-01', 2, 'T-03');
  await pickLine(page, '4600000000107', 'A-03-01-01', 1, 'T-03');
  await pickLine(page, '4600000000015', 'A-01-01-01', 12, 'T-03');
  await pickLine(page, '4600000000039', 'A-02-01-01', 3, 'T-03');

  await expect(page.getByText('Итог задания')).toBeVisible();
  await expect(page.getByText('Ожидание синхронизации: 5')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Завершить задание' })).toBeDisabled();

  await page.getByRole('button', { name: 'Назад' }).click();
  await expect(page.getByText('не синхронизировано: 5')).toBeVisible();

  await context.setOffline(false);
  await expect(page.getByText(/не синхронизировано/)).toHaveCount(0, { timeout: 20_000 });
  await expect(page.getByText(/требует внимания/)).toHaveCount(0);

  await page.getByRole('button', { name: /^PICK-0003/ }).click();
  await expect(page.getByText('Итог задания')).toBeVisible();
  const finish = page.getByRole('button', { name: 'Завершить задание' });
  await expect(finish).toBeEnabled({ timeout: 15_000 });
  await finish.click();
  await expect(page.getByText('Задание завершено')).toBeVisible();
  await expect(page.getByText('23 / 23')).toBeVisible();
});