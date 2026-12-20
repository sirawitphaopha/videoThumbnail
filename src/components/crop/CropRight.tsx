/* ฝั่งขวาของหน้าต่างครอป ช่องปก ตัวอย่างหลังครอป แบบปก ไฟล์รูปที่ได้ คุณภาพ JPG คำเตือน และขนาดรูปที่ได้
   แยกจาก CropDialog.tsx ตอนจัดโครงไฟล์ตามความหมาย (BUGS ข้อ 155 ขั้น 9) เนื้อโค้ดยกมาทั้งก้อน */
import { CardIcon, Phr } from "../ui";
import { fmtSize } from "../../lib/format";
import { CropPreviews } from "./CropPreviews";
import { CoverRows, FormatRows } from "./CropRows";
import type { CrCtx } from "./cropCtx";

export function CropRight({ pg }: { pg: CrCtx }) {
  const { busy, format, info, p, render, short, smallCard, smallLeft, tag } = pg;
  return (
    <>
      <div
        className={short ? undefined : "cropright"}
        style={
          {
            flex: 1,
            display: "flex",
            flexDirection: "column",
            gap: 12,
            minWidth: 0,
            alignSelf: "stretch",
            position: "relative",
            ...(short ? { borderLeft: "1px solid var(--line)", paddingLeft: 11 } : { paddingLeft: 12 }),
          } as React.CSSProperties
        }
      >
        <div style={{ fontWeight: 600, fontSize: 14 }}>ตัวอย่างหลังครอป</div>
        <CropPreviews pg={pg} />
        <CoverRows pg={pg} />
        <FormatRows pg={pg} />
        {/* รูปที่แนบใน MKV ตรง ๆ ไม่ได้ บอกตรงจุดที่เลือกชนิดไฟล์ หน้าหลักแจ้งแค่สั้น ๆ (BUGS ข้อ 55 พี่กันสั่ง 12 พ.ย. 2569 "หน้านั้นก็บอกด้วยสิ ว่าเเนบ mkv ไม่ได้") */}
        {/* กล่องเตือนสีเหลืองแบบกล่องปกไม่เต็มช่อง (พี่กันถาม "เตือน สีเหลืองไหม") · เนื้อความแถวเดียว กว้าง 300 จาก 368 จุดที่จอเล็ก ไม่ถ่าง (เดิมยาว 427 จุด ตกบรรทัดแล้วบรรทัดบนถ่าง) */}
        {!p.link && !info.attachable && (
          <div className="stat warn" style={{ marginTop: -6, marginBottom: 6, padding: "6px 10px" }} data-convnote>
            <CardIcon kind="warn" />
            <div>
              <b>{`รูป .${info.ext} แนบใน MKV ตรง ๆ ไม่ได้`}</b>
              <Phr>{`แปลงเป็น ${format.toUpperCase()} ตามที่เลือกก่อนแนบ  และรูปเดิมไม่ถูกแก้`}</Phr>
            </div>
          </div>
        )}
        <div className="small" data-size>
          {render ? (
            <>
              ได้รูปขนาด{" "}
              <span className="nw">
                {render.width} × {render.height} px
              </span>{" "}
              ไฟล์ {format.toUpperCase()} ราว <span className="nw">{fmtSize(render.bytes)}</span>
              {busy ? " กำลังคิดใหม่…" : ""}
            </>
          ) : (
            "กำลังคิดขนาดไฟล์…"
          )}
          {/* รูปที่ต้องแปลงมีกล่องเตือนข้างบนบอกแล้ว ไม่พูดซ้ำตรงนี้ (เดิมซ้ำกันสองที่) */}
          {!short && (p.link || !tag) && <br />}
          {short ? null : p.link ? <Phr>{"ยังไม่เขียนไฟล์ รูปเดิมไม่ถูกแก้"}</Phr> : tag ? null : "รูปเดิมในเครื่องไม่ถูกแก้"}
        </div>
        {!smallLeft && smallCard}
      </div>
    </>
  );
}
