import styles from './PickWindow.module.css';

export interface StepperItem {
  key: string;
  label: string;
  state: 'done' | 'current' | 'pending';
}

export function Stepper({ items }: { items: StepperItem[] }) {
  return (
    <ol className={styles.stepper}>
      {items.map((item) => (
        <li key={item.key} className={styles[item.state]}>
          <span className={styles.marker}>{item.state === 'done' ? '✓' : ''}</span>
          <span>{item.label}</span>
        </li>
      ))}
    </ol>
  );
}