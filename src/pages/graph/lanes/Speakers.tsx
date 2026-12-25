/* ผังลำโพงของแผงซ้าย (แยกจาก parts.tsx BUGS ข้อ 1194) */
import { useLayoutEffect, useState } from "react";
import type { GOverview, GWindow } from "../../../lib/api";
import { Src } from "../draw";
import { label, Theme } from "../common";
import { useOnChange } from "../../../lib/useOnChange";

/** ค่าตั้งแต่ 0 ถึง 1 ค่อย ๆ ขึ้นทุกครั้งที่ข้อมูลใหม่มา ใช้ให้กราฟเติบโตขึ้นแทนการแวบมา · เผื่อหน้าต่างอยู่หลังสุดเฟรมไม่เดิน มีตัวตั้งเวลาปิดท้าย */
export function useRise(data: unknown, ms = 450) {
  const [rise, setRise] = useState(1);
  const moving = !!data && !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  useOnChange([data, ms], () => setRise(moving ? 0 : 1));
  useLayoutEffect(() => {
    if (!moving) return;
    const start = performance.now();
    let id = 0;
    const tick = (n: number) => {
      const k = Math.min(1, (n - start) / ms);
      setRise(1 - Math.pow(1 - k, 3));
      if (k < 1) id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    const stop = setTimeout(() => setRise(1), ms + 150);
    return () => {
      cancelAnimationFrame(id);
      clearTimeout(stop);
    };
  }, [data, ms, moving]);
  return rise;
}
/** ข้อมูลระหว่างลาก ตรงที่มีช่วงซูมเดิมใช้ตัวคม ตรงที่เพิ่งโผล่ใช้ภาพรวมไปก่อน ปล่อยเมาส์แล้วอ่านช่วงใหม่มาแทน */
export function mixSrc(held: GWindow, ov: GOverview, t0: number, t1: number, cols: number): Src {
  const ovc = ov.cols,
    hc = held.cols,
    hs = held.t1 - held.t0 || 1,
    env = ov.env.map((oe, ch) => {
      const he = held.env[ch],
        out = [] as number[];
      for (let c = 0; c < cols; c++) {
        const tm = t0 + ((t1 - t0) * (c + 0.5)) / cols,
          inHeld = tm >= held.t0 && tm <= held.t1;
        const e = inHeld ? he : oe,
          k = inHeld
            ? Math.min(hc - 1, Math.floor(((tm - held.t0) / hs) * hc))
            : Math.max(0, Math.min(ovc - 1, Math.floor((tm / ov.duration) * ovc)));
        out[c * 3] = e[k * 3];
        out[c * 3 + 1] = e[k * 3 + 1];
        out[c * 3 + 2] = e[k * 3 + 2];
      }
      return out;
    });
  return { env, cols, t0, t1 };
}

/* ---------- ชิ้นส่วน ---------- */
export function Speakers({
  names,
  th,
  levels,
  hidden,
  onToggle,
}: {
  names: string[];
  th: Theme;
  levels: number[];
  hidden: string[];
  onToggle: (c: string) => void;
}) {
  const has = (c: string) => names.includes(c);
  const surround = names.length >= 5;
  const VH = surround ? 184 : names.length === 1 ? 62 : 150;
  const pos = (c: string, i: number): [number, number] => {
    if (names.length === 2) return c === "FL" ? [52, 38] : [148, 38];
    if (names.length === 1) return [100, 31];
    const P: Record<string, [number, number]> = {
      FC: [100, 24],
      FL: [48, 38],
      FR: [152, 38],
      LFE: [100, 68],
      BL: [50, 160],
      BR: [150, 160],
      BC: [100, 166],
      FLC: [74, 30],
      FRC: [126, 30],
      SL: has("BL") ? [20, 110] : [28, 146],
      SR: has("BR") ? [180, 110] : [172, 146],
    };
    return P[c] ?? [20 + (i % 6) * 32, 120 + Math.floor(i / 6) * 30];
  };
  const hy = surround ? 114 : 92;
  return (
    <svg
      className="spk"
      width="200"
      height={VH}
      viewBox={`0 0 200 ${VH}`}
      role="img"
      aria-label={`แผนผังลำโพง ${names.length} ช่อง`}
    >
      {names.length > 1 && (
        <g aria-hidden="true">
          {/* วงเสียงรอบที่นั่งฟัง */}
          {[58, 40, 24].map((r, k) => (
            <circle key={r} cx="100" cy={hy} r={r} fill={th.rms} fillOpacity={0.035 + k * 0.025} />
          ))}
          <circle cx="100" cy={hy - 6} r="6" fill={th.rms} fillOpacity="0.75" />
          <path d={`M88 ${hy + 11} a12 10 0 0 1 24 0 z`} fill={th.rms} fillOpacity="0.75" />
          <text x="100" y={hy + 24} textAnchor="middle" fontSize="10" fill="#8a6474" fontFamily="Sarabun">
            ที่นั่งฟัง
          </text>
        </g>
      )}
      {names.map((c, i) => {
        const [x, y] = pos(c, i),
          off = hidden.includes(c),
          a = off
            ? 0
            : 0.25 + 0.75 * Math.min(1, (levels[i] ?? 0) * 3) /* ระหว่างอ่านยังไม่มีค่า ขึ้นจาง (ค่าว่างเคยทำให้ทึบทุกตัว) */,
          d = label(names, c).code;
        const toggle = () => onToggle(c);
        // ไฟล์ช่องเดียว ซ่อนช่องสุดท้ายไม่ได้ ลำโพงจึงไม่เป็นปุ่ม (เดิมชี้แล้วขึ้นว่ากดเพื่อปิดช่อง แต่กดแล้วไม่เกิดอะไร เจอตอนตรวจ 11 พ.ย. 2569)
        const solo = names.length === 1;
        const btn = solo
          ? {}
          : {
              tabIndex: 0,
              role: "button",
              "aria-label": (off ? "แสดง" : "ซ่อน") + "ช่อง " + d,
              onClick: toggle,
              onKeyDown: (e: React.KeyboardEvent) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  toggle();
                }
              },
            };
        const lfe = c === "LFE";
        // คลื่นเสียงแผ่ไปทางที่นั่งฟัง ช่องเดียวแผ่ลงล่าง · ดังมากคลื่นมาก ดังน้อยคลื่นน้อย ช่องที่ซ่อนไม่มีคลื่น
        const dir = names.length > 1 ? Math.atan2(hy - y, 100 - x) : Math.PI / 2;
        const waves = off ? 0 : Math.max(1, Math.ceil(a * 3));
        const R = lfe ? 11 : 15,
          half = lfe ? 0.8 : 0.62;
        return (
          <g key={c} className={solo ? "s solo" : "s"} {...btn}>
            <title>{solo ? "ช่อง " + d : (off ? "กดเพื่อเปิดช่อง " : "กดเพื่อปิดช่อง ") + d}</title>
            {Array.from({ length: waves }, (_, k) => {
              const r = R + 4 + k * 4,
                x1 = x + r * Math.cos(dir - half),
                y1 = y + r * Math.sin(dir - half),
                x2 = x + r * Math.cos(dir + half),
                y2 = y + r * Math.sin(dir + half);
              return (
                <path
                  key={k}
                  d={`M${x1.toFixed(1)} ${y1.toFixed(1)} A${r} ${r} 0 0 1 ${x2.toFixed(1)} ${y2.toFixed(1)}`}
                  fill="none"
                  stroke={th.rms}
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeOpacity={0.85 - k * 0.25}
                />
              );
            })}
            {lfe ? (
              <rect
                x={x - 15}
                y={y - 11}
                width="30"
                height="22"
                rx="6"
                fill={off ? "#fff" : th.rms}
                fillOpacity={off ? 1 : a}
                stroke={off ? "#e5b7c8" : th.rms}
                strokeWidth="1.5"
                strokeDasharray={off ? "3 3" : undefined}
              />
            ) : (
              <>
                <circle
                  cx={x}
                  cy={y}
                  r="15"
                  fill={off ? "#fff" : th.rms}
                  fillOpacity={off ? 1 : a}
                  stroke={off ? "#e5b7c8" : th.rms}
                  strokeWidth="1.5"
                  strokeDasharray={off ? "3 3" : undefined}
                />
                {!off && (
                  <circle
                    cx={x}
                    cy={y}
                    r="11.5"
                    fill="none"
                    stroke={a > 0.55 ? "#fff" : th.rms}
                    strokeOpacity="0.45"
                    strokeWidth="1"
                  />
                )}
              </>
            )}
            <text
              x={x}
              y={y + 4}
              textAnchor="middle"
              fontSize={d.length > 2 ? 9.5 : 11}
              fontWeight="700"
              fontFamily="Sarabun"
              fill={off ? "#b28a9a" : a > 0.55 ? "#fff" : "#4a2b38"}
            >
              {d}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
