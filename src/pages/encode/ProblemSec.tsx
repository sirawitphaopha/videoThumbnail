/* ข้อที่ขัดกันกับเรื่องที่ควรรู้ก่อนเริ่ม (BUGS ข้อ 1069) · ข้อความมาจาก venc_check ของ Rust ข้อเดียวกันหลายเรื่องรวมเป็นบรรทัดเดียว
   ข้อจำกัดของเว็บปลายทางมาจากชุดตั้งต้น เตือนอย่างเดียว ไม่ห้ามเริ่ม (รายงานข้อ 12.13) */
import { CardIcon, Phr } from "../../components/ui";
import type { EncodeProblem } from "../../lib/api";
import { CHECK_MAX } from "../../lib/encode/checks";
import { limitTexts } from "../../lib/encode/describe";
import { openExeSettings } from "../../lib/encode/exes";
import { ENCODE_PRESETS } from "../../lib/encode/data";
import { originOf } from "../../lib/encode/presets";
import { tip } from "../../lib/tips";
import Sec from "./Sec";
import type { EncodePg } from "./useEncodePage";
import { IbTick, IcInfo, IcRefresh, IcSettings } from "../../components/icons";

type Line = EncodeProblem & { titles: string[] };
export type Found = { lines: Line[]; blocks: number; left: number; total: number };

export function problemsOf(pg: EncodePg): Found {
  const { target, checks, mine } = pg,
    // กำลังทำกับเสร็จแล้วไม่มีอะไรให้เริ่ม แก้ค่าเมื่อไหร่เรื่องนั้นกลับไปรอเอง
    items = target.items.filter((x) => x.source && x.state !== "work" && x.state !== "done"),
    lines = new Map<string, Line>();
  for (const it of items) {
    const from = originOf(it, mine),
      limits = ENCODE_PRESETS.find((p) => p.id === from?.id)?.limits,
      list: EncodeProblem[] = [
        ...(checks.of(it) ?? []),
        ...limitTexts(limits, it).map((text) => ({ field: "limits", block: false, text })),
      ];
    for (const p of list) {
      const key = `${p.block} ${p.text}`,
        old = lines.get(key);
      if (old) old.titles.push(it.title);
      else lines.set(key, { ...p, titles: [it.title] });
    }
  }
  const all = [...lines.values()].sort((a, b) => Number(b.block) - Number(a.block));
  return { lines: all, blocks: all.filter((x) => x.block).length, left: checks.left, total: items.length };
}

export default function ProblemSec({ found }: { found: Found }) {
  const { lines, left, total } = found;
  if (!total) return null;
  return (
    <Sec icon={<IcInfo size={15} />} title="ควรรู้ก่อนเริ่ม" tip={tip("encode.know")} data-enc-problems="">
      <ul className="enc-problems">
        {lines.map((p) => (
          <li
            key={p.field + p.text}
            className={p.block ? "bad" : "warn"}
            data-enc-problem
            data-block={p.block ? "" : undefined}
            data-field={p.field}
          >
            <CardIcon kind={p.block ? "bad" : "warn"} />
            <span>
              <Phr>{p.text}</Phr>
              {p.field === "video.exe" && (
                <button type="button" className="enc-link" onClick={openExeSettings} data-enc-exe-settings>
                  <IcSettings size={13} />
                  ไปหน้าตั้งค่า
                </button>
              )}
              {total > 1 && (
                <small title={p.titles.join("\n")}>
                  {p.titles.length === total
                    ? "ทุกเรื่อง"
                    : p.titles.length === 1
                      ? p.titles[0]
                      : `${p.titles.length} เรื่อง`}
                </small>
              )}
            </span>
          </li>
        ))}
        {!lines.length && (
          <li className="ok">
            {left ? <IcRefresh size={15} /> : <IbTick size={15} />}
            {left ? "กำลังไล่ค่าที่ตั้งไว้" : "ไม่มีค่าที่ขัดกัน เริ่มได้เลย"}
          </li>
        )}
      </ul>
      {total > CHECK_MAX && <p className="enc-note">ไล่ให้ดู {CHECK_MAX} เรื่องแรก ที่เหลือโปรแกรมไล่ให้ครบตอนกดเริ่ม</p>}
    </Sec>
  );
}
