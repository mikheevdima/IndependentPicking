export const ERROR_CODES = {
  E_PRODUCT: 'E_PRODUCT',
  E_SOURCE_CELL: 'E_SOURCE_CELL',
  E_DEST_CELL: 'E_DEST_CELL',
  E_QTY: 'E_QTY',
  E_LINE_CLOSED: 'E_LINE_CLOSED',
  E_TASK_LOCKED: 'E_TASK_LOCKED',
  E_DUPLICATE_SCAN: 'E_DUPLICATE_SCAN',
  E_NETWORK: 'E_NETWORK',
  // Вне SPEC §7: 404 для неизвестных заданий/строк. Решение зафиксировано в QWEN.md.
  E_NOT_FOUND: 'E_NOT_FOUND',
} as const;

export type ErrorCode = (typeof ERROR_CODES)[keyof typeof ERROR_CODES];
