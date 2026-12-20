/* แถวหนึ่งคนในตารางดึงประวัติหลายคน ช่องติ๊ก รูป ชื่อ ผล และข้อมูลที่อ่านได้
   แยกจาก JavProfileBulk.tsx ตอนแบ่งไฟล์ (BUGS ข้อ 841) เนื้อโค้ดเดิม */
import { IbEye, IbSwap, IbTrash, IcRefresh } from "../../components/icons";
import { fmtBirth } from "../../lib/actressProfiles";
import { englishReading } from "../../lib/kana";
import { STATE, SURE, VERDICT, canFetch, flip, type Row } from "./profileBulkRows";

type RowProps = {
  r: Row;
  photo: string | null;
  /** กำลังดึงอยู่ ดึงใหม่กับลบข้อมูลกดไม่ได้ */
  busy: boolean;
  onGo: (v: boolean) => void;
  onPick: (v: boolean) => void;
  onFlip: () => void;
  onDetail: () => void;
  onRefetch: () => void;
  onClear: () => void;
};

/** สีป้ายของแต่ละสถานะ */
const CHIP: Record<Row["state"], string> = {
  wait: "sh-skip",
  run: "sh-run",
  ok: "sh-ok",
  many: "sh-notfound",
  none: "sh-notfound",
  err: "sh-down",
};

/** ช่องผล ป้ายสถานะ ป้ายผลตรวจชื่อ และปุ่มสลับนามสกุล */
function BulkResult({ r, onFlip }: Pick<RowProps, "r" | "onFlip">) {
  // ปุ่มสลับนามสกุลเอง ใช้ตอนโปรแกรมไม่มั่นใจ (ข้อ 584.190 พี่กัน "ถ้าไม่มันใจก้ให้ผู้ใช้กดสลับนามสกุลเอง") · ชื่อคำเดียวสลับไม่ได้
  const unsure = !!r.verdict && !SURE.includes(r.verdict) && r.name.trim().split(/\s+/).length === 2;
  return (
    <div className="jpb-result">
      <span className={"sh-chip " + CHIP[r.state]}>{STATE[r.state]}</span>
      {r.verdict && (
        <span className={"sh-chip jpb-verdict " + (SURE.includes(r.verdict) ? "sure" : "check")} data-jav-prof-verdict>
          {VERDICT[r.verdict]}
        </span>
      )}
      {/* ช่องที่เลือกในหน้าต่างดูทั้งหมด บันทึกเฉพาะเท่านี้ (ข้อ 584.234.2) */}
      {r.keys && (
        <span className="small jpb-note" data-jav-prof-keys>
          บันทึก {r.keys.length} ช่อง{r.photo === false ? " ไม่เก็บรูป" : ""}
        </span>
      )}
      {r.order && (
        <span className="small jpb-note" data-jav-prof-order>
          บันทึกแล้วเรียงเป็น {r.order}
        </span>
      )}
      {unsure && (
        <button
          type="button"
          className="btn btn-ghost btn-xs"
          title={r.order ? "ยกเลิก คงลำดับชื่อเดิม" : `เรียงเป็น ${flip(r.name)} ทุกเรื่องในคลังตอนบันทึก`}
          onClick={onFlip}
          data-jav-prof-flip
        >
          <IbSwap size={12} />
          {r.order ? "ไม่สลับ" : "สลับนามสกุล"}
        </button>
      )}
    </div>
  );
}

/** ช่องข้อมูลที่อ่านได้ กับปุ่มดูทั้งหมด ดึงใหม่ ลบข้อมูล */
function BulkInfo(p: RowProps) {
  const { r } = p;
  const pf = r.profile;
  const size =
    pf && (pf.bust || pf.waist || pf.hip)
      ? `B${pf.bust || "-"} W${pf.waist || "-"} H${pf.hip || "-"}${pf.cup ? ` คัพ ${pf.cup}` : ""}`
      : "";
  return (
    <>
      {/* ตัวอ่านภาษาอังกฤษคู่คานะ นามสกุลก่อนตามตัวอ่าน (ข้อ 584.190 พี่กัน "เราก็อยากอ่านออก") */}
      {pf && (
        <>
          {pf.kanji} {pf.roman}
          {pf.kana && (
            <>
              {" "}
              <span data-jav-prof-reading>
                ตัวอ่าน {pf.kana} ({englishReading(pf.kana, r.name, pf.roman)})
              </span>
            </>
          )}
          <br />
          {[pf.birth && `เกิด ${fmtBirth(pf.birth)}`, pf.height ? `สูง ${pf.height}` : "", size]
            .filter(Boolean)
            .join("  ")}
          <br />
          <button
            type="button"
            className="btn btn-ghost btn-xs"
            style={{ marginTop: 4 }}
            title="ดูทุกช่องที่อ่านได้ในหน้าต่างแบบดึงคนเดียว ดูอย่างเดียว บันทึกด้วยปุ่มบันทึกของหน้าต่างนี้"
            onClick={p.onDetail}
            data-jav-prof-detail
          >
            <IbEye size={12} />
            ดูทั้งหมด
          </button>
          {/* ดึงใหม่เฉพาะคนนี้ กับลบที่อ่านได้ทิ้ง ยังไม่บันทึกอะไร ข้อมูลที่บันทึกไว้แล้วไม่แตะ (BUGS ข้อ 584.204 พี่กัน "ดูทั้งหมด เพิ่มปุ่มลบข้อมูล เเละดึงใหม่ด้วย") */}
          <button
            type="button"
            className={"btn btn-xs " + (p.busy ? "btn-wait" : "btn-ghost")}
            style={{ marginTop: 4, marginLeft: 6 }}
            aria-disabled={p.busy || undefined}
            title={p.busy ? "กำลังดึงคนอื่นอยู่ รอให้เสร็จก่อน" : "เปิดหน้าของคนนี้แล้วอ่านใหม่"}
            onClick={p.onRefetch}
            data-jav-prof-refetch
          >
            <IcRefresh size={12} />
            ดึงใหม่
          </button>
          <button
            type="button"
            className={"btn btn-xs " + (p.busy ? "btn-wait" : "btn-ghost")}
            style={{ marginTop: 4, marginLeft: 6 }}
            aria-disabled={p.busy || undefined}
            title={p.busy ? "กำลังดึงอยู่ รอให้เสร็จก่อน" : "ลบข้อมูลที่อ่านได้ของคนนี้ ไม่บันทึก ประวัติที่บันทึกไว้แล้วไม่หาย"}
            onClick={() => {
              if (!p.busy) p.onClear();
            }}
            data-jav-prof-clear
          >
            <IbTrash size={12} />
            ลบข้อมูล
          </button>
        </>
      )}
      {r.cands && (
        <>
          ชื่อคล้ายกัน {r.cands.slice(0, 6).join(", ")}
          {r.cands.length > 6 ? ` อีก ${r.cands.length - 6} คน` : ""} เลือกเองในแผงของคนนี้
        </>
      )}
      {r.msg && <span style={{ color: "#a2203a" }}>{r.msg}</span>}
    </>
  );
}

export default function JavBulkRow(p: RowProps) {
  const { r } = p;
  const pf = r.profile;
  return (
    // กดตรงไหนในแถวก็ติ๊กได้ ยังไม่ดึงสลับช่องเลือกดึง ดึงแล้วสลับช่องเลือกบันทึก · กดปุ่มหรือช่องติ๊กเองไม่นับซ้ำ (BUGS ข้อ 584.198 พี่กัน "กดทั้งเเถว ก็ติ๊กได้เลย")
    <tr
      className={"jpb-" + r.state + (pf || canFetch(r) ? " jpb-click" : "")}
      data-jav-prof-row={r.name}
      onClick={(e) => {
        if ((e.target as HTMLElement).closest("button, input, a")) return;
        if (pf) p.onPick(!r.pick);
        else if (canFetch(r)) p.onGo(!r.go);
      }}
    >
      <td>
        {pf ? (
          <input
            type="checkbox"
            checked={r.pick}
            onChange={(e) => p.onPick(e.target.checked)}
            aria-label={`บันทึกประวัติของ ${r.name}`}
          />
        ) : canFetch(r) ? (
          <input
            type="checkbox"
            checked={r.go}
            onChange={(e) => p.onGo(e.target.checked)}
            aria-label={`ดึงประวัติของ ${r.name}`}
            title="ติ๊กคนที่จะดึง"
            data-jav-prof-go
          />
        ) : null}
      </td>
      <td className="jpb-photo">
        {p.photo ? (
          <img src={p.photo} alt="" loading="lazy" draggable={false} />
        ) : (
          <span aria-hidden>{r.name.trim()[0] ?? ""}</span>
        )}
      </td>
      <td className="nw">
        <b>{r.name}</b>
        <div className="small" style={{ color: "var(--txt3)" }}>
          ค้นด้วย {r.want}
        </div>
      </td>
      {/* ผลกับผลตรวจชื่อเป็นป้ายทรงเดียวกันซ้อนกัน ขอบซ้ายตรงกัน (BUGS ข้อ 584.199 พี่กัน "เรียงไม่สวย") */}
      <td className="nw">
        <BulkResult r={r} onFlip={p.onFlip} />
      </td>
      <td className="small">
        <BulkInfo {...p} />
      </td>
    </tr>
  );
}
