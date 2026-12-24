/* ถามก่อนเอาตัวเข้ารหัสออกจากรายชื่อ บอกว่าเรื่องในคิวเรื่องไหนใช้ตัวนี้อยู่ (แผน encode ชั้น 3.2)
   โปรแกรมไม่สลับเรื่องพวกนั้นไปใช้ตัวอื่นเอง จึงเริ่มไม่ได้จนกว่าจะเลือกตัวใหม่ */
import { useState } from "react";
import Dialog from "../../../components/Dialog";
import { IbCross, IbTrash } from "../../../components/icons";
import { Phr } from "../../../components/ui";
import type { EncoderExe } from "../../../lib/api";
import { exeTitle } from "../../../lib/encode/exeList";
import { useEncodeQueue } from "../../../lib/encode/queue";

type Props = { exe: EncoderExe; isDefault: boolean; go: () => Promise<void>; close: () => void };
export default function ExeRemove({ exe, isDefault, go, close }: Props) {
  const [busy, setBusy] = useState(false),
    using = (useEncodeQueue().queue?.items ?? []).filter((x) => x.state !== "done" && x.job.spec.video.exe === exe.id),
    leave = () => !busy && close();
  return (
    <Dialog
      open
      confirm
      splitActions
      width={520}
      onClose={leave}
      title={
        <span className="ex-askt">
          <IbTrash size={17} />
          เอา {exe.name} ออกจากรายชื่อ
        </span>
      }
      actions={
        <>
          <button
            type="button"
            className="btn btn-danger"
            aria-disabled={busy || undefined}
            onClick={() => {
              if (busy) return;
              setBusy(true);
              void go();
            }}
            data-ex-remove-go
          >
            <IbTrash size={15} />
            {busy ? "กำลังเอาออก…" : "เอาออก"}
          </button>
          <button type="button" className="btn btn-ghost" aria-disabled={busy || undefined} onClick={leave}>
            <IbCross size={14} />
            ยกเลิก
          </button>
        </>
      }
    >
      <div className="ex-ask" data-ex-ask>
        <p>
          <Phr>{`${exeTitle(exe)} จะหายจากรายชื่อ\nไฟล์ในเครื่องยังอยู่ เพิ่มกลับเมื่อไหร่ก็ได้`}</Phr>
        </p>
        {isDefault && (
          <p>
            <Phr>ตัวนี้เป็นค่าตั้งต้นอยู่ เอาออกแล้วไฟล์ที่เพิ่มใหม่ใช้ ffmpeg ที่แนบมา</Phr>
          </p>
        )}
        {using.length > 0 && (
          <p data-ex-using={using.length}>
            <Phr>{`ในคิวมี ${using.length} เรื่องเลือกตัวนี้ไว้ จะเริ่มไม่ได้จนกว่าจะเลือกตัวอื่นให้เรื่องนั้น`}</Phr>
          </p>
        )}
      </div>
    </Dialog>
  );
}
