/* ค่าที่ขึ้นกับตัวเข้ารหัสที่เลือก และตัวตั้งต้นของชุด (แผน encode ชั้น 3.2) */
import { afterEach, describe, expect, it } from "vitest";
import type { EncodeItem, EncoderExe, ExeItem, ExeState, MyPreset, VideoSpec } from "../api";
import type { AdvField, AdvRow } from "./advFields";
import { ENCODE_PRESETS } from "./data";
import { setExeDefaults, withExe } from "./exeDefault";
import { exeRows, sentVideo, withoutHeld } from "./exeFields";
import { allPresets, followExe, fromPreset, looseExe, originOf, wholeQueue, withSpec } from "./presets";
import { sameSpec } from "./same";

const item = (
  id: string,
  more: Partial<EncoderExe> = {},
  state: ExeState = id ? "ready" : "bundled",
  why = "",
): ExeItem => ({
  exe: {
    id,
    codec: "x265",
    path: `D:\\${id}\\x265.exe`,
    name: id || "ffmpeg",
    version: "1",
    mod: false,
    adds: [],
    bytes: 1,
    modified: 1,
    tried: "1",
    ...more,
  },
  state,
  why,
});
const BUNDLED = item(""),
  PLAIN = item("plain"),
  MOD = item("mod", { mod: true, adds: ["aq-bias-strength", "auto-aq"], switches: ["auto-aq"] });

const field = (name: string, more: Partial<AdvField> = {}): AdvField => ({
  name,
  tab: "main",
  group: "คุณภาพ",
  kind: "number",
  def: "0",
  use: "yes",
  what: "",
  tip: "",
  range: "",
  ...more,
});
const ROWS: AdvRow[] = [
  { field: field("bframes"), depth: 0 },
  {
    field: field("qpfile", { kind: "file", use: "no", why: "ใช้ -force_key_frames แทนได้", later: "encoder" }),
    depth: 0,
  },
  { field: field("stats", { use: "program", why: "โปรแกรมตั้งให้เอง" }), depth: 0 },
];
const at = (rows: AdvRow[], name: string) => rows.find((r) => r.field.name === name)?.field;
const video = (params: Record<string, string>, exe = "") => ({ encoder: "x265", exe, params }) as unknown as VideoSpec;

describe("แถวของค่าตามตัวที่เลือก", () => {
  it("ไม่เคยเพิ่ม แถวเดิมทุกแถว มีแค่ปุ่มพาไปเพิ่มในแถวที่รอตัวต้นฉบับ", () => {
    const rows = exeRows(ROWS, [BUNDLED], "", []);
    expect(rows).toHaveLength(ROWS.length);
    expect(rows[0]).toBe(ROWS[0]);
    expect(rows[2]).toBe(ROWS[2]);
    expect(at(rows, "qpfile")).toMatchObject({ use: "no", why: "ใช้ -force_key_frames แทนได้", swap: { id: "" } });
  });

  it("ชนิดที่เพิ่มตัวอื่นไม่ได้ กับตอนยังไม่รู้รายชื่อ ได้แถวชุดเดิม", () => {
    expect(exeRows(ROWS, [item("", {}, "bundled", "H.266 เพิ่มไม่ได้")], "", [])).toBe(ROWS);
    expect(exeRows(ROWS, [], "", [])).toBe(ROWS);
  });

  it("ตัวที่แก้เพิ่มใช้ได้ทั้งค่าที่รอตัวต้นฉบับและค่าของตัวเอง", () => {
    const rows = exeRows(ROWS, [BUNDLED, PLAIN, MOD], "mod", []);
    expect(at(rows, "qpfile")).toMatchObject({ use: "yes" });
    expect(at(rows, "qpfile")?.swap).toBeUndefined();
    expect(at(rows, "aq-bias-strength")).toMatchObject({ use: "yes", kind: "text", added: true });
    expect(at(rows, "auto-aq")?.kind).toBe("switch");
  });

  it("ค่าที่ตัวที่เลือกไม่มียังเห็น บอกเหตุผล และชี้ตัวที่ใช้ได้", () => {
    const rows = exeRows(ROWS, [BUNDLED, PLAIN, MOD], "plain", []);
    expect(at(rows, "qpfile")?.use).toBe("yes");
    expect(at(rows, "aq-bias-strength")).toMatchObject({ use: "no", why: "plain ไม่มีค่านี้", swap: { id: "mod" } });
  });

  it("ค่าที่ตัวที่แนบมีแต่ตัวต้นฉบับไม่มี จางและพากลับตัวที่แนบ ไม่ส่งไปกับงาน", () => {
    const short: ExeItem = { ...PLAIN, lacks: ["bframes"] },
      rows = exeRows(ROWS, [BUNDLED, short], "plain", ["bframes"]);
    expect(at(rows, "bframes")).toMatchObject({ use: "no", why: "plain ไม่มีค่านี้", swap: { id: "", title: "ffmpeg 1" } });
    expect(sentVideo(video({ bframes: "8" }, "plain"), rows).params).toEqual({});
    expect(at(exeRows(ROWS, [BUNDLED, short], "", []), "bframes")?.use).toBe("yes");
  });

  it("ไม่ชี้ไปตัวที่ไฟล์หายหรือเปลี่ยนไปแล้ว", () => {
    const gone = item("mod", MOD.exe, "gone", "หาไฟล์ไม่เจอ");
    expect(at(exeRows(ROWS, [BUNDLED, gone], "", []), "aq-bias-strength")?.swap?.id).toBe("");
    expect(at(exeRows(ROWS, [BUNDLED, gone, PLAIN], "", []), "qpfile")?.swap?.id).toBe("plain");
  });

  it("ใช้ได้หลายตัว ชี้ไปตัวตั้งต้นก่อน", () => {
    setExeDefaults({ x265: "mod" });
    expect(at(exeRows(ROWS, [BUNDLED, PLAIN, MOD], "", []), "qpfile")?.swap?.id).toBe("mod");
  });

  it("ตัวที่เลือกไว้ถูกเอาออกจากรายชื่อ ค่าของมันยังเห็นและบอกว่าทำไมใช้ไม่ได้", () => {
    const rows = exeRows(ROWS, [BUNDLED], "old", ["bframes", "aq-bias-strength"]);
    expect(at(rows, "aq-bias-strength")).toMatchObject({ use: "no", why: "ตัวที่เลือกไว้ไม่อยู่ในรายชื่อแล้ว" });
    expect(rows).toHaveLength(ROWS.length + 1);
  });
});

describe("ค่าที่ส่งจริง", () => {
  const set = { bframes: "8", qpfile: "D:\\qp.txt", "aq-bias-strength": "0.8" },
    all = [BUNDLED, PLAIN, MOD];

  it("ตัดเฉพาะค่าที่ตัวที่เลือกไม่มี ของเดิมไม่ถูกแก้", () => {
    const v = video(set);
    expect(sentVideo(v, exeRows(ROWS, all, "", [])).params).toEqual({ bframes: "8" });
    expect(sentVideo(v, exeRows(ROWS, all, "plain", [])).params).toEqual({ bframes: "8", qpfile: "D:\\qp.txt" });
    expect(v.params).toEqual(set);
  });

  it("ไม่มีอะไรต้องตัดได้ชิ้นเดิม", () => {
    const v = video(set);
    expect(sentVideo(v, exeRows(ROWS, all, "mod", []))).toBe(v);
    const typed = {};
    expect(withoutHeld(typed, exeRows(ROWS, all, "", []))).toBe(typed);
  });
});

describe("ตัวเข้ารหัสตั้งต้น", () => {
  const HQ = "matroska-h265-hq",
    ours = () => allPresets([]).find((p) => p.id === HQ)!,
    raw = ENCODE_PRESETS.find((p) => p.id === HQ)!;

  it("ชุดของโปรแกรมได้ตัวตั้งต้น และไม่นับว่าแก้ชุด", () => {
    setExeDefaults({ x265: "mod" });
    expect(ours().spec.video.exe).toBe("mod");
    const same = withSpec(fromPreset(ours()), structuredClone(ours().spec), []);
    expect(same.preset).toBe(HQ);
  });

  it("เลือกตัวอื่นเองนับว่าแก้ชุด และหาชุดเดิมเจอ", () => {
    setExeDefaults({ x265: "mod" });
    const { spec } = ours(),
      edited = withSpec(fromPreset(ours()), { ...spec, video: { ...spec.video, exe: "" } }, []);
    expect(edited.preset).toBe("");
    expect(originOf(edited, [])?.id).toBe(HQ);
  });

  it("ชุดของฉันใช้ตัวที่บันทึกไว้ ไม่ตามค่าตั้งต้น", () => {
    setExeDefaults({ x265: "mod" });
    const mine: MyPreset = { id: "m", name: "ของฉัน", spec: { ...raw.spec, video: { ...raw.spec.video, exe: "" } } };
    expect(allPresets([mine])[0]!.spec.video.exe).toBe("");
    expect(followExe({ spec: mine.spec, preset: "m", presetName: "ของฉัน" }).spec.video.exe).toBe("");
  });

  it("ชุดที่เลือกไว้ก่อนเปลี่ยนค่าตั้งต้น ไฟล์ใหม่ตาม เรื่องที่อยู่ในคิวไม่ตาม", () => {
    // คิวมาจาก Rust ซึ่งเติมช่องนี้ให้ครบเสมอ
    const before = fromPreset(ours()),
      spec = { ...raw.spec, video: { ...raw.spec.video, exe: "" } },
      queued = { id: "1", preset: HQ, presetName: raw.name, job: { spec } } as EncodeItem;
    setExeDefaults({ x265: "mod" });
    const now = followExe(before);
    expect(now.spec.video.exe).toBe("mod");
    expect(wholeQueue([queued], now).chosen.spec.video.exe).toBe("");
  });

  it("ไม่ได้ตั้งตัวไหนเป็นค่าตั้งต้น งานที่ส่งเหมือนก่อนมีเรื่องนี้ทุกช่อง", () => {
    expect(withExe(raw.spec)).toBe(raw.spec);
    expect("exe" in ours().spec.video).toBe(false);
  });

  it("เลือกชุดของโปรแกรมแล้วเปลี่ยนค่าตั้งต้น ที่จดไว้ตาม", () => {
    setExeDefaults({ x265: "mod" });
    const kept = looseExe(fromPreset(ours()));
    expect("exe" in kept.spec.video).toBe(false);
    setExeDefaults({ x265: "plain" });
    expect(withExe(kept.spec).video.exe).toBe("plain");
  });

  it("ค่าที่เอามาจากไฟล์ที่แปลงแล้ว ใช้ตัวเดียวกับไฟล์นั้น แม้ชุดชื่อเดียวกันและค่าตั้งต้นเป็นตัวอื่น", () => {
    const made = { spec: { ...raw.spec, video: { ...raw.spec.video, exe: "mod" } }, preset: HQ, presetName: raw.name };
    expect(looseExe(made)).toBe(made);
    setExeDefaults({ x265: "plain" });
    expect(withExe(made.spec).video.exe).toBe("mod");
  });

  it("ไม่มีช่องกับว่างแปลว่าตัวที่แนบเหมือนกัน", () => {
    expect(sameSpec(raw.spec, { ...raw.spec, video: { ...raw.spec.video, exe: "" } })).toBe(true);
    expect(sameSpec(raw.spec, { ...raw.spec, video: { ...raw.spec.video, exe: "mod" } })).toBe(false);
  });
});

afterEach(() => setExeDefaults(undefined));
