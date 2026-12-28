/* แถวของตารางหน้าตรวจไฟล์ วาดเฉพาะแถวใกล้จอ ผลของแต่ละเรื่อง (แบ่งไฟล์ BUGS ข้อ 1294) */
import { useLayoutEffect } from "react";
import { nearHeight, useNearRows } from "../../lib/nearRows";
import { type Movie } from "../../lib/api/index";
import { kb } from "../../lib/popup";
import { fmtSize } from "../../lib/format";
import { reminderDue } from "../../lib/status";
import { Tick, dateParts } from "./checkParts";

/** แถวของตาราง วาดของเฉพาะแถวที่เห็นกับแถวใกล้จอ แบบเดียวกับชั้นวาง (BUGS ข้อ 715.4) · เดิมคลัง 941 เรื่องกดเข้าหน้านี้ 0.2 วินาทีทุกครั้ง */
export function NearTr({
  table,
  list,
  draw,
}: {
  table: React.RefObject<HTMLTableElement | null>;
  list: Movie[];
  draw: (m: Movie) => React.ReactNode;
}) {
  const [a, b] = useNearRows(
    table,
    list.length,
    Math.ceil(window.innerHeight / 42) + 1,
    (t) => t.querySelector("tbody")!.children,
  );
  useLayoutEffect(() => {
    nearHeight(table.current, table.current?.querySelector("tbody")?.children);
  }, [table, list.length]);
  return list.map((m, i) =>
    i >= a && i < b ? (
      draw(m)
    ) : (
      <tr key={m.id} data-far>
        <td colSpan={6} />
      </tr>
    ),
  );
}

export function Row(p: {
  m: Movie;
  on: boolean;
  running: boolean;
  reminder: number;
  current: number | null;
  queued: boolean;
  error?: string;
  onToggle: () => void;
  onOpen: () => void;
  onMenu: (e: React.MouseEvent) => void;
}) {
  const { m } = p;
  const c = m.check;
  const pill =
    p.current != null ? (
      <span className="pill p-info">กำลังตรวจ {Math.floor(p.current)}%</span>
    ) : p.queued ? (
      <span className="pill p-queue">รอคิว</span>
    ) : m.missing ? (
      <span className="pill p-queue">หาไฟล์ไม่เจอ</span>
    ) : p.error ? (
      <span className="pill p-warn">ตรวจไม่ได้</span>
    ) : m.status === "ok" ? (
      <span className="pill p-ok">ไฟล์สมบูรณ์</span>
    ) : m.status === "bad" ? (
      <span className="pill p-bad">ไฟล์เสียหาย</span>
    ) : m.status === "changed" ? (
      <span className="pill p-warn">ไฟล์ถูกเปลี่ยน</span>
    ) : m.status === "partial" ? (
      <span className="pill p-warn" data-pill-partial>
        ตรวจได้บางส่วน
      </span>
    ) : (
      <span className="pill p-queue">ยังไม่เคยตรวจ</span>
    );
  const due = m.status === "ok" && reminderDue(m, p.reminder);
  const detail =
    p.current != null ? (
      <div className="bar" style={{ maxWidth: 220 }}>
        <i style={{ width: `${Math.max(2, p.current)}%` }} />
      </div>
    ) : m.missing ? (
      "ไดรฟ์อาจถอดออกอยู่"
    ) : p.error ? (
      p.error
    ) : c ? (
      <>
        {c.summary ?? ""}
        {due && <span className="ckdue"> ตรวจครั้งล่าสุดเกิน {p.reminder} วันแล้ว ถึงเวลาตรวจซ้ำ</span>}
      </>
    ) : (
      "ยังไม่เคยตรวจ"
    );
  const [d, t] = c ? dateParts(c.at) : ["", ""];
  const canOpen = !!c && p.current == null;
  return (
    <tr
      className={(canOpen ? "click" : "") + (m.missing ? " missing" : "")}
      data-ckrow={m.name}
      onContextMenu={p.onMenu}
      {...(canOpen ? kb(p.onOpen) : {})}
      aria-label={canOpen ? `ดูผลตรวจ ${m.name}.${m.ext}` : undefined}
    >
      <td onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
        <span
          className={"cbx " + (p.on ? "on" : "off") + (p.running || m.missing ? " dis" : "")}
          {...kb(p.onToggle)}
          role="checkbox"
          aria-checked={p.on}
          aria-label={`เลือก ${m.name}.${m.ext}`}
          aria-disabled={p.running || m.missing}
        >
          {p.on && <Tick />}
        </span>
      </td>
      <td className="ckname">
        {m.name}.{m.ext}
      </td>
      <td>
        <span className="nw">{fmtSize(m.size)}</span>
      </td>
      {/* ยังไม่เคยตรวจ ขีดอยู่กึ่งกลางคอลัมน์ (พี่กันสั่ง 11 พ.ย. 2569 "อยู่กึ่งกลาง") */}
      <td style={c ? undefined : { textAlign: "center" }}>
        {c ? (
          <>
            <span className="nw">{d}</span> {t}
          </>
        ) : (
          "—"
        )}
      </td>
      <td>{pill}</td>
      <td className="small ckdetail">{detail}</td>
    </tr>
  );
}
