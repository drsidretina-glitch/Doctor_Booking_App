// Waits for Vercel to finish the current commit, then tests the live site. Never saves a booking.
import { execSync } from "node:child_process";

const SITE = "https://doctor-booking-app-delta.vercel.app";
const REPO = "drsidretina-glitch/Doctor_Booking_App";
const WAIT_MS = 120_000;

/** Tries again after a dropped connection, but not after a wrong answer. */
async function get(url, options) {
  for (let attempt = 1; ; attempt++) {
    try {
      const response = await fetch(url, { ...options, signal: AbortSignal.timeout(15_000) });
      return { status: response.status, url: response.url, text: await response.text() };
    } catch (error) {
      if (attempt === 3) throw error;
    }
  }
}

async function waitForVercel(commit) {
  const end = Date.now() + WAIT_MS;
  while (Date.now() < end) {
    const { status, text } = await get(`https://api.github.com/repos/${REPO}/commits/${commit}/status`);
    if (status !== 200) throw new Error(`GitHub answered ${status}. Is this commit pushed?`);
    const vercel = JSON.parse(text).statuses.find(({ context }) => context.startsWith("Vercel"));
    if (vercel?.state === "success") return;
    if (vercel && vercel.state !== "pending") throw new Error(`Vercel says: ${vercel.description}`);
    await new Promise((resolve) => setTimeout(resolve, 5_000));
  }
  throw new Error("Vercel did not finish within 2 minutes.");
}

const tomorrow = new Date(Date.now() + (24 + 5.5) * 60 * 60 * 1000).toISOString().slice(0, 10);

const checks = {
  "Patient page opens": async () => (await get(SITE)).text.includes("What do you need?"),
  "Time slots load": async () => {
    const { status, text } = await get(`${SITE}/api/slots?doctor=1&date=${tomorrow}`);
    return status === 200 && Array.isArray(JSON.parse(text).free);
  },
  // The made-up reason is refused before anything is saved.
  "Bad bookings are refused": async () => {
    const body = { doctorId: 1, date: tomorrow, time: "10:00", name: "Check", phone: "9999999999", reason: "check" };
    const { status } = await get(`${SITE}/api/bookings`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    return status === 400;
  },
  ...Object.fromEntries(
    ["/staff", "/staff/surgeries", "/staff/dashboard"].map((path) => [
      `${path} asks for sign-in`,
      async () => {
        const { status, url } = await get(SITE + path);
        return status === 200 && new URL(url).pathname === "/staff/login";
      },
    ]),
  ),
};

try {
  const commit = execSync("git rev-parse HEAD", { encoding: "utf8" }).trim();
  await waitForVercel(commit);
  console.log(`Vercel finished ${commit.slice(0, 7)}`);
  const results = await Promise.all(
    Object.entries(checks).map(async ([name, check]) => {
      const passed = await check().catch(() => false);
      console.log(`${passed ? "PASS" : "FAIL"}  ${name}`);
      return passed;
    }),
  );
  if (results.includes(false)) process.exitCode = 1;
} catch (error) {
  console.error(`FAIL  ${error.message}`);
  process.exitCode = 1;
}
