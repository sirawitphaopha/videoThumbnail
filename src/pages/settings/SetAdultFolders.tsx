/* การ์ดโฟลเดอร์คลังหนังผู้ใหญ่ เพิ่ม เอาออก นับเรื่อง · แยกจาก SetAdult.tsx ก้อนเกิน 200 บรรทัด เนื้อเดิมไม่แก้ */
import { useMemo } from "react";
import "../../styles/jav-home.css";
import { IbTrash, IcFolder } from "../../components/icons";
import { pickFolder } from "../../lib/api";
import { scopeOf, scopeRules } from "../../lib/adultScope";
import { FolderIcon } from "./data";
import type { SetOpen } from "./setCtx";
import SkippedFiles from "./SkippedFiles";

export default function SetAdultFolders({ pg, tabs }: { pg: SetOpen; tabs: React.ReactNode }) {
  const { set, toast, scan, movies } = pg;
  const s = pg.settings!;
  const folders = s.adultFolders ?? [];
  // นับเรื่องที่อยู่ใต้โฟลเดอร์นี้และอยู่คลังหนังผู้ใหญ่จริง (BUGS ข้อ 365.1 · เดิมเทียบ root โฟลเดอร์ที่อยู่ข้างในโฟลเดอร์ปกตินับได้ 0)
  const rules = useMemo(() => scopeRules(s), [s]);
  // เตรียมที่อยู่ครั้งเดียวต่อคลังหนึ่งชุด เดิมทุกโฟลเดอร์แปลงที่อยู่ของทั้งคลังใหม่ทุกครั้งที่หน้านี้วาด (BUGS ข้อ 1450)
  const paths = useMemo(
    () => movies.filter((m) => scopeOf(m, rules) === "adult").map((m) => m.path.replace(/\//g, "\\").toLowerCase()),
    [movies, rules],
  );
  const countIn = (f: string) => {
    const k = f.replace(/\//g, "\\").replace(/\\+$/, "").toLowerCase() + "\\";
    return paths.filter((x) => x.startsWith(k)).length;
  };

  const addFolder = async () => {
    const picked = await pickFolder("เลือกโฟลเดอร์คลังหนังผู้ใหญ่");
    if (!picked) return;
    if (folders.some((x) => x.toLowerCase() === picked.toLowerCase())) {
      toast({ kind: "info", title: "มีโฟลเดอร์นี้อยู่แล้ว", detail: picked });
      return;
    }
    if (s.folders.some((x) => x.toLowerCase() === picked.toLowerCase())) {
      toast({ kind: "warn", title: "โฟลเดอร์นี้อยู่ในชั้นวางหนังปกติแล้ว", detail: "เลือกโฟลเดอร์ที่แยกกันเพื่อไม่ให้หนังปะปนกัน" });
      return;
    }
    await set({ adultFolders: [...folders, picked] });
    void scan();
  };

  const removeFolder = async (target: string) => {
    await set({ adultFolders: folders.filter((x) => x !== target) });
    void scan();
  };

  return (
    <div className="setcard">
      <h3>
        <span>โฟลเดอร์คลังหนังผู้ใหญ่</span>
        {tabs}
      </h3>
      <div className="small jhome-note">
        แยกโฟลเดอร์และข้อมูลออกจากชั้นวางหนังปกติโดยสิ้นเชิง หนังในโฟลเดอร์เหล่านี้จะขึ้นเฉพาะหน้าคลังหนังผู้ใหญ่
      </div>
      {folders.length === 0 ? (
        <div className="small jhome-note dim">ยังไม่ได้เพิ่มโฟลเดอร์สำหรับคลังหนังผู้ใหญ่</div>
      ) : (
        folders.map((f) => (
          <div className="setrow" key={f}>
            <div className="lbl jhome-dir">
              <FolderIcon />
              <div>
                <div>{f}</div>
                <span className="small">
                  {countIn(f)} เรื่อง
                  <SkippedFiles skipped={pg.countOf(f)?.skipped} />
                </span>
              </div>
            </div>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => void removeFolder(f)}>
              <IbTrash size={14} />
              เอาออกจากชั้น
            </button>
          </div>
        ))
      )}
      <div className="jhome-add">
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => void addFolder()}>
          <IcFolder size={15} />
          เพิ่มโฟลเดอร์คลังหนังผู้ใหญ่
        </button>
      </div>
    </div>
  );
}
