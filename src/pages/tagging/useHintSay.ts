/* สั่ง AI แล้วไม่สำเร็จ บอกเหตุผลบนจอทุกครั้ง (BUGS ข้อ 1231) */
import { listen } from "@tauri-apps/api/event";
import { useCallback, useEffect } from "react";
import { useToast } from "../../components/Toasts";
import { inApp } from "../../lib/api";

/** โหลดโมเดลอยู่เบื้องหลังแล้วล้ม บอกแม้ปิดแผงไปแล้ว */
export function useHintFails() {
  const toast = useToast();
  useEffect(() => {
    if (!inApp) return;
    const off = listen<string>("film-hint-failed", (e) =>
      toast({ kind: "bad", title: "โหลดโมเดลของ AI ไม่สำเร็จ", detail: e.payload, key: "tag-ai" }),
    );
    return () => {
      void off.then((f) => f());
    };
  }, [toast]);
}

export function useHintSay() {
  const toast = useToast();
  return useCallback(
    async (job: Promise<unknown>, bad: string) => {
      try {
        await job;
        return true;
      } catch (e) {
        toast({ kind: "bad", title: bad, detail: String(e), key: "tag-ai" });
        return false;
      }
    },
    [toast],
  );
}
