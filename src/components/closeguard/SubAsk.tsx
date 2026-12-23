/* ซับในหน้าแก้ซับแก้แล้วยังไม่บันทึกตอนกดปิดโปรแกรม (แผนหน้าแก้ซับ ขั้น 2) · แยกจาก CloseGuard.tsx (BUGS ข้อ 1069) */
import { useState } from "react";
import { autosaveStrict, requestSave } from "../../lib/subEdit";
import Dialog from "../Dialog";
import { IbSave } from "../icons";
import { flushPad } from "../subedit/PadView";
import { CardIcon, Keep } from "../ui";
import { closeNow } from "./closeNow";
import { useFailed } from "./useFailed";

type Props = {
  open: boolean;
  /** ชื่อไฟล์ที่แก้ */
  name: string | null;
  /** กดปิดโปรแกรมครั้งที่เท่าไหร่ กดใหม่แล้วข้อผิดพลาดของรอบก่อนหายไป */
  asked: number;
  onDone: () => void;
  onGoSub: () => void;
};

export default function SubAsk({ open, name, asked, onDone, onGoSub }: Props) {
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useFailed(asked);

  const saveAndClose = async () => {
    if (saving) return;
    setSaving(true);
    setFailed(null);
    const ok = await requestSave();
    setSaving(false);
    // ยังไม่มีหน้าแก้ซับ หรือต้องเลือกชื่อไฟล์ใหม่ (ซับในหนัง) ไปหน้าแก้ซับให้บันทึกเอง
    // ต้องเลือกทางต่อ (ซับในหนัง เปลี่ยนชนิด ไฟล์ถูกแก้จากที่อื่น) พาไปหน้าแก้ซับให้เห็นหน้าต่างถาม ไม่ใช่บันทึกล้ม (F17)
    if (ok === null || ok === "choose") {
      onDone();
      onGoSub();
      return;
    }
    if (!ok) {
      setFailed("บันทึกไม่สำเร็จ ยังไม่ปิดโปรแกรม ดูเหตุผลที่หน้าซับไตเติล");
      return;
    }
    onDone();
    closeNow();
  };

  const closeWithoutSave = async () => {
    // เก็บฉบับบันทึกอัตโนมัติล่าสุดก่อนปิด เปิดคืนได้จากหน้าซับไตเติล · ที่พิมพ์ค้างใน notepad ลงเอกสารก่อน (F8)
    // เก็บไม่ได้ ยังไม่ปิด บอกเหตุผล ไม่งั้นที่แก้หายโดยไม่มีฉบับให้เปิดคืน (F7)
    try {
      await flushPad();
      await autosaveStrict();
    } catch (e) {
      setFailed(`${e instanceof Error ? e.message : String(e)} ยังไม่ปิดโปรแกรม`);
      return;
    }
    onDone();
    closeNow();
  };

  return (
    <Dialog
      open={open}
      onClose={() => {
        if (!saving) onDone();
      }}
      kind="work"
      confirm
      width={560}
      title={<span data-closesub>ซับยังไม่ได้บันทึก</span>}
      actions={
        saving ? (
          <button type="button" className="btn btn-wait" aria-disabled="true" data-closesub-saving>
            <Keep all={["กำลังบันทึก…", "บันทึกแล้วปิด"]}>กำลังบันทึก…</Keep>
          </button>
        ) : (
          <>
            <button type="button" className="btn btn-ghost" data-closesub-skip onClick={() => void closeWithoutSave()}>
              ปิดโดยไม่บันทึก
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              data-closesub-back
              onClick={() => {
                onDone();
                onGoSub();
              }}
            >
              กลับไปดูก่อน
            </button>
            <button type="button" className="btn btn-main" data-closesub-ok onClick={() => void saveAndClose()}>
              <IbSave size={15} />
              <Keep all={["กำลังบันทึก…", "บันทึกแล้วปิด"]}>บันทึกแล้วปิด</Keep>
            </button>
          </>
        )
      }
    >
      <div className="small closeask gap" data-closesub-name>
        แก้ <b>{name}</b> ไปแล้ว แต่ยังไม่ได้บันทึกลงไฟล์
      </div>
      <div className="stat info closeask-note">
        <CardIcon kind="info" />
        <div>ถ้าปิดโดยไม่บันทึก โปรแกรมเก็บฉบับบันทึกอัตโนมัติไว้ให้ เปิดคืนได้จากหน้าซับไตเติล</div>
      </div>
      {failed && (
        <div className="hint e closeask-failed" role="alert" data-closesub-failed>
          {failed}
        </div>
      )}
    </Dialog>
  );
}
