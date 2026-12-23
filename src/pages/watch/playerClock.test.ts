/* เวลาจากตัวเล่นที่มาไม่ตรงจังหวะต้องไม่ทับเวลาที่เพิ่งสั่ง (BUGS ข้อ 1126) */
import { beforeEach, expect, test, vi } from "vitest";
import { getWatch, setWatch } from "../../lib/watchJob";

type State = { t: number | null; eof: boolean; paused: boolean; drop?: number; seeking?: boolean };
const player = vi.hoisted(() => ({
  answers: [] as ((s: State) => void)[],
  seeks: [] as (() => void)[],
}));
vi.mock("../../lib/api", async (real) => {
  const api = await real<typeof import("../../lib/api")>();
  return {
    ...api,
    vidApi: {
      ...api.vidApi,
      mpvState: () => new Promise<State>((go) => player.answers.push(go)),
      watchSeek: () => new Promise<void>((go) => player.seeks.push(go)),
    },
  };
});
const { readClock, seekPlayer } = await import("./playerClock");

const paused = (t: number, more: Partial<State> = {}): State => ({ t, eof: false, paused: true, drop: 0, ...more }),
  ask = () => {
    const done = readClock(() => true),
      answer = player.answers.shift();
    return async (s: State) => {
      answer?.(s);
      await done;
      return getWatch().posMs;
    };
  };

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["performance"] });
  player.answers.length = player.seeks.length = 0;
  setWatch({ table: null, posMs: 1000, playing: false, drop: 0 });
});

test("ตัวเล่นเดินไปถึงไหน หน้าจอตามไปตรงนั้น", async () => {
  expect(await ask()(paused(3))).toBe(3000);
});

test("ถามไว้ก่อนสั่งเลื่อน คำตอบที่ตามมาไม่ดึงหัวอ่านกลับ", async () => {
  const answer = ask(),
    seek = seekPlayer(9, true);
  setWatch({ posMs: 9000 });
  player.seeks.shift()?.();
  await seek;
  expect(await answer(paused(1))).toBe(9000);
});

test("ตัวเล่นยังไปไม่ถึง ไม่เชื่อเวลาที่ตอบ ถึงแล้วค่อยเชื่อ", async () => {
  const seek = seekPlayer(9, true);
  setWatch({ posMs: 9000 });
  expect(await ask()(paused(1))).toBe(9000);
  player.seeks.shift()?.();
  await seek;
  // รับคำสั่งแล้วแต่ยังไม่เริ่มเลื่อน
  expect(await ask()(paused(1))).toBe(9000);
  vi.advanceTimersByTime(60);
  expect(await ask()(paused(1, { seeking: true }))).toBe(9000);
  expect(await ask()(paused(9.04))).toBe(9040);
});

test("ระหว่างเลื่อน ยังรู้ว่าเล่นอยู่หรือหยุด", async () => {
  const seek = seekPlayer(9, true);
  await ask()({ ...paused(1), paused: false });
  expect(getWatch().playing).toBe(true);
  player.seeks.shift()?.();
  await seek;
});
