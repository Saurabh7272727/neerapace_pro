import { afterEach, expect, it } from "vitest";
import { cacheDel, cacheKeysByPrefix, cacheSetIfAbsent, cacheGet } from "../src/config/redis.js";

const testKeys = [];

afterEach(async () => {
  if (testKeys.length) await cacheDel(...testKeys.splice(0));
});

it("supports atomic single-writer cache records and prefix listing", async () => {
  const key = `test:enquiry-recovery:${Date.now()}:${Math.random()}`;
  testKeys.push(key);
  expect(await cacheSetIfAbsent(key, "saved", 60)).toBe(true);
  expect(await cacheSetIfAbsent(key, "overwrite", 60)).toBe(false);
  expect(await cacheGet(key)).toBe("saved");
  expect(await cacheKeysByPrefix("test:enquiry-recovery:")).toContain(key);
});
