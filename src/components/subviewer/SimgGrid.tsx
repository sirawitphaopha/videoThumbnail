/* ตารางภาพซับทีละหน้า พร้อมปุ่มเปลี่ยนหน้า (แยกจาก ImageView.tsx BUGS ข้อ 729.2) */
import type { ReactNode } from "react";
import type { Tip } from "../../lib/codecAdv";
import { tip } from "../../lib/tips";
import { BgPick } from "../../pages/ocr/images";
import { IbBack, IbNext } from "../icons";
import InfoTip from "../InfoTip";
import { Phr, Skel } from "../ui";
import { short } from "./svShared";
import type { SimgPages } from "./useSimgPages";

// หมายเหตุของตัวดูซับรูป เดิมเป็นบรรทัดใต้แถวปุ่ม ย้ายเข้า ⓘ ให้แถวปุ่มเป็นแถวล่างสุด (BUGS ข้อ 141 พี่กันทัก 16 พ.ย. 2569 "จะเว้นที่ไว้ด้านล่าทำไม")
const SIMG_TIP: Tip = tip("ImageView.SIMG_TIP");

export default function SimgGrid({ v, close }: { v: SimgPages; close: ReactNode }) {
  const { d, data, fit, onWheel, page, pages, per, pick, picH, setBig, start, step, total } = v;
  const skel = (n: number) => (
    <div className="subimgs">
      {Array.from({ length: Math.max(1, n) }, (_, i) => (
        <div key={i} className="simg">
          <Skel w="100%" h={picH} />
          <Skel w="60%" h={12} />
        </div>
      ))}
    </div>
  );
  return (
    <>
      <div className="simgfit" ref={fit} onWheel={onWheel} style={{ "--simg-pic": `${picH}px` } as React.CSSProperties}>
        {!data ? (
          skel(per)
        ) : total === 0 ? (
          <div className="small">ไม่มีภาพในซับนี้</div>
        ) : data.first !== start || data.per !== per ? (
          // ภาพของหน้าใหม่ยังไม่มา ขึ้นโครงจาง ไม่โชว์ภาพของหน้าเก่าค้าง (เดิมป้ายเปลี่ยนก่อนภาพ กดภาพแล้วได้ภาพของหน้าเก่า ตัวตรวจ check-av เจอ)
          skel(Math.min(per, total - start))
        ) : (
          <div className="subimgs" data-subimgs>
            {data.items.map((x) => (
              <button
                type="button"
                key={x.n}
                className={"simg" + (pick === x.n ? " pick" : "")}
                onClick={() => setBig(x)}
                aria-label={`ดูภาพ ${x.n} เต็มจอ`}
                data-simg
              >
                <div className="pic">
                  <img src={x.png} alt={`ซับภาพ ${x.n}`} />
                </div>
                <div className="t">
                  <span>ภาพ {x.n}</span>
                  <span>{short(x.start + d)}</span>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="simgbar">
        <span className="small" data-simg-count>
          {!data ? (
            <Phr>กำลังถอดซับรูปเป็นภาพ ครั้งแรกต้องอ่านทั้งไฟล์ หนังยาวจึงใช้เวลาสักครู่ แต่ครั้งต่อไปจะเปิดได้ทันที</Phr>
          ) : total ? (
            <>
              {`ภาพที่ ${start + 1}–${Math.min(total, start + per)} จาก ${total.toLocaleString("en-US")} ภาพ ${data.broken ? `อ่านจากไฟล์ไม่ได้อีก ${data.broken.toLocaleString("en-US")} ภาพ ` : ""}${data.cut ? "ไฟล์ซับขาดท้าย หลังภาพสุดท้ายอาจยังมีอีก " : ""}กดภาพเพื่อดูเต็ม`}{" "}
              <InfoTip title="ดูซับรูป" tip={SIMG_TIP} />
            </>
          ) : (
            ""
          )}
        </span>
        <div style={{ display: "flex", gap: 6, flex: "none" }}>
          {/* สีพื้นหลังของภาพซับ ค่าเดียวกับหน้า OCR ตั้งต้นพื้นเทา ซับสีขาวไม่มีขอบมองเห็น (BUGS ข้อ 265 พี่กันสั่ง "บางซับมันมองไม่เห้น อันนี้แก้ที") */}
          <BgPick />
          <button
            type="button"
            className={"btn btn-sm " + (page > 0 ? "btn-ghost" : "btn-wait")}
            aria-disabled={page === 0 || undefined}
            onClick={() => step(-1)}
          >
            <IbBack size={15} />
            หน้าก่อน
          </button>
          <button
            type="button"
            className={"btn btn-sm " + (page < pages - 1 ? "btn-ghost" : "btn-wait")}
            aria-disabled={page >= pages - 1 || undefined}
            onClick={() => step(1)}
            data-simg-next
          >
            <IbNext size={15} />
            หน้าถัดไป
          </button>
          {close}
        </div>
      </div>
    </>
  );
}
