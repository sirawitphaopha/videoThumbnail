import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { mergeApi, type MergeMovie } from "../../lib/api";
import { getAv, setAv } from "../../lib/avJob";
import { findFonts, huntSay } from "./fontHunt";

const film = (codec = "ass") => ({ path: "D:\\หนัง\\ก.mkv", tracks: [{ codec }] }) as unknown as MergeMovie;
const open = (m: MergeMovie) => setAv({ movie: m, tracks: [], fontHunt: null });

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("window", globalThis);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

test("อ่านทั้งเรื่องนานถึงบอก จบแล้วข้อความหาย", async () => {
  let done: (found: never[]) => void = () => {};
  vi.spyOn(mergeApi, "filmFonts").mockImplementation((_, whole) =>
    whole ? new Promise((ok) => (done = ok)) : Promise.resolve([]),
  );
  const m = film();
  open(m);
  const job = findFonts(m);
  await vi.advanceTimersByTimeAsync(1000);
  expect(getAv().fontHunt).toBeNull();
  await vi.advanceTimersByTimeAsync(1000);
  expect(huntSay(getAv().fontHunt)).toContain("กำลังอ่าน");
  done([]);
  await job;
  expect(huntSay(getAv().fontHunt)).toBeNull();
});

test("อ่านไม่จบต้องบอก เปิดเรื่องอื่นแล้วไม่แตะเรื่องใหม่", async () => {
  vi.spyOn(mergeApi, "filmFonts").mockImplementation((_, whole) =>
    whole ? Promise.reject(new Error("หยุด")) : Promise.resolve([]),
  );
  const m = film();
  open(m);
  await findFonts(m);
  expect(huntSay(getAv().fontHunt)).toContain("ไม่จบ");
  const late = findFonts(m);
  open(film());
  await late;
  await vi.advanceTimersByTimeAsync(5000);
  expect(getAv().fontHunt).toBeNull();
});

test("หนังที่ไม่มีซับ ASS ไม่ถาม", async () => {
  const ask = vi.spyOn(mergeApi, "filmFonts");
  await findFonts(film("subrip"));
  expect(ask).not.toHaveBeenCalled();
});
