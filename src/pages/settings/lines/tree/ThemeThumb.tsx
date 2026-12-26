/* รูปตัวอย่างเล็กของธีมผังไฟล์ ขึ้นหน้าชื่อในช่องเลือกธีม วาดจากสีและแบบกิ่งของธีมนั้นเอง (BUGS ข้อ 1214.6)
   แถวบนเป็นโฟลเดอร์ สามแถวล่างเป็นไฟล์ แถวที่สามคือแถวที่เลือกอยู่ แถบขวาแทนตัวเลขจำนวนบรรทัด */
import type { Theme } from "./treeThemes";

const W = 54,
  H = 34,
  ROW = 7;

export default function ThemeThumb({ t }: { t: Theme }) {
  const { c, files } = t,
    top = t.bar ? 7 : 4;
  const y = (i: number) => top + i * ROW;
  const marks = files ? [files.tsx, files.rs, files.script] : [];
  return (
    <svg className="theme-thumb" width={W} height={H} viewBox={`0 0 ${W} ${H}`} aria-hidden="true" data-thumb={t.id}>
      <rect width={W} height={H} rx={t.sharp ? 0 : 4} style={{ fill: c.bg }} />
      {t.bar && (
        <rect width={W} height="4" rx={t.sharp ? 0 : 2} style={{ fill: `color-mix(in srgb, ${c.dim} 38%, ${c.bg})` }} />
      )}
      <rect x="0" y={y(2) - 1} width={W} height={ROW} style={{ fill: c.cur }} />
      {t.guide !== "none" && (
        <path
          d={
            t.guide === "guide"
              ? `M8 ${y(1)}V${y(4) - 1}`
              : `M8 ${y(1) - 1}V${y(3) + 2.5}${[1, 2, 3].map((i) => `M8 ${y(i) + 2.5}H12`).join("")}`
          }
          strokeDasharray={t.guide === "dot" ? "1 1" : undefined}
          style={{ stroke: c.rail, fill: "none" }}
        />
      )}
      {t.icon !== "none" && <rect x="4" y={y(0)} width="7" height="5" rx="1" style={{ fill: c.folder ?? c.dir }} />}
      <rect x={t.icon === "none" ? 4 : 13} y={y(0) + 1} width="17" height="3" rx="1" style={{ fill: c.dir }} />
      {[1, 2, 3].map((i) => (
        <g key={i}>
          {marks[i - 1] && <circle cx="16" cy={y(i) + 2.5} r="2" style={{ fill: marks[i - 1] }} />}
          <rect
            x={marks[i - 1] ? 20 : 14}
            y={y(i) + 1}
            width={[18, 14, 20][i - 1]}
            height="3"
            rx="1"
            style={{ fill: i === 2 ? (c.curInk ?? c.ink) : c.ink }}
          />
          <rect
            x="44"
            y={y(i) + 1}
            width="6"
            height="3"
            rx="1"
            style={{ fill: i === 2 ? (c.curInk ?? c.num) : c.num }}
          />
        </g>
      ))}
    </svg>
  );
}
