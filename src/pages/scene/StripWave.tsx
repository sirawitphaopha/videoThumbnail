/* คลื่นเสียงบนเส้นซูม (BUGS ข้อ 1112) · ขอเผื่อข้างละครึ่งจอ ระหว่างรอวาดจากชิ้นที่มีอยู่
   แท่งยึดกับเวลา ไม่ยึดกับขอบจอ เลื่อนแล้วแท่งเลื่อนตาม ไม่สั่นเปลี่ยนความสูง */
import { listen } from "@tauri-apps/api/event";
import { memo, useEffect, useMemo, useState } from "react";
import { IcNoSound } from "../../components/icons/scene";
import { inApp, sceneApi } from "../../lib/api";
import { askFor, barsAt, enough, type Piece } from "../../lib/scene/wave";

const BAR = 3,
  HIGH = 36,
  REST_MS = 160,
  KEEP = 24;
type Heard = { path: string; pieces: Piece[]; state: "wait" | "ok" | "none" | "failed" };

/** from to เป็นวินาทีในไฟล์ */
function useWave(path: string, from: number, to: number, bars: number, length: number): Heard {
  const [heard, setHeard] = useState<Heard>({ path, pieces: [], state: "wait" });
  if (heard.path !== path) setHeard({ path, pieces: [], state: "wait" });
  const { pieces, state } = heard,
    need = bars > 0 && to > from && state !== "none" && state !== "failed" && !enough(pieces, from, to, bars);
  useEffect(() => {
    if (!need) return;
    let live = true;
    const id = setTimeout(async () => {
      const ask = askFor(from, to, bars, length);
      try {
        const { peaks, done } = await sceneApi.wave(path, ask.from, ask.to, ask.points);
        // ซูมไปที่อื่นแล้วก็ยังเก็บไว้ ใช้วาดรองได้ · เปลี่ยนเรื่องแล้วทิ้ง
        setHeard((h) => {
          if (h.path !== path) return h;
          if (!peaks.length) return live ? { ...h, state: "none" } : h;
          // ชิ้นที่อ่านไม่ครบมาใหม่ทุกวินาที ชิ้นใหม่มาแล้วทิ้งของเก่า
          const whole = h.pieces.filter((p) => p.done);
          return { path, state: "ok", pieces: [{ from: ask.from, to: ask.to, peaks, done }, ...whole].slice(0, KEEP) };
        });
      } catch (e) {
        // โดนคำขอใหม่แทน ไม่ใช่อ่านไม่ได้
        if (live && String(e) !== "stopped") setHeard((h) => (h.path === path ? { ...h, state: "failed" } : h));
      }
    }, REST_MS);
    return () => {
      live = false;
      clearTimeout(id);
    };
  }, [need, path, from, to, bars, length]);
  // หนังยาวซูมออก Rust ตอบเท่าที่อ่านถึงก่อน อ่านต่อแล้วบอกมา จึงขอชิ้นที่ยังไม่ครบใหม่
  useEffect(() => {
    if (!inApp) return;
    const off = listen<string>("scene-wave", (e) => {
      if (e.payload === path)
        setHeard((h) => ({ ...h, pieces: h.pieces.map((p) => (p.done || p.old ? p : { ...p, old: true })) }));
    });
    return () => void off.then((f) => f());
  }, [path]);
  return heard;
}

type WaveProps = { path: string; from: number; to: number; length: number; width: number };
export default memo(function StripWave({ path, from, to, length, width }: WaveProps) {
  const bars = Math.ceil(width / BAR),
    { pieces, state } = useWave(path, from, to, bars, length),
    line = useMemo(() => {
      if (!bars || to <= from) return "";
      const wide = ((to - from) / width) * BAR,
        start = Math.floor(from / wide) * wide,
        shift = ((start - from) / wide) * BAR;
      return barsAt(pieces, start, start + wide * (bars + 1), bars + 1)
        .map((loud, i) => {
          // หูได้ยินเสียงเบาชัดกว่าที่ตัวเลขบอก ถอดรากแล้วบทพูดไม่แบนเป็นเส้น
          const h = Math.max(0.7, Math.sqrt(loud ?? 0) * (HIGH / 2 - 1.5)),
            x = (shift + i * BAR + 1).toFixed(1);
          return `M${x} ${(HIGH / 2 - h).toFixed(1)}V${(HIGH / 2 + h).toFixed(1)}`;
        })
        .join("");
    }, [pieces, from, to, width, bars]);
  return (
    <div className="sp-wave" data-sp-wave={state}>
      {/* ไม่มีเสียงไม่วาดเส้น ไม่งั้นเส้นราบขีดทับข้อความ */}
      {state !== "none" && state !== "failed" ? (
        <svg viewBox={`0 0 ${Math.max(1, width)} ${HIGH}`} preserveAspectRatio="none" aria-hidden="true">
          <path d={line} stroke="currentColor" strokeWidth="2" />
        </svg>
      ) : (
        <span>
          <IcNoSound size={13} />
          {state === "none" ? "หนังเรื่องนี้ไม่มีเสียง" : "อ่านเสียงของหนังเรื่องนี้ไม่ได้"}
        </span>
      )}
    </div>
  );
});
