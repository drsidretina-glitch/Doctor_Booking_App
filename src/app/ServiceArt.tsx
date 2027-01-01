/** A small drawing for each id in src/lib/services.ts. Unknown ids get the general one. */
export function ServiceArt({ id }: { id: string }) {
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true">
      <rect width="64" height="64" rx="14" fill="#063f4a" />
      {id === "retina" ? (
        // The back of the eye, with its blood vessels.
        <>
          <circle cx="32" cy="32" r="24" fill="#f3b63f" />
          <g fill="none" stroke="#b5452c" strokeLinecap="round">
            <path d="M22 32C26 20 36 15 48 18M22 32C26 44 36 49 48 46" strokeWidth="2.6" />
            <path d="M22 32C20 23 20 18 24 12M22 32C20 41 20 46 24 52M33 20C37 23 41 24 46 24M33 44C37 41 41 40 46 40" strokeWidth="1.7" />
          </g>
          <circle cx="21" cy="32" r="5" fill="#fff6df" />
          <circle cx="42" cy="32" r="3.5" fill="#d98a1f" />
        </>
      ) : id === "cataract_glaucoma" ? (
        // An eye with one half of the lens clouded.
        <>
          <path d="M6 32C17 15 47 15 58 32C47 49 17 49 6 32Z" fill="#e9f2f3" />
          <circle cx="32" cy="32" r="13" fill="#12798a" />
          <circle cx="32" cy="32" r="8" fill="#02272f" />
          <path d="M32 24a8 8 0 0 1 0 16Z" fill="#dfe7e8" />
          <circle cx="32" cy="32" r="13" fill="none" stroke="#f3b63f" strokeWidth="2.5" />
        </>
      ) : (
        // An eye test chart.
        <>
          <rect x="14" y="9" width="36" height="46" rx="4" fill="#fff" />
          <g fill="none" stroke="#063f4a">
            <path d="M39 15H26V29H39M26 22H37" strokeWidth="3.6" />
            <path d="M21 35V42H28V35M24.500 35V41M36 35H43V42H36M43 38.500H37" strokeWidth="1.9" />
            <path d="M20 48H24M28 48H32M36 48H40M44 48H45" strokeWidth="2.400" />
          </g>
          <circle cx="50" cy="50" r="6" fill="#f3b63f" />
        </>
      )}
    </svg>
  );
}
