import type { PickTask } from '../../../../shared/types';
import { ru } from '../../i18n/ru';
import styles from './PickWindow.module.css';

interface HeaderProps {
  task: PickTask;
  lineIndex: number;
  destDisplay: string;
  closedCount: number;
  sound: boolean;
  vibration: boolean;
  onToggleSound: () => void;
  onToggleVibration: () => void;
}

export function Header({
  task,
  lineIndex,
  destDisplay,
  closedCount,
  sound,
  vibration,
  onToggleSound,
  onToggleVibration,
}: HeaderProps) {
  return (
    <>
      <header className={styles.header}>
        <div>
          <div className={styles.taskNumber}>{task.number}</div>
          {lineIndex > 0 && (
            <div className={styles.lineInfo}>
              {ru.line} {lineIndex}/{task.lines.length}
            </div>
          )}
        </div>
        <div className={styles.destCell}>{destDisplay}</div>
        <div className={styles.toggles}>
          <button
            className={styles.toggle}
            onClick={onToggleSound}
            aria-pressed={sound}
          >
            {ru.sound}
          </button>
          <button
            className={styles.toggle}
            onClick={onToggleVibration}
            aria-pressed={vibration}
          >
            {ru.vibration}
          </button>
        </div>
      </header>
      <div className={styles.progress}>
        <div
          className={styles.progressFill}
          style={{ width: `${task.lines.length ? (closedCount / task.lines.length) * 100 : 0}%` }}
        />
      </div>
    </>
  );
}