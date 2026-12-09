export type CellCode = string; // "A-01-02-03"
export type Barcode = string; // "4600000000017"

export type PickTaskStatus = 'new' | 'in_progress' | 'done' | 'cancelled';
export type DestCellMode = 'per_task' | 'per_line';
export type PickLineStatus = 'pending' | 'picked' | 'short' | 'skipped';
export type ShortageReason = 'not_found' | 'damaged' | 'less_than_planned' | 'other';

export interface PickTask {
  id: string;
  number: string;
  status: PickTaskStatus;
  priority: number;
  createdAt: string;
  destCellMode: DestCellMode; // по умолчанию per_line
  destCell?: CellCode; // заполнено при per_task
  lines: PickLine[];
}

export interface PickLine {
  id: string;
  taskId: string;
  seq: number;
  sku: string;
  barcode: Barcode;
  name: string;
  unit: string;
  sourceCell: CellCode;
  allowedAltCells: CellCode[];
  qtyPlanned: number;
  qtyPicked: number;
  status: PickLineStatus;
  batch?: string; // в MVP только отображаем
  expiresAt?: string; // в MVP только отображаем
}

export interface PickConfirmation {
  idempotencyKey: string; // uuid, генерит клиент
  taskId: string;
  lineId: string;
  scannedBarcode: Barcode;
  scannedSourceCell: CellCode;
  scannedDestCell: CellCode;
  qty: number;
  shortageReason?: ShortageReason;
  operatorId?: string;
  ts: string; // ISO, время клиента
}

export interface ApiErrorBody {
  error: {
    code: string;
    message: string;
    details: Record<string, unknown>;
  };
}
