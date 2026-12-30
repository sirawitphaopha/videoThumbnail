/* แถวหนึ่งเรื่องในหน้าต่างดึงข้อมูลจากรหัส · แยกจาก JavBatchTable.tsx ตอนให้ตารางวาดเฉพาะแถวใกล้จอ (BUGS ข้อ 1424)
   ช่องเลือก ชื่อไฟล์ตัวหนาเฉพาะรหัส คำบอกรุ่นสีเขียวหัวเป็ด ปุ่มดึงซ้ำกับป้ายแหล่งข้อมูล */
import { memo, type Dispatch, type ReactNode, type SetStateAction } from "react";
import { Check as LuCheck, Minus as LuMinus } from "lucide-react";
import JavCode from "../../components/JavCode";
import { IcRefresh, Swap } from "../../components/icons";
import { kb } from "../../lib/popup";
import { CodeCell, CoverCell, InfoCell, type Step } from "./JavBatchCells";
import type { Row } from "./useJavBatch";

const TICK = "M5 12.5l4.5 4.5L19 7.5";
const DASH = "M5 12h14";
/** ช่องติ๊กแบบเดียวกับตารางแทร็กในหน้าเสียงและซับ (BUGS ข้อ 369.6 เดิมช่องติ๊กดิบของเบราว์เซอร์ ไม่เข้ากับโปรแกรม) · some เลือกไว้บางเรื่อง */
export const Cbx = ({ on, some = false }: { on: boolean; some?: boolean }) => (
  <span className={"cbx " + (on || some ? "on" : "off")}>
    {(on || some) && (
      <Swap
        L={some ? LuMinus : LuCheck}
        c={
          <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="4" aria-hidden="true">
            <path d={some ? DASH : TICK} />
          </svg>
        }
      />
    )}
  </span>
);

/** ชื่อไฟล์ที่ตัวหนาเฉพาะรหัส หาไม่เจอในชื่อ (ชื่อเขียนรหัสต่างแบบ) ไม่หนาเลย · เทียบโดยไม่สนตัวพิมพ์ ขีด ขีดล่าง เว้นวรรค (BUGS ข้อ 580.4) */
function SrcName({ name, code }: { name: string; code: string }) {
  const want = code.trim().toUpperCase().replace(/[-_ ]/g, "");
  if (!want) return <TagWords s={name} />;
  // ไล่หาช่วงในชื่อที่ตัดขีดแล้วตรงรหัส เริ่มที่ตัวอักษรหรือตัวเลข
  for (let i = 0; i < name.length; i++) {
    if (!/[A-Za-z0-9]/.test(name.charAt(i))) continue;
    let j = i,
      got = "";
    while (j < name.length && got.length < want.length) {
      const ch = name.charAt(j);
      if (!/[-_ ]/.test(ch)) got += ch.toUpperCase();
      j++;
    }
    if (got === want)
      return (
        <>
          <TagWords s={name.slice(0, i)} />
          <b>
            <JavCode>{name.slice(i, j)}</JavCode>
          </b>
          <TagWords s={name.slice(j)} />
        </>
      );
  }
  return <TagWords s={name} />;
}

/** คำบอกรุ่นที่ตัวแกะรหัสรู้จัก (media/javname.rs) ระบายสีเขียวหัวเป็ดเข้ม บอกว่าระบบรู้ว่าคำนี้คือป้าย ต่างจากรหัสที่เป็นตัวหนา
 *  (BUGS ข้อ 584.3 พี่กัน "สื่อว่าระบบก็รู้ว่าคำนี้คืออะไรเพราะมันคือการติด tag เเต่ใส่สีให้ต่างจากรหัส") */
const TAG_RE =
  /\[?(?<![A-Za-z0-9])(?:reduc(?:ing|ed)[ _-]?mosaic|uncensored|leak(?:ed)?|blu[ -]?ray|4k|1080p|720p|chinese[ _-]?sub|thai[ _-]?sub|debut)(?![A-Za-z0-9])\]?|デビュー/gi;
function TagWords({ s }: { s: string }) {
  const out: ReactNode[] = [];
  let last = 0;
  for (const m of s.matchAll(TAG_RE)) {
    const at = m.index ?? 0;
    if (at > last) out.push(s.slice(last, at));
    out.push(
      <span key={at} className="jsrc-tag" data-jav-name-tag>
        {m[0]}
      </span>,
    );
    last = at + m[0].length;
  }
  if (last < s.length) out.push(s.slice(last));
  return <>{out}</>;
}

export type RowActs = {
  setRows: Dispatch<SetStateAction<Row[]>>;
  mode: "romaji" | "kanji" | "both";
  step: Step | null;
  /** กดช่องเลือก · range กด Shift ค้างไว้ */
  onPick: (i: number, range: boolean) => void;
  onFindCast: (r: Row) => void;
  onSettings?: () => void;
  onSetCover: (code: string) => void;
  onRefetch: (i: number) => void;
  onRename: (r: Row) => void;
};

/** near ว่างคือแถวไกลจอ เป็นกล่องเปล่าสูงเท่าแถวจริง ไม่วาดซ้ำตอนตารางเปลี่ยน ชิ้นเดิมทั้งตอนใกล้และไกล แถบเลื่อนจึงไม่กระโดด (lib/nearRows.ts) */
export const BatchRow = memo(function BatchRow({ i, near }: { i: number; near: { r: Row; acts: RowActs } | null }) {
  if (!near)
    return (
      <tr data-far data-jav-row={i}>
        <td colSpan={6} />
      </tr>
    );
  const { r, acts: p } = near;
  return (
    <tr className={r.checked ? undefined : "skip"} data-jav-row={i}>
      <td>
        <span
          className="chk"
          aria-checked={r.checked}
          aria-label={`ดึงข้อมูล ${r.movie.name}`}
          title={r.checked ? "เอาออกจากที่เลือก ข้ามเรื่องนี้ไม่ดึง" : "เลือกเพื่อดึงเรื่องนี้"}
          {...kb((e) => p.onPick(i, "shiftKey" in e && !!e.shiftKey))}
          // กด Shift เลือกเป็นช่วง ไม่ให้ลากคลุมตัวหนังสือไปด้วย
          onMouseDown={(e) => e.shiftKey && e.preventDefault()}
          role="checkbox"
          data-jav-pick
        >
          <Cbx on={r.checked} />
        </span>
      </td>
      {/* ชื่อไฟล์จองสี่บรรทัด ยาวกว่านั้นขึ้นครบ (BUGS ข้อ 584.2 584.15) ชี้แล้วเห็นชื่อเต็ม ตัวหนาเฉพาะรหัส (BUGS ข้อ 580.4 · เดิมตัวหนาทั้งชื่อตัดห้าบรรทัด ข้อ 580.1 พี่กันทัก "ชื่อมันเบียดเสียดมาก") */}
      <td className="jsrc" title={`${r.movie.name}.${r.movie.ext}`} data-jav-src>
        <div className="jsrc-in">
          <SrcName name={r.movie.name} code={r.code} />.{r.movie.ext}
        </div>
      </td>
      <CodeCell r={r} i={i} setRows={p.setRows} />
      <InfoCell
        r={r}
        mode={p.mode}
        step={p.step}
        onFindCast={() => p.onFindCast(r)}
        onSettings={p.onSettings}
        onRename={() => p.onRename(r)}
      />
      <CoverCell r={r} onSet={p.onSetCover} />
      <td>
        <button
          type="button"
          className={"btn btn-sm " + (r.busy || !r.code.trim() ? "btn-wait" : "btn-ghost")}
          aria-disabled={r.busy || !r.code.trim() || undefined}
          data-jav-refetch
          title={
            r.busy ? "กำลังดึงเรื่องนี้อยู่" : !r.code.trim() ? "กรอกรหัสก่อน" : "ดึงใหม่จากเว็บ ไม่ใช้ข้อมูลที่จำไว้ และเลือกเรื่องนี้ให้ด้วย"
          }
          onClick={() => {
            if (!r.busy && r.code.trim()) p.onRefetch(i);
          }}
        >
          <IcRefresh size={13} />
          ดึงซ้ำ
        </button>
        {/* แหล่งที่ได้ข้อมูลอยู่ใต้ปุ่มดึงซ้ำ (BUGS ข้อ 380 พี่กันสั่ง "เอาชื่อ api อยู่ล่างอันนี้") */}
        {/* แหล่งข้อมูลป้ายละเว็บเรียงลงมา (BUGS ข้อ 583.6 เดิมป้ายเดียว r18.dev + Jav321 + libredmm ในคอลัมน์แคบโดนจัดกระจายตัวอักษรถ่าง) */}
        {r.busy && r.meta?.source && (
          <div className="jsrc-pills" aria-hidden="true">
            <span className="skel jwait-pill" />
            <span className="skel jwait-pill" />
          </div>
        )}
        {!r.busy && r.meta?.source && (
          <div className="jsrc-pills" data-jav-source>
            {r.meta.source.split(" + ").map((s) => (
              <span key={s} className="javpill ok">
                {s}
              </span>
            ))}
          </div>
        )}
      </td>
    </tr>
  );
});
