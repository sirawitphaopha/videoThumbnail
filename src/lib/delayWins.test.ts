import { expect, test } from "vitest";
import { goodWins, winsText } from "./delayWins";

const win = (delay: number, score: number) => ({ at: 0, delay, score });
const ms = (v: number) => `+${v}`;

test("ช่วงที่เงียบบอกว่าเทียบไม่ได้ ไม่ขึ้นเลขที่ไม่มีความหมาย", () => {
  const wins = [win(120, 0.9), win(122, 0.8), win(0, 0)];
  expect(winsText(wins, ms)).toBe("ต้นเรื่อง +120 ms กลางเรื่อง +122 ms และท้ายเรื่อง เทียบไม่ได้");
  expect(goodWins(wins)).toBe(2);
  expect(winsText([], ms)).toBe("");
});
