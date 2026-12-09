import Database from 'better-sqlite3';
import type {
  DestCellMode,
  PickLine,
  PickLineStatus,
  PickTask,
  PickTaskStatus,
} from '../shared/types';
import type { ConfirmResult } from '../shared/picking';
import { seedTasks } from './seed';

export type Db = Database.Database;

interface TaskRow {
  id: string;
  number: string;
  status: string;
  priority: number;
  createdAt: string;
  destCellMode: string;
  destCell: string | null;
  lockedBy: string | null;
}

interface LineRow {
  id: string;
  taskId: string;
  seq: number;
  sku: string;
  barcode: string;
  name: string;
  unit: string;
  sourceCell: string;
  allowedAltCells: string;
  qtyPlanned: number;
  qtyPicked: number;
  status: string;
  batch: string | null;
  expiresAt: string | null;
}

const SCHEMA = `
CREATE TABLE IF NOT EXISTS tasks (
  id TEXT PRIMARY KEY,
  number TEXT NOT NULL,
  status TEXT NOT NULL,
  priority INTEGER NOT NULL,
  createdAt TEXT NOT NULL,
  destCellMode TEXT NOT NULL,
  destCell TEXT,
  lockedBy TEXT,
  startedAt TEXT
);
CREATE TABLE IF NOT EXISTS lines (
  id TEXT PRIMARY KEY,
  taskId TEXT NOT NULL REFERENCES tasks(id),
  seq INTEGER NOT NULL,
  sku TEXT NOT NULL,
  barcode TEXT NOT NULL,
  name TEXT NOT NULL,
  unit TEXT NOT NULL,
  sourceCell TEXT NOT NULL,
  allowedAltCells TEXT NOT NULL,
  qtyPlanned INTEGER NOT NULL,
  qtyPicked INTEGER NOT NULL,
  status TEXT NOT NULL,
  batch TEXT,
  expiresAt TEXT
);
CREATE TABLE IF NOT EXISTS confirmations (
  idempotencyKey TEXT PRIMARY KEY,
  taskId TEXT NOT NULL,
  lineId TEXT NOT NULL,
  response TEXT NOT NULL,
  createdAt TEXT NOT NULL
);
`;

export function openDb(path = ':memory:'): Db {
  const db = new Database(path);
  db.exec(SCHEMA);
  const columns = db.prepare('PRAGMA table_info(tasks)').all() as { name: string }[];
  if (!columns.some((c) => c.name === 'startedAt')) {
    db.exec('ALTER TABLE tasks ADD COLUMN startedAt TEXT');
  }
  const { n } = db.prepare('SELECT COUNT(*) AS n FROM tasks').get() as { n: number };
  if (n === 0) {
    const seedAll = db.transaction((tasks: PickTask[]) => {
      for (const task of tasks) saveTask(db, task, null);
    });
    seedAll(seedTasks);
  }
  return db;
}

function rowToLine(row: LineRow): PickLine {
  return {
    id: row.id,
    taskId: row.taskId,
    seq: row.seq,
    sku: row.sku,
    barcode: row.barcode,
    name: row.name,
    unit: row.unit,
    sourceCell: row.sourceCell,
    allowedAltCells: JSON.parse(row.allowedAltCells) as string[],
    qtyPlanned: row.qtyPlanned,
    qtyPicked: row.qtyPicked,
    status: row.status as PickLineStatus,
    batch: row.batch ?? undefined,
    expiresAt: row.expiresAt ?? undefined,
  };
}

export function loadTask(db: Db, id: string): PickTask | null {
  const row = db.prepare('SELECT * FROM tasks WHERE id = ?').get(id) as TaskRow | undefined;
  if (!row) return null;
  const lines = db
    .prepare('SELECT * FROM lines WHERE taskId = ? ORDER BY seq')
    .all(id) as LineRow[];
  return {
    id: row.id,
    number: row.number,
    status: row.status as PickTaskStatus,
    priority: row.priority,
    createdAt: row.createdAt,
    destCellMode: row.destCellMode as DestCellMode,
    destCell: row.destCell ?? undefined,
    lines: lines.map(rowToLine),
  };
}

export function listTasks(db: Db, statuses?: string[]): PickTask[] {
  const rows = db
    .prepare('SELECT id FROM tasks ORDER BY priority DESC, createdAt ASC')
    .all() as { id: string }[];
  const tasks = rows
    .map((r) => loadTask(db, r.id))
    .filter((t): t is PickTask => t !== null);
  return statuses ? tasks.filter((t) => statuses.includes(t.status)) : tasks;
}

export function saveTask(db: Db, task: PickTask, lockedBy: string | null): void {
  const run = db.transaction(() => {
    db.prepare(
      `INSERT INTO tasks (id, number, status, priority, createdAt, destCellMode, destCell, lockedBy)
       VALUES (@id, @number, @status, @priority, @createdAt, @destCellMode, @destCell, @lockedBy)
       ON CONFLICT(id) DO UPDATE SET
         status = excluded.status, destCell = excluded.destCell, lockedBy = excluded.lockedBy`,
    ).run({
      id: task.id,
      number: task.number,
      status: task.status,
      priority: task.priority,
      createdAt: task.createdAt,
      destCellMode: task.destCellMode,
      destCell: task.destCell ?? null,
      lockedBy,
    });
    db.prepare('DELETE FROM lines WHERE taskId = ?').run(task.id);
    const insert = db.prepare(
      `INSERT INTO lines (id, taskId, seq, sku, barcode, name, unit, sourceCell, allowedAltCells,
                          qtyPlanned, qtyPicked, status, batch, expiresAt)
       VALUES (@id, @taskId, @seq, @sku, @barcode, @name, @unit, @sourceCell, @allowedAltCells,
               @qtyPlanned, @qtyPicked, @status, @batch, @expiresAt)`,
    );
    for (const l of task.lines) {
      insert.run({
        id: l.id,
        taskId: l.taskId,
        seq: l.seq,
        sku: l.sku,
        barcode: l.barcode,
        name: l.name,
        unit: l.unit,
        sourceCell: l.sourceCell,
        allowedAltCells: JSON.stringify(l.allowedAltCells),
        qtyPlanned: l.qtyPlanned,
        qtyPicked: l.qtyPicked,
        status: l.status,
        batch: l.batch ?? null,
        expiresAt: l.expiresAt ?? null,
      });
    }
  });
  run();
}

export function getLock(db: Db, taskId: string): string | null {
  const row = db.prepare('SELECT lockedBy FROM tasks WHERE id = ?').get(taskId) as
    | { lockedBy: string | null }
    | undefined;
  return row?.lockedBy ?? null;
}

export function setLock(db: Db, taskId: string, lockedBy: string | null): void {
  db.prepare('UPDATE tasks SET lockedBy = ? WHERE id = ?').run(lockedBy, taskId);
}

export function getStartedAt(db: Db, taskId: string): string | null {
  const row = db.prepare('SELECT startedAt FROM tasks WHERE id = ?').get(taskId) as
    | { startedAt: string | null }
    | undefined;
  return row?.startedAt ?? null;
}

export function setStartedAt(db: Db, taskId: string, startedAt: string): void {
  db.prepare('UPDATE tasks SET startedAt = ? WHERE id = ? AND startedAt IS NULL').run(
    startedAt,
    taskId,
  );
}

export function getStoredConfirmation(db: Db, idempotencyKey: string): ConfirmResult | null {
  const row = db.prepare('SELECT response FROM confirmations WHERE idempotencyKey = ?').get(
    idempotencyKey,
  ) as { response: string } | undefined;
  return row ? (JSON.parse(row.response) as ConfirmResult) : null;
}

export function storeConfirmation(
  db: Db,
  idempotencyKey: string,
  taskId: string,
  lineId: string,
  result: ConfirmResult,
): void {
  db.prepare(
    `INSERT INTO confirmations (idempotencyKey, taskId, lineId, response, createdAt)
     VALUES (?, ?, ?, ?, ?)`,
  ).run(idempotencyKey, taskId, lineId, JSON.stringify(result), new Date().toISOString());
}