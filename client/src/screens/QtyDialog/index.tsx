import { useEffect, useState } from 'react';
import { ru } from '../../i18n/ru';
import styles from './QtyDialog.module.css';

interface QtyDialogProps {
  title: string;
  initial: number;
  max: number;
  allowZero: boolean;
  showAllByPlan: boolean;
  onConfirm: (qty: number) => void;
  onClose: () => void;
}

export function QtyDialog({
  title,
  initial,
  max,
  allowZero,
  showAllByPlan,
  onConfirm,
  onClose,
}: QtyDialogProps) {
  const [value, setValue] = useState(String(initial));
  const num = Number(value);
  const valid =
    value !== '' && Number.isInteger(num) && num >= (allowZero ? 0 : 1) && num <= max;

  const press = (digit: string) => setValue((v) => (v === '0' ? digit : v + digit).slice(0, 6));
  const backspace = () => setValue((v) => v.slice(0, -1));
  const bump = (delta: number) =>
    setValue((v) => String(Math.min(max, Math.max(0, (Number(v) || 0) + delta))));

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        e.stopPropagation();
        if (valid) onConfirm(num);
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        e.stopPropagation();
        backspace();
      } else if (/^\d$/.test(e.key)) {
        e.preventDefault();
        e.stopPropagation();
        press(e.key);
      } else if (e.key === '+') {
        e.stopPropagation();
        bump(1);
      } else if (e.key === '-') {
        e.stopPropagation();
        bump(-1);
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [valid, num, onClose, onConfirm]);

  return (
    <div className={styles.overlay} role="dialog" aria-modal="true" aria-label={title}>
      <div className={styles.dialog}>
        <h2 className={styles.title}>{title}</h2>
        <div className={styles.value}>{value === '' ? '—' : value}</div>
        <div className={styles.keypad}>
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
            <button key={d} className={styles.key} onClick={() => press(d)}>
              {d}
            </button>
          ))}
          <button className={styles.key} onClick={() => bump(-1)}>
            −
          </button>
          <button className={styles.key} onClick={() => press('0')}>
            0
          </button>
          <button className={styles.key} onClick={() => bump(1)}>
            +
          </button>
        </div>
        <div className={styles.row}>
          <button className={styles.key} onClick={backspace}>
            {ru.backspace}
          </button>
          {showAllByPlan && (
            <button className={styles.key} onClick={() => setValue(String(max))}>
              {ru.allByPlan}
            </button>
          )}
        </div>
        <div className={styles.row}>
          <button className={styles.cancel} onClick={onClose}>
            {ru.cancel}
          </button>
          <button
            className={styles.confirm}
            disabled={!valid}
            onClick={() => onConfirm(num)}
            autoFocus
          >
            {ru.confirm}
          </button>
        </div>
      </div>
    </div>
  );
}