/* หน้า 3 ตรวจไฟล์ (สเปกข้อ 8 · ต้นแบบบรรทัด 934–999)
   เลือกแบบตรวจ · เลือกเรื่อง · เริ่มตรวจ หยุดทั้งชุดได้ · ตารางผล · สรุปหลังตรวจครบ · หน้าต่างผลตรวจพร้อมปุ่มเปิดเล่นที่นาทีที่เสีย (ResultDialog) แถวของตารางอยู่ CheckRows
   คิวตรวจอยู่ตัวกลาง lib/check.tsx งานรันฝั่ง Rust (check.rs) ออกจากหน้านี้ไปแล้วงานยังเดินต่อ */
import { useEffect, useMemo, useRef, useState } from "react";
import { type CheckMode, type Movie } from "../../lib/api/index";
import { useLibrary } from "../../lib/library";
import { useSettings } from "../../lib/settings";
import { useCheck } from "../../lib/check";
import { useToast } from "../../components/Toasts";
import { kb } from "../../lib/popup";
import { fmtDateTime } from "../../lib/format";
import type { Page } from "../../components/Sidebar";
import { J, Keep, Phr, Skel, SortArrow } from "../../components/ui";
import type { GraphReq } from "../graph/GraphPage";
import { IbStop, IbTick, IcCheck } from "../../components/icons";
import { useCtx } from "../../components/CtxMenu";
import { CheckRowMenu } from "./checkMenu";
import { Dash, Tick, elapsed, fullTotal, quickTotal } from "./checkParts";
import { NearTr, Row } from "./CheckRows";
import ResultDialog from "./ResultDialog";
import { useOnChange } from "../../lib/useOnChange";

type CkCol = "name" | "size" | "at" | "status";
const CK_ORDER: Record<string, number> = { bad: 0, changed: 1, partial: 2, unchecked: 3, ok: 4 };

/** คำขอจากปุ่มบนชั้นวาง · ตรวจเรื่องนี้เลย หรือเปิดผลตรวจของเรื่องนี้ */
export type CheckReq = { ids: string[]; mode?: CheckMode; open?: string };

export default function CheckPage(p: {
  req: CheckReq | null;
  onConsumed: () => void;
  onGraph: (r: GraphReq) => void;
  onPage: (pg: Page) => void;
  onInfo?: (id: string) => void;
}) {
  // เมนูคลิกขวาของแถวในตาราง (BUGS ข้อ 164.5)
  const cm = useCtx<Movie>();
  const { movies, loaded } = useLibrary();
  const { settings } = useSettings();
  const { s, start, cancel } = useCheck();
  const toast = useToast();
  const reminder = settings?.recheckReminderDays ?? 30;
  const [mode, setMode] = useState<CheckMode>(settings?.defaultCheck ?? "quick");
  const [sel, setSel] = useState<Set<string> | null>(null);
  const [onlyProblems, setOnlyProblems] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [stopping, setStopping] = useState(false);

  /** กดหัวคอลัมน์เรียง (พี่กันสั่ง 8 พ.ย. 2569 "กดเรียงได้") · ผลเรียงเรื่องที่มีปัญหาขึ้นก่อน · ขนาดกับวันตรวจกดครั้งแรกเรียงจากมากไปน้อย */
  const [sortBy, setSortBy] = useState<{ col: CkCol; dir: 1 | -1 }>({ col: "name", dir: 1 });
  const tbl = useRef<HTMLTableElement>(null);
  const list = useMemo(() => {
    const fileName = (m: Movie) => m.name + "." + m.ext;
    const key = (m: Movie): string | number =>
      sortBy.col === "name"
        ? fileName(m)
        : sortBy.col === "size"
          ? m.size
          : sortBy.col === "at"
            ? (m.check?.at ?? 0)
            : (CK_ORDER[m.status] ?? 4);
    return movies.slice().sort((a, b) => {
      const x = key(a),
        y = key(b);
      const c = typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y), "th");
      return c * sortBy.dir || fileName(a).localeCompare(fileName(b), "th");
    });
  }, [movies, sortBy]);
  const head = (col: CkCol, label: string, width?: number) => {
    const on = sortBy.col === col;
    return (
      <th
        style={width ? { width } : undefined}
        aria-sort={on ? (sortBy.dir === 1 ? "ascending" : "descending") : "none"}
      >
        <button
          type="button"
          className="thsort"
          data-cksort={col}
          onClick={() =>
            setSortBy(
              on ? { col, dir: sortBy.dir === 1 ? -1 : 1 } : { col, dir: col === "size" || col === "at" ? -1 : 1 },
            )
          }
        >
          {label}
          <SortArrow dir={on ? sortBy.dir : 0} />
        </button>
      </th>
    );
  };
  // ตั้งต้นเลือกทุกเรื่องที่ไฟล์ยังอยู่ (ต้นแบบ เลือกไว้ทั้งหมด) · เลือกครั้งเดียวตอนคลังพร้อม
  useOnChange([loaded, movies, sel], () => {
    if (sel === null && loaded) setSel(new Set(movies.filter((m) => !m.missing).map((m) => m.id)));
  });
  useOnChange([s.running], () => {
    if (!s.running) setStopping(false);
  });

  // คำขอจากชั้นวาง · ตรวจเรื่องนี้เลย หรือเปิดผลตรวจ
  useEffect(() => {
    if (!p.req) return;
    const r = p.req;
    p.onConsumed();
    // oxlint-disable-next-line react/set-state-in-effect -- รับคำขอจากหน้าอื่นครั้งเดียว
    if (r.open) setOpenId(r.open);
    // ปุ่มตรวจไฟล์ในแผงรายละเอียด · เลือกไว้เฉพาะเรื่องนั้น รอกดเริ่มตรวจ
    if (!r.mode && !r.open) setSel(new Set(r.ids));
    if (r.mode) {
      setMode(r.mode);
      setSel(new Set(r.ids));
      if (!s.running) start(r.ids, r.mode);
      else
        toast({
          kind: "warn",
          ms: 6000,
          key: "check-start",
          title: "กำลังตรวจชุดก่อนอยู่",
          detail: "รอให้เสร็จ หรือกดหยุดตรวจทั้งชุดก่อน แล้วค่อยกดตรวจเรื่องนี้อีกครั้ง",
        });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.req]);

  const selected = list.filter((m) => sel?.has(m.id) && !m.missing);
  const available = list.filter((m) => !m.missing);
  const allOn = available.length > 0 && selected.length === available.length;
  const someOn = selected.length > 0 && !allOn;
  const toggle = (id: string) =>
    setSel((x) => {
      const n = new Set(x ?? []);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  const queued = new Set(s.running ? s.queue.filter((id) => !s.done.includes(id) && s.current?.id !== id) : []);
  const batchProblems = (s.last ? s.queue : [])
    .map((id) => movies.find((m) => m.id === id))
    .filter((m): m is Movie => !!m && (m.status === "bad" || m.status === "changed" || m.status === "partial"));
  const shown = onlyProblems
    ? list.filter((m) => m.status === "bad" || m.status === "changed" || m.status === "partial" || s.errors[m.id])
    : list;
  const open = openId ? (movies.find((m) => m.id === openId) ?? null) : null;

  const begin = () => {
    if (!selected.length) return;
    start(
      selected.map((m) => m.id),
      mode,
    );
  };
  const stop = () => {
    setStopping(true);
    cancel();
  };
  const onlyUnchecked = () => {
    const ids = available.filter((m) => m.status === "unchecked").map((m) => m.id);
    if (!ids.length) {
      toast({
        kind: "warn",
        ms: 6000,
        key: "check-start",
        title: "ไม่มีเรื่องที่ยังไม่เคยตรวจ",
        detail: "ทุกเรื่องบนชั้นเคยตรวจแล้ว",
      });
      return;
    }
    setSel(new Set(ids));
  };

  return (
    <div className="pagewrap" data-check>
      <div className="wrapin">
        <div className="modes" role="radiogroup" aria-label="แบบตรวจ">
          <div
            className={"mode" + (mode === "quick" ? " on" : "") + (s.running ? " off" : "")}
            {...kb(() => {
              if (!s.running) setMode("quick");
            })}
            role="radio"
            aria-checked={mode === "quick"}
            aria-disabled={s.running}
            title={s.running ? "รอให้ตรวจชุดนี้เสร็จก่อน" : undefined}
          >
            <h4>
              <span className={"radio" + (mode === "quick" ? " on" : "")} />
              ตรวจแบบเร็ว{" "}
              <span className="small" style={{ fontWeight: 400 }}>
                {selected.length ? quickTotal(selected) : "ไม่กี่วินาทีต่อเรื่อง"}
              </span>
            </h4>
            <div className="small" style={{ paddingLeft: 28 }}>
              <Phr>
                {"เช็กว่าโครงไฟล์ครบไม่ขาดท้าย และเทียบค่า hash กับที่บันทึกไว้ตอนตรวจครั้งก่อน เพื่อดูว่าไฟล์" + J + "ถูกเปลี่ยนหรือเสีย"}
              </Phr>
            </div>
          </div>
          <div
            className={"mode" + (mode === "full" ? " on" : "") + (s.running ? " off" : "")}
            {...kb(() => {
              if (!s.running) setMode("full");
            })}
            role="radio"
            aria-checked={mode === "full"}
            aria-disabled={s.running}
            title={s.running ? "รอให้ตรวจชุดนี้เสร็จก่อน" : undefined}
          >
            <h4>
              <span className={"radio" + (mode === "full" ? " on" : "")} />
              ตรวจละเอียด{" "}
              <span className="small" style={{ fontWeight: 400 }}>
                {selected.length ? fullTotal(selected) : <span className="nw">ราว 3–6 นาทีต่อเรื่อง</span>}
              </span>
            </h4>
            <div className="small" style={{ paddingLeft: 28 }}>
              <Phr>อ่านภาพและเสียงทุกช่วงตั้งแต่ต้นจนจบ และบอกได้ว่าเสียที่นาทีไหน</Phr>
            </div>
          </div>
        </div>

        <div className="ckbar">
          <div className="ckcount" data-ckcount>
            {s.running ? (
              <>
                กำลังตรวจ{s.mode === "full" ? "ละเอียด" : "แบบเร็ว"}{" "}
                <span className="nw">
                  เรื่องที่ {Math.min(s.done.length + 1, s.queue.length || 1)} จาก {s.queue.length || 1}
                </span>
              </>
            ) : (
              <>
                เลือกไว้ <span className="nw">{selected.length} เรื่อง</span>
              </>
            )}
          </div>
          <div className="ckacts">
            {s.running ? (
              <button
                type="button"
                className={"btn " + (stopping ? "btn-wait" : "btn-ghost")}
                onClick={() => {
                  if (!stopping) stop();
                }}
                aria-disabled={stopping || undefined}
                title={stopping ? "รอให้เรื่องที่กำลังตรวจหยุดก่อน" : undefined}
                data-ckstop
              >
                <Keep icon={<IbStop size={15} />} all={["กำลังหยุด…", "หยุดตรวจทั้งชุด"]}>
                  {stopping ? "กำลังหยุด…" : "หยุดตรวจทั้งชุด"}
                </Keep>
              </button>
            ) : (
              <>
                <button type="button" className="btn btn-ghost" onClick={onlyUnchecked}>
                  <IbTick size={15} />
                  เลือกเฉพาะที่ยังไม่เคยตรวจ
                </button>
                <button
                  type="button"
                  className={"btn " + (selected.length ? "btn-ok" : "btn-wait")}
                  onClick={begin}
                  aria-disabled={!selected.length || undefined}
                  title={selected.length ? undefined : "เลือกเรื่องที่จะตรวจในตารางก่อน"}
                  data-ckstart
                >
                  <IcCheck size={15} />
                  เริ่มตรวจ
                </button>
              </>
            )}
          </div>
        </div>

        {s.last && !s.running && (
          <div className="card cksum" data-cksum>
            <div className="cksum-stats">
              <div className="stat ok">
                <b>{s.last.ok}</b>ไฟล์สมบูรณ์
              </div>
              <div className="stat bad">
                <b>{s.last.bad}</b>ไฟล์เสียหาย
              </div>
              <div className="stat warn">
                <b>{s.last.changed}</b>ไฟล์ถูกเปลี่ยน
              </div>
            </div>
            <div className="small">
              {s.last.cancelled ? (
                <>
                  หยุดกลางทาง ตรวจไป{" "}
                  <span className="nw">
                    {s.last.done} จาก {s.last.total} เรื่อง
                  </span>{" "}
                  แล้วหยุดเมื่อ{" "}
                </>
              ) : (
                <>
                  ตรวจ <span className="nw">{s.last.total} เรื่อง</span>เสร็จเมื่อ{" "}
                </>
              )}
              <span className="nw">{fmtDateTime(s.last.at)}</span> ใช้เวลา{" "}
              <span className="nw">{elapsed(s.last.seconds)}</span>
              {s.last.partial > 0 && (
                <>
                  {" "}
                  โดยตรวจได้บางส่วน <span className="nw">{s.last.partial} เรื่อง</span>ซึ่งควรตรวจละเอียด
                </>
              )}
              {s.last.failed > 0 && (
                <>
                  {" "}
                  และตรวจไม่ได้ <span className="nw">{s.last.failed} เรื่อง</span>
                </>
              )}
            </div>
            {(batchProblems.length > 0 || onlyProblems) && (
              <div className="minirow" style={{ margin: 0 }}>
                <button
                  type="button"
                  className={"btn btn-ghost btn-sm" + (onlyProblems ? " pressed" : "")}
                  aria-pressed={onlyProblems}
                  onClick={() => setOnlyProblems((v) => !v)}
                >
                  <Keep all={["ดูทุกเรื่อง", "ดูเฉพาะที่มีปัญหา"]}>{onlyProblems ? "ดูทุกเรื่อง" : "ดูเฉพาะที่มีปัญหา"}</Keep>
                </button>
                {batchProblems.length > 0 && (
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => {
                      setMode("full");
                      start(
                        batchProblems.map((m) => m.id),
                        "full",
                      );
                    }}
                  >
                    <IcCheck size={15} />
                    ตรวจละเอียดเรื่องที่มีปัญหา
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        <div className="tblwrap ckwrap">
          <table className="ck" ref={tbl}>
            <thead>
              <tr>
                <th style={{ width: 44 }}>
                  <span
                    className={"cbx " + (allOn || someOn ? "on" : "off") + (s.running ? " dis" : "")}
                    {...kb(() => {
                      if (!s.running) setSel(allOn ? new Set() : new Set(available.map((m) => m.id)));
                    })}
                    role="checkbox"
                    aria-checked={allOn ? true : someOn ? "mixed" : false}
                    aria-label="เลือกทุกเรื่อง"
                    aria-disabled={s.running}
                  >
                    {allOn ? <Tick /> : someOn ? <Dash /> : null}
                  </span>
                </th>
                {head("name", "ชื่อไฟล์")}
                {head("size", "ขนาด", 90)}
                {head("at", "ตรวจล่าสุด", 150)}
                {head("status", "ผล", 150)}
                <th style={{ width: "30%" }}>รายละเอียด</th>
              </tr>
            </thead>
            <tbody>
              {!loaded &&
                [0, 1, 2, 3, 4].map((i) => (
                  <tr key={i} aria-hidden="true">
                    <td>
                      <Skel w={18} h={18} r={5} />
                    </td>
                    <td>
                      <Skel w="80%" h={14} />
                    </td>
                    <td>
                      <Skel w={56} h={14} />
                    </td>
                    <td>
                      <Skel w={110} h={14} />
                    </td>
                    <td>
                      <Skel w={90} h={20} r={20} />
                    </td>
                    <td>
                      <Skel w="60%" h={14} />
                    </td>
                  </tr>
                ))}
              {loaded && shown.length === 0 && (
                <tr>
                  <td colSpan={6} className="small" style={{ textAlign: "center", padding: 24 }}>
                    {onlyProblems ? "ไม่มีเรื่องที่มีปัญหา" : "ยังไม่มีหนังบนชั้น"}
                  </td>
                </tr>
              )}
              {loaded && (
                <NearTr
                  table={tbl}
                  list={shown}
                  draw={(m) => (
                    <Row
                      key={m.id}
                      m={m}
                      on={!!sel?.has(m.id)}
                      running={s.running}
                      reminder={reminder}
                      current={s.current?.id === m.id ? s.current.percent : null}
                      queued={queued.has(m.id)}
                      error={s.errors[m.id]}
                      onToggle={() => {
                        if (!s.running && !m.missing) toggle(m.id);
                      }}
                      onOpen={() => setOpenId(m.id)}
                      onMenu={(e) => cm.open(e, m)}
                    />
                  )}
                />
              )}
            </tbody>
          </table>
        </div>
      </div>

      {cm.at && (
        <CheckRowMenu
          m={movies.find((x) => x.id === cm.at!.v.id) ?? cm.at.v}
          x={cm.at.x}
          y={cm.at.y}
          running={s.running}
          onClose={cm.close}
          start={(mode) => {
            setMode(mode);
            start([cm.at!.v.id], mode);
          }}
          onGraph={(path) => p.onGraph({ path })}
          onInfo={p.onInfo}
        />
      )}
      {open && open.check && (
        <ResultDialog
          m={open}
          onClose={() => setOpenId(null)}
          onGraph={p.onGraph}
          onPage={p.onPage}
          onDeep={() => {
            setOpenId(null);
            setMode("full");
            start([open.id], "full");
          }}
          running={s.running}
        />
      )}
    </div>
  );
}
