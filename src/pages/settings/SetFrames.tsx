/* หัวข้อเฟรมในหน้าตั้งค่า ภาพเฟรมที่บันทึกจากหน้าเฟรมกับหน้าดูหนัง (BUGS ข้อ 170 ขั้น 8 · ROADMAP 28.15 28.17)
   ชนิดไฟล์ PNG ตั้งต้น เปลี่ยนเป็น JPG WebP HEIC TIFF ได้ ตามตัวแปลงเดียวกับรูปกราฟ · ที่เก็บ โฟลเดอร์ย่อย <ชื่อหนัง> frames ข้างไฟล์หนัง (ตั้งต้น)
   หรือในโฟลเดอร์ที่เลือก แยกโฟลเดอร์ละเรื่องเหมือนกัน · ค่าเก็บในไฟล์ตั้งค่า (store.rs frame_img) */
import InfoTip from "../../components/InfoTip";
import { Phr, Range, Seg } from "../../components/ui";
import { IcFolder } from "../../components/icons";
import { FRAME_IMG_DEFAULT, pickFolder, type FrameImg } from "../../lib/api";
import { useSettings } from "../../lib/settings";
import type { Tip } from "../../lib/codecAdv";
import type { SetOpen } from "./setCtx";

const FMT_TIP: Tip = { w: "ชนิดไฟล์ของภาพเฟรมที่บันทึก ภาพเล็กกับภาพขยายบนจอไม่เปลี่ยนตามค่านี้", o: [
  ["PNG", "ไม่เสียคุณภาพ ภาพตรงกับเฟรมในหนังทุกจุด", "ภาพเหมือนต้นฉบับ", "ไฟล์ใหญ่ ภาพ 1080p ราว 2 ถึง 4 MB"],
  ["JPG", "บีบแบบเสียคุณภาพตามที่ตั้ง", "ไฟล์เล็ก เปิดได้ทุกที่", "ขอบตัวหนังสือกับพื้นเรียบอาจมีรอยบีบ"],
  ["WebP", "บีบแบบไม่เสียคุณภาพ", "เล็กกว่า PNG", "โปรแกรมเก่าบางตัวเปิดไม่ได้"],
  ["HEIC", "บีบแบบเสียคุณภาพตามที่ตั้ง", "เล็กกว่า JPG ที่คุณภาพเท่ากัน", "Windows ต้องมีส่วนขยาย HEIF จึงเปิดดูได้"],
  ["TIFF", "ไม่เสียคุณภาพ", "โปรแกรมแต่งภาพรับได้หมด", "ไฟล์ใหญ่ที่สุด"],
] };

export default function SetFrames({ pg }: { pg: SetOpen }) {
  const { sec } = pg;
  const { settings, update } = useSettings();
  const fi: FrameImg = { ...FRAME_IMG_DEFAULT, ...(settings?.frameImg ?? {}) };
  const up = (p: Partial<FrameImg>) => void update({ frameImg: { ...fi, ...p } });
  const lossy = fi.format === "jpg" || fi.format === "heic";
  const pickDir = async () => { const d = await pickFolder("เลือกโฟลเดอร์เก็บภาพเฟรม"); if (d) up({ dirMode: "folder", dir: d }); };
  return (
    <div className="setcard" data-setcard="frames" hidden={sec !== "frames"}>
      <h3>เฟรม</h3>
      <div className="small" style={{ marginBottom: 6 }}><Phr>ภาพที่บันทึกจากหน้าเฟรมกับหน้าดูหนัง ชื่อไฟล์บอกชื่อหนัง เวลา และเลขเฟรม เฟรมที่บันทึกไว้แล้วโปรแกรมไม่บันทึกซ้ำ</Phr></div>
      <div className="setrow" data-frames-row="format"><div className="lbl">ชนิดไฟล์<span className="small"><Phr>PNG ไม่เสียคุณภาพจึงเป็นค่าตั้งต้น เมนูคลิกขวาบอกชนิดที่ตั้งไว้</Phr></span></div>
        <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}><Seg small label="ชนิดไฟล์ภาพเฟรม" value={fi.format} onChange={(format) => up({ format })}
          options={[{ value: "png", label: "PNG" }, { value: "jpg", label: "JPG" }, { value: "webp", label: "WebP" }, { value: "heic", label: "HEIC" }, { value: "tiff", label: "TIFF" }]} /><InfoTip title="ชนิดไฟล์ภาพเฟรม" tip={FMT_TIP} /></span></div>
      <div className="setrow" data-frames-row="quality"><div className="lbl">คุณภาพ<span className="small"><Phr>{lossy ? "ใช้กับ JPG และ HEIC ยิ่งสูงภาพยิ่งใกล้ต้นฉบับแต่ไฟล์ใหญ่ขึ้น" : "ใช้กับ JPG และ HEIC เท่านั้น ชนิดที่เลือกอยู่ไม่เสียคุณภาพ"}</Phr></span></div>
        <span style={{ minWidth: 260, opacity: lossy ? 1 : 0.5 }} title={lossy ? undefined : "ชนิดที่เลือกอยู่ไม่เสียคุณภาพ ไม่ต้องตั้งคุณภาพ"}><Range value={fi.quality} min={50} max={100} onChange={(quality) => { if (lossy) up({ quality }); }} label="คุณภาพภาพเฟรม" format={(v) => `${v}%`} /></span></div>
      <div className="setrow" data-frames-row="dir"><div className="lbl">ที่เก็บ<span className="small"><Phr>{fi.dirMode === "folder" && fi.dir ? `โฟลเดอร์ ${fi.dir} แล้วแยกโฟลเดอร์ย่อยละเรื่อง` : "โฟลเดอร์ย่อยชื่อหนังตามด้วย frames ข้างไฟล์หนัง"}</Phr></span></div>
        <span style={{ display: "inline-flex", gap: 6 }}>
          <Seg small label="ที่เก็บภาพเฟรม" value={fi.dirMode === "folder" && fi.dir ? "folder" : "beside"} onChange={(v) => { if (v === "beside") up({ dirMode: "beside" }); else if (fi.dir) up({ dirMode: "folder" }); else void pickDir(); }}
            options={[{ value: "beside", label: "ข้างไฟล์หนัง" }, { value: "folder", label: "โฟลเดอร์ที่เลือก" }]} />
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => void pickDir()} data-frames-pick><IcFolder size={15} />เลือกโฟลเดอร์</button>
        </span></div>
    </div>
  );
}
