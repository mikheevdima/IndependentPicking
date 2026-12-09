import { useEffect, useState } from 'react';
import type { ShortageReason } from '../../../../shared/types';
import { ru } from '../../i18n/ru';
import styles from './ReasonDialog.module.css';

const REASONS: ShortageReason[] = ['not_found', 'damaged', 'less_than_planned', 'other'];

interface ReasonDialogProps {
  title: string;
  onConfirm: (reason: ShortageReason) => void;
  onClose: () => void;
}

export function ReasonDialog({ title, onConfirm, onClose }: ReasonDialogProps) {
  const [selected, setSelected] = useState<ShortageReason | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        e.stopPropagation();
        const idx = selected ? REASONS.indexOf(selected) : -1;
        const next =
          e.key === 'ArrowDown' ? Math.min(REASONS.length - 1, idx + 1) : Math.max(0, idx - 1);
        setSelected(REASONS[next]);
      } else if (e.key === 'Enter') {
        e.preventDefault();
        e.stopPropagation();
        if (selected) onConfirm(selected);
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [selected, onClose, onConfirm]);

  return (
    <div className={styles.overlay} role="dialog" aria-modal="true" aria-label={title}>
      <div className={styles.dialog}>
        <h2 className={styles.title}>{title}</h2>
        <ul className={styles.list}>
          {REASONS.map((r) => (
            <li key={r}>
              <button
                className={selected === r ? styles.reasonSelected : styles.reason}
                onClick={() => setSelected(r)}
                autoFocus={r === REASONS[0]}
              >
                {ru.reasons[r]}
              </button>
            </li>
          ))}
        </ul>
        <div className={styles.row}>
          <button className={styles.cancel} onClick={onClose}>
            {ru.cancel}
          </button>
          <button
            className={styles.confirm}
            disabled={!selected}
            onClick={() => selected && onConfirm(selected)}
          >
            {ru.confirm}
          </button>
        </div>
      </div>
    </div>
  );
}