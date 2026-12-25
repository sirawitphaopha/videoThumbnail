/* ช่องแก้ข้อความใต้ตารางของหน้า OCR แบบเปล่า โครงเดียวกับ EditArea ใน OcrTable.tsx แต่ยังไม่มีภาพ ปุ่มทุกปุ่มกดไม่ได้พร้อมเหตุผล
   (BUGS ข้อ 261.7 พี่กันสั่ง "เอาโครงอื่นๆกลับมาหน่อย" หลังหน้า OCR แบบเปล่าเหลือแค่ตารางกับแถบล่าง) */
import Dropdown from "../../components/Dropdown";
import { Switch } from "../../components/ui";
import { IbBold, IbItalic, IbPencil, IbTick, IbTrash, IcPaste, IcSearch } from "../../components/icons";

const WHY = "ยังไม่มีภาพ";

export function EmptyEdit() {
  const off = (label: string, icon: React.ReactNode, text?: string, cls = "btn-sm ocr-ic") => (
    <button
      type="button"
      className={"btn btn-wait " + cls}
      aria-disabled="true"
      aria-label={label}
      title={`${label} ${WHY}`}
    >
      {icon}
      {text}
    </button>
  );
  return (
    <div className="ocr-edit" data-ocr-edit data-ocr-edit-empty>
      <div className="ocr-editl">
        <div className="ocr-edhead">
          <b>ภาพ</b>
          <span style={{ flex: 1 }} />
          <label className="sv-frame off" title={WHY}>
            <Switch on={false} onChange={() => {}} label="ภาพจากหนังข้างหลังซับ" />
            <span>ภาพหนัง</span>
          </label>
        </div>
        <div className="ocr-screen" style={{ aspectRatio: "16 / 9" }} data-ocr-screen-empty />
      </div>
      <div className="ocr-editm">
        <div className="ocr-edhead">
          <b>ข้อความ</b>
          <span style={{ flex: 1 }} />
          {off("ตัวหนา", <IbBold size={14} />)}
          {off("ตัวเอียง", <IbItalic size={14} />)}
          {off("ตรวจบรรทัด", <IcSearch size={14} />, "ตรวจบรรทัด", "btn-sm")}
          {off("เติมข้อความจากคลิปบอร์ด", <IcPaste size={14} />)}
          {off("ลบบรรทัด", <IbTrash size={14} />)}
        </div>
        <textarea className="inp ocr-ta" value="" disabled placeholder="ยังไม่มีภาพให้อ่าน" readOnly />
      </div>
      <div className="ocr-editr">
        <div className="ocr-edhead">
          <b>รายการ</b>
          <Dropdown
            label="รายการ"
            value="flag"
            onChange={() => {}}
            stretch
            options={[
              { value: "flag", label: "จุดที่ต้องตรวจ 0 จุด" },
              { value: "word", label: "คำที่ไม่รู้จัก 0 คำ" },
              { value: "fix", label: "ที่ตัวแก้คำแก้ให้ 0 จุด" },
              { value: "guess", label: "คำที่เดา 0 คำ" },
            ]}
          />
        </div>
        <div className="ocr-elist" data-ocr-list="flag" />
        <div className="ocr-eact">
          {off("สอนตัวอักษร", <IbPencil size={15} />, "สอนตัวอักษร", "ocr-w2")}
          {off("ถูกแล้ว", <IbTick size={15} />, "ถูกแล้ว", "ocr-w2")}
        </div>
      </div>
    </div>
  );
}
