/* ที่เก็บภาพของหน้าเทียบเฟรม คำตอบเก่ามาทีหลัง ถูกยกเลิก และขอไม่ได้ (แผน encode ชั้น 4.1) */
import { expect, it } from "vitest";
import { picStore, type Made } from "./pics";

const rest = () => new Promise((go) => setTimeout(go));
/** คำขอที่ปล่อยคำตอบเองได้ */
function slow(url: string) {
  let done!: (m: Made<string>) => void, fail!: (e: unknown) => void;
  const made = new Promise<Made<string>>((ok, no) => {
    done = ok;
    fail = no;
  });
  return { make: () => made, done: () => done({ url, got: url }), fail };
}
const store = () => picStore<string>(async () => {});

it("คำตอบเก่ามาทีหลัง เก็บใต้เฟรมของมัน ไม่ทับเฟรมใหม่", async () => {
  const s = store(),
    [old, now] = [slow("old"), slow("new")];
  s.want([{ key: "a", make: old.make }]);
  s.want([{ key: "b", make: now.make }]);
  now.done();
  await rest();
  old.done();
  await rest();
  expect([s.at("a"), s.at("b")]).toEqual([
    { state: "ready", url: "old", got: "old" },
    { state: "ready", url: "new", got: "new" },
  ]);
});
it("ถูกยกเลิกแต่จอยังต้องการ ขอใหม่ให้เอง ไม่ขึ้นว่าผิดพลาด", async () => {
  const s = store();
  let asked = 0;
  const make = async () => {
    if (!asked++) throw { kind: "cancelled", title: "หยุดแล้ว", detail: [] };
    return { url: "x", got: "x" };
  };
  s.want([{ key: "a", make }]);
  await rest();
  expect([asked, s.at("a")?.state]).toEqual([2, "ready"]);
});
it("ถูกยกเลิกและไม่มีใครดูแล้ว ลืมไป กลับมาดูขอใหม่ได้", async () => {
  const s = store(),
    first = slow("a");
  s.want([{ key: "a", make: first.make }]);
  s.want([]);
  first.fail({ kind: "cancelled" });
  await rest();
  expect(s.at("a")).toBeNull();
});
it("ขอไม่ได้ บอกเหตุผล ไม่วนขอเอง จนกว่าจะกดลองใหม่", async () => {
  const s = store();
  let asked = 0;
  const need = [
    {
      key: "a",
      make: async () => {
        asked++;
        throw "หาไฟล์ไม่เจอ";
      },
    },
  ];
  s.want(need);
  await rest();
  s.want(need);
  await rest();
  expect([asked, s.at("a")]).toEqual([1, { state: "bad", why: "หาไฟล์ไม่เจอ" }]);
  s.forget("a");
  s.want(need);
  await rest();
  expect(asked).toBe(2);
});
it("ภาพยังถอดไม่เสร็จไม่นับว่าพร้อม", async () => {
  let open!: () => void;
  const gate = new Promise<void>((ok) => (open = ok)),
    s = picStore<string>(() => gate);
  s.want([{ key: "a", make: async () => ({ url: "a", got: "a" }) }]);
  await rest();
  expect(s.at("a")?.state).toBe("wait");
  open();
  await rest();
  expect(s.at("a")?.state).toBe("ready");
});
it("เก็บไม่เกินเพดาน ภาพที่อยู่บนจอไม่ถูกลืม", async () => {
  const s = store(),
    need = (key: string) => ({ key, make: async () => ({ url: key, got: key }) });
  s.want([need("keep")]);
  await rest();
  for (let i = 0; i < 200; i++) {
    s.want([need("keep"), need(`n${i}`)]);
    await rest();
  }
  expect([s.at("keep")?.state, s.at("n0"), s.at("n199")?.state]).toEqual(["ready", null, "ready"]);
});
