/* หน้าตั้งค่า หัวข้อ "ปกหนังผู้ใหญ่" (BUGS ข้อ 370.11 373.1 · แผน docs/PLAN-2026-12-12-ปกหนังผู้ใหญ่อัตโนมัติ.md ขั้น 5)
   พี่กันสั่ง "สร้างสักหน้าในตั้งค่า ที่รวบรวมปกทุกอันที่ปกติ เเล้วไฮไลต์ส่วนที่ตัดเอาไว้ เเล้วเราจะเข้าไปดูเเล้วกดยืนยัน เเล้วการยืนยันนั้นคือมันจะไปจับคู่หนังอีกรอบ"
   ตอนดึงข้อมูลระบบครอปและจับคู่ให้แล้ว หน้านี้ไว้ตรวจทาน · ไม่ครอปเป็นไฟล์จริง เก็บรูปต้นฉบับกับค่ากรอบ อยากได้ไฟล์จริงกดบันทึกเป็น PNG
   ตารางเลขค่ายของรหัสภายใน FANZA อยู่ท้ายหน้า (พี่กันสั่ง "เอาใส่ที่หน้าตั้งค่าสักที่เลยนะ") */
import { useState } from "react";
import ImagesViewer, { type ImagesView } from "../../components/ImagesViewer";
import SearchBox from "../../components/SearchBox";
import { IbTick, IcFolder } from "../../components/icons";
import type { CoverRec } from "../../lib/api";
import { actressLabel, useJavMeta } from "../../lib/javMeta";
import AskedTip from "./AskedTip";
import { CoverCard } from "./CoverCard";
import CoverGrid from "./CoverGrid";
import CoverFilter, { CoverCountFilter, coverCount, keepCover, type CoverFilterId } from "./CoverFilter";
import CoverFetchDialog from "./CoverFetchDialog";
import CoverSkeleton from "./CoverSkeleton";
import { PickBar } from "./CoverPickBox";
import { RefetchAll } from "./CoverRefetchButtons";
import PrefixTable from "./PrefixTable";
import type { SetOpen } from "./setCtx";
import SqueezedCovers from "./SqueezedCovers";
import { useCoverPick } from "./useCoverPick";
import { useCoverRefetch } from "./useCoverRefetch";
import { useCoverReview } from "./useCoverReview";

export default function SetAdultCovers({ pg }: { pg: SetOpen }) {
  const { sec, toast } = pg;
  const { recs, rows, local, coverFolders, sure, addFolder, removeFolder, reload, confirmSure, change } =
    useCoverReview(sec === "adultCovers", toast);
  const refetch = useCoverRefetch(pg.settings?.javOnlineEnabled ?? false, change, toast);
  const [filter, setFilter] = useState<CoverFilterId>("all");
  const [counts, setCounts] = useState<ReadonlySet<number>>(new Set());
  const [view, setView] = useState<ImagesView>(null);
  const [tab, setTab] = useState<"review" | "prefix">(() =>
    localStorage.getItem("jcovTab") === "prefix" ? "prefix" : "review",
  );
  const setTabTo = (t: "review" | "prefix") => {
    setTab(t);
    localStorage.setItem("jcovTab", t);
  };
  // ค้นรหัส ชื่อนักแสดง ค่าย (BUGS ข้อ 420 พี่กัน "ขอปุ่มค้นหา")
  const [query, setQuery] = useState("");
  const jav = useJavMeta();
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const hay = (r: CoverRec) => {
    const m = jav.map[r.movieId];
    return [
      r.code,
      r.code.replace("-", ""),
      m?.studio ?? "",
      m?.label ?? "",
      ...(m?.actresses ?? []).flatMap((a) => [actressLabel(a, "romaji"), a.kanji, a.romaji]),
    ]
      .join(" ")
      .toLowerCase();
  };
  const found = (recs ?? [])
    .filter((r) => keepCover(filter, r))
    .filter((r) => !words.length || words.every((w) => hay(r).includes(w)));
  const list = counts.size ? found.filter((r) => counts.has(coverCount(r))) : found;
  const pick = useCoverPick(recs ?? [], list);
  // แท็บ ตรวจทานปก กับ ตารางเลขค่าย อยู่แถวเดียวกับหัวข้อการ์ด ชิดขวา (BUGS ข้อ 413 "อันนี้ ทำเป้นเเทบให้กดบนบาร์" · 413.1 "เอาเเถวเดียวกันกับหัวข้อ เเละย้ายไปไว้ขวา")
  const tabsEl = (
    <div className="tabs jcov-tabs" role="tablist" aria-label="ปกหนังผู้ใหญ่" data-jcov-tabs>
      {(
        [
          ["review", `ตรวจทานปก (${(recs ?? []).length})`],
          ["prefix", `ตารางเลขค่าย (${(rows ?? []).length})`],
        ] as const
      ).map(([id, label]) => (
        <button
          key={id}
          type="button"
          role="tab"
          aria-selected={tab === id}
          className={"tabchip" + (tab === id ? " on" : "")}
          onClick={() => setTabTo(id)}
          data-jcov-tab={id}
        >
          {label}
        </button>
      ))}
    </div>
  );
  return (
    <>
      {tab === "review" && (
        <div className="setcard" data-jcov-review>
          {/* หัวข้อ แท็บ ปุ่มกรอง และช่องค้นหา ตรึงบนสุดตอนเลื่อน (BUGS ข้อ 751) */}
          <div className="jcov-top" data-jcov-top>
            <div className="jcov-cardhead">
              <h3>ตรวจทานปกหนังผู้ใหญ่ ({(recs ?? []).length})</h3>
              {/* ปุ่มเปิดดูความคืบหน้าอยู่แถวหัวข้อ ใส่แถวปุ่มแล้วตกบรรทัด การ์ดทั้งหน้าขยับ (BUGS ข้อ 818) */}
              {refetch.running && !pick.on && <RefetchAll recs={[]} r={refetch} onStart={pick.close} />}
              {tabsEl}
            </div>
            <div className="small" style={{ color: "var(--txt2)" }}>
              ดึงข้อมูลแล้วระบบเลือกรูปที่ใหญ่ที่สุด ครอปปกตั้งกับสันกล่อง และจับคู่ปกให้เองเมื่อมั่นใจ หน้านี้ไว้ดูผล และจับคู่เรื่องที่ระบบไม่มั่นใจ
              กรอบชมพูคือปกตั้ง เส้นประคือสัน เก็บแค่ค่ากรอบ ไม่ได้ตัดเป็นไฟล์ใหม่
            </div>
            <div className="jcov-row">
              <CoverFilter recs={recs ?? []} value={filter} onChange={setFilter} />
              <CoverCountFilter recs={found} value={counts} onChange={setCounts} />
              <button
                type="button"
                className={"btn btn-sm " + (sure.length === 0 ? "btn-wait" : "btn-main")}
                aria-disabled={sure.length === 0 || undefined}
                title={sure.length === 0 ? "ปกที่มั่นใจจับคู่ครบแล้ว" : undefined}
                onClick={() => {
                  if (sure.length) void confirmSure();
                }}
                data-jcov-confirm-sure
              >
                <IbTick size={14} />
                จับคู่ปกที่มั่นใจทั้งหมด ({sure.length})
              </button>
              <PickBar
                pick={pick}
                shown={list.length}
                hint="เปิดแล้วกดที่การ์ดเพื่อเลือกหลายเรื่อง แล้วดึงปกใหม่ทีเดียว"
                mark="jcov"
              />
              {pick.on && <RefetchAll recs={pick.picked} r={refetch} onStart={pick.close} />}
              <SearchBox
                value={query}
                onChange={setQuery}
                placeholder="ค้นรหัส นักแสดง ค่าย"
                label="ค้นปกด้วยรหัส ชื่อนักแสดง หรือค่าย"
                width={240}
              />
              <button
                type="button"
                className="btn btn-sm btn-ghost"
                onClick={() => void addFolder()}
                title="ระบบจับรูปตามรหัสในชื่อไฟล์ มาเป็นตัวเลือกเทียบในการ์ด"
                data-jcov-addfolder
              >
                <IcFolder size={14} />
                โฟลเดอร์รูปที่โหลดไว้ ({coverFolders.length})
              </button>
              <AskedTip />
            </div>
          </div>
          <SqueezedCovers recs={recs ?? []} toast={toast} onDone={reload} />
          {coverFolders.length > 0 && (
            <div className="jcov-row small" data-jcov-folders>
              {coverFolders.map((f) => (
                <span key={f} className="javpill" title={f}>
                  {f}
                  <button
                    type="button"
                    className="jcov-x"
                    aria-label={`เอาโฟลเดอร์ ${f} ออก`}
                    title="เอาโฟลเดอร์นี้ออก"
                    onClick={() => void removeFolder(f)}
                  >
                    ×
                  </button>
                </span>
              ))}
              <span style={{ color: "var(--txt2)" }}>เจอรูปตรงรหัส {Object.keys(local).length} เรื่อง</span>
            </div>
          )}
          {recs === null ? (
            <CoverSkeleton />
          ) : list.length === 0 ? (
            <div className="small" style={{ color: "var(--txt3)" }}>
              {recs.length === 0 ? "ยังไม่มีปกที่ดึงมา ดึงข้อมูลจากรหัสในคลังหนังผู้ใหญ่ก่อน" : "ไม่มีปกในตัวกรองนี้"}
            </div>
          ) : (
            <CoverGrid
              list={list}
              draw={(r) => (
                <CoverCard
                  key={r.code}
                  rec={r}
                  local={local[r.code]}
                  toast={toast}
                  onView={(imgs, i) => setView({ imgs, i })}
                  onChange={change}
                  refetch={refetch}
                  pick={pick}
                />
              )}
            />
          )}
        </div>
      )}

      {tab === "prefix" && (
        <div className="setcard" data-jprefix>
          <div className="jcov-cardhead">
            <h3>ตารางเลขค่ายของรหัสภายใน FANZA ({(rows ?? []).length} ค่าย)</h3>
            {tabsEl}
          </div>
          <PrefixTable rows={rows ?? []} toast={toast} onLearned={reload} />
        </div>
      )}
      <CoverFetchDialog
        r={refetch}
        onChange={refetch.update}
        onView={(imgs, i) => setView({ imgs, i })}
        toast={toast}
      />
      {/* สลับดูรูปที่โหลดไว้กับรูปจากเว็บในตัวดูรูป (BUGS ข้อ 406 พี่กัน "กดขยายเเล้ว มันต้องกดดูไปมาได้ระหว่างรุปที่โหลด กับรูปจาก api") */}
      <ImagesViewer view={view} onChange={setView} />
    </>
  );
}
