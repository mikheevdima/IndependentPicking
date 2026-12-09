import type { PickLine } from '../../../../shared/types';
import { ru } from '../../i18n/ru';
import styles from './PickWindow.module.css';

export function ProductCard({ line }: { line: PickLine }) {
  return (
    <section className={styles.card}>
      <div className={styles.productName}>{line.name}</div>
      <div className={styles.productMeta}>
        {line.sku} · {line.barcode}
      </div>
      {(line.batch || line.expiresAt) && (
        <div className={styles.productMeta}>
          {line.batch ? `${ru.batch}: ${line.batch}` : ''}
          {line.batch && line.expiresAt ? ' · ' : ''}
          {line.expiresAt ? `${ru.expires}: ${line.expiresAt}` : ''}
        </div>
      )}
      <div className={styles.sourceCell}>{line.sourceCell}</div>
      <div className={styles.qtyRow}>
        {ru.plan}: {line.qtyPlanned} · {ru.fact}: {line.qtyPicked}
      </div>
    </section>
  );
}