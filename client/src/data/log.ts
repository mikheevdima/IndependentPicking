export type LogEventType = 'scan' | 'step' | 'error' | 'sync' | 'action';

export interface LogEntry {
  ts: string;
  type: LogEventType;
  message: string;
  details?: Record<string, unknown>;
}

export const MAX_LOG_ENTRIES = 1000;

const entries: LogEntry[] = [];

export function logEvent(
  type: LogEventType,
  message: string,
  details?: Record<string, unknown>,
): void {
  entries.push({ ts: new Date().toISOString(), type, message, ...(details ? { details } : {}) });
  if (entries.length > MAX_LOG_ENTRIES) {
    entries.splice(0, entries.length - MAX_LOG_ENTRIES);
  }
}

export function getLog(): LogEntry[] {
  return entries.slice();
}

export function clearLog(): void {
  entries.length = 0;
}

export function exportLog(): void {
  const blob = new Blob([JSON.stringify(getLog(), null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `picking-log-${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
  a.click();
  URL.revokeObjectURL(url);
}