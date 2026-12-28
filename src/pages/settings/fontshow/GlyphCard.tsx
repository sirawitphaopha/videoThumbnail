/* หน้าโชว์ฟอนต์ การ์ดของอักษรที่เลือก ตัวใหญ่บนเส้นวัด กับรหัสที่คัดลอกได้ (BUGS ข้อ 1036) */
import { copyText } from "../../../components/ctxMenuParts";
import { IcCopy } from "../../../components/icons";
import { useToast } from "../../../components/Toasts";
import { alone, groupOf, hex, unseen, type FontFacts } from "../../../lib/fontShow/facts";

const W = 260,
  EM = 150;

export default function GlyphCard({ f, code, ring }: { f: FontFacts; code: number; ring: boolean }) {
  const toast = useToast(),
    ch = String.fromCodePoint(code),
    k = EM / f.upm,
    top = Math.max(f.ascent, f.cap) * k + 14,
    H = top - f.descent * k + 14;
  const lines: [string, number][] = [
    ["Ascender", f.ascent],
    ["Cap height", f.cap],
    ["x-height", f.x],
    ["Baseline", 0],
    ["Descender", f.descent],
  ];
  const codes: [string, string][] = [
    ["Unicode", `U+${hex(code)}`],
    ["ฐานสิบ", String(code)],
    ["UTF-8", [...new TextEncoder().encode(ch)].map((b) => b.toString(16).toUpperCase().padStart(2, "0")).join(" ")],
    ["HTML", `&#x${hex(code)};`],
    ["CSS", `\\${hex(code)}`],
  ];
  const copy = (text: string, what: string) =>
    copyText(text).then(
      () => toast({ kind: "ok", title: `คัดลอก${what}แล้ว`, detail: text }),
      (e: unknown) => toast({ kind: "bad", title: "คัดลอกไม่ได้", detail: String(e) }),
    );
  return (
    <aside className="fs-card" data-fs-glyph={hex(code)}>
      <div className="fs-cardhead">
        <div className="small">{unseen(code) ? "อักษรที่มองไม่เห็น" : `กลุ่ม${groupOf(code).label}`}</div>
        <button type="button" className="btn btn-ghost btn-sm" data-fs-copy onClick={() => void copy(ch, "ตัวอักษร")}>
          <IcCopy size={14} />
          คัดลอกตัวอักษร
        </button>
      </div>
      <svg viewBox={`0 0 ${W} ${H.toFixed(1)}`} role="img" aria-label={`อักษร ${ch}`}>
        {lines.map(([name, v]) => (
          <g key={name}>
            <line x1="0" x2={W} y1={top - v * k} y2={top - v * k} className={v ? "" : "base"} />
            <text x="2" y={top - v * k - 3}>
              {name}
            </text>
          </g>
        ))}
        <text x={W / 2 + 14} y={top} textAnchor="middle" fontSize={EM} className="fs-face glyph">
          {unseen(code) ? "" : alone(code, ring)}
        </text>
      </svg>
      <dl>
        {codes.map(([name, v]) => (
          <div key={name}>
            <dt>{name}</dt>
            <dd>
              <button type="button" title={`คัดลอก ${v}`} onClick={() => void copy(v, "รหัส")}>
                {v}
                <IcCopy size={13} />
              </button>
            </dd>
          </div>
        ))}
      </dl>
    </aside>
  );
}
