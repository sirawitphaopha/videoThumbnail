/* เฟรมแรกของช่วง ขึ้นให้เห็นระหว่างรอภาพเคลื่อนไหว (BUGS ข้อ 1356) · ถอดภาพเดียวเร็วกว่าทำไฟล์หลายเท่า
   เลือกช่วงเสร็จแล้วเตรียมไว้ก่อน กดปุ่มจึงเห็นภาพทันที · ภาพจำไว้ในเครื่อง ขอซ้ำไม่ถอดใหม่ */
import { useEffect, useState } from "react";
import { sceneApi, thumbUrl } from "../../../lib/api";
import { whenHandsOff } from "../../../lib/handsOff";

/** สูงเท่านี้เสมอ เตรียมไว้กับตอนเปิดจึงเป็นไฟล์เดียวกัน */
const HIGH = 360;
const ask = async (path: string, from: number, id: string) => (await sceneApi.strip(path, [from], HIGH, id))[0] ?? null;

/** from null คือยังไม่ได้เลือกช่วง */
export function useStillReady(path: string, from: number | null) {
  useEffect(
    () =>
      from === null ? undefined : whenHandsOff(200, () => void ask(path, from, "anim-still-ready").catch(() => {})),
    [path, from],
  );
}

/** ถามครั้งเดียวต่อหนึ่งหน้าต่าง ช่วงตอนเปิด */
export function useAnimStill(path: string, from: number, id: string) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    ask(path, from, id)
      .then((file) => {
        if (live && file) setUrl(thumbUrl(file));
      })
      // ไม่ได้ภาพก็ยังเห็นกรอบรอ
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [path, from, id]);
  return url;
}
