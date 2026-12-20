/* รับผลที่ฝั่ง Rust ส่งมาทีละก้อนระหว่างอ่านบิตเรต ต่อเข้าชุดที่จำไว้ แล้วบอกหน้าให้วาดใหม่
   แยกจาก useBvState.ts ตอนแบ่งไฟล์ (BUGS ข้อ 840.1) เนื้อโค้ดเดิม */
import { useEffect, type Dispatch, type RefObject, type SetStateAction } from "react";
import { listen } from "@tauri-apps/api/event";
import { bitrateApi, inApp } from "../../lib/api";
import type { Done, Prog, Raw } from "./classicParts";

type BvFeed = {
  raw: RefObject<Raw | undefined>;
  /** เลขรอบที่อ่านอยู่ ผลของรอบเก่าไม่รับ */
  run: RefObject<number>;
  readyRef: RefObject<Promise<void>>;
  setVer: Dispatch<SetStateAction<number>>;
  setRunning: Dispatch<SetStateAction<boolean>>;
  setErr: Dispatch<SetStateAction<string>>;
};

export function useBvListen({ raw, run, readyRef, setVer, setRunning, setErr }: BvFeed) {
  useEffect(() => {
    if (!inApp) return;
    let live = true;
    const offs: (() => void)[] = [];
    const a = listen<Prog>("bitrate-progress", (e) => {
      const p = e.payload,
        r = raw.current;
      if (p.run !== run.current || !r) return;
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
      setVer((v) => v + 1);
    });
    a.then((u) => (live ? offs.push(u) : u()));
    const b = listen<Done>("bitrate-done", (e) => {
      const d = e.payload;
      if (d.run !== run.current) return;
      if (raw.current) {
        raw.current.done = d.ok;
        raw.current.partial = !!d.partial;
      }
      setRunning(false);
      if (d.error) setErr(d.error);
      setVer((v) => v + 1);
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
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
}
