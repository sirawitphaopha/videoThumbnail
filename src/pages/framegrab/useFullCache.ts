/* แคชภาพเต็มของภาพขยาย (BUGS ข้อ 170 ขั้น 5 · ROADMAP 28.21 28.21.1 28.21.2 28.22.4 28.24.5 28.27.6 28.27.7)
   เปิดเฟรม n โหลดภาพเต็ม PNG ±1 วินาทีรอบ n (หนัง 60 เฟรมเป็น ±60 เฟรม) ffmpeg ถอดรวดเดียวต่อก้อน ฝั่ง Rust เขียนลงโฟลเดอร์แคชของรอบ
   ยุบแล้วเปิดเฟรมเดิมหรือเฟรมในช่วงที่โหลดแล้ว ขึ้นทันที ไม่โหลดใหม่ · เดินทีละเฟรม ข้างหน้าเหลือไม่ถึงครึ่งวินาทีโหลดเพิ่มอีกครึ่งวินาที ลบที่หลุด ±1 วินาที
   ระหว่างรอ หน้าจอขยายภาพเล็กขึ้นก่อนพร้อมวงบอกเวลาที่เหลือ คิดจากระยะ keyframe ก่อนก้อนกับเวลาถอดต่อเฟรมที่วัดได้
   เปลี่ยนเรื่องหรือปิดหน้า ล้างแคชทั้งรอบ · ไปหน้าอื่นแล้วยังเก็บไว้ (ส่งเฟรมไปเป็นปกใช้ไฟล์ในแคช) · เปิดโปรแกรมใหม่กวาดทิ้งทั้งหมด (lib.rs) */
import { useEffect, useRef, useState } from "react";
import { grabApi, nextGrabJob, type VidTable } from "../../lib/api";
import { seekOf } from "../../lib/vidFrames";
import type { Framerate } from "../../lib/vidFrames";
import { countOf, etaMs, keepWindow, perSecond, planLoad } from "./grabCalc";

/** เวลาถอดต่อเฟรมที่วัดได้ล่าสุด เริ่มต้นเดาไว้ 30 ms */
let msPer = 30;

export function useFullCache(movie: string | null, table: VidTable | null, fr: Framerate | null, cur: number | null, active: boolean) {
  const [files, setFiles] = useState<Record<number, string>>({});
  const run = useRef(`r${Date.now().toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`);
  const loading = useRef(new Set<number>());
  /** ก้อนที่เฟรมกำลังโหลดอยู่ (เฟรมแรกของก้อนกับเวลาเริ่ม) ไว้คิดวงเวลาที่เหลือ */
  const segOf = useRef(new Map<number, { a: number; t0: number }>());
  const have = useRef<Record<number, string>>({});
  const live = useRef<{ job: number; a: number; b: number }[]>([]);
  /** ช่วงที่ต้องเก็บตอนนี้ ภาพที่ ffmpeg รายงานมาทีหลังแต่อยู่นอกช่วง ไม่รับ (ไฟล์อาจถูกลบไปแล้ว ผู้ช่วยตรวจทาน ข้อ 9) */
  const keepNow = useRef<{ a: number; b: number } | null>(null);
  /** เฟรมที่ถอดภาพเต็มไม่ได้กับเหตุผล (BUGS ข้อ 194.1) เดิมคำตอบผิดพลาดถูกทิ้ง เฟรมนั้นขึ้นวงหมุนค้างไม่จบ · ขอถอดเฟรมนั้นใหม่แล้วล้างออก */
  const failed = useRef<Record<number, string>>({});
  const [, setFailTick] = useState(0);
  const count = table?.times.length ?? 0;
  const w = fr ? perSecond(fr) : 24;

  // เปลี่ยนเรื่อง หรือออกจากหน้า ล้างแคชทั้งรอบ แล้วเริ่มรอบใหม่
  const reset = () => {
    for (const j of live.current) void grabApi.fullStop(j.job).catch(() => {});
    live.current = [];
    void grabApi.clean(run.current, null).catch(() => {});
    run.current = `r${Date.now().toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`;
    loading.current.clear(); segOf.current.clear(); have.current = {}; failed.current = {}; setFiles({});
  };
  useEffect(() => reset, [movie]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (cur == null || !movie || !table || !fr || !active) return;
    const keep = keepWindow(cur, w, count);
    keepNow.current = keep;
    // งานที่ทั้งก้อนหลุดช่วงที่ต้องเก็บ หยุดเลย ไม่ถอดซ้อนกัน
    for (const j of live.current.filter((x) => x.b < keep.a || x.a > keep.b)) {
      void grabApi.fullStop(j.job).catch(() => {});
      for (let n = j.a; n <= j.b; n++) { loading.current.delete(n); segOf.current.delete(n); }
    }
    live.current = live.current.filter((x) => !(x.b < keep.a || x.a > keep.b));
    const known = new Set<number>([...Object.keys(have.current).map(Number), ...loading.current]);
    const segs = planLoad(known, cur, w, count);
    for (const seg of segs) {
      const job = nextGrabJob(), r = run.current, t0 = performance.now();
      live.current.push({ job, a: seg.a, b: seg.b });
      for (let n = seg.a; n <= seg.b; n++) { loading.current.add(n); segOf.current.set(n, { a: seg.a, t0 }); delete failed.current[n]; }
      let first = true;
      void grabApi.full(movie, r, job, seekOf(table, seg.a), seg.a, countOf(seg), (m) => {
        if (r !== run.current || !m.dir || !m.done) return;
        // เวลาถอดต่อเฟรม นับเฟรมที่ถอดทิ้งจาก keyframe ก่อนก้อนรวมกับเฟรมที่เขียนแล้ว (ผู้ช่วยตรวจทาน ข้อ 10 · เดิมไม่นับเฟรมที่เขียน วงบอกนานเกินจริงมาก)
        if (first) { first = false; const k = table.keys.filter((x) => x <= seg.a).pop() ?? 0; msPer = Math.max(5, Math.min(500, (performance.now() - t0) / Math.max(1, seg.a - k + m.done))); }
        const kp = keepNow.current;
        const sep = m.dir.includes("/") ? "/" : "\\";
        const add: Record<number, string> = {};
        for (let k = 0; k < m.done; k++) { const n = seg.a + k; if (!have.current[n] && (!kp || (n >= kp.a && n <= kp.b))) add[n] = `${m.dir}${sep}${n}.png`; loading.current.delete(n); segOf.current.delete(n); }
        if (Object.keys(add).length) { have.current = { ...have.current, ...add }; setFiles(have.current); }
      }).catch((e) => {
        // เฟรมในก้อนที่ยังไม่มีไฟล์ จำว่าถอดไม่ได้ หน้าจอขึ้นแถบบอกแทนวงหมุน · รอบเก่าที่เปลี่ยนเรื่องไปแล้วไม่จำ
        if (r !== run.current) return;
        const why = String(e ?? "");
        for (let n = seg.a; n <= seg.b; n++) if (!have.current[n]) failed.current[n] = why;
        setFailTick((x) => x + 1);
      }).finally(() => {
        for (let n = seg.a; n <= seg.b; n++) { loading.current.delete(n); segOf.current.delete(n); }
        live.current = live.current.filter((j) => j.job !== job);
      });
    }
    // ลบเฟรมที่หลุด ±1 วินาที (28.21.2)
    const drop = Object.keys(have.current).map(Number).filter((n) => n < keep.a || n > keep.b);
    if (drop.length) {
      const next = { ...have.current };
      for (const n of drop) delete next[n];
      have.current = next; setFiles(next);
      void grabApi.clean(run.current, [keep.a, keep.b]).catch(() => {});
    }
  }, [cur, movie, table, active]); // eslint-disable-line react-hooks/exhaustive-deps

  // นาฬิกาของวงเวลาที่เหลือ
  const [, tick] = useState(0);
  const waiting = cur != null && !files[cur] && segOf.current.has(cur);
  useEffect(() => {
    if (!waiting) return;
    const id = window.setInterval(() => tick((x) => x + 1), 250);
    return () => window.clearInterval(id);
  }, [waiting, cur]);
  const sg = cur != null ? segOf.current.get(cur) : undefined;
  const left = waiting && sg && table ? Math.max(0, sg.t0 + etaMs(table.keys, sg.a, cur!, msPer) - performance.now()) : null;
  const fail = cur != null && !files[cur] && !loading.current.has(cur) ? failed.current[cur] ?? null : null;
  return { files, left: fail ? null : left, fail, run: run.current, loadingNow: cur != null && loading.current.has(cur) };
}
