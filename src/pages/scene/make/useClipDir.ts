/* คลิปฉากเดียวไปอยู่ที่ไหน กับเปิดโฟลเดอร์ของไฟล์ที่ได้ (BUGS ข้อ 1112) · ที่เดียวกับภาพเคลื่อนไหวตามค่าตั้ง */
import { useEffect, useState } from "react";
import { useToast } from "../../../components/Toasts";
import { api, grabApi } from "../../../lib/api";
import { useSettings } from "../../../lib/settings";

/** ถาม Rust ที่เดียวกับที่บันทึกจริง · ยังไม่รู้ได้ว่าง */
export function useClipDir(path: string): string {
  const { settings } = useSettings(),
    [dir, setDir] = useState(""),
    set = [settings?.anim?.dir, settings?.frameImg?.dirMode, settings?.frameImg?.dir].join("|");
  useEffect(() => {
    let live = true;
    grabApi.clipsDir(path).then(
      (d) => live && setDir(d ?? ""),
      () => {},
    );
    return () => {
      live = false;
    };
  }, [path, set]);
  return dir;
}

/** เปิดโฟลเดอร์แล้วเลือกไฟล์นี้ให้ */
export function useReveal() {
  const toast = useToast();
  return (file: string) => {
    // รุ่นทดสอบ ตัวตรวจตั้ง window.__openDry จดว่ากดแทนการเปิด Explorer ที่จะเด้งขึ้นจอ
    const w = window as unknown as { __openDry?: boolean; __openDryLog?: string[] };
    if (import.meta.env.DEV && w.__openDry) {
      (w.__openDryLog ??= []).push(file);
      return;
    }
    api.revealMovie(file).catch((e: unknown) => toast({ kind: "bad", title: "เปิดโฟลเดอร์ไม่ได้", detail: String(e) }));
  };
}
