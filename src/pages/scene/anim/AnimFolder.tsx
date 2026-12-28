/* เลือกโฟลเดอร์ที่เก็บภาพเคลื่อนไหว (BUGS ข้อ 1360) · จำไว้ใช้กับทุกเรื่อง แต่ละเรื่องยังได้โฟลเดอร์ย่อยของตัวเอง
   ค่าเดียวกับที่ฝั่ง Rust ใช้ตอนบันทึก (settings.anim.dir) ที่อยู่บนจอจึงตรงกับไฟล์จริง */
import { IbUndo, IcFolder } from "../../../components/icons";
import { pickFolder } from "../../../lib/api";
import { useSettings } from "../../../lib/settings";

export default function AnimFolder() {
  const { settings, update } = useSettings(),
    own = settings?.anim?.dir ?? "";
  const pick = async () => {
    const dir = await pickFolder("เลือกโฟลเดอร์ที่เก็บภาพเคลื่อนไหว");
    if (dir) await update({ anim: { ...settings?.anim, dir } });
  };
  return (
    <>
      {own && (
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          title="กลับไปเก็บที่เดียวกับภาพเฟรม"
          onClick={() => void update({ anim: { ...settings?.anim, dir: "" } })}
          data-an-dir-reset
        >
          <IbUndo size={13} />
          ที่เดิม
        </button>
      )}
      <button
        type="button"
        className="btn btn-ghost btn-sm"
        title="เลือกโฟลเดอร์ใหม่ จำไว้ใช้ครั้งต่อไปด้วย"
        onClick={() => void pick()}
        data-an-dir
      >
        <IcFolder size={15} />
        เลือกโฟลเดอร์
      </button>
    </>
  );
}
