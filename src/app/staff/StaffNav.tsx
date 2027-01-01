import Link from "next/link";
import styles from "./staff.module.css";

const PAGES = [
  { id: "queue", label: "Patients", href: "/staff", icon: "M4 6h16M4 12h16M4 18h10" },
  {
    id: "surgeries",
    label: "Surgeries",
    href: "/staff/surgeries",
    icon: "M2 12c5-8 15-8 20 0-5 8-15 8-20 0ZM12 9v6M9 12h6",
  },
  { id: "dashboard", label: "Dashboard", href: "/staff/dashboard", icon: "M5 20v-7M12 20V4M19 20v-11" },
];

/** A tab bar at the bottom of a phone; a row at the top of a computer. */
export function StaffNav({ current }: { current: "queue" | "surgeries" | "dashboard" }) {
  return (
    <nav aria-label="Staff pages" className={styles.nav}>
      {PAGES.map(({ id, label, href, icon }) => (
        <Link key={id} href={href} prefetch={false} aria-current={id === current ? "page" : undefined}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d={icon} />
          </svg>
          {label}
        </Link>
      ))}
    </nav>
  );
}
