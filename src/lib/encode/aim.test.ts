/* ตั้งคะแนนให้หา crf ความหมายของเลข ค่าที่ลงงาน และสภาพของกล่องผล (แผน encode ชั้น 4.3) */
import { describe, expect, test } from "vitest";
import type { EncodeCodec, EncodeEdit, EncodeItem, EncodeRate } from "../api";
import type { CrfFound } from "../api/aim";
import { BINDS, idleBind, resetBind } from "./advBinds";
import { aimView, aimWord, firstAim, holdCrf, noCrfWhy, offText, withRate, type AimRun } from "./aim";
import { ENCODE_PRESETS } from "./data";
import { withEdits } from "./overlay";
import { fromPreset, withSpec } from "./presets";

const PRESET = ENCODE_PRESETS.find((p) => p.id === "matroska-h265-hq")!,
  { video } = PRESET.spec,
  x265 = { label: "x265", rates: ["crf", "bitrate", "lossless"], caps: ["crf", "bitrate"] } as unknown as EncodeCodec,
  prores = { label: "ProRes", rates: ["fixed"], caps: [] } as unknown as EncodeCodec;

test("ความหมายเปลี่ยนตรงเส้นแบ่งของแต่ละแบบวัด ต่ำกว่าเกณฑ์สุดท้ายก็ยังบอก", () => {
  const words = (kind: "ssimulacra2" | "vmaf", values: number[]) => values.map((value) => aimWord({ kind, value }));
  expect(words("ssimulacra2", [90, 89.5, 85, 84.5, 70, 69.5])).toEqual([
    "ตาแทบแยกไม่ออก",
    "ดีมาก",
    "ดีมาก",
    "ดี",
    "ดี",
    "เห็นความต่าง",
  ]);
  expect(words("vmaf", [95, 94.5, 90, 89.5, 80, 79.5])).toEqual([
    "ตาแทบแยกไม่ออก",
    "ดีมาก",
    "ดีมาก",
    "ดี",
    "ดี",
    "เห็นความต่าง",
  ]);
});

describe("ค่าที่ลงงาน", () => {
  const { rate } = video;
  test("เลือกตั้งคะแนนได้ 85 ค่าอื่นของการคุมคุณภาพเท่าเดิม", () => {
    expect(withRate(rate, { mode: "score" })).toEqual({
      ...rate,
      mode: "score",
      score: { kind: "ssimulacra2", value: 85 },
    });
  });
  test("กลับมาตั้ง crf แล้วไม่เหลือเลขคะแนน ค่าเท่าชุดเดิมจึงยังขึ้นชื่อชุด", () => {
    const back = withRate(withRate(rate, { mode: "score", score: firstAim("vmaf") }), { mode: "crf" });
    expect(back).toEqual(rate);
    expect("score" in back).toBe(false);
    const chosen = fromPreset({ ...PRESET, note: "" }),
      aimed = withSpec(chosen, { ...PRESET.spec, video: { ...video, rate: withRate(rate, { mode: "score" }) } }, []);
    expect(aimed.presetName).toMatch(/^แก้จาก /);
    expect(withSpec(aimed, { ...PRESET.spec, video: { ...video, rate: back } }, []).preset).toBe(PRESET.id);
  });
  test("หน้าตั้งค่าละเอียด ใส่ crf เองแล้วเลิกตั้งคะแนน คืนค่า crf แล้วยังตั้งคะแนนอยู่", () => {
    const aimed = { ...video, rate: withRate(rate, { mode: "score" }) },
      typed = BINDS["rate.crf"]!.set(aimed, "18").rate;
    expect([typed.mode, typed.crf, "score" in typed]).toEqual(["crf", 18, false]);
    expect(resetBind(aimed, video, "rate.crf").rate).toEqual(aimed.rate);
    expect(resetBind(aimed, video, "rate.mode").rate).toEqual(rate);
  });
  test("เพดานบิตเรตใช้กับตั้งคะแนนได้ถ้าใช้กับ crf ได้ ช่อง crf บอกว่าไม่ได้ใช้", () => {
    const aimed = { ...video, rate: withRate(rate, { mode: "score" }) };
    expect(idleBind("rate.maxKbps", aimed, x265)).toBeNull();
    expect(idleBind("rate.crf", aimed, x265)).toContain("ตั้งคะแนน");
  });
  test("ห้องลองค่าได้งานที่ตรึง crf ใช้ค่าที่หาได้ก่อนค่าเดิม งานที่ตั้ง crf อยู่แล้วได้ก้อนเดิม", () => {
    const plain = { src: "", outDir: "", name: "", spec: PRESET.spec, tracks: [], cut: null },
      aimed = { ...plain, spec: { ...PRESET.spec, video: { ...video, rate: withRate(rate, { mode: "score" }) } } };
    expect(holdCrf(plain, null)).toBe(plain);
    expect(holdCrf(aimed, null).spec.video.rate).toEqual(rate);
    expect(holdCrf(aimed, { crf: 17.2 } as CrfFound).spec.video.rate).toEqual({ ...rate, crf: 17.2 });
    expect(holdCrf(aimed, { crf: null } as CrfFound).spec.video.rate.crf).toBe(rate.crf);
  });
  test("ตัวที่ไม่มี crf บอกชื่อตัวเข้ารหัสในเหตุผล", () => {
    expect(noCrfWhy(x265)).toBeNull();
    expect(noCrfWhy(prores)).toContain("ProRes");
    expect(noCrfWhy(undefined)).toBeTruthy();
  });
});

describe("สภาพของกล่องผล", () => {
  const rate: EncodeRate = withRate(video.rate, { mode: "score" }),
    job = {
      src: "D:\\หนัง\\ก.mkv",
      outDir: "",
      name: "ก",
      spec: { ...PRESET.spec, video: { ...video, rate } },
      tracks: [],
      cut: null,
    };
  const found = { kind: "ssimulacra2", target: 85, crf: 19.6, got: 85.3, rounds: [] } as unknown as CrfFound,
    item = (more: Partial<EncodeItem> = {}) => ({ id: "a", state: "wait", job, found: null, ...more }) as EncodeItem,
    run = (more: Partial<AimRun> = {}): AimRun => ({
      job,
      state: "done",
      stopping: false,
      rounds: [],
      found: null,
      before: null,
      why: "",
      ...more,
    }),
    changed = {
      ...job,
      spec: {
        ...job.spec,
        video: { ...job.spec.video, rate: withRate(rate, { score: { kind: "ssimulacra2", value: 90 } }) },
      },
    },
    stateOf = (it: EncodeItem, r?: AimRun) => aimView(it, r).state;

  test("ยังไม่เคยหา กับผลที่มากับคิวตั้งแต่เปิดโปรแกรม", () => {
    expect(stateOf(item())).toBe("idle");
    expect(stateOf(item({ found }))).toBe("done");
    expect(stateOf(item({ found: { ...found, crf: null } }))).toBe("cannot");
  });
  test("แก้ค่าหลังหาแล้วเป็นผลเก่า เปลี่ยนแค่ชื่อไฟล์ใหม่ไม่เป็น", () => {
    expect(stateOf(item({ job: changed }), run({ found }))).toBe("old");
    expect(stateOf(item({ job: { ...job, name: "ข", outDir: "E:\\" } }), run({ found }))).toBe("done");
  });
  test("หยุดหรือล้มแล้วแก้ค่า ไม่มีผลเดิมให้เลิกใช้ กลับเป็นยังไม่ได้หา", () => {
    for (const state of ["stop", "fail"] as const) {
      expect(stateOf(item(), run({ state }))).toBe(state);
      expect(stateOf(item({ job: changed }), run({ state }))).toBe("idle");
    }
  });
  test("กดหาซ้ำแล้วเริ่มไม่ได้ ต้องบอกเหตุ ไม่ใช่ขึ้นผลเดิม · คิวหาใหม่ได้แล้วใช้ผลใหม่", () => {
    const failed = run({ state: "fail", before: found, why: "ที่ว่างไม่พอ" });
    expect(aimView(item({ found }), failed)).toEqual({ state: "fail", why: "ที่ว่างไม่พอ" });
    expect(stateOf(item({ found: { ...found, crf: 18 } }), failed)).toBe("done");
  });
  test("คิวกำลังหาให้เป็นขั้นแรก ไม่ใช่งานที่กดเอง · หาเสร็จแล้วกำลังแปลงขึ้นผล", () => {
    expect(aimView(item({ state: "work" }), undefined)).toMatchObject({ state: "work", mine: false });
    expect(aimView(item(), run({ state: "work", stopping: true }))).toMatchObject({ mine: true, stopping: true });
    expect(stateOf(item({ state: "work", found }))).toBe("done");
  });
  test("ค่าที่เพิ่งแก้บนจอ ผลเดิมหายทันที ไม่รอ Rust ล้างให้", () => {
    const edit: EncodeEdit = { ids: ["a"], spec: changed.spec },
      [next] = withEdits([item({ found })], [edit]);
    expect(next!.found).toBeNull();
  });
});

test("ขาดน้อยกว่าทศนิยมที่แสดงก็ยังบอกว่าขาด", () => {
  expect([offText(84.97, 85), offText(74.8, 85), offText(85, 85), offText(85.31, 85)]).toEqual([
    "ขาด 0.1",
    "ขาด 10.2",
    "พอดี",
    "เกิน 0.3",
  ]);
});
