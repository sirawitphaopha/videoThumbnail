/* ดูบันทึกการใช้งานในโปรแกรม แบ่งตามวัน (BUGS ข้อ 241.7 พี่กันสั่ง "มีกดที่อยู่ไฟล์ เเบ่งตามวันได้ เเละดูในโปรแกรมได้")
   เลือกวันจากดรอปดาวน์ กรองตามชนิด ค้นคำ กดเปิดไฟล์ของวันนั้นได้ · ตารางเลื่อนในกรอบ หัวตารางตรึง ใหม่สุดก่อน
   ไฟล์รายเดือนของเดิม (ก่อน 7 ธ.ค. 2569) ขึ้นเป็นเดือน บรรทัดเก่าไม่มีชนิด นับเป็น งาน */
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import Dropdown from "../../components/Dropdown";
import SearchBox from "../../components/SearchBox";
import { IcFile, IcRefresh } from "../../components/icons";
import { Seg } from "../../components/ui";
import { logApi, type LogDay, type LogRow } from "../../lib/api";
import type { SetOpen } from "./setCtx";

const TH_MONTH = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];
/** 2026-12-07.log เป็น 7 ธ.ค. 2569 · 2026-11.log เป็น พ.ย. 2569 ทั้งเดือน */
export function dayLabel(name: string) {
  const m = name.match(/^(\d{4})-(\d{2})(?:-(\d{2}))?\.log$/);
  if (!m) return name;
  const mo = TH_MONTH[Number(m[2]) - 1] ?? m[2],
    y = Number(m[1]) + 543;
  return m[3] ? `${Number(m[3])} ${mo} ${y}` : `${mo} ${y} ทั้งเดือน`;
}

const KINDS = ["ทั้งหมด", "งาน", "คำสั่ง", "กด", "หน้า", "ผิดพลาด", "ระบบ"] as const;
type K = (typeof KINDS)[number];

/* ที่จำนอกหน้า (BUGS ข้อ 359.8 รายงานข้อ 346.3 ข้อ 8)
   เดิมเปิดหัวข้อบันทึกการใช้งานทุกครั้ง วันที่เลือก ชนิดที่กรอง คำค้น หาย และอ่านไฟล์ของวันใหม่ทั้งไฟล์ (ไฟล์ 40 MB อ่าน 371 ms ข้อ 334.4)
   ตอนนี้จำวัน ชนิด คำค้น ตำแหน่งเลื่อน · ผลอ่านของแต่ละวันจำคู่จำนวนบรรทัดกับขนาดไฟล์จากรายการวัน ไม่เปลี่ยนไม่อ่านใหม่
   วันเก่าไม่มีบรรทัดเพิ่มแล้ว อ่านครั้งเดียว · วันนี้มีบรรทัดเพิ่มอ่านใหม่ทั้งไฟล์ (อ่านเฉพาะส่วนที่เพิ่มต้องแก้ฝั่ง Rust ยังไม่ทำ)
   ปุ่มอ่านใหม่ข้ามที่จำ อ่านจากไฟล์ทุกครั้ง · จำผลไม่เกิน 3 วัน */
const lv = { day: "", kind: "ทั้งหมด" as K, q: "", scroll: 0, days: null as LogDay[] | null };
const rowsKeep = new Map<string, { stamp: string; rows: LogRow[] }>();
/** วาดทีละชุด เลื่อนใกล้ท้ายแล้ววาดต่อ · เดิมวาด 3,000 แถวทุกครั้งที่เปิด ช้าที่สุดในโปรแกรม (BUGS ข้อ 693.2) */
const FIRST = 120,
  MORE = 400,
  MAX = 3000,
  ROW_H = 29;
const stampOf = (d: LogDay | undefined) => (d ? `${d.lines}|${d.bytes}` : "");
if (import.meta.env.DEV)
  Object.assign(window as unknown as Record<string, unknown>, {
    __logKeep: () => ({ ...lv, days: lv.days?.length ?? null, kept: [...rowsKeep.keys()] }),
  });

export default function LogViewer({ toast }: { toast: SetOpen["toast"] }) {
  const [days, setDays] = useState<LogDay[] | null | "bad">(() => lv.days);
  const [day, setDayS] = useState(() => lv.day);
  const [rows, setRows] = useState<LogRow[] | null | "bad">(() =>
    lv.day ? (rowsKeep.get(lv.day)?.rows ?? null) : null,
  );
  const [kind, setKindS] = useState<K>(() => lv.kind);
  const [q, setQS] = useState(() => lv.q);
  const setDay = (v: string | ((c: string) => string)) =>
    setDayS((c) => {
      const n = typeof v === "function" ? v(c) : v;
      lv.day = n;
      return n;
    });
  const setKind = (v: K) => {
    lv.kind = v;
    setKindS(v);
  };
  const setQ = (v: string) => {
    lv.q = v;
    setQS(v);
  };
  const [tick, setTick] = useState(0);

  // ผลที่มาช้าของวันเดิมไม่เขียนทับวันที่เลือกใหม่ (live) · ไม่มีวันให้อ่าน ตารางว่างแทนโครงจางค้าง (BUGS ข้อ 334.2 รายงาน Gemini ข้อ 15)
  useEffect(() => {
    let live = true;
    logApi.days().then(
      (d) => {
        if (!live) return;
        lv.days = d;
        setDays(d);
        setDay((cur) => (cur && d.some((x) => x.name === cur) ? cur : (d[0]?.name ?? "")));
        if (!d.length) setRows([]);
      },
      () => {
        if (live) {
          setDays("bad");
          setRows("bad");
        }
      },
    );
    return () => {
      live = false;
    };
  }, [tick]);
  // อ่านผลของวันที่เลือก · รอรายการวันก่อนรู้ว่าไฟล์เปลี่ยนไหม · ที่จำยังตรงใช้เลย ไม่ขึ้นโครงจาง
  const dayInfo = Array.isArray(days) ? days.find((x) => x.name === day) : undefined;
  const force = useRef(0);
  useEffect(() => {
    if (!day || !dayInfo) return;
    const stamp = stampOf(dayInfo),
      got = rowsKeep.get(day);
    if (got && got.stamp === stamp && force.current === tick) {
      setRows(got.rows);
      return;
    }
    const fresh = force.current !== tick;
    force.current = tick;
    let live = true;
    // ระหว่างอ่าน วันที่มีผลเก่าแสดงผลเก่าของวันนั้นไว้ก่อน วันที่ไม่เคยอ่านขึ้นโครงจาง
    setRows(got ? got.rows : null);
    // อ่านเฉพาะบรรทัดที่เพิ่มหลังครั้งก่อน ต่อหน้าของเดิม · กดอ่านใหม่อ่านทั้งไฟล์ (BUGS ข้อ 693.2)
    // ไฟล์ยาวเกินเพดานของฝั่ง Rust หรือสั้นลง ต่อหน้าไม่ได้ อ่านใหม่ทั้งไฟล์
    const base = got && !fresh && got.rows.length < 20_000 && dayInfo.lines >= got.rows.length ? got.rows : null;
    logApi.read(day, base?.length ?? 0).then(
      (add) => {
        const r = base ? [...add, ...base] : add;
        rowsKeep.delete(day);
        rowsKeep.set(day, { stamp, rows: r });
        while (rowsKeep.size > 3) {
          const o = rowsKeep.keys().next().value;
          if (o === undefined) break;
          rowsKeep.delete(o);
        }
        if (live) setRows(r);
      },
      () => {
        if (live) setRows("bad");
      },
    );
    return () => {
      live = false;
    };
  }, [day, stampOf(dayInfo), tick]); // eslint-disable-line react-hooks/exhaustive-deps

  const shown = useMemo(() => {
    if (!Array.isArray(rows)) return [];
    const s = q.trim().toLowerCase();
    return rows.filter(
      (r) => (kind === "ทั้งหมด" || r.kind === kind) && (!s || `${r.what} ${r.detail}`.toLowerCase().includes(s)),
    );
  }, [rows, kind, q]);
  // เปิดกลับมาต้องมีแถวพอให้เลื่อนไปที่เดิมได้
  const [limit, setLimit] = useState(() => Math.min(MAX, FIRST + Math.ceil(lv.scroll / ROW_H)));
  // ฝั่ง Rust ส่งมาไม่เกิน 20,000 แถว ไม่ได้กรองอะไรบอกยอดจริงของทั้งวัน (BUGS ข้อ 712)
  const total =
    Array.isArray(rows) && shown.length === rows.length ? Math.max(shown.length, dayInfo?.lines ?? 0) : shown.length;
  // คำที่ยาวสุดของช่องงาน ตรึงความกว้างคอลัมน์ไว้ วาดแถวเพิ่มแล้วตารางไม่ขยับ
  const wide = useMemo(
    () => shown.slice(0, MAX).reduce((a, r) => (r.what.length > a.length ? r.what : a), ""),
    [shown],
  );
  const errs = Array.isArray(rows) ? rows.filter((r) => r.kind === "ผิดพลาด").length : 0;

  // ตารางสูงลงไปจนถึงขอบล่างของพื้นที่หน้าตั้งค่า ไม่เหลือที่ว่างใต้ตาราง (BUGS ข้อ 319 พี่กันสั่ง "ตารางยังเหลือที่ว่างอีกยอะด้านล่าง ให้เอาออก")
  // เดิมสูงสุดตายตัว 460 · วัดใหม่ทุกครั้งที่พื้นที่เลื่อนเปลี่ยนขนาด เพราะคำอธิบายข้างบนตัดบรรทัดต่างกันตามความกว้าง
  const tblRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const t = tblRef.current;
    let sc = t?.parentElement ?? null;
    while (sc && !/(auto|scroll)/.test(getComputedStyle(sc).overflowY)) sc = sc.parentElement;
    if (!t || !sc) return;
    const box = sc;
    const fit = () => {
      const top = t.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop;
      // ชิดขอบล่างของพื้นที่ ไม่เว้นระยะการ์ด (ข้อ 319.1 พี่กันสั่ง "เอาไม่ให้มีขอบเลย") · การ์ดนี้ไม่มีระยะล่าง (SetCardsShelf.tsx)
      t.style.maxHeight = `${Math.max(240, Math.floor(box.clientHeight - top) - 1)}px`; // หัก 1 กันเศษจุดภาพทำให้หน้าเลื่อนได้ 1 จุด
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(box);
    // ข้อความข้างบนเปลี่ยนความสูงได้โดยพื้นที่เลื่อนไม่เปลี่ยนขนาด วัดใหม่ตามการ์ดด้วย
    const card = t.closest(".setcard");
    if (card) ro.observe(card);
    return () => ro.disconnect();
  }, []);
  // ตำแหน่งเลื่อนของตาราง จำตอนเลื่อน คืนครั้งแรกที่มีแถว (BUGS ข้อ 359.8)
  const restored = useRef(false);
  useLayoutEffect(() => {
    const t = tblRef.current;
    if (!t) return;
    const on = () => {
      if (restored.current) lv.scroll = t.scrollTop;
      if (t.scrollTop + t.clientHeight * 2 > t.scrollHeight) setLimit((n) => Math.min(MAX, n + MORE));
    };
    t.addEventListener("scroll", on, { passive: true });
    return () => t.removeEventListener("scroll", on);
  }, []);
  useLayoutEffect(() => {
    if (restored.current || !Array.isArray(rows)) return;
    restored.current = true;
    if (tblRef.current) tblRef.current.scrollTop = lv.scroll;
  }, [rows]);

  return (
    <div className="logview" data-logview>
      <div className="logbar">
        {Array.isArray(days) && days.length > 0 ? (
          <Dropdown
            fit
            label="วันของบันทึก"
            value={day}
            onChange={setDay}
            options={days.map((d) => ({
              value: d.name,
              label: `${dayLabel(d.name)} (${d.lines.toLocaleString("en-US")} รายการ)`,
            }))}
          />
        ) : (
          <span className="small">
            {days === "bad" ? "อ่านรายการวันไม่ได้" : days == null ? "กำลังอ่านรายการวัน" : "ยังไม่มีบันทึก"}
          </span>
        )}
        <Seg
          small
          label="ชนิดของบันทึก"
          value={kind}
          onChange={setKind}
          options={KINDS.map((k) => ({
            value: k,
            label:
              k === "ผิดพลาด" && errs ? (
                <span>
                  ผิดพลาด <b className="logerrn">{errs}</b>
                </span>
              ) : (
                k
              ),
          }))}
        />
        <SearchBox value={q} onChange={setQ} placeholder="ค้นในบันทึก" label="ค้นในบันทึก" width={200} />
        {/* เกินเพดานที่วาด บอกในช่องว่างของแถบนี้ · เดิมอยู่ใต้ตาราง ดันหน้าให้เลื่อนได้ ตารางไม่ชิดขอบล่าง (BUGS ข้อ 712) */}
        {shown.length > MAX ? (
          <span
            className="small"
            data-elip
            data-log-more
            style={{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}
            title="รายการที่เก่ากว่านี้ดูได้จากปุ่มเปิดไฟล์"
          >
            แสดง {MAX.toLocaleString("en-US")} รายการล่าสุดจาก {total.toLocaleString("en-US")} รายการ
          </span>
        ) : (
          <span style={{ flex: 1 }} />
        )}
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          title="อ่านบันทึกใหม่"
          onClick={() => setTick((t) => t + 1)}
          data-log-reload
        >
          <IcRefresh size={14} />
          อ่านใหม่
        </button>
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          disabled={!day}
          title={day ? `เปิดไฟล์ ${day}` : "ยังไม่มีไฟล์บันทึก"}
          onClick={() =>
            logApi
              .openFile(day)
              .catch((e: unknown) => toast({ kind: "bad", title: "เปิดไฟล์บันทึกไม่ได้", detail: String(e) }))
          }
          data-log-openfile
        >
          <IcFile size={14} />
          เปิดไฟล์ {day}
        </button>
      </div>
      <div className="tblwrap logtbl" data-log-table ref={tblRef}>
        <table>
          <thead>
            <tr>
              <th>เวลา</th>
              <th>ชนิด</th>
              <th>
                งาน
                <span
                  aria-hidden="true"
                  style={{ display: "block", height: 0, overflow: "hidden", fontWeight: 600, whiteSpace: "nowrap" }}
                >
                  {wide}
                </span>
              </th>
              <th>รายละเอียด</th>
            </tr>
          </thead>
          <tbody>
            {rows == null &&
              [0, 1, 2, 3, 4].map((i) => (
                <tr key={i}>
                  <td colSpan={4}>
                    <div className="skel" style={{ height: 14, width: `${90 - i * 9}%` }} />
                  </td>
                </tr>
              ))}
            {rows === "bad" && (
              <tr>
                <td colSpan={4} className="toolbad">
                  อ่านไฟล์บันทึกไม่ได้
                </td>
              </tr>
            )}
            {Array.isArray(rows) && shown.length === 0 && (
              <tr>
                <td colSpan={4} className="small">
                  {rows.length ? "ไม่มีรายการที่ตรงตัวกรอง" : "วันนี้ยังไม่มีรายการ"}
                </td>
              </tr>
            )}
            {shown.slice(0, limit).map((r, i) => (
              <tr key={shown.length - i} className={r.kind === "ผิดพลาด" ? "logbad" : undefined} data-log-row={r.kind}>
                <td className="logtime">{r.time.slice(11) || r.time}</td>
                <td>
                  <span className={"logkind k-" + r.kind}>{r.kind}</span>
                </td>
                <td className="logwhat">{r.what}</td>
                <td className="logdetail">{r.detail}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
