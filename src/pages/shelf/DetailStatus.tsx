/* แผงรายละเอียด การ์ดสถานะไฟล์ หาไม่เจอ เสียหาย ยังไม่ตรวจ สมบูรณ์ · แยกจาก Detail.tsx (BUGS ข้อ 739) */
import { CardIcon, J, Phr } from "../../components/ui";
import { IbNext, IcCheck, IcPoster } from "../../components/icons";
import { fmtDateTime } from "../../lib/format";
import { kindOf } from "../../lib/status";
import type { Movie } from "../../lib/api";
import type { CheckReq } from "../check/CheckPage";

/** การ์ดสถานะในแผงรายละเอียด ตามสภาพของไฟล์ (สเปกข้อ 1 การ์ดสถานะแบบอื่น) */
export function StatusCard({
  m,
  reminder,
  onCheck,
  onPoster,
}: {
  m: Movie;
  reminder: number;
  onCheck: (r: CheckReq) => void;
  onPoster: () => void;
}) {
  if (m.missing) {
    return (
      <div className="stat bad">
        <CardIcon kind="bad" />
        <div>
          <b>หาไฟล์ไม่เจอ</b>
          <Phr>{"ไดรฟ์อาจถอดออกอยู่  ให้เสียบไดรฟ์แล้วกดอ่านโฟลเดอร์ใหม่"}</Phr>
        </div>
      </div>
    );
  }
  if (m.error) {
    return (
      <div className="stat bad">
        <CardIcon kind="bad" />
        <div>
          <b>อ่านข้อมูลไฟล์ไม่ได้</b>
          {m.size === 0 ? "ไฟล์ว่างเปล่า 0 ไบต์ ต้องหาไฟล์ใหม่" : m.error}
        </div>
      </div>
    );
  }
  const k = kindOf(m, reminder);
  if (k === "bad") {
    const span = m.check?.spans?.[0];
    return (
      <>
        <div className="stat bad">
          <CardIcon kind="bad" />
          <div>
            <b>ไฟล์เสียหาย</b>
            <Phr>{`${m.check?.summary ?? (span ? "พบที่เสียในไฟล์" : "ตรวจแล้วพบที่เสีย")}  ไฟล์น่าจะโหลดมาไม่ครบ ควรโหลดใหม่`}</Phr>
          </div>
        </div>
        <div className="minirow half" style={{ marginTop: -4 }}>
          <button type="button" className="btn btn-ghost" onClick={() => onCheck({ ids: [m.id], open: m.id })}>
            <IcCheck size={15} />
            ดูผลตรวจ
          </button>
          <button type="button" className="btn btn-ghost" onClick={() => onCheck({ ids: [m.id], mode: "full" })}>
            <IcCheck size={15} />
            ตรวจซ้ำ
          </button>
        </div>
      </>
    );
  }
  if (k === "info") {
    return (
      <>
        <div className="stat info">
          <CardIcon kind="info" />
          <div>
            <b>ยังไม่ได้ห่อเป็น MKV</b>
            <Phr>{`ไฟล์นี้เป็น ${m.ext.toUpperCase()} ห่อ${J}เป็น MKV ก่อนแล้วจึงใส่โปสเตอร์ได้  ภาพและเสียงไม่ถูก${J}แปลง คุณภาพเท่าเดิม`}</Phr>
          </div>
        </div>
        <div className="minirow half" style={{ marginTop: -4 }}>
          <button type="button" className="btn btn-main wide" onClick={onPoster}>
            <IcPoster size={15} />
            ห่อเป็น MKV พร้อมโปสเตอร์
          </button>
        </div>
      </>
    );
  }
  if (k === "warn") {
    const title =
      m.status === "changed"
        ? "ไฟล์ถูกเปลี่ยนตั้งแต่ตรวจครั้งก่อน"
        : m.status === "partial"
          ? "ตรวจแบบเร็วบอกไม่ได้ว่าไฟล์ครบ"
          : m.status === "unchecked"
            ? "ยังไม่เคยตรวจไฟล์นี้"
            : "ถึงเวลาตรวจซ้ำ";
    return (
      <>
        {/* กดการ์ดแล้วไปหน้าตรวจไฟล์พร้อมเลือกเรื่องนี้ (พี่กันสั่ง 9 พ.ย. 2569 "ใส่การ์ด ที่กดเเล้วไปหน้าตรวจเลย") */}
        <button
          type="button"
          className="stat warn statgo"
          title="ไปหน้าตรวจไฟล์"
          data-statgo
          onClick={() => onCheck({ ids: [m.id] })}
        >
          <CardIcon kind="warn" />
          <div>
            <b>{title}</b>
          </div>
          <IbNext size={15} />
        </button>
        <div className="minirow half" style={{ marginTop: -4 }}>
          <button type="button" className="btn btn-ok" onClick={() => onCheck({ ids: [m.id], mode: "quick" })}>
            <IcCheck size={15} />
            ตรวจแบบเร็ว
          </button>
          <button type="button" className="btn btn-ghost" onClick={() => onCheck({ ids: [m.id], mode: "full" })}>
            <IcCheck size={15} />
            ตรวจละเอียด
          </button>
        </div>
      </>
    );
  }
  return (
    <div className="stat ok">
      <CardIcon kind="ok" />
      <div>
        <b>ไฟล์สมบูรณ์</b>
        {m.check ? (
          <>
            {m.check.mode === "full" ? "ตรวจละเอียด" : "ตรวจแบบเร็ว"}เมื่อ
            {/* ขึ้นบรรทัดตรงที่วันที่ตกบรรทัดอยู่แล้ว แผงแคบใส่วันที่ต่อท้ายไม่พอ บรรทัดบนเหลือคำเดียวแล้วโดนกระจายจนถ่าง (BUGS ข้อ 178.24 ต่อ) */}
            <br />
            <span className="nw">{fmtDateTime(m.check.at)}</span>
            <br />
          </>
        ) : null}
        {m.check?.mode === "full" ? "ไม่พบภาพหรือเสียงเสีย" : "โครงไฟล์ครบ ค่า hash ตรงกับที่จดไว้"}
      </div>
    </div>
  );
}
