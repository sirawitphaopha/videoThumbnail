/* ตารางของหน้าต่างดึงข้อมูลจากรหัส แยกจาก JavBatchDialog.tsx 14 ธ.ค. 2569 ตัวคอมโพเนนต์เกิน 200 บรรทัด (ตัวเฝ้าขนาดไฟล์ · BUGS ข้อ 584)
   เนื้อเดิมไม่แก้ ช่องติ๊ก ชื่อไฟล์ตัวหนาเฉพาะรหัส คำบอกรุ่นสีเขียวหัวเป็ด แถวละเรื่อง */
import JavCode from "../../components/JavCode";
import { Swap } from "../../components/icons";
import { Check as LuCheck } from "lucide-react";
import type { Dispatch, ReactNode, SetStateAction } from "react";
import { kb } from "../../lib/popup";
import { IcRefresh } from "../../components/icons";
import { CodeCell, CoverCell, InfoCell, type Step } from "./JavBatchCells";
import type { Row } from "./JavBatchDialog";

/** ช่องติ๊กแบบเดียวกับตารางแทร็กในหน้าเสียงและซับ (BUGS ข้อ 369.6 เดิมช่องติ๊กดิบของเบราว์เซอร์กับปุ่มป้าย ดึง/ไม่ดึง) */
const Cbx = ({ on }: { on: boolean }) => (
  <span className={"cbx " + (on ? "on" : "off")}>
    {on && (
      <Swap
        L={LuCheck}
        c={
          <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="4" aria-hidden="true">
            <path d="M5 12.5l4.5 4.5L19 7.5" />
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
    if (!/[A-Za-z0-9]/.test(name[i])) continue;
    let j = i,
      got = "";
    while (j < name.length && got.length < want.length) {
      const ch = name[j];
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

export function BatchTable(p: {
  rows: Row[];
  setRows: Dispatch<SetStateAction<Row[]>>;
  mode: "romaji" | "kanji" | "both";
  step: Step | null;
  onFindCast: (r: Row) => void;
  onSettings?: () => void;
  onSetCover: (code: string) => void;
  onRefetch: (i: number) => void;
  onRename: (r: Row) => void;
}) {
  return (
    <>
      {/* หน้าต่างกว้างได้ถึง 1,600 สูงเกือบเต็มจอ ตารางกินที่ที่เหลือแล้วเลื่อนในตัว หัวตารางตรึง (BUGS ข้อ 580.4 พี่กันสั่ง "ขยาย หน้าจอตั้งใหญ่ จะกรอบเล็กทำไม")
        เดิมหน้าต่าง 920 ตารางสูงตายตัว 420 จอ 1080 เห็นสองเรื่องครึ่ง คอลัมน์ปกกับปุ่มดึงซ้ำเลยขอบขวา (ข้อ 580 580.5) */}
      <div className="tblwrap jbatch-wrap" data-jav-batch-wrap>
        {/* ล็อกความกว้างคอลัมน์ ช่องข้อมูลได้ที่มากสุด ชื่อไฟล์ไม่กินที่ (BUGS ข้อ 580.7 พี่กันตีตกรอบแรก "มันใช้จริงไม่ได้เลย") */}
        <table className="jbatch-tbl">
          <colgroup>
            <col style={{ width: 44 }} />
            <col style={{ width: "24%" }} />
            <col style={{ width: 168 }} />
            <col />
            <col style={{ width: 250 }} />
            <col style={{ width: 140 }} />
          </colgroup>
          <thead>
            <tr>
              <th>
                {(() => {
                  const all = p.rows.length > 0 && p.rows.every((r) => r.checked);
                  return (
                    <span
                      className="chk"
                      aria-checked={all}
                      aria-label="เลือกทุกเรื่อง"
                      title={all ? "ไม่ดึงทุกเรื่อง" : "ดึงทุกเรื่อง"}
                      {...kb(() => p.setRows((prev) => prev.map((x) => ({ ...x, checked: !all }))))}
                      role="checkbox"
                      data-jav-allpick
                    >
                      <Cbx on={all} />
                    </span>
                  );
                })()}
              </th>
              <th>ไฟล์ต้นทาง</th>
              <th>รหัสที่แกะได้</th>
              <th>ข้อมูลที่จะบันทึก</th>
              <th>ปก</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {p.rows.map((r, i) => (
              <tr key={r.movie.id} className={r.checked ? undefined : "skip"}>
                <td>
                  <span
                    className="chk"
                    aria-checked={r.checked}
                    aria-label={`ดึงข้อมูล ${r.movie.name}`}
                    title={r.checked ? "เอาออกจากที่เลือก ข้ามเรื่องนี้ไม่ดึง" : "เลือกเพื่อดึงเรื่องนี้"}
                    {...kb(() =>
                      p.setRows((prev) => prev.map((x, k) => (k === i ? { ...x, checked: !x.checked } : x))),
                    )}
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
                    title={
                      r.busy
                        ? "กำลังดึงเรื่องนี้อยู่"
                        : !r.code.trim()
                          ? "กรอกรหัสก่อน"
                          : "ดึงใหม่จากเว็บ ไม่ใช้ข้อมูลที่จำไว้ และเลือกเรื่องนี้ให้ด้วย"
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
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
