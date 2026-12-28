/* แบบ notepad แก้ซับทั้งไฟล์ด้วยมือ (แผนหน้าแก้ซับ ขั้น 8 · BUGS ข้อ 109 · แบบ 3 ที่พี่กันเคาะ)
   ข้อความทั้งไฟล์ตามที่จะบันทึก (subdoc_render) แก้ได้ทุกตัวอักษร พิมพ์หยุดครู่หนึ่งแล้วแปลงกลับเป็นเอกสาร (subdoc_parse_text)
   ในช่องพิมพ์ตัวจบบรรทัดเป็น \n เสมอ (ช่องพิมพ์ของหน้าเว็บแปลง \r\n เอง) ตอนแปลงกลับใส่ตัวจบบรรทัดของไฟล์คืน ไฟล์ที่ปนสองแบบจะเหลือแบบหลักแบบเดียวหลังแก้ในแบบนี้
   การแก้ตั้งแต่เข้าแบบนี้จนออกรวมเป็นขั้นเลิกทำเดียว (edit sticky) · Ctrl+Z ในช่องพิมพ์เป็นเลิกทำของช่องพิมพ์เอง
   บรรทัดที่อ่านไม่ออก (เวลาผิดรูปแบบ) ไม่หาย ตัวอ่านเก็บไว้ทั้งบรรทัดและเขียนกลับตามเดิม · รหัสบรรทัดที่ข้อความไม่เปลี่ยนคงเดิม ตารางจึงยังจำแถวที่แก้
   ด้านขวา ภาพหนังของบรรทัดที่เคอร์เซอร์อยู่ กับรายการปัญหา (เวลาผิดรูปแบบ เวลาจบก่อนเริ่ม เวลาซ้อน อ่านไม่ทัน) กดแล้วไปบรรทัดนั้น */
import { useSubPrefs } from "../../lib/subPrefs";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { subDocApi, type SubDoc } from "../../lib/api";
import { edit, getSubEdit, setTyping } from "../../lib/subEdit";
import { isAss } from "../../lib/subText";
import type { Tip } from "../../lib/codecAdv";
import InfoTip from "../InfoTip";
import { Skel } from "../ui";
import { cpsMax } from "./SubGrid";
import { fillTip, tip } from "../../lib/tips";
import { keepIds, problems, startAt, type Prob } from "./padText";

let pending: (() => Promise<void>) | null = null;
/** งานแปลงกลับที่กำลังรอฝั่ง Rust อยู่ (ตัวจับเวลาเริ่มไปแล้ว) */
let inflight: Promise<void> | null = null;
/** ใส่ข้อความที่พิมพ์ค้างลงเอกสารทันที (ก่อนบันทึก) · รองานแปลงกลับที่กำลังทำอยู่ด้วย
    ไม่งั้นกดบันทึกตรงจังหวะที่แปลงกลับอยู่ บันทึกเอกสารเก่าแล้วที่พิมพ์หาย (ผู้ช่วยตรวจทาน F5) */
export const flushPad = async () => {
  if (pending) await pending();
  while (inflight) await inflight;
};
/** มีที่พิมพ์ใน notepad ยังไม่ลงเอกสาร (รอตัวจับเวลา หรือกำลังแปลงกลับ) · ปุ่มบันทึกยังกดได้แม้เอกสารยังไม่นับว่าแก้แล้ว */
export const padBusy = () => !!pending || !!inflight;
/** ต่างกันแค่ที่มาของไฟล์ (หลังบันทึก) เนื้อหาเดิม */
const sameContent = (a: SubDoc, b: SubDoc) =>
  a.events === b.events && a.styles === b.styles && a.skeleton === b.skeleton && a.kind === b.kind && a.eol === b.eol;

const PAD_TIP: Tip = fillTip(tip("PadView.PAD_TIP"), { cps: cpsMax() });

export default function PadView(p: {
  doc: SubDoc;
  delay: number;
  video: React.ReactNode;
  onSeek: (ms: number) => void;
}) {
  const [text, setText] = useState<string | null>(null);
  const [row, setRow] = useState(0);
  const applied = useRef<SubDoc | null>(null);
  const baseText = useRef<string | null>(null);
  const session = useRef(0);
  const timer = useRef<number | undefined>(undefined);
  const latest = useRef<string | null>(null);
  const ta = useRef<HTMLTextAreaElement>(null);
  const gut = useRef<HTMLPreElement>(null);
  const ass = isAss(p.doc);
  // สูงเต็มที่ว่างที่เหลือของกรอบหน้า หน้าไม่ต้องเลื่อน · วิธีเดียวกับตารางของหน้าแก้ซับ (SubEditor fit)
  // ใต้กรอบนี้ = ของในการ์ดใต้กรอบนี้ บวกขอบล่างของทุกชั้นตั้งแต่การ์ดถึงกรอบหน้า · ไม่ใช้เลขหักขอบตายตัว (เดิมหัก 24 จุด หน้าเลื่อนเกิน 8 จุด)
  // ไม่ใช้ความสูงเนื้อหาทั้งหมดของกรอบหน้า ตอนเนื้อหาสั้นกว่าจอค่านั้นเท่าจอ กรอบไม่ขยายตาม (ลองแล้วค้างที่ 420 จุดทั้งที่หน้าต่าง 1920 × 1032)
  const box = useRef<HTMLDivElement>(null);
  const [h, setH] = useState(420),
    ready = text != null;
  useLayoutEffect(() => {
    const fit = () => {
      const el = box.current,
        card = el?.closest<HTMLElement>("[data-subedit]"),
        sc = card?.closest<HTMLElement>(".pagewrap");
      if (!el || !card || !sc) return;
      const r = el.getBoundingClientRect();
      let extra = card.getBoundingClientRect().bottom - r.bottom;
      for (let e: HTMLElement | null = card; e && e !== sc; e = e.parentElement) {
        extra += parseFloat(getComputedStyle(e).marginBottom) || 0;
        const pr = e.parentElement;
        if (pr) {
          const ps = getComputedStyle(pr);
          extra += (parseFloat(ps.paddingBottom) || 0) + (pr === sc ? 0 : parseFloat(ps.borderBottomWidth) || 0);
        }
      }
      const top = r.top - sc.getBoundingClientRect().top - sc.clientTop + sc.scrollTop;
      setH(Math.max(300, Math.floor(sc.clientHeight - top - Math.max(0, extra))));
    };
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, [ready]);

  // เข้าแบบนี้ หรือเอกสารเปลี่ยนจากที่อื่น (เลิกทำ ทำซ้ำ) วาดข้อความใหม่ แล้วนับเป็นการแก้รอบใหม่
  useEffect(() => {
    if (p.doc === applied.current) return;
    // บันทึกแล้วได้แค่ที่มาของไฟล์ใหม่ เนื้อหาเดิม ไม่วาดข้อความใหม่ทับที่กำลังพิมพ์ (F5)
    if (applied.current && sameContent(p.doc, applied.current)) {
      applied.current = p.doc;
      return;
    }
    let live = true;
    // ช่องพิมพ์ของหน้าเว็บเก็บตัวจบบรรทัดเป็น \n เสมอ (\r\n ถูกแปลงเอง) จึงแสดงแบบ \n แล้วคืนเป็นตัวจบบรรทัดของไฟล์ตอนแปลงกลับ
    subDocApi.render(p.doc).then((r) => {
      if (!live) return;
      const t = r.replace(/\r\n?/g, "\n");
      applied.current = p.doc;
      baseText.current = t;
      latest.current = t;
      setText(t);
      session.current++;
    });
    return () => {
      live = false;
    };
  }, [p.doc]);

  const commit = async () => {
    window.clearTimeout(timer.current);
    pending = null;
    const t = latest.current,
      base0 = getSubEdit().doc;
    // ไม่มีอะไรต้องแปลง (พิมพ์แล้วลบกลับเท่าเดิม) เลิกบอกว่ากำลังพิมพ์ด้วย
    if (t == null || !base0 || base0 !== applied.current || t === baseText.current) {
      if (!inflight) setTyping(false);
      return;
    }
    let done!: () => void;
    const job = new Promise<void>((r) => {
      done = r;
    });
    inflight = job;
    try {
      // คืนตัวจบบรรทัดของไฟล์ (เช่น \r\n) ไม่งั้นบันทึกแล้วไฟล์เปลี่ยนตัวจบบรรทัดทั้งไฟล์
      const parsed = await subDocApi.parseText(
        base0.eol === "\n" ? t : t.replace(/\n/g, base0.eol),
        base0.kind,
        base0.enc,
        base0.source,
      );
      // ระหว่างแปลง เอกสารเปลี่ยนแค่ที่มาของไฟล์ (บันทึกเสร็จ) ใช้ผลแปลงต่อกับเอกสารล่าสุด · เนื้อหาเปลี่ยนจริง (เลิกทำ) ทิ้งผลแปลง
      const base = getSubEdit().doc;
      if (!base || (base !== base0 && !sameContent(base, base0))) return;
      applyParsed(t, base, { ...parsed, source: base.source, enc: base.enc, exact: base.exact });
    } finally {
      if (inflight === job) inflight = null;
      // ไม่มีที่พิมพ์ค้างแล้ว (ลงเอกสารแล้วหรือทิ้งเพราะเนื้อหาเปลี่ยน) เลิกบอกตัวกันปิดว่ากำลังพิมพ์
      if (!pending && !inflight) setTyping(false);
      done();
    }
  };
  const applyParsed = (t: string, base: SubDoc, parsed: SubDoc) => {
    const next = keepIds(base, parsed);
    applied.current = next;
    baseText.current = t;
    // บรรทัดที่เลือกหายไป เลือกบรรทัดที่อยู่ตำแหน่งเดิม
    const st = getSubEdit();
    const keepSel = st.active != null && next.events.some((e) => e.id === st.active);
    const at = Math.max(
      0,
      base.events.findIndex((e) => e.id === st.active),
    );
    const fallback = next.events[Math.min(at, next.events.length - 1)]?.id ?? null;
    edit("แก้ในแบบ notepad", () => next, {
      merge: `pad:${session.current}`,
      sticky: true,
      ...(keepSel ? {} : { sel: fallback == null ? [] : [fallback], active: fallback }),
    });
  };
  const change = (t: string) => {
    setText(t);
    latest.current = t;
    window.clearTimeout(timer.current);
    pending = commit;
    // บอกตัวกันปิดโปรแกรมทันทีว่ามีที่พิมพ์ค้าง ไม่รอครึ่งวินาที (F8)
    setTyping(true);
    timer.current = window.setTimeout(() => void commit(), 500);
  };
  // ออกจากแบบนี้ (สลับแบบ เปลี่ยนหน้า) ใส่ที่พิมพ์ค้างลงเอกสาร
  useEffect(
    () => () => {
      if (pending)
        void pending().finally(() => {
          if (!pending && !inflight) setTyping(false);
        });
      else setTyping(false);
    },
    [],
  );

  const lines = useMemo(() => (text ?? "").split(/\r\n|\r|\n/), [text]);
  const [probs, setProbs] = useState<Prob[]>([]);
  // ค่าตั้งซับไตเติลเปลี่ยน (เวลาขึ้น ช่องว่าง ตัวอักษรต่อวินาที) คำนวณใหม่ทันที (BUGS ข้อ 244.2)
  const prefs = useSubPrefs();
  useEffect(() => {
    const t = window.setTimeout(() => setProbs(problems(text ?? "", ass)), 250);
    return () => window.clearTimeout(t);
  }, [text, ass, prefs]);
  const nums = useMemo(() => lines.map((_, i) => i + 1).join("\n"), [lines.length]); // eslint-disable-line react-hooks/exhaustive-deps

  const where = () => {
    const t = ta.current;
    if (!t) return;
    const r = t.value.slice(0, t.selectionStart).split(/\r\n|\r|\n/).length - 1;
    if (r === row) return;
    setRow(r);
    const ms = startAt(t.value.split(/\r\n|\r|\n/), r, ass);
    if (ms != null) p.onSeek(ms);
  };
  const go = (line: number) => {
    const t = ta.current;
    if (!t) return;
    const at = lines.slice(0, line - 1).reduce((a, l) => a + l.length + 1, 0);
    t.focus();
    t.setSelectionRange(at, at + (lines[line - 1]?.length ?? 0));
    const lh = parseFloat(getComputedStyle(t).lineHeight) || 21;
    t.scrollTop = Math.max(0, (line - 1) * lh - t.clientHeight / 3);
    where();
  };

  if (text == null)
    return (
      <div className="se-pad2">
        <Skel w="100%" h={300} />
      </div>
    );
  return (
    <div ref={box} className="se-pad2" style={{ height: h }} data-notepad-view>
      <div className="se-padmain">
        <pre ref={gut} className="se-padgut" aria-hidden="true">
          {nums}
        </pre>
        <textarea
          ref={ta}
          className="se-padtext"
          value={text}
          spellCheck={false}
          wrap="off"
          aria-label="ข้อความทั้งไฟล์"
          data-pad-text
          onChange={(e) => change(e.target.value)}
          onSelect={where}
          onClick={where}
          onKeyUp={where}
          onScroll={(e) => {
            if (gut.current) gut.current.scrollTop = e.currentTarget.scrollTop;
          }}
          // Ctrl+Z Ctrl+Y ในช่องนี้เป็นเลิกทำของช่องพิมพ์ ไม่ใช่เลิกทำทั้งเอกสาร
          onKeyDown={(e) => {
            if ((e.ctrlKey || e.metaKey) && (e.code === "KeyZ" || e.code === "KeyY")) e.stopPropagation();
          }}
        />
      </div>
      <div className="se-padside">
        {p.video}
        <div className="se-padhead">
          <b>{probs.length ? `ปัญหา ${probs.length.toLocaleString("en-US")} จุด` : "ไม่มีปัญหา"}</b>
          <InfoTip title="แบบ notepad" tip={PAD_TIP} />
        </div>
        <div className="small se-padsum">{`${lines.length.toLocaleString("en-US")} บรรทัด ${p.doc.kind.toUpperCase()} รหัส ${p.doc.enc.charset}  เคอร์เซอร์บรรทัด ${(row + 1).toLocaleString("en-US")}`}</div>
        <div className="se-padprobs" role="list" data-pad-probs>
          {probs.length === 0 ? (
            <div className="small se-padnone">
              <span>ไม่มีเวลาผิดรูปแบบหรือเวลาซ้อน</span>
              <span>และไม่มีบรรทัดที่อ่านไม่ทัน</span>
            </div>
          ) : (
            probs.slice(0, 300).map((x, i) => (
              <button
                key={i}
                type="button"
                role="listitem"
                className={`se-padprob se-pp-${x.kind}`}
                onClick={() => go(x.line)}
                data-pad-prob={x.kind}
                data-line={x.line}
              >
                <span className="se-ppl">{`บรรทัด ${x.line.toLocaleString("en-US")}`}</span>
                <span className="se-ppm">
                  {x.msg}
                  {x.detail && (
                    <span className="se-ppd">
                      {x.detail.split(" ถึง ").map((s, k) => (
                        <span key={k} className="keep">
                          {k ? ` ถึง ${s}` : s}
                        </span>
                      ))}
                    </span>
                  )}
                </span>
              </button>
            ))
          )}
          {probs.length > 300 && (
            <div className="small">{`แสดง 300 จุดแรกจาก ${probs.length.toLocaleString("en-US")} จุด`}</div>
          )}
        </div>
      </div>
    </div>
  );
}
