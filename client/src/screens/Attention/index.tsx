import { useNavigate } from 'react-router-dom';
import { useQueue } from '../../data/QueueContext';
import { ru } from '../../i18n/ru';
import styles from './Attention.module.css';

export function AttentionScreen() {
  const { items, retryNow, remove } = useQueue();
  const navigate = useNavigate();
  const attention = items.filter((i) => i.status === 'attention');

  return (
    <div className={styles.screen}>
      <h1 className={styles.title}>{ru.attentionTitle}</h1>
      <p className={styles.hint}>{ru.attentionHint}</p>

      {attention.length === 0 && <p className={styles.hint}>{ru.attentionEmpty}</p>}

      <ul className={styles.list}>
        {attention.map((item) => (
          <li key={item.idempotencyKey} className={styles.item}>
            <div className={styles.itemHead}>
              <span className={styles.taskId}>{item.taskId}</span>
              <span className={styles.lineId}>{item.confirmation.lineId}</span>
            </div>
            <div className={styles.meta}>
              {ru.qty}: {item.confirmation.qty}
              {item.confirmation.shortageReason
                ? ` · ${ru.reasons[item.confirmation.shortageReason]}`
                : ''}
              {' · '}
              {ru.attempts}: {item.attempts}
            </div>
            {item.lastError && <div className={styles.error}>{item.lastError}</div>}
            <div className={styles.actions}>
              <button
                className={styles.retry}
                onClick={() => retryNow(item.idempotencyKey)}
              >
                {ru.retryItem}
              </button>
              <button
                className={styles.delete}
                onClick={() => {
                  if (window.confirm(ru.confirmDelete)) remove(item.idempotencyKey);
                }}
              >
                {ru.deleteItem}
              </button>
            </div>
          </li>
        ))}
      </ul>

      <button className={styles.back} onClick={() => navigate('/')}>
        {ru.back}
      </button>
    </div>
  );
}