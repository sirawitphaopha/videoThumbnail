/* ภาพซับเต็มจอหนึ่งภาพ วางบนภาพจากหนัง พร้อมปุ่มภาพก่อนกับภาพถัดไป (แยกจาก ImageView.tsx BUGS ข้อ 729.2) */
import type { ReactNode } from "react";
import type { SubImg } from "../../lib/api";
import { BgPick } from "../../pages/ocr/images";
import { IbBack, IbNext, IbTable } from "../icons";
import { Switch } from "../ui";
import { short } from "./svShared";
import type { SimgPages } from "./useSimgPages";

type Props = { v: SimgPages; big: SubImg; movie?: string; close: ReactNode };

export default function SimgBig({ v, big, movie, close }: Props) {
  const { back, bg, d, frameOn, onWheel, step, toggleFrame, total } = v;
  return (
    <>
      {/* ภาพเต็มพอดีกรอบทั้งกว้างและสูง ไม่ต้องเลื่อนหน้าต่าง (พี่กันขอ 15 พ.ย. 2569 "ขอแบบไม่ต้องสโควเลื่อนได้ไหม") */}
      <div className="simgfit big" onWheel={onWheel}>
        <div
          className={"bigsub" + (frameOn && bg?.n === big.n ? " withframe" : "")}
          style={{
            aspectRatio: `${big.canvas[0]} / ${big.canvas[1]}`,
            width: `min(100cqw, calc(100cqh * ${big.canvas[0]} / ${big.canvas[1]}))`,
          }}
          data-bigsub
        >
          {frameOn && bg?.n === big.n && <img className="bigsub-frame" src={bg.src} alt="" data-bigsub-frame />}
          <img
            src={big.png}
            alt={`ซับภาพ ${big.n}`}
            style={{
              left: `${(big.at[0] / big.canvas[0]) * 100}%`,
              top: `${(big.at[1] / big.canvas[1]) * 100}%`,
              width: `${(big.w / big.canvas[0]) * 100}%`,
            }}
          />
        </div>
      </div>
      <div className="simgbar">
        <span className="small">{`ภาพที่ ${big.n} เวลา ${short(big.start + d)}${big.end != null ? `–${short(big.end + d)}` : ""} บนจอ ${big.canvas[0]} × ${big.canvas[1]}`}</span>
        <div style={{ display: "flex", gap: 6, flex: "none" }}>
          {/* สวิตช์ภาพหนัง ตัวเลื่อนบอกว่าเปิดหรือปิดอยู่ (พี่กันทัก 16 พ.ย. 2569 "กดเปิดกดปิดก็มีอะไรบอกหน่อยสิ") · ยังไม่มีวิดีโอ กดไม่ได้พร้อมเหตุผล */}
          <BgPick />
          <label
            className={"sv-frame" + (movie ? "" : " off")}
            title={
              !movie
                ? "เพิ่มไฟล์วิดีโอก่อน จึงจะมีภาพจากหนัง"
                : frameOn
                  ? "ปิดเพื่อซ่อนภาพจากหนัง เหลือพื้นตารางหมากรุก"
                  : "เปิดเพื่อแสดงภาพจากหนังข้างหลังซับ"
            }
            data-bigsub-frame-toggle
          >
            <Switch
              on={!!movie && frameOn}
              onChange={() => {
                if (movie) toggleFrame();
              }}
              label="ภาพจากหนังข้างหลังซับ"
            />
            <span>ภาพหนัง</span>
          </label>
          <button type="button" className="btn btn-ghost btn-sm" onClick={back} data-bigsub-back>
            <IbTable size={15} />
            กลับไปดูทีละหน้า
          </button>
          {/* เส้นตั้งแบ่งกลุ่มปุ่มที่ทำงานต่างกัน */}
          <span className="sv-sep" aria-hidden />
          {/* ภาพก่อนและภาพถัดไปตอนดูภาพเต็ม กดลูกศรซ้ายขวาบนแป้นได้ด้วย (BUGS ข้อ 141 พี่กันขอ 16 พ.ย. 2569 "ขอปุ่มกดไปข้างหน้า เเละย้อนกลับด้วย") */}
          <button
            type="button"
            className={"btn btn-sm " + (big.n > 1 ? "btn-ghost" : "btn-wait")}
            aria-disabled={big.n <= 1 || undefined}
            title={big.n <= 1 ? "นี่คือภาพแรกแล้ว" : "ภาพก่อน (ลูกศรซ้าย)"}
            onClick={() => step(-1)}
            data-bigsub-prev
          >
            <IbBack size={15} />
            ภาพก่อน
          </button>
          <button
            type="button"
            className={"btn btn-sm " + (big.n < total ? "btn-ghost" : "btn-wait")}
            aria-disabled={big.n >= total || undefined}
            title={big.n >= total ? "นี่คือภาพสุดท้ายแล้ว" : "ภาพถัดไป (ลูกศรขวา)"}
            onClick={() => step(1)}
            data-bigsub-next
          >
            <IbNext size={15} />
            ภาพถัดไป
          </button>
          {close}
        </div>
      </div>
    </>
  );
}
