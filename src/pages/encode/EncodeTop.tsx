/* แถบบนของหน้า encode ปุ่มเพิ่มไฟล์ และที่เก็บไฟล์ใหม่พร้อมที่ว่าง (BUGS ข้อ 1069) */
import { IbPencil, IcFile, IcFolder } from "../../components/icons";
import { LOW_FREE } from "../../lib/drives";
import { fmtSize } from "../../lib/format";
import { pickVideoFolders, pickVideos } from "./pick";
import type { EncodePg } from "./useEncodePage";
import { IcDisc, IcDrive, IcFound, IcRobot } from "../../components/icons/encode";

export default function EncodeTop({ pg }: { pg: EncodePg }) {
  const { acts, broken, drive, drives, set, setDlg } = pg;
  const adding = acts.busy === "add",
    low = !!drive?.total && drive.free / drive.total < LOW_FREE,
    why = broken ? "อ่านคิวที่จำไว้ไม่ได้ จึงเพิ่มไฟล์ไม่ได้" : adding ? "กำลังเพิ่มไฟล์" : undefined;
  const add = async (pick: () => Promise<string[]>) => {
    if (!why) await pg.bring(await pick());
  };
  return (
    <div className="enc-top">
      <button
        type="button"
        className={"btn btn-sm " + (why ? "btn-wait" : "btn-main")}
        aria-disabled={!!why || undefined}
        title={why ?? "เลือกได้หลายไฟล์ หรือลากมาวางในหน้านี้"}
        onClick={() => void add(pickVideos)}
        data-enc-add
      >
        <IcFile size={15} />
        เพิ่มไฟล์
      </button>
      <button
        type="button"
        className={"btn btn-sm " + (why ? "btn-wait" : "btn-ghost")}
        aria-disabled={!!why || undefined}
        title={why ?? "เอาไฟล์วิดีโอทุกไฟล์ในโฟลเดอร์"}
        onClick={() => void add(pickVideoFolders)}
        data-enc-addir
      >
        <IcFolder size={15} />
        เพิ่มโฟลเดอร์
      </button>
      <button
        type="button"
        className={"btn btn-sm " + (why ? "btn-wait" : "btn-ghost")}
        aria-disabled={!!why || undefined}
        title={why ?? "โฟลเดอร์ Blu-ray DVD หรือไฟล์ ISO"}
        onClick={() => !why && setDlg({ kind: "disc" })}
        data-disc-open
      >
        <IcDisc size={15} />
        จากแผ่น
      </button>
      <button
        type="button"
        className={"btn btn-sm " + (why ? "btn-wait" : "btn-ghost")}
        aria-disabled={!!why || undefined}
        title={why ?? "ไล่หนังในคลัง บอกเรื่องที่แปลงแล้วน่าจะได้ที่คืนมาก"}
        onClick={() => !why && setDlg({ kind: "worth" })}
        data-worth-open
      >
        <IcFound size={15} />
        หาเรื่องที่คุ้ม
      </button>
      <button
        type="button"
        className="btn btn-sm btn-ghost"
        title="เฝ้าโฟลเดอร์ เรียกคำสั่งเมื่อเสร็จ ตั้งชื่อไฟล์ และสั่งจากบรรทัดคำสั่ง"
        onClick={() => setDlg({ kind: "auto" })}
        data-auto-open
      >
        <IcRobot size={15} />
        อัตโนมัติ
      </button>
      <div className="enc-dir">
        <span className="enc-dir-k enc-iconed">
          <IcDrive size={15} />
          เก็บไฟล์ใหม่ที่
        </span>
        <span
          className="enc-dir-p"
          data-elip
          data-enc-dir
          data-none={set.dir ? undefined : ""}
          title={set.dir || undefined}
        >
          {set.dir || "ยังไม่ได้เลือกโฟลเดอร์"}
        </span>
        {set.dir && (
          <span className={"enc-free" + (low ? " low" : "")} data-enc-free title={drives.error ?? undefined}>
            {drive ? `ว่าง ${fmtSize(drive.free)}` : "ว่าง —"}
          </span>
        )}
        <button
          type="button"
          className={"btn btn-sm " + (set.dir ? "btn-ghost" : "btn-ok")}
          onClick={() => setDlg({ kind: "dir" })}
          data-enc-dirpick
        >
          {set.dir ? <IbPencil size={14} /> : <IcFolder size={15} />}
          {set.dir ? "เปลี่ยน" : "เลือกโฟลเดอร์"}
        </button>
      </div>
    </div>
  );
}
