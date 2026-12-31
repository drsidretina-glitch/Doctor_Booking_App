import { createHmac } from "node:crypto";

/** One home or phone gets a whole IPv6 block, so only the first half identifies it. */
function network(address: string) {
  const mapped = address.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/i);
  if (mapped) return mapped[1];
  if (!address.includes(":")) return address;
  const [start, end] = address.toLowerCase().split("::");
  const head = start ? start.split(":") : [];
  const tail = end ? end.split(":") : [];
  const zeros = end === undefined ? 0 : Math.max(0, 8 - head.length - tail.length);
  return [...head, ...Array<string>(zeros).fill("0"), ...tail]
    .slice(0, 4)
    .map((part) => part.replace(/^0+(?=.)/, ""))
    .join(":");
}

/**
 * Scrambled form of the visitor's internet address, or null if unknown.
 * Vercel sets x-forwarded-for itself, so visitors cannot fake it there.
 */
export function connectionHash(headers: Headers, secret: string) {
  const address = headers.get("x-forwarded-for")?.split(",")[0].trim();
  if (!address) return null;
  // Keyed, because plain hashes of the few possible addresses are easy to reverse.
  return createHmac("sha256", secret).update(network(address)).digest("hex");
}
