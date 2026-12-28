/* แถวของตารางตรวจผลจับคู่ปก วางช่องติ๊ก หนัง รูป เหตุผล ปุ่ม (แยกจาก LinkPage.tsx BUGS ข้อ 161 ชุด 3)
   ช่องติ๊กกับปุ่มท้ายแถวอยู่ท้ายไฟล์ (รวมกลับ BUGS ข้อ 1288.1) ช่องรูปอยู่ RowPick ของใช้ร่วมอยู่ rowShared (ข้อ 840.1) */
import { Check as LuCheck } from "lucide-react";
import HoverBig from "../../components/HoverBig";
import { IbBack, IbCrop, IbTick, IcPoster, Swap } from "../../components/icons";
import { thumbUrl } from "../../lib/api/index";
import RowPick from "./RowPick";
import { PILL, baseName } from "./linkUtil";
import { rowGuard, rowPicks, type RowProps } from "./rowShared";

export function RowView(p: RowProps) {
  const { r } = p;
  return (
    <div
      className={"lkrow " + r.status + (p.over ? " over" + (p.over.bad ? " bad" : "") : "")}
      data-link-row={r.id}
      data-link-status={r.status}
    >
      <RowTick {...p} />
      <div className="lpick">
        {p.coverThumb ? (
          <HoverBig src={thumbUrl(p.coverThumb)} name={"ปกที่มีอยู่ของ " + r.title}>
            <img
              className="lthumb"
              src={thumbUrl(p.coverThumb) ?? undefined}
              alt="ปกที่เรื่องนี้มีอยู่"
              loading="lazy"
              draggable={false}
            />
          </HoverBig>
        ) : (
          <span className="lthumb none">ไม่มีปก</span>
        )}
        <div className="lname">
          <b title={r.title}>{r.title}</b>
          <span className="fn" title={r.movie}>
            {baseName(r.movie)}
          </span>
        </div>
      </div>
      <div className="larrow" aria-hidden="true">
        →
      </div>
      <RowPick {...p} />
      {/* เหตุผลสองท่อน (… แต่อีกแนว…) ขึ้นบรรทัดใหม่ตรงคำว่า แต่ ไม่ตัดกลางวลี (BUGS ข้อ 174.15 · เดิมตัดเป็น แต่อีกแนว / ไม่มีปีในชื่อรูป) */}
      <div>
        <span className={"pill " + PILL[r.status]} data-link-reason style={{ whiteSpace: "pre-line" }}>
          {r.reason.replace(" แต่", "\nแต่")}
        </span>
      </div>
      <RowActs {...p} />
    </div>
  );
}

/** ช่องติ๊ก บันทึกแล้วเป็นเครื่องหมายถูก */
function RowTick(p: RowProps) {
  const { r } = p;
  const { has, saved } = rowPicks(r);
  const { dis } = rowGuard(p);
  return (
    <div>
      {saved ? (
        <Swap
          L={LuCheck}
          c={
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              style={{ color: "var(--ok-ink)" }}
              strokeWidth="2.6"
              aria-label="บันทึกแล้ว"
              data-link-savedtick
            >
              <path d="M5 12.5l4.5 4.5L19 7.5" />
            </svg>
          }
        />
      ) : (
        <button
          type="button"
          role="checkbox"
          aria-checked={r.ticked}
          aria-label={"ติ๊กเลือก " + r.title}
          aria-disabled={!has || p.busy || undefined}
          title={p.busy ? dis.title : !has ? "แถวนี้ยังไม่มีรูป เลือกรูปก่อนจึงติ๊กได้" : undefined}
          className={"cbx " + (r.ticked ? "on" : "off")}
          data-link-tick
          onClick={() => {
            if (has && !p.busy) p.onTick(!r.ticked);
          }}
        >
          {r.ticked && (
            <Swap
              L={LuCheck}
              c={
                <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="4">
                  <path d="M5 12.5l4.5 4.5L19 7.5" />
                </svg>
              }
            />
          )}
        </button>
      )}
    </div>
  );
}

/** ปุ่มท้ายแถว ครอป เปลี่ยนรูป ยืนยัน ข้าม ย้อน เอาปกออก */
function RowActs(p: RowProps) {
  const { r } = p;
  const { has, saved } = rowPicks(r);
  const { g, dis, ghost } = rowGuard(p);
  return (
    <div className="lacts">
      {saved ? (
        <>
          <span />
          <span className="pill p-ok">บันทึกแล้ว</span>
          <button type="button" className={ghost} {...dis} data-link-unsave onClick={g(p.onUnsave)}>
            เอาปกออก
          </button>
        </>
      ) : (
        <>
          {has ? (
            <button type="button" className={ghost} {...dis} data-link-crop onClick={g(p.onCrop)}>
              <IbCrop size={15} />
              ครอป
            </button>
          ) : (
            <span />
          )}
          <button type="button" className={ghost} {...dis} data-link-change onClick={g(p.onChange)}>
            <IcPoster size={15} />
            {has ? "เปลี่ยนรูป" : "เลือกรูป"}
          </button>
          {has ? (
            <button
              type="button"
              className={"btn btn-sm " + (p.busy || p.cropping ? "btn-wait" : "btn-ok")}
              aria-disabled={p.busy || p.cropping || undefined}
              title={p.cropping ? "กำลังจำค่าครอป รอให้เสร็จก่อน" : undefined}
              data-link-confirm
              onClick={() => {
                if (!p.busy && !p.cropping) p.onConfirm();
              }}
            >
              <IbTick size={15} />
              ยืนยัน
            </button>
          ) : r.status === "unsure" ? (
            <button type="button" className={ghost} {...dis} data-link-skip onClick={g(p.onSkip)}>
              ข้ามเรื่อง
            </button>
          ) : (
            <span />
          )}
          {!!r.prev && (
            <button type="button" className={ghost} {...dis} data-link-undo onClick={g(p.onUndo)}>
              <IbBack size={15} />
              ย้อน
            </button>
          )}
          {r.via === "shelf" && (
            <button
              type="button"
              className={ghost}
              aria-disabled={p.busy || undefined}
              data-link-skip
              title={p.busy ? dis.title : "ปกบนชั้นวางคงเดิม ไม่มีอะไรถูกเขียน"}
              onClick={g(p.onSkip)}
            >
              เลิกแก้
            </button>
          )}
        </>
      )}
    </div>
  );
}
