/* รหัสที่แกะจากชื่อไฟล์ ของเรื่องในคลังหนังผู้ใหญ่ที่ยังไม่มีข้อมูล (BUGS ข้อ 583.6)
   เดิมการ์ดบนชั้นของเรื่องที่ยังไม่ดึงข้อมูลขึ้นชื่อไฟล์ดิบยาว (FC2PPV 4820182 A Swollen, …) ตอนนี้ขึ้นรหัสที่แกะได้แบบหน้าต่างดึงข้อมูล
   แกะครั้งเดียวต่อชื่อไฟล์ จำผลไว้ทั้งรอบที่เปิดโปรแกรม ไม่ยิงคำสั่งซ้ำตอนเลื่อนชั้น */
import { useEffect, useState } from "react";
import { javApi } from "./api";
import { useOnChange } from "./useOnChange";

const cache = new Map<string, string>();
const waiting = new Map<string, Promise<string>>();

function guess(file: string): Promise<string> {
  const hit = cache.get(file);
  if (hit !== undefined) return Promise.resolve(hit);
  let p = waiting.get(file);
  if (!p) {
    p = javApi
      .parseCode(file)
      .then((r) => (r.confidence === "none" ? "" : r.code))
      .catch(() => "")
      .then((c) => {
        cache.set(file, c);
        waiting.delete(file);
        return c;
      });
    waiting.set(file, p);
  }
  return p;
}

/** ชื่อไฟล์พร้อมนามสกุล ส่ง null เมื่อไม่ต้องแกะ (มีข้อมูลแล้วหรือไม่ใช่คลังหนังผู้ใหญ่) · คืนรหัสหรือข้อความว่างถ้าแกะไม่ได้ */
export function useGuessedCode(file: string | null): string {
  const [code, setCode] = useState(() => (file ? (cache.get(file) ?? "") : ""));
  useOnChange([!file], () => {
    if (!file) setCode("");
  });
  useEffect(() => {
    if (!file) return;
    let live = true;
    void guess(file).then((c) => {
      if (live) setCode(c);
    });
    return () => {
      live = false;
    };
  }, [file]);
  return code;
}
