/* แถบเวลาของตัวดูซับรูป กับแถบความคืบหน้าตอนถอดครั้งแรก (แยกจาก ImageView.tsx BUGS ข้อ 729.2) */
import { useEffect, useRef, useState } from "react";
import type { SubImgTime } from "../../lib/api";
import { FixedTime, Keep } from "../ui";
import { short } from "./svShared";

/** แถบเวลาของตัวดูซับรูป · ขีดเล็กทุกภาพตามเวลาจริง ช่วงสีคือภาพที่เห็นอยู่ หมุดคือภาพแรกที่เห็น
 *  กดหรือลากบนแถบ ปล่อยแล้วไปภาพที่ขึ้นก่อนหรือตรงเวลานั้น ระหว่างลากขึ้นเวลากับเลขภาพที่จะไป */
export function SimgSeek(p: {
  times: SubImgTime[] | null;
  d: number;
  at: number;
  upto: number;
  onSeek: (x: SubImgTime) => void;
}) {
  const bar = useRef<HTMLDivElement>(null);
  const [hold, setHold] = useState<SubImgTime | null>(null);
  const ts = p.times ?? [];
  const last = ts[ts.length - 1];
  const span = last ? Math.max(last.end ?? last.start, last.start) + 1 : 1;
  const pct = (t: number) => `${Math.min(100, Math.max(0, (t / span) * 100))}%`;
  const pickAt = (clientX: number) => {
    const r = bar.current?.getBoundingClientRect();
    if (!r || !ts.length) return null;
    const t = ((clientX - r.left) / r.width) * span;
    let i = ts.findIndex((x) => x.start > t) - 1;
    if (i < -1) i = ts.length - 1;
    else if (i < 0) i = 0;
    return ts[i] ?? null;
  };
  const a = ts[p.at - 1],
    b = ts[p.upto - 1];
  const shown = hold ?? a;
  return (
    <div className="simgseek" data-simg-seek>
      <span className="simgseek-t">{shown ? short(shown.start + p.d) : "0:00.0"}</span>
      <div
        ref={bar}
        className={"simgseek-bar" + (hold ? " hold" : "")}
        title="กดหรือลากเพื่อไปภาพตรงเวลานั้น"
        onPointerDown={(e) => {
          if (e.button !== 0 || !ts.length) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          setHold(pickAt(e.clientX));
        }}
        onPointerMove={(e) => {
          if (hold) setHold(pickAt(e.clientX));
        }}
        onPointerUp={(e) => {
          const x = hold ? pickAt(e.clientX) : null;
          setHold(null);
          if (x) p.onSeek(x);
        }}
        onPointerCancel={() => setHold(null)}
      >
        <svg className="simgseek-ticks" viewBox="0 0 1000 10" preserveAspectRatio="none" aria-hidden>
          {ts.map((x) => {
            const v = (x.start / span) * 1000;
            return <line key={x.n} x1={v} x2={v} y1={0} y2={10} />;
          })}
        </svg>
        {a && b && (
          <div
            className="simgseek-on"
            style={{ left: pct(a.start), width: `max(3px, ${pct((b.end ?? b.start) - a.start)})` }}
          />
        )}
        {shown && <div className="simgseek-knob" style={{ left: pct(shown.start) }} />}
        {hold && (
          <div className="simgseek-tip" style={{ left: pct(hold.start) }}>
            ภาพ {hold.n}
          </div>
        )}
      </div>
      <span className="simgseek-t end">{last ? short((last.end ?? last.start) + p.d) : "0:00.0"}</span>
    </div>
  );
}

/** แถบความคืบหน้าตอนถอดซับรูปครั้งแรก แทนที่แถบเวลาในความสูงเดียวกัน ตัวเลขกับเวลาที่เดินกว้างคงที่ไม่ดันแถบ
 *  (BUGS ข้อ 144 พี่กันทัก 16 พ.ย. 2569 "เเต่พอเอาไฟล์นี้เข้าเพื่อดูเเค่ซํบ มันรอนานมากกกกก") */
const PROG_T = ["กำลังอ่านซับรูปจากไฟล์", "กำลังเก็บภาพซับ"];
export function SimgProgress(p: { pct: number | null; since: number; onCancel: () => void; doing?: string }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);
  const s = Math.max(0, Math.floor((now - p.since) / 1000));
  const t =
    s >= 3600
      ? `${Math.floor(s / 3600)}:${String(Math.floor(s / 60) % 60).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`
      : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  const pct = p.pct ?? 0;
  return (
    <div
      className="simgseek simgprog"
      data-simg-progress
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={pct}
    >
      {/* 85% ขึ้นไปคือช่วงเก็บภาพทีละภาพ ซับยาวเป็นพันภาพใช้เวลา จึงบอกว่าทำอะไรอยู่ (BUGS ข้อ 151) */}
      <span className="simgprog-t">
        {p.doing ?? <Keep all={PROG_T}>{pct >= 85 ? PROG_T[1] : PROG_T[0]}</Keep>}{" "}
        <FixedTime t={`${pct}%`} longest="100%" />
      </span>
      <div className="simgprog-bar">
        <i style={{ width: `${pct}%` }} />
      </div>
      <span className="simgprog-t">
        ใช้ไป <FixedTime t={t} longest="00:00" />
      </span>
      {/* หนังยาวต้องรอ ffmpeg หรือ mkvextract อ่านทั้งไฟล์ กดยกเลิกได้ (ผู้ช่วยตรวจทาน R23 · BUGS ข้อ 162.8) */}
      <button
        type="button"
        className="btn btn-ghost btn-sm simgprog-x"
        title="หยุดอ่านซับรูปจากไฟล์"
        onClick={p.onCancel}
        data-simg-cancel
      >
        ยกเลิก
      </button>
    </div>
  );
}
