import { afterEach, describe, expect, it } from 'vitest';
import { clearLog, getLog, logEvent, MAX_LOG_ENTRIES } from '../src/data/log';

afterEach(() => clearLog());

describe('кольцевой лог событий', () => {
  it('не больше 1000 записей, старые вытесняются', () => {
    for (let i = 0; i < MAX_LOG_ENTRIES + 5; i += 1) logEvent('scan', `s-${i}`);
    const log = getLog();
    expect(log).toHaveLength(MAX_LOG_ENTRIES);
    expect(log[0].message).toBe('s-5');
    expect(log[log.length - 1].message).toBe(`s-${MAX_LOG_ENTRIES + 4}`);
  });

  it('getLog возвращает копию', () => {
    logEvent('step', 'x');
    const copy = getLog();
    copy.pop();
    expect(getLog()).toHaveLength(1);
  });

  it('запись содержит ts, тип и details', () => {
    logEvent('error', 'сообщение', { code: 'E_PRODUCT' });
    const entry = getLog()[0];
    expect(entry.type).toBe('error');
    expect(entry.message).toBe('сообщение');
    expect(entry.details?.code).toBe('E_PRODUCT');
    expect(Number.isNaN(Date.parse(entry.ts))).toBe(false);
  });
});