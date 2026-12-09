import { ru } from '../../i18n/ru';
import styles from './PickWindow.module.css';

interface FooterProps {
  qtyEditable: boolean;
  canAct: boolean;
  showCamera: boolean;
  onBack: () => void;
  onQty: () => void;
  onShortage: () => void;
  onSkip: () => void;
  onCamera: () => void;
  onExit: () => void;
}

export function Footer({
  qtyEditable,
  canAct,
  showCamera,
  onBack,
  onQty,
  onShortage,
  onSkip,
  onCamera,
  onExit,
}: FooterProps) {
  return (
    <footer className={styles.footer}>
      <button className={styles.secondaryButton} onClick={onBack}>
        {ru.correct}
      </button>
      <button className={styles.secondaryButton} disabled={!qtyEditable} onClick={onQty}>
        {ru.qty}
      </button>
      <button className={styles.secondaryButton} disabled={!canAct} onClick={onShortage}>
        {ru.shortage}
      </button>
      <button className={styles.secondaryButton} disabled={!canAct} onClick={onSkip}>
        {ru.skip}
      </button>
      {showCamera && (
        <button className={styles.secondaryButton} onClick={onCamera}>
          {ru.camera}
        </button>
      )}
      <button className={styles.secondaryButton} onClick={onExit}>
        {ru.exit}
      </button>
    </footer>
  );
}