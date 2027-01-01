// แยกเรื่องที่ควรให้คนใช้ดูชื่อไฟล์ (BUGS ข้อ 1398 1398.1) ข้อความผิดพลาดยกจากที่โปรแกรมตอบจริง 29 ธ.ค. 2569
import { describe, expect, it } from "vitest";
import type { JavMeta } from "../../lib/api";
import { codeChanged } from "./JavBatchCells";
import { missKind, notFound } from "./javMiss";
import type { Row } from "./useJavBatch";

const GONE =
  "ดึงข้อมูล HUNX-976 ไม่สำเร็จ (FANZA: FANZA ไม่มีเรื่องนี้ในร้านดิจิทัล ลองรหัส hunx00976 · JavLibrary: curl: (22) The requested URL returned error: 403 (พักแล้วลองซ้ำหนึ่งรอบ)) · ใช้เวลา FANZA 2.9 วินาที";
const SHUT =
  "ดึงข้อมูล ABP-440 ไม่สำเร็จ (MGStage: MGStage บล็อก IP นอกญี่ปุ่น (ตั้ง Proxy ญี่ปุ่นในตั้งค่าได้)) · ใช้เวลา MGStage 0.4 วินาที";
const row = (p: Partial<Row>) => ({ code: "HUNX-976", confidence: "exact", meta: null, err: "", ...p }) as Row;
const meta = { code: "HUNX-976" } as JavMeta;

describe("notFound", () => {
  it("นับเว็บที่ไม่มีเรื่องแยกจากเว็บที่เปิดไม่ได้", () => {
    expect(notFound(GONE)).toEqual({ absent: 1, unknown: 1 });
  });
  it("ทุกเว็บเปิดไม่ได้ ไม่โทษชื่อไฟล์", () => {
    expect(notFound(SHUT)).toBeNull();
    // เว็บที่กันเครื่องเราตอบว่าไม่พบหน้าได้ ไม่ใช่ไม่มีเรื่อง
    expect(notFound("ดึงข้อมูล HUNX-976 ไม่สำเร็จ (JavBus: ไม่พบหน้าเรื่อง เว็บพาไปด่านยืนยันตัวตน)")).toBeNull();
    expect(notFound("ปิดการออกเน็ตอยู่")).toBeNull();
    expect(notFound("")).toBeNull();
  });
});

describe("missKind", () => {
  it("สามแบบที่ต้องบอก", () => {
    expect(missKind(row({ code: " ", confidence: "none" }))).toBe("unread");
    expect(missKind(row({ confidence: "guess" }))).toBe("guess");
    expect(missKind(row({ confidence: "guess", meta }))).toBe("guess");
    expect(missKind(row({ err: GONE }))).toBe("notfound");
  });
  it("รหัสแน่ใจ กรอกเอง หรือเว็บเปิดไม่ได้ ไม่เตือน", () => {
    expect(missKind(row({}))).toBeNull();
    expect(missKind(row({ confidence: "none" }))).toBeNull();
    expect(missKind(row({ err: SHUT }))).toBeNull();
    expect(missKind(row({ code: "", meta }))).toBeNull();
  });
});

describe("พิมพ์รหัสเอง", () => {
  it("เลิกนับว่าเดา และผลหาไม่เจอของรหัสเดิมหาย", () => {
    expect(missKind(codeChanged(row({ confidence: "guess" }), "HUNT-976"))).toBeNull();
    expect(missKind(codeChanged(row({ err: GONE }), "HUNT-976"))).toBeNull();
  });
});
