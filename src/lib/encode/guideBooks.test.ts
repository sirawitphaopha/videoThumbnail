/* เล่มอื่นของคู่มือ encode (แผน encode ชั้น 3.1) */
import { expect, it } from "vitest";
import { TIP_FILES } from "../tips";
import { ENCODE_PRESETS, gpuParams } from "./data";
import { ENCODE_DEVICES } from "./fields";
import type { GuideBook } from "./guide";
import { BASICS, FILTERS, codecText, deviceBook, isBlank, presetBook, toolBook, type TipItem } from "./guideBooks";

const itemsOf = (b: GuideBook) => b.parts.flatMap((p) => p.items);

it("กล่อง ⓘ ของหน้า encode ทุกกล่องอยู่ในคู่มือที่เดียว", () => {
  const have = [...itemsOf(BASICS), ...itemsOf(FILTERS)].map((i) => (i as TipItem).tip);
  expect([...have].sort()).toEqual(
    Object.keys(TIP_FILES.encode!)
      .filter((id) => !isBlank(id))
      .sort(),
  );
  expect(new Set(have).size).toBe(have.length);
});

it("ข้อความในคู่มือไม่มีป้ายตัวแปรค้าง ไม่มีหัวข้อว่าง ไม่มีบทว่าง", () => {
  const books = [BASICS, FILTERS, presetBook(ENCODE_PRESETS), deviceBook(ENCODE_DEVICES)];
  for (const b of books) {
    expect(
      b.parts.filter((p) => !p.items.length).map((p) => p.title),
      b.id,
    ).toEqual([]);
    for (const i of itemsOf(b)) {
      expect(i.k && (i.w || i.facts?.length), `${b.id} ${i.k}`).toBeTruthy();
      expect(JSON.stringify(i), `${b.id} ${i.k}`).not.toMatch(/\{[A-Za-z_]\w*\}|undefined|null/);
    }
  }
});

it("ค่าของโปรแกรมการ์ดจอขึ้นครบ บอกยี่ห้อเฉพาะตัวที่ไม่มีครบสามยี่ห้อ", async () => {
  const data = await gpuParams(),
    items = toolBook(data).parts.flatMap((p) => p.items);
  expect(items.flatMap((i) => i.k.split(" ")).sort()).toEqual(data.items.map((x) => x.name).sort());
  expect(items.length).toBeLessThan(data.items.length);
  for (const x of data.items) {
    const only = items.find((i) => i.k.split(" ").includes(x.name))!.facts!.some((f) => f[0] === "ใช้กับ");
    expect(only, x.name).toBe(x.tools.length < 3);
  }
});

it("ชุดกับเครื่องเล่นขึ้นครบทุกตัว", () => {
  expect(itemsOf(presetBook(ENCODE_PRESETS)).length).toBe(ENCODE_PRESETS.length);
  expect(itemsOf(deviceBook(ENCODE_DEVICES)).map((i) => i.k)).toEqual(
    expect.arrayContaining(ENCODE_DEVICES.map((d) => d.name)),
  );
});

it("ช่องที่ผู้ผลิตไม่ได้บอกไม่เดาเลขให้", () => {
  const c = { profile: "High", level: "5.2", levelIn: { mkv: "4.2" }, bits: 8, maxW: null, maxH: null, maxFps: null };
  expect(codecText({ ...c, maxKbps: null, hdr: [] })).toBe("High ระดับ 5.2 ในไฟล์ MKV ได้แค่ 4.2 แบบ 8 บิต ไม่รับ HDR");
  expect(codecText({ ...c, levelIn: undefined, level: null, maxKbps: 40_000, hdr: ["hdr10", "dv"] })).toBe(
    "High แบบ 8 บิต บิตเรตสูงสุด 40,000 kbps รับ HDR10 Dolby Vision",
  );
  expect(codecText({ ...c, maxKbps: null, hdr: null })).toMatch(/HDR ผู้ผลิตไม่ได้บอก$/);
});
