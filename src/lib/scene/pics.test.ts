/* คิวขอภาพเล็กของหน้าฉาก (BUGS ข้อ 1112) */
import { expect, it } from "vitest";
import { picLane, restPics } from "./pics";

type Call = { times: number[]; id: string; answer: (got?: (string | null)[]) => void };
/** Rust ปลอมที่ตอบเมื่อสั่ง */
function fake() {
  const calls: Call[] = [];
  const ask = (_path: string, times: number[], _height: number, id: string) =>
    new Promise<(string | null)[]>((done) =>
      calls.push({ times, id, answer: (got = times.map((t) => `pic-${t}`)) => done(got) }),
    );
  return { calls, ask };
}
const needs = (...frames: number[]) => frames.map((frame) => ({ frame, t: frame }));
const settle = () => new Promise((go) => setTimeout(go, 0));

it("ขอเป็นชุดเล็กหลายคำขอ ภาพที่มีแล้วไม่ขอซ้ำ", async () => {
  const { calls, ask } = fake(),
    lane = picLane("a", { height: 1, slots: 2, batch: 2, keep: 9 }, ask);
  lane.open("หนัง");
  lane.want(needs(1, 2, 3, 4, 5));
  expect(calls.map((c) => c.times)).toEqual([
    [1, 2],
    [3, 4],
  ]);
  calls[0]!.answer();
  await settle();
  expect(calls[2]!.times).toEqual([5]);
  expect(lane.at(1)).toBe("pic-1");
  calls[1]!.answer();
  calls[2]!.answer();
  await settle();
  lane.want(needs(1, 5));
  expect(calls).toHaveLength(3);
});

it("เลื่อนหนีแล้ว คำขอที่ไม่มีใครดูถูกแทนด้วย id เดิม ภาพที่ถอดทันยังเก็บไว้", async () => {
  const { calls, ask } = fake(),
    lane = picLane("a", { height: 1, slots: 1, batch: 2, keep: 9 }, ask);
  lane.open("หนัง");
  lane.want(needs(1, 2));
  lane.want(needs(8, 9));
  expect(calls[1]!.id).toBe(calls[0]!.id);
  calls[0]!.answer(["pic-1", null]);
  await settle();
  expect(lane.at(1)).toBe("pic-1");
  // เฟรม 2 โดนแทนที่ ไม่ใช่หาไม่ได้ ขอใหม่ได้
  calls[1]!.answer();
  await settle();
  lane.want(needs(2));
  expect(calls[2]!.times).toEqual([2]);
});

it("แบบรอให้จบ ลากต่อเนื่องแล้วขอเฉพาะเฟรมล่าสุดหลังคำขอเก่าตอบ", async () => {
  const { calls, ask } = fake(),
    lane = picLane("a", { height: 1, slots: 1, batch: 1, keep: 9, patient: true }, ask);
  lane.open("หนัง");
  for (const f of [1, 2, 3, 4]) lane.want(needs(f));
  expect(calls).toHaveLength(1);
  calls[0]!.answer();
  await settle();
  expect(calls[1]!.times).toEqual([4]);
});

it("เฟรมที่หาภาพไม่ได้ไม่ขอวน เปิดเรื่องเดิมอีกครั้งจึงลองใหม่", async () => {
  const { calls, ask } = fake(),
    lane = picLane("a", { height: 1, slots: 1, batch: 1, keep: 9 }, ask);
  lane.open("หนัง");
  lane.want(needs(7));
  calls[0]!.answer([null]);
  await settle();
  lane.want(needs(7));
  expect(calls).toHaveLength(1);
  lane.open("หนัง");
  lane.want(needs(7));
  expect(calls).toHaveLength(2);
});

it("เปลี่ยนเรื่องระหว่างรอ ภาพของเรื่องเก่าไม่ปน", async () => {
  const { calls, ask } = fake(),
    lane = picLane("a", { height: 1, slots: 1, batch: 1, keep: 9 }, ask);
  lane.open("เรื่องหนึ่ง");
  lane.want(needs(3));
  lane.open("เรื่องสอง");
  calls[0]!.answer();
  await settle();
  expect(lane.at(3)).toBeNull();
});

it("ภาพใกล้สุดใช้แทนระหว่างรอ และลืมภาพเก่าสุดเมื่อเกินที่จำได้", async () => {
  const { calls, ask } = fake(),
    lane = picLane("a", { height: 1, slots: 1, batch: 4, keep: 3 }, ask);
  lane.open("หนัง");
  lane.want(needs(10, 40, 20, 30));
  calls[0]!.answer();
  await settle();
  expect(lane.at(10)).toBeNull();
  expect(lane.near(12, 9)).toBe("pic-20");
  expect(lane.near(36, 9)).toBe("pic-40");
  expect(lane.near(12, 3)).toBeNull();
});

it("บอกว่าได้แล้วกี่ภาพ ภาพที่หาไม่ได้ไม่ค้างว่ายังรอ", async () => {
  const { calls, ask } = fake(),
    lane = picLane("a", { height: 1, slots: 1, batch: 2, keep: 9 }, ask);
  let told = 0;
  lane.subscribe(() => told++);
  lane.open("หนัง");
  expect(lane.progress()).toBe("");
  told = 0;
  lane.want(needs(1, 2, 3));
  expect([lane.progress(), lane.waits(1), told]).toEqual(["0/3", true, 1]);
  calls[0]!.answer(["pic-1", null]);
  await settle();
  expect([lane.progress(), lane.waits(1), lane.waits(2), lane.waits(3)]).toEqual(["2/3", false, false, true]);
  calls[1]!.answer();
  await settle();
  expect(lane.progress()).toBe("");
});

it("งานด่วนมา คิวหยุดขอและเลิกคำขอที่ค้าง งานด่วนจบแล้วขอต่อจากที่เหลือ", async () => {
  const { calls, ask } = fake(),
    lane = picLane("r", { height: 1, slots: 1, batch: 2, keep: 9 }, ask);
  lane.open("หนัง");
  lane.want(needs(1, 2, 3));
  const [one, two] = [restPics(), restPics()];
  expect(calls[1]).toMatchObject({ times: [], id: calls[0]!.id });
  calls[0]!.answer(["pic-1", null]);
  await settle();
  expect([lane.at(1), calls.length]).toEqual(["pic-1", 2]);
  one();
  one();
  expect(calls, "ยังมีอีกงานอยู่").toHaveLength(2);
  two();
  expect(calls[2]!.times).toEqual([2, 3]);
});
