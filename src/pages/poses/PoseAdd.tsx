/* เพิ่มท่าที่ไม่มีในรายชื่อ (BUGS ข้อ 1232 · แผนใหญ่ข้อ 1.8) */
import { useState } from "react";
import { IcClose, IcPlus } from "../../components/icons";
import Dialog from "../../components/Dialog";
import ThaiInput from "../../components/ThaiInput";
import { editPoses } from "../../lib/poses/poseBook";

export default function PoseAdd({ onClose, onAdded }: { onClose: () => void; onAdded: (name: string) => void }) {
  const [name, setName] = useState(""),
    [means, setMeans] = useState(""),
    [busy, setBusy] = useState(false),
    [why, setWhy] = useState<string | null>(null),
    empty = !name.trim();
  const add = async () => {
    if (empty || busy) return;
    setBusy(true);
    try {
      await editPoses({ kind: "add", name, means });
      onAdded(name.replaceAll("/", " ").trim().replace(/\s+/g, " "));
    } catch (e) {
      setWhy(String(e).replace(/^Error: /, ""));
      setBusy(false);
    }
  };
  return (
    <Dialog
      open
      onClose={onClose}
      title="เพิ่มท่า"
      width={420}
      actions={
        <>
          <button
            type="button"
            className={"btn btn-sm " + (empty ? "btn-wait" : "btn-main")}
            aria-disabled={empty || busy || undefined}
            title={empty ? "พิมพ์ชื่อท่าก่อน" : undefined}
            onClick={() => void add()}
            data-ps-add-ok
          >
            {busy ? <span className="spinner" /> : <IcPlus size={14} />}
            เพิ่มท่านี้
          </button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>
            <IcClose size={12} />
            ยกเลิก
          </button>
        </>
      }
    >
      <div className="ps-form">
        <label>
          ชื่อท่า
          <ThaiInput
            value={name}
            onChange={setName}
            label="ชื่อท่า"
            placeholder="เช่น Wheelbarrow"
            autoFocus
            inputProps={{ "data-ps-add-name": "" }}
          />
        </label>
        <label>
          คำอธิบายสั้น ๆ
          <ThaiInput value={means} onChange={setMeans} label="คำอธิบายสั้น ๆ" placeholder="ไม่ใส่ก็ได้" />
        </label>
        {why && (
          <p className="ps-why" role="alert">
            {why}
          </p>
        )}
      </div>
    </Dialog>
  );
}
