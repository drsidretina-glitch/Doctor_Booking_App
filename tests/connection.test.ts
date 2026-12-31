import { expect, it } from "vitest";
import { connectionHash } from "../src/lib/connection";

const from = (address: string, secret = "key") => connectionHash(new Headers({ "x-forwarded-for": address }), secret);

it("gives one connection one hash and never the address", () => {
  expect(from("203.0.113.7")).toMatch(/^[0-9a-f]{64}$/);
  expect(from("203.0.113.7, 10.0.0.1")).toBe(from("203.0.113.7"));
  expect(from("::ffff:203.0.113.7")).toBe(from("203.0.113.7"));
  expect(from("203.0.113.8")).not.toBe(from("203.0.113.7"));
  expect(from("203.0.113.7", "other key")).not.toBe(from("203.0.113.7"));
});

it("treats one IPv6 home or phone as one connection", () => {
  expect(from("2001:db8:1:2::5")).toBe(from("2001:0db8:1:2:aaaa:bbbb:cccc:dddd"));
  expect(from("2001:db8:1:3::5")).not.toBe(from("2001:db8:1:2::5"));
});

it("returns null when the address is unknown", () => {
  expect(connectionHash(new Headers(), "key")).toBeNull();
});
