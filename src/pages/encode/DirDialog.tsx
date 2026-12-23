/* เลือกโฟลเดอร์เก็บไฟล์ใหม่ ทุกไดรฟ์พร้อมที่ว่าง (BUGS ข้อ 1069 · รายงานข้อ 18.7.6)
   ครั้งแรกถามตอนกดเริ่ม เลือกแล้วจำไว้และเริ่มต่อให้เลย ครั้งต่อไปเปลี่ยนได้จากแถบบน */
import { useState } from "react";
import Dialog from "../../components/Dialog";
import { IbCross, IbPlay, IbTick, IcFolder, IcInfo } from "../../components/icons";
import { Phr, Skel } from "../../components/ui";
import type { EncodeDrive } from "../../lib/api";
import { LOW_FREE, driveName } from "../../lib/drives";
import { fmtSize } from "../../lib/format";
import { pickOutFolder } from "./pick";
import type { EncodePg } from "./useEncodePage";
import { IcDrive } from "../../components/icons/encode";
import { titled } from "./marks";

const folderIn = (d: EncodeDrive) => `${d.root.replace(/\\+$/, "")}\\Medikammer Encode`;

export default function DirDialog({ pg, start }: { pg: EncodePg; start?: { ids?: string[] } }) {
  const { set, saveSet, setDlg, drives, acts } = pg,
    list = drives.data ?? [],
    roomy = list.reduce<EncodeDrive | null>((a, b) => (!a || b.free > a.free ? b : a), null);
  /** null คือยังไม่ได้แตะ ใช้ที่ตั้งไว้ ไม่มีใช้ไดรฟ์ที่ว่างที่สุด */
  const [picked, setPicked] = useState<string | null>(null),
    [busy, setBusy] = useState(false);
  const dir = picked ?? (set.dir || (roomy ? folderIn(roomy) : "")),
    other = !!dir && !list.some((d) => folderIn(d) === dir),
    why = !dir ? "เลือกโฟลเดอร์ก่อน" : busy ? "กำลังบันทึก" : null;
  const go = async () => {
    if (why) return;
    setBusy(true);
    const ok = await saveSet({ dir });
    setBusy(false);
    if (!ok) return;
    setDlg(null);
    if (start) await acts.start(start.ids);
  };
  return (
    <Dialog
      open
      width={560}
      onClose={() => !busy && setDlg(null)}
      title={titled(<IcFolder size={17} />, "เก็บไฟล์ใหม่ไว้ที่ไหน")}
      actions={
        <>
          <button type="button" className="btn btn-ghost" onClick={() => !busy && setDlg(null)}>
            <IbCross size={14} />
            ยกเลิก
          </button>
          <button
            type="button"
            className={"btn " + (why ? "btn-wait" : "btn-main")}
            aria-disabled={!!why || undefined}
            title={why ?? undefined}
            onClick={() => void go()}
            data-enc-dirok
          >
            {start ? <IbPlay size={14} /> : <IbTick size={14} />}
            {start ? "ใช้ที่นี่แล้วเริ่มเลย" : "ใช้ที่นี่"}
          </button>
        </>
      }
    >
      <div className="enc-dlg" data-enc-dlg="dir">
        <p className="small">
          <Phr>ถามครั้งเดียวแล้วจำไว้ เปลี่ยนได้ทุกเมื่อจากแถบบนของหน้านี้ ไฟล์ต้นฉบับอยู่ที่เดิม</Phr>
        </p>
        {drives.error && <p className="enc-dlgbad">อ่านรายชื่อไดรฟ์ไม่ได้ เลือกโฟลเดอร์เองได้</p>}
        <div className="enc-drives" role="radiogroup" aria-label="ไดรฟ์">
          {!drives.data && !drives.error && [1, 2].map((k) => <Skel key={k} w="100%" h={56} r={10} />)}
          {list.map((d) => (
            <DriveRow
              key={d.root}
              d={d}
              on={dir === folderIn(d)}
              best={d === roomy}
              onPick={() => setPicked(folderIn(d))}
            />
          ))}
          {other && (
            <div className="enc-drive on" role="radio" aria-checked="true" data-enc-dirnow>
              <span className="radio on" />
              <IcFolder size={18} />
              <span className="enc-drive-n">
                <b className="brk">{dir}</b>
              </span>
            </div>
          )}
        </div>
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          onClick={async () => {
            const p = await pickOutFolder();
            if (p) setPicked(p);
          }}
          data-enc-dirother
        >
          <IcFolder size={15} />
          เลือกโฟลเดอร์อื่น
        </button>
      </div>
    </Dialog>
  );
}

function DriveRow({ d, on, best, onPick }: { d: EncodeDrive; on: boolean; best: boolean; onPick: () => void }) {
  return (
    <button
      type="button"
      className={"enc-drive" + (on ? " on" : "")}
      role="radio"
      aria-checked={on}
      onClick={onPick}
      data-enc-drive={d.root}
    >
      <span className={"radio" + (on ? " on" : "")} />
      <IcDrive size={18} />
      <span className="enc-drive-n">
        <b>{driveName(d.root)}</b>
        <small>{folderIn(d)}</small>
      </span>
      {best && (
        <span className="encpill ok">
          <IbTick size={12} />
          ว่างที่สุด
        </span>
      )}
      {d.app && (
        <span className="encpill wait">
          <IcInfo size={12} />
          โปรแกรมอยู่ไดรฟ์นี้
        </span>
      )}
      <span className={"enc-drive-s" + (d.total && d.free / d.total < LOW_FREE ? " low" : "")}>
        <span>
          ว่าง <b>{fmtSize(d.free)}</b> จาก {fmtSize(d.total)}
        </span>
        <progress max={d.total || 1} value={d.total - d.free} aria-label={`ใช้ไป ${fmtSize(d.total - d.free)}`} />
      </span>
    </button>
  );
}
