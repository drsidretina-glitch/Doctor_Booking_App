import styles from "./header.module.css";

export function HospitalHeader() {
  return (
    <header className={styles.header}>
      <div className={styles.inner}>
        <svg viewBox="0 0 250 250" aria-hidden="true" className={styles.eye}>
          <g fill="none">
            <circle cx="125" cy="125" r="118" stroke="#0f6472" strokeWidth="2" />
            <circle cx="125" cy="125" r="84" stroke="#12798a" strokeWidth="46" strokeDasharray="3 5" />
            <circle cx="125" cy="125" r="56" stroke="#f3b63f" strokeWidth="5" />
          </g>
          <circle cx="125" cy="125" r="46" fill="#02272f" />
          <circle cx="108" cy="106" r="11" fill="#fff" />
        </svg>
        <p className={styles.name}>
          <span className={styles.primary}>
            Siddhivinayak <br />
            Ramkrishna{" "}
          </span>
          <span className={styles.secondary}>
            Superspeciality <br />
            Eye Hospital
          </span>
        </p>
      </div>
    </header>
  );
}
