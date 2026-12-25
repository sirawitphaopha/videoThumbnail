/* ข้อมูลที่ฝั่ง Rust ส่งมาทีละก้อนระหว่างอ่านบิตเรต ต่อเข้าชุดเดียว แล้วบอกหน้าให้วาดใหม่ (BUGS ข้อ 1196)
   ใช้ร่วมกันทั้งแบบ Medikammer กับแบบ Bitrate Viewer เดิมเขียนตัวฟังชุดเดียวกันไว้สองที่ และอ่านชุดที่กำลังต่ออยู่ตรง ๆ ตอนวาด */
import { useCallback, useEffect, useRef, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { bitrateApi, inApp } from "../../lib/api";
import type { Done, Prog, Raw } from "./common";

/** ระหว่างอ่าน คิดแท่งใหม่ไม่ถี่กว่านี้ (มิลลิวินาที) ข้อมูลมาทุก 120 ไฟล์ TrueHD ยาวคิดทั้งก้อนทุกครั้งหน้าจอหน่วง (AUDIT ข้อ 119) */
const SLOW = 700;

/** ชุดที่หน้าเห็น · ver ขึ้นทุกก้อน · bars เป็นก้อนใหม่เมื่อถึงเวลาคิดแท่งใหม่ (ชุดข้อมูลข้างในโตขึ้นโดยยังเป็นตัวเดิม) */
type Feed = { r: Raw | undefined; ver: number; bars: { raw: Raw | undefined } };

export function useRawFeed(o: { setRunning: (v: boolean) => void; setErr: (v: string) => void }) {
  const { setRunning, setErr } = o;
  /** ชุดที่กำลังต่ออยู่ ตัวฟังกับตัวเปิดไฟล์ใช้ · หน้าใช้ r */
  const rawRef = useRef<Raw | undefined>(undefined);
  /** เลขรอบที่อ่านอยู่ ผลของรอบเก่าไม่รับ */
  const runRef = useRef(0);
  /** ตัวฟังเหตุการณ์พร้อมแล้ว · เริ่มอ่านหลังจากนี้ ข้อมูลก้อนแรกไม่หลุด */
  const readyRef = useRef<Promise<void>>(Promise.resolve());
  const barAtRef = useRef(0);
  const [feed, setFeed] = useState<Feed>({ r: undefined, ver: 0, bars: { raw: undefined } });
  /** ส่งชุดล่าสุดให้หน้า · more = ยังอ่านต่อ คิดแท่งใหม่ตามจังหวะ นอกนั้นคิดทันที */
  const show = useCallback(
    (more = false) => {
      const r = rawRef.current,
        now = performance.now(),
        due = !more || now - barAtRef.current >= SLOW;
      if (due) barAtRef.current = now;
      setFeed((f) => ({ r, ver: f.ver + 1, bars: due ? { raw: r } : f.bars }));
    },
    [rawRef, barAtRef],
  );

  useEffect(() => {
    if (!inApp) return;
    let live = true;
    const offs: (() => void)[] = [];
    const a = listen<Prog>("bitrate-progress", (e) => {
      const p = e.payload,
        r = rawRef.current;
      if (p.run !== runRef.current || !r) return;
      if (p.from !== r.t.length) {
        r.t.length = p.from;
        r.s.length = p.from;
        r.k = r.k.slice(0, p.from);
      }
      for (let i = 0; i < p.t.length; i++) {
        r.t.push(p.t[i]);
        r.s.push(p.s[i]);
        if (p.t[i] < r.tmin) r.tmin = p.t[i];
      }
      r.k += p.k;
      r.readTo = p.readTo;
      show(true);
    });
    a.then((u) => (live ? offs.push(u) : u()));
    const b = listen<Done>("bitrate-done", (e) => {
      const d = e.payload;
      if (d.run !== runRef.current) return;
      if (rawRef.current) {
        rawRef.current.done = d.ok;
        rawRef.current.partial = !!d.partial;
      }
      setRunning(false);
      if (d.error) setErr(d.error);
      show();
    });
    b.then((u) => (live ? offs.push(u) : u()));
    readyRef.current = Promise.all([a, b]).then(
      () => undefined,
      () => undefined,
    );
    return () => {
      live = false;
      offs.forEach((f) => f());
      bitrateApi.stop().catch(() => {});
    };
  }, [show, setRunning, setErr]);
  return { r: feed.r, ver: feed.ver, feedBars: feed.bars, rawRef, runRef, readyRef, show };
}
