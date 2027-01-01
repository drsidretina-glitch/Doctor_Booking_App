import styles from "./eye.module.css";

const ALMOND = "M10 100 C60 30 180 30 230 100 C180 170 60 170 10 100 Z";

/** The hospital's eye, opening once. With `tick`, it opens into a gold tick. */
export function Eye({ tick = false, className = "" }: { tick?: boolean; className?: string }) {
  return (
    <svg viewBox="0 0 240 200" aria-hidden="true" className={`${styles.eye} ${className}`}>
      <clipPath id="eye-shape">
        <path d={ALMOND} />
      </clipPath>
      <g clipPath="url(#eye-shape)">
        <path d={ALMOND} fill="#e9f2f3" />
        <g className={styles.iris}>
          <circle cx="120" cy="100" r="58" fill={tick ? "#f3b63f" : "#063f4a"} />
          {!tick && (
            <>
              <circle cx="120" cy="100" r="44" fill="none" stroke="#2a9bab" strokeWidth="24" strokeDasharray="2.4 3.36" />
              <circle cx="120" cy="100" r="30" fill="#02272f" stroke="#f3b63f" strokeWidth="4" />
              <circle cx="109" cy="88" r="8" fill="#fff" />
            </>
          )}
          {tick && (
            <path
              d="M94 101l18 18 36-40"
              fill="none"
              stroke="#063f4a"
              strokeWidth="11"
              strokeLinecap="round"
              strokeLinejoin="round"
              pathLength="1"
              className={styles.tick}
            />
          )}
        </g>
        {/* The lids are the colour of the background, and slide apart. */}
        <path d="M0 -60 H240 V100 Q120 128 0 100 Z" className={styles.upper} />
        <path d="M0 260 H240 V100 Q120 128 0 100 Z" className={styles.lower} />
      </g>
      <path d={ALMOND} fill="none" stroke="#12798a" strokeWidth="3" className={styles.outline} />
    </svg>
  );
}
