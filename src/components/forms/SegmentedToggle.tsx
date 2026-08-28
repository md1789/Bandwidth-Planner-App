import styles from '../planner.module.css';

export function SegmentedToggle({
  ariaLabel,
  checked,
  label,
  description,
  onChange,
}: {
  ariaLabel: string;
  checked: boolean;
  label: string;
  description: string;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className={styles.segmentedToggle}>
      <span className={styles.segmentedToggleCopy}>
        <strong>{label}</strong>
        <small>{description}</small>
      </span>
      <input
        className={styles.switchInput}
        type="checkbox"
        aria-label={ariaLabel}
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
      />
      <span className={styles.segmentedSwitch} aria-hidden="true">
        <span className={checked ? styles.segmentedSwitchActive : ''}>On</span>
        <span className={!checked ? styles.segmentedSwitchActive : ''}>Off</span>
      </span>
    </label>
  );
}
