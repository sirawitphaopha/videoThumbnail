/* ของในหน้าชั้นไฟล์ที่แปลงตามสภาพ กำลังอ่าน อ่านไม่ได้ ยังไม่มีไฟล์ กรองแล้วไม่เหลือ ภาพปก หรือตาราง (BUGS ข้อ 1105)
   อ่านไม่ได้ห้ามหน้าตาเหมือนยังไม่มีไฟล์ */
import { IbEye, IcClose, IcRefresh, IcSearch } from "../../../components/icons";
import { IcEncode, IcOut } from "../../../components/icons/encode";
import { CardIcon, Phr } from "../../../components/ui";
import { encodedSlot } from "../../../lib/coverRatio";
import { SkeletonShelf } from "../../shelf/bookParts";
import { problemOf } from "../problem";
import MadeGrid from "./MadeGrid";
import MadeTable, { SkelTable } from "./MadeTable";
import type { MadeShelf } from "./useMadeShelf";

/** เรียกเป็นฟังก์ชัน ไม่ใช่แท็ก กล่องข้างนอกไม่ถูกสร้างใหม่ตอนสลับสภาพ */
export function madeView(sh: MadeShelf) {
  const { look } = sh;
  switch (sh.state) {
    case "loading":
      return look.view === "grid" ? (
        <SkeletonShelf size={look.size} ratio={sh.slot} tall={encodedSlot(sh.adult, "tall")} />
      ) : (
        <SkelTable sh={sh} />
      );
    case "failed":
    case "broken":
      return <Unreadable sh={sh} />;
    case "empty":
      return <Empty sh={sh} />;
    case "none":
      return <Nothing sh={sh} />;
    default:
      return look.view === "grid" ? <MadeGrid sh={sh} /> : <MadeTable sh={sh} />;
  }
}

function Unreadable({ sh }: { sh: MadeShelf }) {
  const p = sh.broken
    ? { title: "อ่านรายการไฟล์ที่แปลงไม่ได้", detail: [sh.broken] }
    : problemOf(sh.failed, "อ่านรายการไฟล์ที่แปลงไม่ได้");
  return (
    <div className="es-unread" role="alert" data-es-broken>
      <div className="stat bad">
        <CardIcon kind="bad" />
        <div>
          <b>{p.title}</b>
          <Phr>{p.detail.join("  ")}</Phr>
        </div>
      </div>
      <p className="small">ที่อ่านไม่ได้คือรายการที่โปรแกรมจดไว้ ตัวไฟล์ที่แปลงแล้วไม่ได้ถูกแตะ</p>
      <button type="button" className="btn btn-ghost btn-sm" onClick={() => void sh.reload()} data-es-reload>
        <IcRefresh size={14} />
        อ่านใหม่
      </button>
    </div>
  );
}

function Empty({ sh }: { sh: MadeShelf }) {
  return (
    <div className="empty-search es-empty" data-es-empty>
      <IcOut size={34} />
      <b>ยังไม่มีไฟล์ที่แปลง{sh.adult ? "จากคลังหนังผู้ใหญ่" : ""}</b>
      <span className="small">
        {sh.adult
          ? "คลิกขวาที่เรื่องในคลังหนังผู้ใหญ่แล้วเลือกใส่คิว encode แปลงเสร็จแล้วไฟล์จะขึ้นที่นี่เอง"
          : "ใส่ไฟล์ในหน้า encode แล้วกดเริ่ม แปลงเสร็จแล้วไฟล์จะขึ้นที่นี่เอง"}
      </span>
      <button type="button" className="btn btn-main btn-sm" onClick={sh.goEncode} data-es-go>
        <IcEncode size={15} />
        ไปหน้า encode
      </button>
    </div>
  );
}

function Nothing({ sh }: { sh: MadeShelf }) {
  const { query, setQuery, setFilter, found } = sh,
    word = query.trim(),
    // ชื่อตรงแต่โดนตัวกรองซ่อน ไม่โทษคำค้น
    hidden = found;
  return (
    <div className="empty-search" data-es-none>
      <IcSearch size={30} />
      <b>
        {word && !hidden
          ? `ไม่มีเรื่องที่ชื่อมีคำว่า ${word}`
          : word
            ? `เจอ ${hidden} เรื่องที่ชื่อมีคำว่า ${word} แต่อยู่นอกตัวกรองที่เลือกไว้`
            : "ไม่มีเรื่องที่ตรงกับตัวกรองนี้"}
      </b>
      {word && !hidden ? (
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setQuery("")} data-es-clear>
          <IcClose size={15} />
          ล้างคำค้น
        </button>
      ) : (
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setFilter("all")} data-es-clear>
          <IbEye size={15} />
          ดูทั้งหมด
        </button>
      )}
    </div>
  );
}
