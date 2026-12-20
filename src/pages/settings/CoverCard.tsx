/* การ์ดปกหนึ่งเรื่องในหน้าตรวจทานปก · แบบใหญ่ในหน้าต่างตั้งค่าปกอยู่ CoverSetup.tsx · แยกจาก SetAdultCovers.tsx (BUGS ข้อ 741) */
import JavCode from "../../components/JavCode";
import { createPortal } from "react-dom";
import { IbSave } from "../../components/icons";
import { CropFrame, SpinePair, useNatural } from "./coverParts";
import { PickOver } from "./CoverPickBox";
import { FetchVeil, RefetchOne } from "./CoverRefetchButtons";
import { CoverPills, DiffersRow, LocalRow, TwoTypes } from "./CoverRows";
import JavCoverCands from "./JavCoverCands";
import type { CoverPick } from "./useCoverPick";
import type { CoverRefetch } from "./useCoverRefetch";
import { useCoverCard, type CoverCardProps } from "./useCoverCard";

export function CoverCard(p: CoverCardProps & { refetch: CoverRefetch; pick: CoverPick }) {
  const { rec, local = [] } = p;
  // กำลังดึงปกเรื่องนี้อยู่ ปุ่มอื่นในการ์ดรอก่อน ไม่บันทึกทับกัน
  const w = useCoverCard({ ...p, wait: p.refetch.step?.code === rec.code });
  const nat = useNatural(w.src);
  const ratio = nat ? nat.w / Math.max(1, nat.h) : 800 / 538;
  // ค่าครอปเต็มรูปที่ไม่หมุนไม่พลิก แสดงขอบบนล่างบนการ์ดได้ตรง · หมุนหรือพลิกแสดงแค่ขอบซ้ายขวา
  const flat = rec.geo && rec.geo.rotate === 0 && !rec.geo.flip && Math.abs(rec.geo.tilt ?? 0) < 0.001 ? rec.geo : null;
  // สูง 188 (BUGS ข้อ 756) · รูปกว้างกว่าปกปกติ เช่น 16 : 9 ย่อลงให้ปกกาง สัน ปกตั้ง กับลูกศรอยู่แถวเดียวในการ์ดแคบสุด 520
  const high = Math.min(
    188,
    Math.floor(426 / (ratio + (rec.w * ratio) / (flat?.h ?? 1) + (rec.spine?.w ?? 0) * ratio)),
  );
  if (rec.nowPrinting || !w.path) {
    return (
      <div className="jcov-card" data-jcov={rec.code}>
        <PickOver rec={rec} pick={p.pick} />
        <div className="jcov-head">
          <JavCode>{rec.code}</JavCode>
          <span className="javpill warn">{rec.nowPrinting ? "ปกยังไม่ออก" : "ไม่มีปก"}</span>
          <RefetchOne rec={rec} r={p.refetch} />
        </div>
        <div className="small" style={{ color: "var(--txt2)" }}>
          {rec.note || "ยังโหลดปกไม่ได้"}
        </div>
      </div>
    );
  }
  return (
    <div className="jcov-card" data-jcov={rec.code} data-wait={nat ? undefined : ""}>
      <PickOver rec={rec} pick={p.pick} />
      <div className="jcov-head">
        <JavCode>{rec.code}</JavCode>
        <CoverPills rec={rec} />
        <RefetchOne rec={rec} r={p.refetch} />
      </div>
      {/* รูปบอกผลที่ครอปแล้ว อยู่กลางการ์ด (BUGS ข้อ 746) */}
      <div className="jcov-row jcov-result">
        <FetchVeil code={rec.code} r={p.refetch} />
        <span className="jcov-fig">
          <CropFrame
            src={w.src}
            x={rec.x}
            w={rec.w}
            y={flat?.y}
            h={flat?.h}
            height={high}
            spine={rec.spine}
            onOpen={() => w.openView("full")}
          />
          {/* ความละเอียดรูปใต้ภาพ (BUGS ข้อ 414 พี่กัน "ใส่ความละเอียดรูป") */}
          <span className="small jcov-res" data-jcov-res="full">
            ต้นฉบับ {nat ? `${nat.w} × ${nat.h}` : "…"}
          </span>
        </span>
        {/* ลูกศรบอกว่าปกตั้งข้างขวาตัดมาจากกรอบในภาพเต็มข้างซ้าย (BUGS ข้อ 400 พี่กัน "ใส่ลูกศรบ่งบอกว่า จากภาพนี้ เป้นภาพปกนี้") */}
        <span className="jcov-arrow" title="ปกตั้งตัดจากกรอบชมพูในภาพเต็ม" data-jcov-arrow>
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
          <span className="small">ครอปเป็น</span>
        </span>
        {/* ปกตั้งกดขยายได้ ทำภาพครอปจริงจากฝั่ง Rust แล้วเปิดตัวดูรูป สลับกับภาพจริงได้ (BUGS ข้อ 412 พี่กัน "สามารถกดขยายได้ทั้งสองรูป") */}
        <SpinePair
          rec={rec}
          src={w.src}
          height={high}
          ratio={ratio}
          flat={flat}
          size={nat ? `${Math.round(rec.w * nat.w)} × ${Math.round((flat?.h ?? 1) * nat.h)}` : "…"}
          onOpen={w.openView}
        />
      </div>
      {!rec.cands?.length && <TwoTypes rec={rec} w={w} />}
      {/* ปกจากทุกเว็บ กดดูเต็ม กดเทียบทั้งหมด กดใช้ (BUGS ข้อ 476.1 476.2 476.3 · JavCoverCands.tsx) */}
      <JavCoverCands rec={rec} busy={w.busy} run={(f, ok) => void w.run(f, ok)} onView={p.onView} />
      {/* แถวที่มีเฉพาะบางเรื่องอยู่ใต้สุด ไม่ดันแถวที่ทุกใบมีให้เหลื่อมกัน (BUGS ข้อ 746.1) */}
      <LocalRow local={local} w={w} />
      <DiffersRow rec={rec} w={w} />
      {/* สี่ปุ่มเท่ากันเต็มการ์ด แถวบนปรับกรอบ แถวล่างใช้ผล · ปรับกรอบจากสองปุ่มครอปที่เดียว (BUGS ข้อ 745 746)
          ครอปละเอียดแม่นระดับจุดภาพ ผลที่ครอปเองระบบจดเป็นคำตอบที่ถูกไว้เรียนรู้ (BUGS ข้อ 382) */}
      <div className="jcov-acts" data-jcov-acts>
        {w.cropBtns}
        {w.confirmBtn(13)}
        {w.btn(<IbSave size={13} />, "บันทึกปกตั้งเป็น PNG", () => void w.savePng(), { why: w.noCover })}
      </div>
      {/* การ์ดตั้งให้ไม่ต้องวาดตอนอยู่นอกจอ (offscreen.css) หน้าต่างที่อยู่ข้างในจึงโดนขังในการ์ด ออกไปวางที่ตัวหน้าแทน (BUGS ข้อ 744) */}
      {createPortal(w.dialogs, document.body)}
    </div>
  );
}
