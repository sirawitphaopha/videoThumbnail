/* ตัวเดินดึงประวัติทีละคนของหน้าต่างดึงหลายคน กดหยุดได้ ติดด่านหยุดทั้งชุด ครบแล้วปิดหน้าต่างเว็บเอง
   แยกจาก JavProfileBulk.tsx ตอนแบ่งไฟล์ (BUGS ข้อ 841) เนื้อโค้ดเดิม */
import { useEffect, useRef, useState } from "react";
import { emit, listen } from "@tauri-apps/api/event";
import { useSay } from "../../components/Say";
import { javApi } from "../../lib/api";
import { judgeName } from "../../lib/kana";
import { readProfile, sendScan } from "../../lib/profileFetch";
import { EV_BULK_SCAN, EV_BULK_SCAN_HELLO, type BulkScan } from "../../lib/profileReview";
import { EMPTY, SURE, canFetch, flip, type Row } from "./profileBulkRows";
import { aliasRomans } from "./profileFields";

export function useBulkRun(first: () => Row[]) {
  const { say, hush, said } = useSay();
  const [rows, setRows] = useState<Row[]>(first);
  const [running, setRunning] = useState(false);
  const stop = useRef(false);
  // สถานะสแกนล่าสุด ตอบแถบบนของหน้าต่างเว็บที่เพิ่งเปิด (BUGS ข้อ 584.201)
  const scanNow = useRef<BulkScan>(null);
  useEffect(() => {
    const un = listen(EV_BULK_SCAN_HELLO, () => {
      if (scanNow.current) void emit(EV_BULK_SCAN, scanNow.current).catch(() => {});
    });
    return () => {
      void un.then((f) => f());
    };
  }, []);
  const set = (i: number, r: Partial<Row>) => setRows((all) => all.map((x, j) => (j === i ? { ...x, ...r } : x)));

  // only = ดึงใหม่เฉพาะแถวนั้น ไม่สนสถานะกับช่องติ๊ก (BUGS ข้อ 584.204)
  // url = หน้าของคนที่ผู้ใช้เลือกเองตอนเจอหลายคน (BUGS ข้อ 911.1)
  const run = async (only?: number, url?: string) => {
    hush();
    stop.current = false;
    setRunning(true);
    let blocked = false;
    // แถบสแกนในหน้าต่างเว็บ ลำดับนับเฉพาะคนที่ติ๊กดึง (BUGS ข้อ 584.201)
    const take = (x: Row, j: number) => (only != null ? j === only : canFetch(x) && x.go);
    const queue = rows.filter(take).map((x) => x.name);
    const scan = (s: BulkScan) => {
      scanNow.current = s;
      sendScan(s);
    };
    for (let i = 0; i < rows.length; i++) {
      if (stop.current) break;
      const r = rows[i];
      if (!r) continue;
      // เลือกรายคนได้ คนที่เอาติ๊กออกข้าม (BUGS ข้อ 584.194 พี่กัน "ขอเลือกรายคนได้")
      if (!take(r, i)) continue;
      const keep = url ? { cands: r.cands, chosen: url } : {};
      set(i, { ...EMPTY, ...keep, state: "run" });
      const at = { i: queue.indexOf(r.name) + 1, n: queue.length };
      try {
        // ขั้นตอนดึงตัวกลาง ใช้ร่วมกับปุ่มดึงของคนเดียว (src/lib/profileFetch.ts BUGS ข้อ 584.210)
        const s = await readProfile(r.want, r.name, at, scan, url, r.old);
        if (s.kind === "profile" && s.profile) {
          const v = judgeName(r.name, s.profile.kana, s.profile.roman, aliasRomans(s.profile)).verdict;
          // ลำดับสลับ บันทึกแล้วเรียงนามสกุลก่อน ใช้ชื่อโรมันของเว็บ ไม่มีก็กลับลำดับชื่อเดิม (ข้อ 584.189)
          set(i, {
            state: "ok",
            profile: s.profile,
            verdict: v,
            // เลือกคนเองแล้ว ถือว่าแน่ใจ ติ๊กบันทึกให้
            pick: !!url || SURE.includes(v),
            order: v === "swapped" ? s.profile.roman.trim() || flip(r.name) : undefined,
          });
        } else if (s.kind === "many") set(i, { state: "many", cands: s.candidates });
        else set(i, { state: "none" });
      } catch (e) {
        set(i, { state: "err", msg: String(e) });
        // ติดด่าน หยุดทั้งชุด ผ่านด่านแล้วกดเริ่มต่อ คนที่ทำไปแล้วไม่ทำซ้ำ
        if (/Cloudflare|ไม่ใช่หน้า minnano/.test(String(e))) {
          say({ kind: "info", title: "ติดด่านของ minnano-av", detail: "ผ่านด่านในหน้าต่างเว็บก่อน แล้วกด ดึงต่อ" });
          blocked = true;
          break;
        }
      }
    }
    setRunning(false);
    scan(null);
    // ดึงครบทุกคนที่ติ๊กแล้วปิดหน้าต่างเว็บเอง · ติดด่านหรือกดหยุดไม่ปิด ต้องใช้หน้าต่างผ่านด่านหรือดูต่อ (BUGS ข้อ 584.195 พี่กัน "ถ้าดึงเสร็จ เราอยากให้ตัวเบราเซอร์มันปิดเองด้วย")
    if (!blocked && !stop.current) void javApi.webClose().catch(() => {});
  };

  /** หยุดหลังคนที่กำลังอ่านอยู่ */
  const halt = () => {
    stop.current = true;
  };

  return { rows, setRows, set, running, run, halt, say, said };
}
