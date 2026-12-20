/* แถวของเรื่องที่กำลังดึงกับเรื่องที่ได้ปกแล้ว ในหน้าต่างดึงปก (BUGS ข้อ 762.2 768) · แยกจาก CoverFetchDialog.tsx
   เรียงเหมือนกันทั้งสองแบบ การ์ดปกจากทุกเว็บ → ลูกศร → ปกที่ครอป แถวสูงเท่ากัน เปลี่ยนขั้นแล้วไม่ขยับ
   ถามเว็บ โครงการ์ดว่าง · โหลดรูปครบ การ์ดจริงขึ้น กรอบกวาดบนปกใบที่เลือก · ครอปเสร็จ กรอบหยุดที่ตำแหน่งจริง สันกับปกตั้งเลื่อนออกมา */
import JavCode from "../../components/JavCode";
import type { ReactNode } from "react";
import { createPortal } from "react-dom";
import Elapsed from "../../components/Elapsed";
import type { CompareImg } from "../../components/ImageCompare";
import { chosenPath, type CoverRec } from "../../lib/api";
import CoverCast from "./CoverCast";
import { asked, FetchBar, stepLines } from "./CoverRefetchButtons";
import { CoverPills } from "./CoverRows";
import { CropFrame, SpinePair, useNatural } from "./coverParts";
import { coverUrl } from "./coverState";
import JavCoverCands from "./JavCoverCands";
import type { SetOpen } from "./setCtx";
import { useCoverCard, type ViewTab } from "./useCoverCard";
import type { FetchItem, FetchStep } from "./useCoverRefetch";

export type FetchedProps = {
  x: FetchItem;
  onChange: (r: CoverRec) => void;
  onView: (imgs: CompareImg[], i: number) => void;
  toast: SetOpen["toast"];
};

/** รูปสูงสุดกับกว้างสุดในแถว รูป 16 : 9 เตี้ยลง · จอใหญ่รูปใหญ่ขึ้น เกณฑ์จอกับช่องเดียวกับ jav-fetch.css (BUGS ข้อ 788) */
const picSize = () => (window.innerWidth >= 1700 ? { high: 240, wide: 357 } : { high: 150, wide: 223 });

/** ต้นฉบับพร้อมกรอบ → สันกับปกที่ได้ (BUGS ข้อ 779) */
function Cropped({ rec, open, byHand }: { rec: CoverRec; open: (at: ViewTab) => void; byHand: ReactNode }) {
  const src = coverUrl(chosenPath(rec), rec.at) ?? "";
  const nat = useNatural(src);
  const ratio = nat ? nat.w / Math.max(1, nat.h) : 800 / 538;
  const most = picSize();
  const high = Math.min(most.high, Math.floor(most.wide / ratio));
  if (!src) return <span className="jcov-empty" aria-label="ยังไม่มีปก" />;
  return (
    <>
      <span className="cfetch-cut" data-cfetch-cut="full">
        <CropFrame src={src} x={rec.x} w={rec.w} spine={rec.spine} height={high} onOpen={() => open("full")} />
      </span>
      <Arrow run={false} label="ครอปเป็น" />
      <span className="cfetch-cut" data-cfetch-cut="crop">
        <SpinePair rec={rec} src={src} height={high} ratio={ratio} onOpen={open} byHand={byHand} />
      </span>
    </>
  );
}

/** ลูกศรจากการ์ดปกไปปกที่ครอป กำลังครอปอยู่ลูกศรวิ่ง */
function Arrow({ run, label }: { run: boolean; label: string }) {
  return (
    <span className={"jcov-arrow" + (run ? " run" : "")}>
      <svg
        width="40"
        height="22"
        viewBox="0 0 40 22"
        fill="none"
        stroke="currentColor"
        strokeWidth="3.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M3 11h32M27 4l8 7-8 7" />
      </svg>
      <span className="small">{label}</span>
    </span>
  );
}

/** โครงการ์ดว่างสามใบ รูปร่างเดียวกับการ์ดปกจริง */
const Ghosts = () => (
  <div className="jcov-cands" aria-hidden="true" data-cfetch-ghost>
    <div className="jcov-row" />
    <div className="jcov-cand-list">
      {[0, 1, 2].map((i) => (
        <div key={i} className="jcov-cand cfetch-ghost">
          <span className="skel" />
          <span className="skel" />
          <span className="skel" />
          <span className="skel" />
        </div>
      ))}
    </div>
    <div className="jcov-asked" />
  </div>
);

const idle = () => {};

export function Fetching({ x, step }: { x: FetchItem; step: FetchStep | null }) {
  const { pics } = x;
  const most = picSize();
  const now = pics ? ["ได้รูปครบแล้ว", "กำลังครอปปก"] : stepLines(step);
  const src = pics ? (coverUrl(chosenPath({ ...x.rec, ...pics }), pics.at) ?? "") : "";
  return (
    <>
      <div className="cfetch-info">
        <b>
          <JavCode>{x.code}</JavCode>
        </b>
        <CoverCast rec={x.rec} />
        <span role="status" className="cfetch-step">
          <span>{now[0]}</span>
          <span>{now[1]}</span>
        </span>
        <FetchBar n={asked(step)} total={step?.total ?? 0} />
        <span className="small">ผ่านไป {step && <Elapsed t0={step.t0} />} วินาที</span>
      </div>
      {pics ? <JavCoverCands row rec={{ ...x.rec, ...pics }} busy run={idle} onView={idle} /> : <Ghosts />}
      <Arrow run={false} label="ใบที่ใช้" />
      {src ? (
        <span className="cfetch-scan" data-cfetch-scan>
          <img src={src} alt="" draggable={false} style={{ maxHeight: most.high, maxWidth: most.wide }} />
          <i />
        </span>
      ) : (
        <span className="skel cfetch-blank" aria-hidden="true" />
      )}
      <Arrow run={!!pics} label={pics ? "กำลังครอป" : "ครอปเป็น"} />
      <span className="skel cfetch-blank tall" aria-hidden="true" />
    </>
  );
}

/** ผลของเรื่องที่ดึงจบ เทียบขนาดก่อนกับหลัง */
export function Result({ x }: { x: FetchItem }) {
  const up = x.state === "ok" && x.to > x.from;
  const text = {
    bad: x.err,
    skip: "หยุดก่อนถึงเรื่องนี้",
    wait: "รอดึง",
    run: "",
    ok: !x.from
      ? `ได้ปกกว้าง ${x.to} จุด`
      : up
        ? `ได้รูปใหญ่ขึ้น กว้าง ${x.from} เป็น ${x.to} จุด`
        : `ไม่มีรูปใหญ่กว่าเดิม กว้าง ${x.to} จุด`,
  }[x.state];
  return <span className={x.state === "bad" ? "cfetch-bad" : up ? "cfetch-up" : "small"}>{text}</span>;
}

/** เวลาที่ใช้ดึงเรื่องนี้ เลขเดียวกับในบันทึกการใช้งาน (BUGS ข้อ 778) */
function Took({ rec }: { rec: CoverRec }) {
  if (!rec.tookMs) return null;
  const sec = (ms: number) => (ms / 1000).toFixed(1);
  const web = rec.webMs ?? 0;
  return (
    <span
      className="small"
      title={`ถามเว็บ ${sec(web)} วินาที โหลดรูปกับครอป ${sec(rec.tookMs - web)} วินาที`}
      data-cfetch-took
    >
      ใช้เวลา {sec(rec.tookMs)} วินาที
    </span>
  );
}

export function Fetched(p: FetchedProps) {
  const { x } = p;
  const w = useCoverCard({ rec: x.rec, onChange: p.onChange, onView: p.onView, toast: p.toast });
  return (
    <>
      <div className="cfetch-info">
        <b>
          <JavCode>{x.code}</JavCode>
        </b>
        <CoverCast rec={x.rec} />
        <span className="cfetch-pills">
          <CoverPills rec={x.rec} />
        </span>
        <Result x={x} />
        <Took rec={x.rec} />
        {!x.rec.linked && !w.noCover && w.confirmBtn(13)}
      </div>
      <JavCoverCands row rec={x.rec} busy={w.busy} run={(f, ok) => void w.run(f, ok)} onView={p.onView} />
      <Arrow run={false} label="ใบที่ใช้" />
      {/* เปลี่ยนใบแล้วเล่นภาพครอปใหม่ */}
      <Cropped key={x.rec.chosen} rec={x.rec} open={w.openView} byHand={w.cropBtns} />
      {/* แถวนอกจอไม่ถูกวาด หน้าต่างครอปจึงวางที่ตัวหน้าแทน ไม่โดนขังในแถว */}
      {createPortal(w.dialogs, document.body)}
    </>
  );
}
