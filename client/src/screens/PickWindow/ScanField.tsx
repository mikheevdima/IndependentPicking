import type { ClipboardEvent, KeyboardEvent, RefObject } from 'react';
import styles from './PickWindow.module.css';

interface ScanFieldProps {
  label: string;
  mode: 'barcode' | 'qty';
  qtyDefault?: number;
  fieldKey: string;
  inputRef: RefObject<HTMLInputElement>;
  onKeyDown: (e: KeyboardEvent<HTMLInputElement>) => void;
  onPaste?: (e: ClipboardEvent<HTMLInputElement>) => void;
}

export function ScanField({
  label,
  mode,
  qtyDefault,
  fieldKey,
  inputRef,
  onKeyDown,
  onPaste,
}: ScanFieldProps) {
  return (
    <label className={styles.scanField}>
      <span className={styles.scanLabel}>{label}</span>
      <input
        key={fieldKey}
        ref={inputRef}
        className={styles.scanInput}
        data-testid="scan-input"
        type="text"
        inputMode={mode === 'qty' ? 'numeric' : 'none'}
        defaultValue={mode === 'qty' ? String(qtyDefault ?? '') : ''}
        autoFocus
        autoComplete="off"
        aria-label={label}
        onKeyDown={onKeyDown}
        onPaste={onPaste}
      />
    </label>
  );
}