/* ปุ่มท้ายแถบกรองคลังหนังผู้ใหญ่ นำเข้า .nfo ตั้งชื่อ ดึงข้อมูล กับปุ่มเรียงในดรอปดาวน์ · แยกจาก JavFilterBar.tsx (BUGS ข้อ 1053) เนื้อโค้ดยกมาทั้งก้อน */
import { IbPencil, IbSave, IcDownload, IcFile } from "../../components/icons";
import { useJavMeta } from "../../lib/javMeta";
import { PickBar } from "../settings/CoverPickBox";
import type { JavBarProps } from "./JavFilterBar";
import { isSample } from "./javSample";
import type { FilterSort } from "./useJavFilterOpts";

/** งานทั้งคลังที่ใช้ไม่บ่อย จอใหญ่อยู่แถบบน จอเล็กอยู่ในปุ่มเพิ่มเติม (BUGS ข้อ 1404) */
export function LibraryActs({ p }: { p: JavBarProps }) {
  return (
    <>
      {p.onShot && (
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          title="บันทึกชั้นที่เห็นอยู่เป็นไฟล์รูป เลือกทรงและขนาดได้"
          onClick={p.onShot}
          data-shelf-shot
        >
          <IbSave size={14} />
          บันทึกชั้นเป็นรูป
        </button>
      )}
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
    </>
  );
}

/** เลือกหลายเรื่องบนชั้น กับปุ่มดึงข้อมูล · โหมดเลือกเปิดอยู่ ปุ่มดึงเฉพาะที่เลือก (BUGS ข้อ 1424.2) */
export function FetchBtns({ p }: { p: JavBarProps }) {
  return (
    <>
      <PickBar pick={p.pick} shown={p.shown} hint="เปิดแล้วกดที่ปกเพื่อเลือกหลายเรื่อง แล้วดึงข้อมูลทีเดียว" mark="shelf" />
      {p.pick.on ? <FetchPicked p={p} /> : <FetchAll p={p} />}
    </>
  );
}

function FetchPicked({ p }: { p: JavBarProps }) {
  const n = p.pick.picked.length;
  return (
    <button
      type="button"
      className={"btn btn-sm " + (n ? "btn-main" : "btn-wait")}
      aria-disabled={!n || undefined}
      title={n ? undefined : "กดที่ปกเพื่อเลือกเรื่องก่อน"}
      onClick={() => {
        if (n) p.onOpenBatch();
      }}
      data-jav-open-picked
    >
      <IcDownload size={14} />
      ดึงเรื่องที่เลือก ({n})
    </button>
  );
}

function FetchAll({ p }: { p: JavBarProps }) {
  const { map } = useJavMeta(),
    // เรื่องที่ยังไม่มีข้อมูล นิยามเดียวกับตัวกรองสถานะ ยังไม่มีข้อมูล (useJavShelf.ts) เลขบนปุ่มดึงนับเฉพาะพวกนี้ (BUGS ข้อ 584.41)
    noData = p.movies.filter((m) => !map[m.id] && !isSample(m)).length;
  return (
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
