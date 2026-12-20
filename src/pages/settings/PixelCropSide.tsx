/* แผงขวาของหน้าครอปละเอียด ปุ่มมุมมองภาพ ขอบที่เลือกกับปุ่มขยับ ตัวอย่างภาพที่จะได้
   แยกจาก AdultCropEditor.tsx ตอนแก้ BUGS ข้อ 682.3 ถึง 682.5 ตามตัวเฝ้าขนาดไฟล์ เนื้อโค้ดยกมาทั้งก้อน */
import {
  IbUndo,
  IbCrop,
  IbJumpEnd,
  IbJumpStart,
  IbNext,
  IbSnapEnd,
  IbZoomIn,
  IbZoomOut,
  IcExpand,
  IcToBottom,
  IcToTop,
} from "../../components/icons";
import type { ReactNode } from "react";
import InfoTip from "../../components/InfoTip";
import { tip } from "../../lib/tips";
import { ADULT_COVER } from "../../lib/coverRatio";
import CropHelper from "./CropHelper";
import { sameFrame, type Edge, type Frame } from "./pixelStage";
import type { PixelCrop } from "./usePixelCrop";

const EDGE_TIP = tip("PixelCropSide.EDGE_TIP");
const NUDGE = [-10, -5, -2, -1, 1, 2, 5, 10];
const edgeLabel: Record<Edge, string> = { left: "ซ้าย", top: "บน", right: "ขวา", bottom: "ล่าง" };

export default function PixelCropSide({
  crop: pg,
  path,
  onOpenResult,
}: {
  crop: PixelCrop;
  path?: string | null;
  /** กดปกที่จะได้แล้วดูเต็มจอ */ onOpenResult?: () => void;
}) {
  const { nat, frame, setFrame, edge, setEdge, adjust, resetCrop, fillView, focusEdge, prevRef } = pg;
  const { left, right, top, bottom } = frame;
  if (!nat) return null;
  /** ปุ่มลัดตั้งขอบ · กดแล้วกรอบไม่เปลี่ยน ปุ่มจางและกดไม่ได้ (BUGS ข้อ 813) */
  const snap = (icon: ReactNode, label: string, to: Frame, tip: string, same: string) => {
    const idle = sameFrame(to, frame);
    return (
      <button
        type="button"
        className={"btn btn-sm btn-ghost" + (idle ? " pxc-idle" : "")}
        aria-disabled={idle || undefined}
        title={idle ? same : tip}
        onClick={() => {
          if (!idle) setFrame(to);
        }}
        data-pxc-snap={label}
      >
        {icon}
        {label}
      </button>
    );
  };
  // อยู่แถวเดียวกับครอปอัตโนมัติ รูปที่หมุนไว้ไม่มีแผงนั้น อยู่หัวตัวอย่างแทน (BUGS ข้อ 879.4)
  const reset = (
    <button
      type="button"
      className="btn btn-sm btn-ghost pxc-resetbtn"
      onClick={resetCrop}
      title="คืนกรอบครอปกลับเป็นค่าเดิม"
    >
      <IbUndo size={14} />
      คืนกรอบเดิม
    </button>
  );
  const edgeValue = edge === "left" ? left : edge === "right" ? right : edge === "top" ? top : bottom;
  return (
    <aside className="pxc-side">
      {path && <CropHelper crop={pg} path={path} reset={reset} />}
      <div className="pxc-card">
        <div className="pxc-lab">มุมมองภาพ</div>
        <div className="pxc-zrow">
          <button
            type="button"
            className="btn btn-sm btn-ghost"
            title="ซูมออก"
            data-pxc-zoom="out"
            onClick={() => pg.zoomBy(1 / 1.5)}
          >
            <IbZoomOut size={15} />
          </button>
          <button
            type="button"
            className="btn btn-sm btn-ghost"
            title="ซูมเข้า"
            data-pxc-zoom="in"
            onClick={() => pg.zoomBy(1.5)}
          >
            <IbZoomIn size={15} />
          </button>
          <button
            type="button"
            className="btn btn-sm btn-ghost"
            title="ขยายภาพให้เต็มพื้นที่"
            data-pxc-zoom="fill"
            onClick={fillView}
          >
            <IcExpand size={14} />
            เต็ม
          </button>
          <button
            type="button"
            className="btn btn-sm btn-ghost"
            title="เลื่อนไปขอบที่เลือก (ไม่เปลี่ยนระดับซูม)"
            data-pxc-zoom="edge"
            onClick={focusEdge}
          >
            <IbZoomIn size={14} />
            ไปขอบ
          </button>
        </div>
      </div>
      <div className="pxc-card">
        <div className="pxc-lab pxc-help-head">
          <span>
            ขอบที่เลือก <b>{edgeLabel[edge]}</b>
          </span>
          <InfoTip title="ตั้งขอบกรอบครอป" tip={EDGE_TIP} />
        </div>
        <div className="pxc-edgebtns">
          {(["left", "top", "right", "bottom"] as Edge[]).map((k) => (
            <button
              key={k}
              type="button"
              className={"btn btn-sm " + (edge === k ? "btn-main" : "btn-ghost")}
              onClick={() => setEdge(k)}
              data-pxc-edge={k}
            >
              {k === "left" ? (
                <IbJumpStart size={13} />
              ) : k === "top" ? (
                <IcToTop size={13} />
              ) : k === "right" ? (
                <IbJumpEnd size={13} />
              ) : (
                <IcToBottom size={13} />
              )}
              {edgeLabel[k]}
            </button>
          ))}
        </div>
        <div className="pxc-val">
          ขอบ{edgeLabel[edge]}อยู่จุดที่ <b data-pxc-val>{edgeValue}</b> จาก{" "}
          {edge === "left" || edge === "right" ? nat.w : nat.h}
        </div>
        <div className="pxc-nudges">
          {NUDGE.map((n) => (
            <button
              key={n}
              type="button"
              className="btn btn-sm btn-ghost"
              onClick={() => adjust(edge, n)}
              data-pxc-nudge={n}
            >
              {n > 0 ? `+${n}` : n}
            </button>
          ))}
        </div>
        <div className="pxc-actions">
          {snap(<IbNext size={14} />, "ชิดขวา", { ...frame, right: nat.w }, "ขอบขวาชิดสุด", "ขอบขวาอยู่สุดรูปแล้ว")}
          {snap(<IbSnapEnd size={14} />, "เต็มสูง", { ...frame, top: 0, bottom: nat.h }, "สูงเต็มภาพ", "กรอบสูงเต็มรูปแล้ว")}
          {snap(
            <IbCrop size={14} />,
            "สัดส่วนปก",
            { ...frame, left: Math.max(0, right - Math.round((bottom - top) * ADULT_COVER)) },
            "กว้างตามสัดส่วนปกดีวีดี",
            "กรอบได้สัดส่วนปกดีวีดีแล้ว",
          )}
        </div>
      </div>
      <div className="pxc-card pxc-prevcard">
        <div
          className="pxc-lab"
          style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}
        >
          ตัวอย่างภาพที่จะได้
          {!path && reset}
        </div>
        {onOpenResult ? (
          <button
            type="button"
            className="pxc-prev open"
            title="กดดูปกที่จะได้แบบเต็มจอ"
            aria-label="ดูปกที่จะได้แบบเต็มจอ"
            onClick={onOpenResult}
            data-pxc-open
          >
            <canvas ref={prevRef} data-pxc-prev />
          </button>
        ) : (
          <div className="pxc-prev">
            <canvas ref={prevRef} data-pxc-prev />
          </div>
        )}
        <div className="small pxc-stat" data-pxc-stat>
          กว้าง {right - left} × สูง {bottom - top} จุด · สัดส่วน {((right - left) / Math.max(1, bottom - top)).toFixed(3)}{" "}
          (ปกดีวีดีราว {ADULT_COVER})
        </div>
      </div>
    </aside>
  );
}
