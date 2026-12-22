/* ปุ่มท้ายแถบกรองคลังหนังผู้ใหญ่ ดูแค่รูป นำเข้า .nfo ตั้งชื่อ ดึงข้อมูล กับปุ่มเรียงในดรอปดาวน์ · แยกจาก JavFilterBar.tsx (BUGS ข้อ 1053) เนื้อโค้ดยกมาทั้งก้อน */
import { IbPencil, IcDownload, IcFile, IcPoster } from "../../components/icons";
import type { JavBarProps } from "./JavFilterBar";
import type { FilterSort } from "./useJavFilterOpts";

/** noData เรื่องที่ยังไม่มีข้อมูล */
export function JavFilterActs({ p, noData }: { p: JavBarProps; noData: number }) {
  return (
    // จอ 2K แถวปุ่มนี้กว้างเท่าแผงรายละเอียด ขอบซ้ายตรงกัน (BUGS ข้อ 875)
    <div className="javbar-acts">
      <button
        type="button"
        className={p.onlyImages ? "btn btn-main btn-sm" : "btn btn-ghost btn-sm"}
        aria-pressed={p.onlyImages}
        title="ซ่อนข้อความ แสดงเฉพาะรูปปก"
        onClick={p.onOnlyImages}
      >
        <IcPoster size={14} />
        ดูแค่รูป
      </button>
      {/* ปุ่มที่กดไม่ได้จางและบอกเหตุผล (BUGS ข้อ 369.6) */}
      <button
        type="button"
        className={"btn btn-sm " + (p.importing || p.movies.length === 0 ? "btn-wait" : "btn-ghost")}
        aria-disabled={p.importing || p.movies.length === 0 || undefined}
        title={p.importing ? "กำลังอ่าน .nfo รอให้เสร็จก่อน" : p.movies.length === 0 ? "ยังไม่มีเรื่องในคลังนี้" : undefined}
        onClick={() => {
          if (!p.importing && p.movies.length) p.onImportAll();
        }}
      >
        {p.importing ? <span className="spinner" /> : <IcFile size={14} />}
        {p.importing ? "กำลังอ่าน .nfo…" : "นำเข้า .nfo ทั้งหมด"}
      </button>
      <button
        type="button"
        className={"btn btn-sm " + (p.movies.length === 0 ? "btn-wait" : "btn-ghost")}
        aria-disabled={p.movies.length === 0 || undefined}
        title={p.movies.length === 0 ? "ยังไม่มีเรื่องในคลังนี้" : undefined}
        onClick={() => {
          if (p.movies.length) p.onOpenRename();
        }}
      >
        <IbPencil size={14} />
        ตั้งชื่อตามรหัส
      </button>
      <button
        type="button"
        className={"btn btn-sm " + (p.movies.length === 0 ? "btn-wait" : "btn-main")}
        aria-disabled={p.movies.length === 0 || undefined}
        title={
          p.movies.length === 0
            ? "ยังไม่มีเรื่องในคลังนี้"
            : `ยังไม่มีข้อมูล ${noData} จาก ${p.movies.length} เรื่อง หน้าต่างเลือกไว้เฉพาะเรื่องที่ยังไม่มีข้อมูล`
        }
        onClick={() => {
          if (p.movies.length) p.onOpenBatch();
        }}
        data-jav-open-batch
      >
        {/* ลูกศรลงแบบปุ่มดึงในหน้าต่างดึงข้อมูล ไม่ใช่แว่นขยาย (BUGS ข้อ 584.31 พี่กัน "เปลี่ยน icon") */}
        <IcDownload size={14} />
        ดึงข้อมูลจากรหัส ({noData})
      </button>
    </div>
  );
}

/** เรียงตามชื่อหรือตามจำนวนเรื่อง อยู่ใต้ช่องค้นของทุกดรอปดาวน์ */
export function SortTools({ sortBy, setSort }: { sortBy: FilterSort; setSort: (v: FilterSort) => void }) {
  return (
    <div className="ddsort" role="group" aria-label="เรียงรายการ">
      <span className="small">เรียง</span>
      <button
        type="button"
        className={"btn btn-sm " + (sortBy === "name" ? "btn-main" : "btn-ghost")}
        aria-pressed={sortBy === "name"}
        onClick={() => setSort("name")}
        data-ddsort="name"
      >
        ตามชื่อ
      </button>
      <button
        type="button"
        className={"btn btn-sm " + (sortBy === "count" ? "btn-main" : "btn-ghost")}
        aria-pressed={sortBy === "count"}
        onClick={() => setSort("count")}
        data-ddsort="count"
      >
        ตามจำนวนเรื่อง
      </button>
    </div>
  );
}
