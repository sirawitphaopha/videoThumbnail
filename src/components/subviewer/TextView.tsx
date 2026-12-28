/* ตัวดูซับตัวหนังสือ แบบ Aegisub แบบอ่านยาว แบบ notepad (แยกจาก SubViewer.tsx BUGS ข้อ 161 ชุด 6 · คำอธิบายเต็มอยู่หัวไฟล์ SubViewer.tsx) */
import { useEffect, useMemo, useRef, useState } from "react";
import { FixedTime, Phr, Seg, Skel } from "../ui";
import { checkApi, type SubText } from "../../lib/api";
import type { AvTrack } from "../../lib/avJob";
import { IbBack, IbNext, IbPlay } from "../icons";
import { IcGraph, IbEye, IcFile } from "../icons";
import { short, ts } from "./svShared";
import { readChars } from "../../lib/subText";
import { useCueMedia, viewKeep } from "./useCueMedia";
// ช่องพิมพ์ไทยแบบวาดตัวหนังสือแยกชั้น สระบนสระล่างไม่โดนตัด (BUGS ข้อ 495.1)
import ThaiInput from "../ThaiInput";

/** จำนวนตัวอักษรที่ตาอ่าน ตัวนับเดียวกับหน้าแก้ซับ (readChars ใน lib/subText.ts BUGS ข้อ 162.1) · เดิมตัดแค่อักขระหมวด Mn และยังนับวรรคตอน (AUDIT ข้อ 93) */
export const cpsChars = (s: string) => readChars(s);

/** ข้อความพร้อมไฮไลต์คำที่ค้น */
function Hi({ text, q }: { text: string; q: string }) {
  if (!q) return <>{text}</>;
  const out: React.ReactNode[] = [];
  const low = text.toLowerCase(),
    k = q.toLowerCase();
  let i = 0,
    at = low.indexOf(k);
  while (at >= 0) {
    out.push(text.slice(i, at), <mark key={at}>{text.slice(at, at + k.length)}</mark>);
    i = at + k.length;
    at = low.indexOf(k, i);
  }
  out.push(text.slice(i));
  return <>{out}</>;
}

/** ช่องค้นในซับ · เจอกี่ที่ ที่เท่าไหร่ ก่อนหน้า ถัดไป */
function Find(p: { q: string; setQ: (v: string) => void; n: number; at: number; go: (d: number) => void }) {
  return (
    <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
      <ThaiInput
        style={{ flex: 1, height: 32 }}
        fontSize={13.5}
        value={p.q}
        placeholder="ค้นในซับ"
        label="ค้นในซับ"
        onChange={(v) => p.setQ(v)}
        inputProps={{ "data-sub-q": "" }}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            p.go(e.shiftKey ? -1 : 1);
          }
        }}
      />
      <span className="small nw" data-sub-hits>
        {p.q ? (p.n ? `เจอ ${p.n} ที่ อยู่ที่ ${p.at + 1} จาก ${p.n}` : "ไม่เจอ") : ""}
      </span>
      <button
        type="button"
        className={"btn btn-sm " + (p.n ? "btn-ghost" : "btn-wait")}
        aria-disabled={!p.n || undefined}
        title={p.n ? undefined : p.q ? "ไม่เจอคำที่ค้น" : "พิมพ์คำที่จะค้นก่อน"}
        onClick={() => p.n && p.go(-1)}
      >
        <IbBack size={15} />
        ก่อนหน้า
      </button>
      <button
        type="button"
        className={"btn btn-sm " + (p.n ? "btn-ghost" : "btn-wait")}
        aria-disabled={!p.n || undefined}
        title={p.n ? undefined : p.q ? "ไม่เจอคำที่ค้น" : "พิมพ์คำที่จะค้นก่อน"}
        onClick={() => p.n && p.go(1)}
        data-sub-next
      >
        <IbNext size={15} />
        ถัดไป
      </button>
    </div>
  );
}

export function TextView(p: {
  track: AvTrack;
  movie: string;
  refStream: number | null;
  refIdx: number | null;
  data: SubText;
  tab: "aeg" | "long" | "pad";
  onAddMovie?: () => void;
}) {
  const { data, tab } = p;
  const d = p.track.delay / 1000;
  const cues = data.cues;
  const vk = `${p.track.inMovie ? p.movie : p.track.src}|${p.track.tid}|${p.track.ff ?? p.track.tid}`;
  const kept = useMemo(() => viewKeep.get(vk), [vk]);
  const [sel, setSel] = useState(() => Math.min(kept?.sel ?? 0, Math.max(0, cues.length - 1)));
  const [q, setQ] = useState(() => kept?.q ?? "");
  const [look, setLook] = useState<"wave" | "spec">(() => kept?.look ?? "wave");
  useEffect(() => {
    viewKeep.set(vk, { sel, q, look });
  }, [vk, sel, q, look]);
  const [playErr, setPlayErr] = useState<string | null>(null);
  const list = useRef<HTMLDivElement>(null);
  const lines = useMemo(() => data.raw.replace(/\r\n?/g, "\n").split("\n"), [data.raw]);
  const k = q.trim().toLowerCase();
  const hits = useMemo(
    () =>
      !k
        ? []
        : tab === "pad"
          ? lines.flatMap((l, i) => (l.toLowerCase().includes(k) ? [i] : []))
          : cues.flatMap((c, i) => (c.text.toLowerCase().includes(k) ? [i] : [])),
    [k, tab, lines, cues],
  );
  // รอบแรกที่มีค่าจำไว้ ไม่กระโดดไปคำที่ค้นเจออันแรก ใช้บรรทัดที่เลือกไว้ แล้วนับตำแหน่งคำค้นจากบรรทัดนั้น (BUGS ข้อ 359.3)
  const [hit, setHit] = useState(() => (kept ? Math.max(0, hits.indexOf(sel)) : 0));
  const [seen, setSeen] = useState(kept ? { hits, k, tab } : null);
  if (seen?.hits !== hits) {
    // คำค้นหรือแบบเปลี่ยน เริ่มนับจากที่แรก ข้อมูลเปลี่ยนอย่างเดียวอยู่ที่เดิม
    const at = seen?.k === k && seen.tab === tab ? hit : 0;
    setSeen({ hits, k, tab });
    setHit(at);
    if (hits.length && tab !== "pad") setSel(hits[Math.min(at, hits.length - 1)]);
  }
  const go = (dir: number) => {
    if (!hits.length) return;
    const n = (hit + dir + hits.length) % hits.length;
    setHit(n);
    if (tab !== "pad") setSel(hits[n]);
  };
  // เลื่อนไปแถวที่เลือกหรือบรรทัดที่ค้นเจอ
  useEffect(() => {
    const target = tab === "pad" ? hits[hit] : sel;
    const el = list.current?.querySelector<HTMLElement>(`[data-i="${target}"]`);
    if (el && list.current) {
      const box = list.current.getBoundingClientRect(),
        r = el.getBoundingClientRect();
      if (r.top < box.top || r.bottom > box.bottom) list.current.scrollTop += r.top - box.top - box.height / 3;
    }
  }, [sel, hit, tab, hits]);

  const { c, cv, frame, wave } = useCueMedia({ ...p, cues, sel, d, look });

  if (tab === "pad") {
    return (
      <>
        <Find q={q} setQ={setQ} n={hits.length} at={hit} go={go} />
        <div className="np" ref={list} data-notepad-view>
          {lines.map((l, i) => (
            <div key={i} className={"npl" + (hits[hit] === i ? " cur" : "")} data-i={i}>
              <span className="ln">{i + 1}</span>
              <span className="tx">
                <Hi text={l} q={q.trim()} />
              </span>
            </div>
          ))}
        </div>
        <div className="npst">
          <span>{lines.length.toLocaleString("en-US")} บรรทัด</span>
          <span>{data.kind.toUpperCase()}</span>
          <span>{data.charset}</span>
        </div>
        <div className="small">
          <Phr>เปิดไฟล์จริงทุกตัวอักษรเหมือนเปิดใน Notepad เวลาเป็นไปตามไฟล์โดยยังไม่บวกดีเลย์ และดูได้อย่างเดียว</Phr>
        </div>
      </>
    );
  }
  if (tab === "long") {
    return (
      <>
        <Find q={q} setQ={setQ} n={hits.length} at={hit} go={go} />
        <div className="subtext" ref={list} data-long-view>
          {cues.map((x, i) => (
            <div key={i} className={"cue" + (i === sel && k ? " cur" : "")} data-i={i}>
              <span className="n">{x.n}</span>
              <span className="t">
                {ts(x.start + d)} → {ts(x.end + d)}
              </span>
              <span style={{ whiteSpace: "pre-line" }}>
                <Hi text={x.text} q={q.trim()} />
              </span>
            </div>
          ))}
        </div>
        <div className="small">
          <Phr>{`ดูได้อย่างเดียวและแก้ไม่ได้${data.kind === "ass" ? " ส่วนซับ ASS แสดงเฉพาะข้อความ ไม่แสดงสีกับตำแหน่ง" : ""}${data.charset === "TIS-620" ? " และภาษาไทยที่เข้ารหัสแบบเก่า (TIS-620) โปรแกรมแปลงให้อ่านได้แล้ว" : ""}`}</Phr>
        </div>
      </>
    );
  }
  return (
    <>
      <div className="aegtop">
        <div className="vframe" data-vframe>
          {frame ? (
            <img src={frame} alt={`ภาพหนังที่ ${c ? ts(c.start + d) : ""}`} />
          ) : frame === "" ? (
            <div className="vnone">
              {p.movie ? (
                "ดึงภาพหนังไม่ได้"
              ) : (
                <>
                  <span>เปิดไฟล์ซับอย่างเดียว จึงไม่มีภาพหนัง</span>
                  {/* ใส่ไฟล์วิดีโอคู่กับซับ แล้วเห็นภาพหนังกับคลื่นเสียง (BUGS ข้อ 107 พี่กันสั่ง 13 พ.ย. 2569 "ขอปุ่มเพิ่มวิดีโอมาด้วย") */}
                  {p.onAddMovie && (
                    <button type="button" className="btn btn-ghost btn-sm" onClick={p.onAddMovie} data-sub-addvideo>
                      <IcFile size={15} />
                      เพิ่มไฟล์วิดีโอ
                    </button>
                  )}
                </>
              )}
            </div>
          ) : (
            <Skel w="100%" h={203} r={0} />
          )}
          {c && <div className="vsub">{c.text}</div>}
          {c && <div className="vtime">{ts(c.start + d)}</div>}
        </div>
        <div style={{ minWidth: 0, display: "flex", flexDirection: "column", gap: 6 }}>
          {p.refStream != null ? (
            wave ? (
              <canvas ref={cv} className="aud" aria-label="คลื่นเสียงช่วงของบรรทัดที่เลือก" data-aud />
            ) : (
              <Skel w="100%" h={150} />
            )
          ) : (
            <div className="small">{p.movie ? "ไม่มีเสียงในหนังให้แสดงคลื่น" : "เปิดไฟล์ซับอย่างเดียว จึงไม่มีคลื่นเสียง"}</div>
          )}
          {wave && (
            <div className="ruler2" style={{ marginLeft: 0 }}>
              {[0, 0.25, 0.5, 0.75, 1].map((f, i) => (
                <span
                  key={f}
                  style={{
                    left: `${f * 100}%`,
                    transform: i === 0 ? "none" : i === 4 ? "translateX(-100%)" : undefined,
                  }}
                >
                  {short(wave.t0 + f * (wave.t1 - wave.t0))}
                </span>
              ))}
            </div>
          )}
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
            <button
              type="button"
              className={"btn btn-sm " + (sel > 0 ? "btn-ghost" : "btn-wait")}
              aria-disabled={sel === 0 || undefined}
              onClick={() => sel > 0 && setSel(sel - 1)}
              data-sub-prev
            >
              <IbBack size={15} />
              บรรทัดก่อน
            </button>
            <button
              type="button"
              className={"btn btn-sm " + (sel < cues.length - 1 ? "btn-ghost" : "btn-wait")}
              aria-disabled={sel >= cues.length - 1 || undefined}
              onClick={() => sel < cues.length - 1 && setSel(sel + 1)}
              data-sub-nextline
            >
              <IbNext size={15} />
              บรรทัดถัดไป
            </button>
            {c && p.movie && (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                title="เปิดหนังด้วยโปรแกรมเล่นที่ตั้งไว้ ตรงเวลาของบรรทัดนี้"
                onClick={() => {
                  setPlayErr(null);
                  checkApi.playAt(p.movie, Math.max(0, c.start + d - 1)).catch((e) => setPlayErr(String(e)));
                }}
                data-sub-play
              >
                <IbPlay size={15} />
                <span>
                  เปิดเล่นที่ <FixedTime t={ts(c.start + d).slice(0, 7)} />
                </span>
              </button>
            )}
            {p.refIdx != null && (
              <span style={{ marginLeft: "auto" }}>
                <Seg
                  small
                  label="แบบคลื่นเสียง"
                  value={look}
                  onChange={setLook}
                  options={[
                    {
                      value: "wave",
                      label: (
                        <>
                          <IcGraph size={14} />
                          รูปคลื่น
                        </>
                      ),
                    },
                    {
                      value: "spec",
                      label: (
                        <>
                          <IbEye size={14} />
                          ความถี่
                        </>
                      ),
                    },
                  ]}
                />
              </span>
            )}
          </div>
          {playErr && (
            <div className="small" style={{ color: "var(--bad-ink)" }}>
              {playErr}
            </div>
          )}
          {p.refStream != null && (
            <div className="small">
              <Phr>{`กรอบสีจางคือเวลาของแต่ละบรรทัด กรอบเข้มคือบรรทัดที่เลือก และเส้นตั้งคือเวลาเริ่มกับจบ${look === "spec" ? "  ความถี่ต่ำอยู่ล่าง ความถี่สูงอยู่บน และส่วนที่สว่างคือเสียงดัง" : ""}`}</Phr>
            </div>
          )}
        </div>
      </div>
      <Find q={q} setQ={setQ} n={hits.length} at={hit} go={go} />
      <div className="sgrid" ref={list} data-sub-table>
        <table>
          <thead>
            <tr>
              <th className="num">ลำดับ</th>
              <th className="num">เริ่ม</th>
              <th className="num">จบ</th>
              <th className="num">ยาว (วินาที)</th>
              <th className="num">ตัว/วิ</th>
              <th>ข้อความ</th>
            </tr>
          </thead>
          <tbody>
            {cues.map((x, i) => {
              const dur = Math.max(0.01, x.end - x.start),
                cps = cpsChars(x.text) / dur,
                prev = cues[i - 1];
              const overlap = !!prev && x.start < prev.end,
                fast = cps > 20;
              return (
                <tr key={i} className={i === sel ? "on" : ""} data-i={i} onClick={() => setSel(i)}>
                  <td className="num">{x.n}</td>
                  <td className={"num" + (overlap ? " bad" : "")} title={overlap ? "เวลาซ้อนกับบรรทัดก่อน" : undefined}>
                    {ts(x.start + d)}
                  </td>
                  <td className="num">{ts(x.end + d)}</td>
                  <td className="num">{dur.toFixed(2)}</td>
                  <td className={"num" + (fast ? " bad" : "")} title={fast ? "อ่านไม่ทัน เกิน 20 ตัวอักษรต่อวินาที" : undefined}>
                    {Math.round(cps)}
                  </td>
                  <td style={{ whiteSpace: "pre-line" }}>
                    <Hi text={x.text} q={q.trim()} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="sublg">
        <span>
          <i className="ln" />
          ตัวอักษรเกิน 20 ตัวต่อวินาที จนอ่านไม่ทัน
        </span>
        <span>
          <i className="ln" />
          เวลาเริ่มซ้อนกับบรรทัดก่อน
        </span>
      </div>
      <div className="small">
        <Phr>{`ดูได้อย่างเดียวและแก้ไม่ได้  ภาพหนังที่เห็นเป็นภาพที่โปรแกรมถอดจากไฟล์ตรงเวลานั้นทีละภาพ  หน้าตาทำแบบ Aegisub แต่ไม่ได้ใช้โค้ดของ Aegisub${data.kind === "ass" ? "  ซับ ASS แสดงเฉพาะข้อความ" : ""}`}</Phr>
      </div>
    </>
  );
}
