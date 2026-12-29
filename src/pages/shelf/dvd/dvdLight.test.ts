/* ตัวคุมเฟรมของกล่องกับชั้น จองเฟรมละครั้งและหยุดเองเมื่อนิ่ง (BUGS ข้อ 1385.2) */
import { afterEach, expect, it, vi } from "vitest";
import { frameLoop } from "./dvdLight";

afterEach(() => vi.unstubAllGlobals());
/** จอปลอม เรียกหนึ่งครั้งคือหนึ่งเฟรม คืนจำนวนที่จองไว้ก่อนวาด */
function screen() {
  let queue: ((t: number) => void)[] = [],
    now = 0;
  vi.stubGlobal("requestAnimationFrame", (f: (t: number) => void) => queue.push(f));
  vi.stubGlobal("cancelAnimationFrame", () => {
    queue = [];
  });
  return () => {
    const due = queue;
    queue = [];
    now += 16;
    due.forEach((f) => f(now));
    return due.length;
  };
}

it("ท่าทางที่ขอวาดเองระหว่างขยับ ไม่ทำให้เฟรมแตกเป็นหลายชุด", () => {
  const frame = screen(),
    render = vi.fn(),
    loop = frameLoop(render);
  let left = 30;
  loop.run(() => {
    loop.draw();
    return --left > 0;
  });
  for (let i = 0; i < 30; i++) expect(frame()).toBe(1);
  // เฟรมสุดท้ายที่ท่าทางขอไว้ แล้วหยุดสนิท
  expect(frame()).toBe(1);
  expect(frame()).toBe(0);
  expect(render).toHaveBeenCalledTimes(31);
});

it("ขอวาดหลายครั้งก่อนถึงเฟรม วาดครั้งเดียว", () => {
  const frame = screen(),
    render = vi.fn(),
    loop = frameLoop(render);
  loop.draw();
  loop.draw();
  expect(frame()).toBe(1);
  expect(frame()).toBe(0);
  expect(render).toHaveBeenCalledTimes(1);
});
