/* การ์ดโฟลเดอร์หนัง การ์ดใส่โปสเตอร์อยู่ SetPosterCard
   แยกจาก SettingsPage.tsx ตอนจัดโครงไฟล์ตามความหมาย (BUGS ข้อ 155 ขั้น 8) เนื้อโค้ดยกมาทั้งก้อน */
import SecCard from "./SecCard";
import { IcFolder, IbTrash } from "../../components/icons";
import { CardIcon, Phr, Skel, Switch } from "../../components/ui";
import { fmtSize } from "../../lib/format";
import { driveName, freePct, isLow } from "../../lib/drives";
import { FolderIcon } from "./data";
import type { SetOpen } from "./setCtx";
import { SnapshotRow } from "./SetBackups";
import SetPosterCard from "./SetPosterCard";
import SkippedFiles from "./SkippedFiles";

export default function SetCardsFiles({ pg }: { pg: SetOpen }) {
  const { addFolder, countOf, drives, folderCount, sec, set, setRemoving } = pg;
  const settings = pg.settings!;
  return (
    <>
      {/* ---------- โฟลเดอร์หนัง ---------- */}
      <SecCard id="folders" sec={sec}>
        <h3>โฟลเดอร์หนัง</h3>
        <div className="small">
          <Phr>โปรแกรมอ่านหนังจากโฟลเดอร์ในรายการนี้มาขึ้นชั้น</Phr>
        </div>
        {settings.folders.map((f) => {
          const st = countOf(f);
          return (
            <div key={f} className="folder" data-folder={f}>
              <FolderIcon />
              <div className="grow" style={{ wordBreak: "break-all" }}>
                {f}
                <span className="small" style={{ display: "block" }} data-folder-count>
                  {st && !st.ok ? (
                    <span style={{ color: "var(--bad-ink)" }}>หาโฟลเดอร์ไม่เจอ ไดรฟ์อาจถอดออกอยู่</span>
                  ) : (
                    <span className="nw">
                      {folderCount(f, st) ?? "—"}
                      {folderCount(f, st) != null && " เรื่อง"}
                      <SkippedFiles skipped={st?.skipped} />
                    </span>
                  )}
                </span>
              </div>
              <button type="button" className="btn btn-bad btn-sm" onClick={() => setRemoving(f)} data-removefolder>
                <IbTrash size={15} />
                เอาออกจากชั้น
              </button>
            </div>
          );
        })}
        <div className="small" style={{ margin: "8px 0 10px" }}>
          <Phr>เอาออกจากชั้นแล้วไฟล์ในเครื่องยังอยู่ครบ ไม่ถูกลบ</Phr>
        </div>
        <button type="button" className="btn btn-ghost btn-sm" onClick={addFolder} data-addfolder>
          <IcFolder size={15} />
          เพิ่มโฟลเดอร์
        </button>
        {/* ความจุไดรฟ์ (BUGS ข้อ 88 พี่กันแทรก 13 พ.ย. 2569 "เเสดงความจุของไดรฟ์ที่โฟลเดอร์หนังใช้อยู่ด้วย") · ไดรฟ์ของโปรแกรมรวมด้วย เพราะบันทึกค่าตั้งไม่ได้ตอนไดรฟ์นั้นเต็ม */}
        {/* คำอธิบายเป็นตัวเล็กใต้หัวข้อแบบแถวอื่นในหน้าตั้งค่า ไม่ซ่อนใน ⓘ (พี่กันทัก 13 พ.ย. 2569 "ปกติ หน้าตั้งค่า พวกคำอธิบาย มันอยู่ใต้หัวข้อนี่นา") */}
        <h4 className="imghead" style={{ marginTop: 16 }}>
          ความจุไดรฟ์
        </h4>
        <div className="small" style={{ marginBottom: 2 }}>
          <Phr>
            {"ไดรฟ์ที่โฟลเดอร์หนังอยู่ และไดรฟ์ที่ Medikammer เก็บค่าตั้ง คลังหนัง และภาพปก  ถ้าไดรฟ์ไหนเหลือที่ว่างไม่ถึง 10% ชั้นวางจะเตือน"}
          </Phr>
        </div>
        <div data-drives>
          {drives.list == null ? (
            drives.failed ? (
              <div className="small" data-drives-bad>
                <span style={{ color: "var(--bad-ink)" }}>อ่านความจุไดรฟ์ไม่ได้</span>{" "}
                <button type="button" className="latlink" onClick={drives.refresh}>
                  ลองอีกครั้ง
                </button>
              </div>
            ) : (
              <div aria-busy="true">
                <Skel w="55%" h={12} style={{ marginTop: 8 }} />
                <Skel w="100%" h={8} style={{ marginTop: 8 }} />
              </div>
            )
          ) : (
            drives.list.map((d) => {
              const low = isLow(d),
                used = Math.round(((d.total - d.free) / d.total) * 100);
              return (
                <div key={d.root} className={"drive" + (low ? " low" : "")} data-drive={d.root}>
                  <div className="drivehead">
                    <b>{driveName(d.root)}</b>
                    <span className="small">
                      ว่าง <span className="nw">{fmtSize(d.free)}</span> จาก{" "}
                      <span className="nw">{fmtSize(d.total)}</span>
                      {!low && (
                        <>
                          {" "}
                          เหลือ{" "}
                          <span className="nw" data-drive-pct>
                            {freePct(d)}
                          </span>
                        </>
                      )}
                    </span>
                    {low && (
                      <span className="drivewarn" data-drive-low title="ไดรฟ์ที่เหลือที่ว่างไม่ถึง 10% จะเตือนที่ชั้นวาง">
                        <CardIcon kind="warn" />
                        เหลือ {freePct(d)}
                      </span>
                    )}
                  </div>
                  <div className="drivebar" role="img" aria-label={`ใช้ไป ${used}%`}>
                    <i style={{ width: `${used}%` }} />
                  </div>
                  <div className="small">
                    <Phr>
                      {[
                        d.folders.length ? `มีโฟลเดอร์หนัง ${d.folders.length} โฟลเดอร์` : "",
                        d.app ? "Medikammer เก็บค่าตั้ง คลังหนัง และภาพปกไว้ที่ไดรฟ์นี้" : "",
                      ]
                        .filter(Boolean)
                        .join(" และ")}
                    </Phr>
                  </div>
                </div>
              );
            })
          )}
        </div>
        <div className="setrow setmain" style={{ marginTop: 10, borderTop: "1px solid var(--line)" }}>
          <div className="lbl">
            อ่านโฟลเดอร์ใหม่ทุกครั้งที่เปิดโปรแกรม
            <span className="small">
              <Phr>หนังที่โหลดมาเพิ่มจะขึ้นชั้นเอง</Phr>
            </span>
          </div>
          <Switch
            on={settings.rescanOnStart}
            onChange={(v) => set({ rescanOnStart: v })}
            label="อ่านโฟลเดอร์ใหม่ทุกครั้งที่เปิดโปรแกรม"
          />
        </div>
        {/* เฝ้าโฟลเดอร์หนัง (BUGS ข้อ 312.1 · ROADMAP 61.2) */}
        <div className="setrow" data-files-row="watch">
          <div className="lbl">
            เฝ้าโฟลเดอร์หนัง
            <span className="small">
              <Phr>มีหนังใหม่ ย้าย หรือลบ ชั้นวางอัปเดตเอง ไฟล์ที่กำลังคัดลอกรอให้เสร็จก่อน เฝ้าด้วย crate notify (ห้องสมุด Rust)</Phr>
            </span>
          </div>
          <Switch on={settings.watchFolders} onChange={(v) => set({ watchFolders: v })} label="เฝ้าโฟลเดอร์หนัง" />
        </div>
        {/* สำเนาคลังหนังหลายชั้น (BUGS ข้อ 482.5 485.4) */}
        <SnapshotRow settings={settings} set={set} shown={sec === "folders"} />
      </SecCard>

      <SetPosterCard pg={pg} />
    </>
  );
}
