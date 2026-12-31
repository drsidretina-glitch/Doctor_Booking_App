import type { Metadata } from "next";
import { HOSPITAL } from "@/lib/hospital";
import styles from "./staff.module.css";

export const metadata: Metadata = {
  title: `Staff | ${HOSPITAL}`,
  description: "For hospital staff only.",
  robots: { index: false, follow: false },
};

export default function StaffLayout({ children }: { children: React.ReactNode }) {
  return <main className={styles.main}>{children}</main>;
}
