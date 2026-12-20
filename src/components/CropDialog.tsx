/* หน้าต่างครอปรูปโปสเตอร์ (สเปกข้อ 7 · ต้นแบบบรรทัด 847–915)
   ภาพอยู่ในกรอบ 520 × 293 แบบไม่ตัด จอใหญ่ขยายทั้งช่องตามจอ (BUGS ข้อ 742) · กรอบครอปล็อก 2 : 3 เส้นแบ่งสาม มุมจับ 4 มุม นอกกรอบมืด
   ลากกรอบเลื่อน · ลากมุมย่อขยาย · ล้อเมาส์ซูม · แถบซูม 100–400% · หมุนซ้าย หมุนขวา พลิกซ้ายขวา กลับเป็นแบบเดิม
   ตัวอย่างหลังครอป 3 จุด (บนชั้นวาง แผงรายละเอียด ไอคอน Windows · ระบบจับคู่รูปปกมี 2 จุดแรก) วาดจากภาพตัวอย่างทันทีที่ลาก
   ขนาดไฟล์ที่บอกมาจากการเข้ารหัสจริงฝั่ง Rust (poster_render) ไม่ใช่การเดา · รูปเดิมในเครื่องไม่ถูกแก้
   หมุนแล้วพลิก ลำดับเดียวกับฝั่ง Rust (poster_image.rs render) กรอบเป็นสัดส่วนของรูปหลังหมุนและพลิก
   จัดโครงตามความหมาย 24 พ.ย. 2569 (BUGS ข้อ 155 ขั้น 9) ค่าอยู่ชุด hook crop/useCropState crop/useCropDrag การ์ดอยู่ crop/cropCards ส่วนหน้าจออยู่ crop/CropLeft CropRight ภาพตัวอย่างอยู่ crop/CropPreview ค่าคงที่กับฟังก์ชันล้วนอยู่ crop/cropCalc */
import { useState } from "react";
import { useHome } from "../lib/homeOf";
import { CodeText } from "./JavCode";
import Dialog from "./Dialog";
import { Keep } from "./ui";
import { IbCrop, IbTick, IcClose, IcPoster } from "./icons";
import CropSettings from "./CropSettings";
import { BODY_H, EDGES, SH } from "./crop/cropCalc";
import { useCropState, type CrProps } from "./crop/useCropState";
import { useCropDrag } from "./crop/useCropDrag";
import { cropCards } from "./crop/cropCards";
import { CropLeft } from "./crop/CropLeft";
import { CropRight } from "./crop/CropRight";
import CropFine, { type FineStart } from "./crop/CropFine";

/** ค่าครอปที่หน้าเจ้าของได้กลับไป (ย้ายไป crop/cropCalc.ts ส่งต่อจากที่เดิม หน้าอื่น import จากที่นี่) */
export type { CropChoice } from "./crop/cropCalc";

export default function CropDialog(own: CrProps) {
  const { homeOf } = useHome();
  const p = { ...own, adult: own.adult ?? homeOf(own.movie) === "adult" };
  const [fine, setFine] = useState<FineStart | null>(null);
  const [fineUp, setFineUp] = useState(false);
  const c0 = useCropState(p);
  const c1 = { ...c0, ...useCropDrag(c0) };
  const c2 = { ...c1, ...cropCards(c1) };
  const pg = c2;
  const { format, geo, info, name, pickNew, quality, room, short, use, useErr, using, wideSlot } = pg;
  // ครอปละเอียดขึ้นแทนหน้าต่างนี้ ไม่ซ้อนกัน หน้าต่างนี้อยู่จนรูปของครอปละเอียดพร้อมแล้วสลับในเฟรมเดียว (BUGS ข้อ 896)
  // ค่าที่แก้ค้างในหน้าต่างนี้ยังอยู่ ไม่ใช้แล้วกลับมาที่เดิม (BUGS ข้อ 889.1)
  const leaveFine = () => {
    setFine(null);
    setFineUp(false);
  };
  const fineNode = fine && (
    <CropFine
      info={info}
      start={fine}
      target={p.target}
      onReady={() => setFineUp(true)}
      onClose={leaveFine}
      onUse={p.onUse}
    />
  );
  if (fine && fineUp) return <>{fineNode}</>;
  return (
    <>
      {fineNode}
      <Dialog
        open
        onClose={p.onCancel}
        width={room.left + room.right + EDGES}
        title={
          <span
            style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, minWidth: 0 }}
          >
            <span style={{ minWidth: 0, flex: 1, display: "flex", flexDirection: "column", gap: 2 }}>
              <span style={{ overflowWrap: "anywhere" }}>
                {p.link ? <CodeText text={`ครอปรูปปกของ ${name}`} /> : "ครอปรูปโปสเตอร์"}
              </span>
              {p.link && (
                <span className="small" style={{ fontWeight: 400, color: "var(--txt2)", overflowWrap: "anywhere" }}>
                  <CodeText text={p.link.movie} />
                </span>
              )}
            </span>
            <span
              style={{
                position: "relative",
                width: `calc(100% - ${room.left + 12}px)`,
                flex: "none",
                alignSelf: "stretch",
                minWidth: 0,
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 12,
                paddingLeft: 12,
              }}
            >
              <span
                aria-hidden
                style={{ position: "absolute", left: 0, top: 0, bottom: -10, width: 1, background: "var(--line)" }}
              />
              <span
                className="small"
                style={{ fontWeight: 400, display: "flex", gap: 12, flex: "none", whiteSpace: "nowrap" }}
              >
                {!p.link && <span>{name}</span>}
                <span>
                  ขนาด{" "}
                  <span className="nw">
                    {info.width} × {info.height} px
                  </span>
                </span>
                <span>
                  {/* พอดีปก บอกเฉพาะช่องปกตั้ง · ช่องปกนอนรูป 2 : 3 ต้องครอปเป็น 16 : 9 อยู่ดี (เจอตอนตรวจภาพ BUGS ข้อ 32) */}
                  {info.aspect === "2 : 3"
                    ? wideSlot
                      ? "สัดส่วน 2 : 3"
                      : "สัดส่วน 2 : 3 พอดีปก"
                    : info.aspect.startsWith("รูป")
                      ? "เป็น" + info.aspect
                      : info.aspect}
                </span>
              </span>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                style={{ flex: "none" }}
                onClick={() => (p.onDetail ? p.onDetail(geo, format, quality) : setFine({ geo, format, quality }))}
                data-crop-detail
              >
                <IbCrop size={14} />
                ครอปละเอียด
              </button>
            </span>
          </span>
        }
        actions={
          <>
            {useErr && (
              <div className="hint e" role="alert" style={{ margin: "0 auto 0 0", maxWidth: 520 }} data-use-err>
                {useErr}
              </div>
            )}
            {/* ปุ่มตั้งค่ารูป ชิดซ้ายใต้รูป (BUGS ข้อ 55 ต่อ) · หน้าครอปของหน้าจับคู่ปกก็ใช้ผังเดียวกับหน้าปกติ (BUGS ข้อ 644) */}
            <div style={{ marginRight: "auto" }}>
              <CropSettings />
            </div>
            {/* ซ้ายตรงแนวเนื้อหาฝั่งขวา (ช่องภาพบวกระยะกับเส้นแบ่ง 24) */}
            <div
              style={{
                width: `calc(100% - ${room.left + 24}px)`,
                flex: "none",
                display: "grid",
                gridTemplateColumns: "repeat(3, 1fr)",
                gap: 8,
              }}
              data-crop-acts
            >
              <button
                type="button"
                className={"btn btn-sm " + (using ? "btn-wait" : "btn-ghost")}
                aria-disabled={using || undefined}
                onClick={pickNew}
                data-new-image
              >
                <IcPoster size={15} />
                เลือกรูปใหม่
              </button>
              <button
                type="button"
                className={"btn btn-sm " + (using ? "btn-wait" : "btn-ghost")}
                aria-disabled={using || undefined}
                onClick={() => {
                  if (!using) p.onCancel();
                }}
              >
                <IcClose size={14} />
                ยกเลิก
              </button>
              <button
                type="button"
                className={"btn btn-sm " + (using ? "btn-wait" : "btn-main")}
                aria-disabled={using || undefined}
                onClick={use}
                data-use
              >
                <Keep icon={<IbTick size={15} />} all={["กำลังทำรูป…", "ใช้ค่านี้", "ใช้รูปนี้"]}>
                  {using ? "กำลังทำรูป…" : p.link ? "ใช้ค่านี้" : "ใช้รูปนี้"}
                </Keep>
              </button>
            </div>
          </>
        }
      >
        <div
          style={{
            display: "flex",
            gap: 12,
            alignItems: "flex-start",
            height: short ? 458 : BODY_H + room.stageH - SH,
            ["--stage-h" as string]: `${room.stageH}px`,
          }}
          data-crop
        >
          <CropLeft pg={pg} />
          <CropRight pg={pg} />
        </div>
      </Dialog>
    </>
  );
}
