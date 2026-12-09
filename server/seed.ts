import type { PickLine, PickTask } from '../shared/types';

export interface SeedProduct {
  sku: string;
  barcode: string;
  name: string;
  unit: string;
}

export const DEST_CELLS = ['T-01', 'T-02', 'T-03', 'T-04'] as const;

// EAN-13: 12 цифр базы + контрольная цифра (вес 1/3 слева направо).
function ean13(base12: string): string {
  const sum = base12
    .split('')
    .reduce((acc, d, i) => acc + Number(d) * (i % 2 === 0 ? 1 : 3), 0);
  return base12 + String((10 - (sum % 10)) % 10);
}

export const seedProducts: SeedProduct[] = [
  { sku: 'SKU-001', barcode: ean13('460000000001'), name: 'Вода питьевая 0,5 л', unit: 'шт' },
  { sku: 'SKU-002', barcode: ean13('460000000002'), name: 'Сок яблочный 1 л', unit: 'шт' },
  { sku: 'SKU-003', barcode: ean13('460000000003'), name: 'Молоко 3,2% 1 л', unit: 'шт' },
  { sku: 'SKU-004', barcode: ean13('460000000004'), name: 'Хлеб пшеничный 400 г', unit: 'шт' },
  { sku: 'SKU-005', barcode: ean13('460000000005'), name: 'Масло сливочное 180 г', unit: 'шт' },
  { sku: 'SKU-006', barcode: ean13('460000000006'), name: 'Сыр российский 200 г', unit: 'шт' },
  { sku: 'SKU-007', barcode: ean13('460000000007'), name: 'Йогурт клубничный 125 г', unit: 'шт' },
  { sku: 'SKU-008', barcode: ean13('460000000008'), name: 'Макароны спагетти 500 г', unit: 'шт' },
  { sku: 'SKU-009', barcode: ean13('460000000009'), name: 'Рис круглозёрный 900 г', unit: 'шт' },
  { sku: 'SKU-010', barcode: ean13('460000000010'), name: 'Чай чёрный 100 пак.', unit: 'шт' },
];

function makeLine(
  taskId: string,
  seq: number,
  productIndex: number,
  sourceCell: string,
  qtyPlanned: number,
  extra?: Partial<PickLine>,
): PickLine {
  const p = seedProducts[productIndex];
  return {
    id: `${taskId}-line-${seq}`,
    taskId,
    seq,
    sku: p.sku,
    barcode: p.barcode,
    name: p.name,
    unit: p.unit,
    sourceCell,
    allowedAltCells: [],
    qtyPlanned,
    qtyPicked: 0,
    status: 'pending',
    ...extra,
  };
}

export const seedTasks: PickTask[] = [
  {
    id: 'task-1',
    number: 'PICK-0001',
    status: 'new',
    priority: 3,
    createdAt: '2026-12-08T08:00:00.000Z',
    destCellMode: 'per_line',
    lines: [
      makeLine('task-1', 1, 0, 'A-01-01-01', 6, { allowedAltCells: ['A-01-01-02'] }),
      makeLine('task-1', 2, 1, 'A-01-02-03', 4),
      makeLine('task-1', 3, 2, 'A-02-01-01', 2, { batch: 'B-2026-11', expiresAt: '2027-01-15' }),
      makeLine('task-1', 4, 3, 'A-02-02-01', 3),
    ],
  },
  {
    id: 'task-2',
    number: 'PICK-0002',
    status: 'new',
    priority: 2,
    createdAt: '2026-12-08T08:05:00.000Z',
    destCellMode: 'per_task',
    destCell: 'T-01',
    lines: [
      makeLine('task-2', 1, 4, 'A-01-01-02', 2),
      makeLine('task-2', 2, 5, 'A-02-01-02', 1, { allowedAltCells: ['A-02-01-01'] }),
      makeLine('task-2', 3, 6, 'A-03-01-01', 8),
    ],
  },
  {
    id: 'task-3',
    number: 'PICK-0003',
    status: 'new',
    priority: 1,
    createdAt: '2026-12-08T08:10:00.000Z',
    destCellMode: 'per_line',
    lines: [
      makeLine('task-3', 1, 7, 'A-01-02-01', 5),
      makeLine('task-3', 2, 8, 'A-02-02-01', 2, { allowedAltCells: ['A-02-02-02'] }),
      makeLine('task-3', 3, 9, 'A-03-01-01', 1),
      makeLine('task-3', 4, 0, 'A-01-01-01', 12),
      makeLine('task-3', 5, 2, 'A-02-01-01', 3, { batch: 'B-2026-12', expiresAt: '2027-02-01' }),
    ],
  },
];
