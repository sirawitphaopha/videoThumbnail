/* ช่องค้นในไฟล์ ปุ่มไล่ที่เจอ และช่องเลือกธีมของโค้ด (BUGS ข้อ 1225.7)
   จอใหญ่อยู่บนบาร์บนข้างปุ่มหัวข้อ จอเล็กอยู่แถวบนของช่องโค้ด */
import { useMemo, useState } from "react";
import Dropdown from "../../../../../components/Dropdown";
import { IbBack, IbNext } from "../../../../../components/icons";
import SearchBox from "../../../../../components/SearchBox";
import { fmt } from "../../lineCalc";
import { CODE_THEMES, CodeThumb } from "./codeLook";
import { said } from "./compact";
import type { Line } from "./rows";
import { Tool } from "./Tool";

/** ที่เจอในบรรทัดที่เห็นอยู่ เปลี่ยนไฟล์แล้วเริ่มนับใหม่ */
export function useFind(p: string, typed: string, lines: Line[]) {
  const [step, setStep] = useState({ p: "", n: 0 });
  const q = typed.trim().toLowerCase(),
    n = step.p === p ? step.n : 0;
  const hits = useMemo(
    () => (q ? lines.flatMap(([no, b]) => (said(b).toLowerCase().includes(q) ? [no] : [])) : []),
    [lines, q],
  );
  const k = hits.length ? ((n % hits.length) + hits.length) % hits.length : 0;
  return { q, hits: hits.length, k, hit: hits[k] ?? -1, go: (d: number) => setStep({ p, n: d ? n + d : 0 }) };
}

type Props = {
  typed: string;
  onTyped: (s: string) => void;
  find: ReturnType<typeof useFind>;
  theme: string;
  onTheme: (id: string) => void;
};
export function Finder({ typed, onTyped, find, theme, onTheme }: Props) {
  return (
    <>
      <span className="fc-find">
        <SearchBox
          value={typed}
          onChange={(v) => {
            onTyped(v);
            find.go(0);
          }}
          placeholder="ค้นในไฟล์นี้"
          label="ค้นในไฟล์นี้"
          width={160}
        />
        {/* จำนวนที่เจออยู่ในช่องค้น แถวปุ่มจึงไม่ขยับตอนพิมพ์ */}
        {find.q && (
          <span className="small fc-where">{find.hits ? `${fmt(find.k + 1)}/${fmt(find.hits)}` : "ไม่เจอ"}</span>
        )}
      </span>
      <span className="fc-hits">
        <Tool id="prev" label="ที่เจอก่อนหน้า" off={!find.hits} onClick={() => find.go(-1)}>
          <IbBack size={15} />
        </Tool>
        <Tool id="next" label="ที่เจอถัดไป" off={!find.hits} onClick={() => find.go(1)}>
          <IbNext size={15} />
        </Tool>
      </span>
      <span className="fc-cut" />
      {/* ครอบแยก ดรอปดาวน์กลางกางกว้างถึงขอบของกล่องที่ปุ่มอยู่ อยู่ในแถวตรง ๆ จะยาวทั้งแถว */}
      <span className="fc-themebox">
        <Dropdown
          label="ธีมของโค้ด"
          portal
          cap={204}
          value={theme}
          onChange={onTheme}
          options={CODE_THEMES.map((v) => ({
            value: v.id,
            label: v.name,
            hint: v.about,
            icon: <CodeThumb t={v} />,
          }))}
        />
      </span>
    </>
  );
}
