import { describe, expect, it } from 'vitest';
import { DEST_CELLS, seedProducts, seedTasks } from '../server/seed';

function isValidEan13(code: string): boolean {
  if (!/^\d{13}$/.test(code)) return false;
  const sum = code
    .slice(0, 12)
    .split('')
    .reduce((acc, d, i) => acc + Number(d) * (i % 2 === 0 ? 1 : 3), 0);
  return Number(code[12]) === (10 - (sum % 10)) % 10;
}

describe('seed-данные', () => {
  it('содержит 3 задания по 3–5 строк и 10 товаров', () => {
    expect(seedTasks).toHaveLength(3);
    for (const task of seedTasks) {
      expect(task.lines.length).toBeGreaterThanOrEqual(3);
      expect(task.lines.length).toBeLessThanOrEqual(5);
    }
    expect(seedProducts).toHaveLength(10);
  });

  it('товары имеют уникальные SKU и валидные EAN-13', () => {
    const skus = new Set(seedProducts.map((p) => p.sku));
    const barcodes = new Set(seedProducts.map((p) => p.barcode));
    expect(skus.size).toBe(seedProducts.length);
    expect(barcodes.size).toBe(seedProducts.length);
    for (const p of seedProducts) {
      expect(isValidEan13(p.barcode), p.barcode).toBe(true);
    }
  });

  it('строки ссылаются на своё задание, seq последовательный, товары из справочника', () => {
    const byBarcode = new Map(seedProducts.map((p) => [p.barcode, p]));
    for (const task of seedTasks) {
      task.lines.forEach((line, i) => {
        expect(line.taskId).toBe(task.id);
        expect(line.seq).toBe(i + 1);
        const product = byBarcode.get(line.barcode);
        expect(product).toBeDefined();
        expect(line.sku).toBe(product!.sku);
        expect(line.name).toBe(product!.name);
        expect(line.status).toBe('pending');
        expect(line.qtyPicked).toBe(0);
        expect(line.qtyPlanned).toBeGreaterThan(0);
      });
    }
  });

  it('адреса ячеек в формате A-01-02-03, альтернативы не дублируют источник', () => {
    const cellRe = /^A-\d{2}-\d{2}-\d{2}$/;
    for (const task of seedTasks) {
      for (const line of task.lines) {
        expect(line.sourceCell).toMatch(cellRe);
        for (const alt of line.allowedAltCells) {
          expect(alt).toMatch(cellRe);
          expect(alt).not.toBe(line.sourceCell);
        }
      }
    }
  });

  it('per_task имеет конечную ячейку из T-01…T-04, новые задания со статусом new', () => {
    for (const task of seedTasks) {
      expect(task.status).toBe('new');
      if (task.destCellMode === 'per_task') {
        expect(DEST_CELLS).toContain(task.destCell);
      } else {
        expect(task.destCell).toBeUndefined();
      }
    }
  });
});
