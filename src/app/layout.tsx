import type { Metadata, Viewport } from "next";
import { Mukta } from "next/font/google";
import { HOSPITAL } from "@/lib/hospital";
import "./globals.css";
import { HospitalHeader } from "./HospitalHeader";

const mukta = Mukta({ weight: ["400", "500", "600", "700"], subsets: ["latin"] });

export const metadata: Metadata = {
  title: `Book an appointment | ${HOSPITAL}`,
  description: "Choose a doctor, a date and a time.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#063f4a",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-IN">
      <body className={mukta.className}>
        <HospitalHeader />
        {children}
      </body>
    </html>
  );
}
