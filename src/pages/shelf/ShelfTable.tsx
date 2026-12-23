/* ชั้นวาง มุมมองตาราง (ShelfTable) · ป้ายเสียงซับในตาราง ภาพไม่มีปก
   แยกจาก ShelfPage.tsx ตอนแบ่งไฟล์ทั้งโปรเจกต์ (BUGS ข้อ 153 · แผนแบ่งไฟล์ขั้น 4.3) ย้ายมาทั้งก้อน เนื้อโค้ดไม่เปลี่ยน */
import JavCode from "../../components/JavCode";
import { memo, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Badge, SortArrow, chText } from "../../components/ui";
import { useMovieFrame } from "../../lib/frames";
import { watchFit } from "../../lib/fitBatch";
import { useFarRows } from "../../components/farRows";
import { nearHeight, useNearRows } from "../../lib/nearRows";
import { thumbUrl, type JavMeta, type Movie } from "../../lib/api";
import { actressLabel } from "../../lib/javMeta";
import { fmtSize } from "../../lib/format";
import { kindOf, KIND_ORDER, labelOf, TABLE_LABEL } from "../../lib/status";
import { kb } from "../../lib/popup";
import HoverBig from "../../components/HoverBig";
import { ftLook } from "../../lib/ftypes";
import { Hl, LikeMark, LinkMark, byName, tracks } from "./common";
import { artRatio } from "../../lib/coverRatio";
import { Stars, useStableSel } from "./bookParts";
import { EncodeTags } from "./EncodeMark";

/* ---------- มุมมองตาราง (ต้นแบบบรรทัด 510–557) ---------- */
type Col = "name" | "size" | "video" | "audio" | "subs" | "status";
/** รูปย่อในตาราง เรื่องที่ไม่มีปกเป็นแถบทะแยง หรือภาพจากหนังเมื่อเปิดไว้ */
function NoCoverTh({ m, on }: { m: Movie; on: boolean }) {
  const frame = useMovieFrame(m, on);
  const url = frame.url ? thumbUrl(frame.url) : null;
  return url ? (
    <HoverBig src={url} ratio={16 / 9} name={m.name + " (ภาพจากหนัง ยังไม่ใช่ปก)"}>
      <img className="th" src={url} alt="" title="ภาพจากหนัง ยังไม่ใช่ปก" data-frame />
    </HoverBig>
  ) : (
    <span ref={frame.ref} className="th none" />
  );
}

/** ป้าย ภาษา ชนิด แชนแนล · สีตามชนิด */
type Chip = { text: string; ft: string };
const trackChips = (t: Movie["audio"], withLayout: boolean): Chip[] =>
  t.map((x) => ({
    text: [x.lang, x.codec, withLayout ? chText(x.layout) : null].filter(Boolean).join(" "),
    ft: x.codec,
  }));
/** ป้าย Video เช่น HEVC 2160p HDR สีจากคำแรก */
const videoChips = (v: string | null | undefined): Chip[] => (v ? [{ text: v, ft: v.split(" ")[0] }] : []);

/** ป้ายแถวเดียวในตาราง ไม่พอช่องซ่อนตัวท้ายแล้วบอก +จำนวน ชี้ที่ช่องดูครบ · คอลัมน์กว้างตายตัว การซ่อนจึงไม่ย้อนมาเปลี่ยนความกว้างช่อง
    (พี่กันสั่ง 9 พ.ย. 2569 "เสียง มันสองเเถวอ่ะ" · "ต้องบอกภาษษด้วย" · "เปลี่ยนเป็นการ์ดที") */
function ChipRow({ items }: { items: Chip[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const key = items.map((c) => c.text).join("|");
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    // วัดกับเขียนคั่นด้วย yield ทุกแถวเดินพร้อมกัน (lib/fitBatch.ts)
    const job = function* () {
      const chips = [...el.querySelectorAll<HTMLElement>(":scope > .lvchip")];
      const more = el.querySelector<HTMLElement>(":scope > .lvmore");
      if (!more || !el.clientWidth) return; // หน้าถูกซ่อน กว้าง 0 ป้ายที่จัดไว้คงเดิม (แบบเดียวกับแถบใต้ปก)
      yield;
      el.classList.remove("tight");
      chips.forEach((c) => {
        c.style.display = "";
      });
      more.style.display = "none";
      yield;
      const GAP = 4,
        room = el.clientWidth,
        w = chips.map((c) => c.offsetWidth);
      if (w.reduce((a, b) => a + b, 0) + GAP * (w.length - 1) <= room) return;
      yield;
      more.textContent = "+" + chips.length;
      more.style.display = "";
      yield;
      const mw = more.offsetWidth;
      yield;
      let used = 0,
        n = 0;
      for (let i = 0; i < w.length; i++) {
        const next = used + w[i] + (i ? GAP : 0);
        if (next + GAP + mw > room) break;
        used = next;
        n = i + 1;
      }
      n = Math.max(1, n);
      chips.forEach((c, i) => {
        c.style.display = i < n ? "" : "none";
      });
      more.textContent = "+" + (chips.length - n);
      // ป้ายเดียวยาวเกินช่อง ไม่มีอะไรซ่อน ไม่ขึ้น +0 ตัดท้ายป้ายแทน
      if (n === chips.length) more.style.display = "none";
      el.classList.toggle("tight", n === 1);
    };
    return watchFit(el, job);
  }, [key]);
  if (!items.length) return <>—</>;
  return (
    <div ref={ref} className="lvchips">
      {items.map((c, i) => {
        const look = ftLook(c.ft);
        return (
          <span key={i} className={look.className + " lvchip"} style={look.style}>
            {c.text}
          </span>
        );
      })}
      <span className="lvmore" style={{ display: "none" }} />
    </div>
  );
}

/** หนึ่งแถว คิดใหม่เฉพาะแถวที่เปลี่ยน · dep แบบเดียวกับการ์ดบนชั้น (bookParts.tsx) */
const LvRow = memo(function LvRow(p: {
  m: Movie;
  sel: boolean;
  multi: boolean;
  onSel: (id: string) => void;
  used: string;
  reminder: number;
  showFrames: boolean;
  jav?: JavMeta;
  isJav: boolean;
  javNameMode?: "romaji" | "kanji" | "both";
  dep?: unknown;
}) {
  const { m } = p;
  const k = kindOf(m, p.reminder);
  const src = thumbUrl(m.thumb);
  return (
    <tr
      className={(p.sel ? "sel" : "") + (p.multi ? " multi" : "") + (m.missing ? " missing" : "")}
      {...kb(() => p.onSel(m.id))}
      aria-selected={p.sel}
      data-mid={m.id}
    >
      {/* ชี้รูปขึ้นภาพใหญ่ ตัวเดียวกับหน้าจับคู่ปก (พี่กันสั่ง 9 พ.ย. 2569 "เอาเมาส์ชี้ที่รูป จะ popup ภาพขึ้นมาดู") */}
      <td>
        {src ? (
          <HoverBig src={src} ratio={m.coverAspect || 2 / 3} name={m.name}>
            <img
              className={"th" + ((m.coverAspect ?? 0) >= 1 ? " wide" : "") + (p.isJav ? " jav" : "")}
              style={
                p.isJav
                  ? { aspectRatio: (m.coverAspect ?? 0) >= 1 ? m.coverAspect! : artRatio(m.coverAspect, true) }
                  : undefined
              }
              src={src}
              alt=""
              loading="lazy"
            />
          </HoverBig>
        ) : (
          <NoCoverTh m={m} on={p.showFrames} />
        )}
      </td>
      {(() => {
        const j = p.jav;
        return j ? (
          <td title={`${m.name}.${m.ext}`} data-jav-row>
            <div className="lvjav-code">
              {m.shownLink ? <LinkMark /> : null}
              <b>{j.code ? <JavCode>{j.code}</JavCode> : m.name}</b>
              {j.releaseDate && <span className="small">วางขาย {j.releaseDate}</span>}
            </div>
            {(j.titleOrig || j.titleEn) && (
              <div className="lvjav-ttl" lang={j.titleOrig ? "ja" : undefined}>
                {j.titleOrig || j.titleEn}
              </div>
            )}
            <div className="small lvjav-meta">
              {j.actresses.length
                ? j.actresses.map((a) => actressLabel(a, p.javNameMode ?? "romaji")).join(", ")
                : "ไม่ระบุนักแสดง"}
              {j.studio ? <span>ค่าย {j.studio}</span> : null}
            </div>
            <div className="lvstars">
              <Stars m={m} />
              <LikeMark m={m} />
              <EncodeTags m={m} bare />
            </div>
          </td>
        ) : (
          <td>
            <Hl
              text={m.name}
              used={p.used}
              head={m.shownLink ? <LinkMark /> : undefined}
              tail={<b className="lvext">.{m.ext}</b>}
            />
            <div className="lvstars">
              <Stars m={m} />
              <LikeMark m={m} />
              <EncodeTags m={m} bare />
            </div>
          </td>
        );
      })()}
      <td>
        <span className="nw">{fmtSize(m.size)}</span>
      </td>
      <td className="lv-v" title={m.videoShort ?? undefined}>
        <ChipRow items={videoChips(m.videoShort)} />
      </td>
      <td className="lv-a" title={tracks(m.audio, true) || undefined}>
        <ChipRow items={trackChips(m.audio, true)} />
      </td>
      <td className="lv-s" title={tracks(m.subs, false) || undefined}>
        <ChipRow items={trackChips(m.subs, false)} />
      </td>
      <td style={{ whiteSpace: "nowrap" }}>
        <span className="lvstat">
          <Badge kind={k} title={labelOf(m, p.reminder)} />
          <span className="lvword">{TABLE_LABEL[k]}</span>
        </span>
      </td>
    </tr>
  );
});

export function ShelfTable(p: {
  multi?: Set<string>;
  size: "s" | "m" | "l";
  list: Movie[];
  selId: string | null;
  onSel: (id: string) => void;
  used: string;
  reminder: number;
  showFrames: boolean;
  /** คลังหนังผู้ใหญ่ ช่องชื่อเป็นรหัส ชื่อเรื่องญี่ปุ่น นักแสดง ค่าย วันวางขาย ชื่อไฟล์อยู่ในกล่องตอนชี้ (BUGS ข้อ 583.6 เดิมตารางไฟล์ทั่วไป ไม่มีข้อมูลเรื่องเลย) */
  javMap?: Record<string, JavMeta>;
  javNameMode?: "romaji" | "kanji" | "both";
}) {
  const [sort, setSort] = useState<{ col: Col; dir: 1 | -1 } | null>(null);
  const rows = useMemo(() => {
    if (!sort) return p.list;
    const key = (m: Movie): string | number =>
      ({
        name: p.javMap?.[m.id]?.code || m.name,
        size: m.size,
        video: m.videoShort ?? "",
        audio: tracks(m.audio, true),
        subs: tracks(m.subs, false),
        status: KIND_ORDER[kindOf(m, p.reminder)],
      })[sort.col];
    return p.list.slice().sort((a, b) => {
      const x = key(a),
        y = key(b);
      const c = typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y), "th");
      return c * sort.dir || byName(a, b);
    });
  }, [p.list, sort, p.reminder, p.javMap]);
  const head = (col: Col, label: string, cls: string) => {
    const on = sort?.col === col;
    return (
      <th className={cls} aria-sort={on ? (sort!.dir === 1 ? "ascending" : "descending") : "none"}>
        <button
          type="button"
          className="thsort"
          onClick={() => setSort(on ? { col, dir: sort!.dir === 1 ? -1 : 1 } : { col, dir: col === "size" ? -1 : 1 })}
        >
          {label}
          <SortArrow dir={on ? sort!.dir : 0} />
        </button>
      </th>
    );
  };
  const { onSel, dep } = useStableSel(p.onSel);
  // วาดของในแถวเฉพาะแถวที่เห็นกับแถวใกล้จอ แถวไกลสูงเท่าแถวที่วัดได้จริง (BUGS ข้อ 715.6)
  const root = useRef<HTMLDivElement>(null);
  const [a, b] = useNearRows(
    root,
    rows.length,
    Math.ceil(window.innerHeight / 50) + 1,
    (r) => r.querySelector("tbody")!.children,
  );
  const far = useFarRows(rows, 7);
  useLayoutEffect(() => {
    nearHeight(root.current, root.current?.querySelector("tbody")?.children);
  }, [p.size]);
  return (
    <div ref={root} className={"tblwrap tb-" + p.size} data-table>
      <table className="lv">
        <thead>
          <tr>
            <th className="c-th" style={{ textAlign: "center" }}>
              ปก
            </th>
            {head("name", p.javMap ? "เรื่อง" : "ชื่อไฟล์", "c-name")}
            {head("size", "ขนาด", "c-size")}
            {head("video", "Video", "c-video")}
            {head("audio", "Audio", "c-a")}
            {head("subs", "Subtitle", "c-s")}
            {head("status", "สภาพไฟล์", "c-st")}
          </tr>
        </thead>
        <tbody>
          {rows.map((m, i) =>
            (i >= a && i < b) || m.id === p.selId ? (
              <LvRow
                key={m.id}
                m={m}
                sel={m.id === p.selId}
                multi={!!p.multi?.has(m.id)}
                onSel={onSel}
                used={p.used}
                reminder={p.reminder}
                showFrames={p.showFrames}
                jav={p.javMap?.[m.id]}
                isJav={!!p.javMap}
                javNameMode={p.javNameMode}
                dep={dep}
              />
            ) : (
              far.get(m.id)
            ),
          )}
        </tbody>
      </table>
    </div>
  );
}
