/* ปุ่ม ⓘ กับกล่องคำอธิบาย (มอคอัปแผงตั้งค่าเสียง infoBtn tipHtml placeTip)
   กดเปิด กดซ้ำ กดที่อื่น หรือ Esc ปิด · เปิดได้ทีละกล่อง · Esc ปิดเฉพาะกล่อง ไม่ปิดหน้าต่างที่อยู่ข้างหลัง
   วางตามกฎ popup-fit วัดที่ว่างจริงทุกครั้งก่อนจอติด ① ล่างพอกางลง ② บนพอกางขึ้น ไม่ทับแถบบน
   ③ ไม่พอทั้งคู่ ค่อย ๆ เลื่อนกล่องที่เลื่อนได้ (หน้าต่างแผง) ขึ้นแล้วกางลงเต็ม ④ เลื่อนไม่ได้ เลือกฝั่งที่กว้างกว่า สูงไม่ต่ำกว่า 160 แล้วเลื่อนในกล่อง
   กล่องอยู่ชั้นบนสุดของหน้า (portal) เพราะหน้าต่างแผงตัดของที่ล้นขอบ */
import { Swap } from "./icons";
import { Info as LuInfo } from "lucide-react";
import { useContext, useSyncExternalStore, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { ABBR, ABBR_RE, type Tip } from "../lib/codecAdv";
import { IbCrop, IbJumpEnd, IbNext, IbSnapEnd, IbTick, IbWand, IcClose, IbProps, IcTall, IcUnknown } from "./icons";
import CupBadge from "./CupBadge";
import { keepNodes, thaiKeep } from "./ui";
import { IcGuide } from "./icons/guide";
import { TipGuideCtx } from "../lib/tipGuide";
import { useTipBox, type TipLane, type TipWidth } from "./infotip/useTipBox";
import { liveTip, onTipsChange, tipsVersion } from "../lib/tips";

/** ตัวขยายตัวย่อ · หนึ่งตัวต่อหนึ่งการ์ดหรือหนึ่งกล่อง ขยายครั้งแรกที่เจอ คำที่ขยายแล้วไม่ขยายซ้ำ (มอคอัป expander) */
export function abbrer(expand = true) {
  // expand เป็นเท็จ ไม่ขยายตัวย่อเลย ใช้กับกล่องที่หัวกล่องบอกชื่อเต็มอยู่แล้ว เช่นป้ายนามสกุล (BUGS ข้อ 127)
  const seen = new Set<string>(expand ? [] : Object.keys(ABBR));
  return (raw?: string | null): ReactNode => {
    if (!raw) return null;
    // ตัดบรรทัดได้เฉพาะตรงเว้นวรรค คำไทยไม่ขาดกลางคำ (พี่กันทัก 11 พ.ย. 2569 "เเบ่งบรรทัดอะไรของเธอ")
    // เว้นวรรคสองช่องในข้อความ = รอยต่อประโยค (แทนจุดคั่น · ที่ห้ามใช้บนจอ) · แต่ละประโยคเป็นก้อน ไม่พอที่ย้ายลงบรรทัดใหม่ทั้งก้อน
    // ประโยคสั้นยังต่อกันในบรรทัดเดียว ไม่กินที่ (พี่กันทัก "รวมทุกช่อง เเบ่งลงมาทำไม" · ก่อนหน้านี้ตีตกการแยกทุกประโยคเป็นบรรทัด)
    let k = 0;
    // แตกเป็นคำตามเว้นวรรค แล้วรวมคำที่ต้องอยู่ด้วยกันเป็นก้อน (span.phr ไม่ตัดกลางก้อน)
    // · เว้นวรรคหน้า ๆ ไม่ใช่จุดตัด "เรื่อย ๆ" อยู่ด้วยกัน
    // · ตัวเลขติดกับคำข้างหน้าและข้างหลัง "เสียง 5.1" "ราว 256" "512 kbps"
    // · คำแรกของคำเต็มในวงเล็บติดกับตัวย่อ "dB (decibel)" ส่วนคำที่เหลือในวงเล็บไหลต่อตามปกติ
    // (พี่กันทัก 11 พ.ย. 2569 "เเบ่งบรรทัดอะไรของเธอ" "แบ่งเหี้ยไรเนี่ย" · CLAUDE.md ตัดบรรทัดตามความหมาย)
    type Tok = { w: string; ab?: boolean; bind?: boolean };
    const isNum = (w: string) => /^[−+≈-]?\d/.test(w);
    // หน่วยหลังตัวเลข · คำอื่นหลังตัวเลขตัดบรรทัดได้ ไม่งั้นต่อกันยาวเป็นก้อนเดียว
    // ch ท้ายเลขช่องเสียง (5.1 ch) กับหน่วยที่ขาด (AUDIT ข้อ 138)
    const UNIT = /^(kbps|Mbps|kHz|Hz|ms|dB|LUFS|KB|MB|GB|%|ch|px|ช่อง|บิต|วินาที|นาที|fps|เท่า|ระดับ|ครั้ง|เรื่อง)[),]?$/;
    const toks = (t: string, ab = false): Tok[] =>
      t
        .split(/(?<!ๆ) +(?!ๆ)/)
        .filter(Boolean)
        .map((w) => ({ w, ab }));
    const render = (list: Tok[]): ReactNode[] => {
      const groups: Tok[][] = [];
      for (const t of list) {
        const g = groups[groups.length - 1];
        const prev = g?.[g.length - 1];
        if (g && (t.bind || isNum(t.w) || (prev && isNum(prev.w) && UNIT.test(t.w)))) g.push(t);
        else groups.push([t]);
      }
      return groups.flatMap((g, i) => {
        const inner = g.flatMap((t, j) => [
          j ? " " : "",
          t.ab ? (
            <span key={k++} className="ab">
              {t.w}
            </span>
          ) : (
            t.w
          ),
        ]);
        // ล็อกเฉพาะก้อนที่มีหลายคำ (ตัวเลขกับหน่วย "พอ ๆ กัน" ตัวย่อกับวงเล็บ) คำเดี่ยวตัดที่ขอบคำไทยได้ตามปกติ
        const keep = g.length > 1 || g[0].w.includes(" ");
        // ล็อกแค่คำที่ติดตัวเลขหรือไม้ยมก ไม่ล็อกทั้งวลีไทย · ก้อนที่มีวงเล็บคำเต็มล็อกทั้งก้อน (สั้น)
        // คำที่ไม่มีตัวไทย (ตัวอังกฤษ ตัวเลข) เป็นกล่อง ไม่ถูกถ่างตอนกระจายแบบไทย
        const node = !keep ? (
          /[฀-๿]/.test(g[0].w) && !g[0].ab ? (
            <span key={k++} className="phr">
              {thaiKeep(g[0].w, () => k++)}
            </span>
          ) : (
            <span key={k++} className={/[฀-๿]/.test(g[0].w) ? "phr" : "phr nobr"}>
              {inner}
            </span>
          )
        ) : g.some((t) => t.ab) ? (
          <span key={k++} className="phr nobr">
            {inner}
          </span>
        ) : (
          <span key={k++} className="phr">
            {keepNodes(g.map((t) => t.w).join(" "), () => k++)}
          </span>
        );
        return i ? [" ", node] : [node];
      });
    };
    const clause = (s: string, wrap: boolean): ReactNode => {
      const list: Tok[] = [];
      let last = 0;
      for (const m of s.matchAll(ABBR_RE)) {
        const a = m[1];
        if (seen.has(a)) continue;
        seen.add(a);
        const end = (m.index ?? 0) + a.length;
        list.push(...toks(s.slice(last, end)));
        const ex = toks(`(${ABBR[a]})`, true);
        // ตัดบรรทัดระหว่างตัวย่อกับวงเล็บได้ ผูกไว้แล้วก้อนใหญ่ย้ายลงทั้งก้อน บรรทัดบนเหลือช่อง กระจายแล้วถ่าง (พี่กันส่งภาพกล่อง TAK 11 พ.ย. 2569)
        list.push(...ex);
        last = end;
      }
      list.push(...toks(s.slice(last)));
      const out = render(list);
      // ประโยคเดียวไม่ห่อเป็นก้อน หน้าตาเหมือนเดิม
      return wrap ? (
        <span key={k++} className="clause">
          {out}
        </span>
      ) : (
        <span key={k++}>{out}</span>
      );
    };
    return raw.split("\n").flatMap((line, i): ReactNode[] => {
      const cs = line.split(/ {2,}/);
      return [
        ...(i ? [<br key={k++} />] : []),
        ...cs.flatMap((c, j): ReactNode[] => (j ? [" ", clause(c, cs.length > 1)] : [clause(c, cs.length > 1)])),
      ];
    });
  };
}

const INFO = (
  <Swap
    L={LuInfo}
    c={
      <svg
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        aria-hidden="true"
      >
        <circle cx="12" cy="12" r="9" />
        <path d="M12 11v6M12 7.5v.5" />
      </svg>
    }
  />
);
/** children กับ btnClass ใช้ของอื่นเป็นปุ่มเปิดแทนไอคอน ⓘ เช่นป้ายนามสกุลในหัวข้อชนิดไฟล์ · noAbbr ไม่ขยายตัวย่อ (BUGS ข้อ 127)
    plain จัดย่อหน้าชิดซ้ายแทนกระจายแบบไทย ใช้กับข้อความดิบของเครื่องมือที่มีชื่อไฟล์ยาว ไม่งั้นตัวอักษรถ่าง (BUGS ข้อ 150)
    wide กล่องกว้างจากปุ่มไปจนชนขอบขวาของหน้าต่าง ใช้กับคำอธิบายยาวหลายหัวข้อ เลื่อนน้อยลง (BUGS ข้อ 236.4.1)
    wide="fit" กว้างเท่าบรรทัดที่ยาวสุด ใช้กับรายการบรรทัดสั้น จอ 2K ไม่เหลือที่ว่างข้างขวา (BUGS ข้อ 1038)
    lane ช่วงที่กล่องวางได้โดยไม่ทับอะไร ขอบบนคือท้ายแถบที่ตรึงไว้ กล่องยาวขยับขึ้นเองแทนการเลื่อนหน้า คิดจากปุ่มตอนกาง ใช้คู่กับ wide="fit" ไม่ให้กล่องทับหัวข้อที่กำลังอธิบาย (BUGS ข้อ 1038.6) */
export default function InfoTip({
  title: title0,
  tip: tip0,
  children,
  btnClass,
  noAbbr,
  plain,
  wide,
  lane,
  icons,
}: {
  title: string;
  tip: Tip;
  /** ไอคอนหน้าหัวข้อย่อย ตามลำดับของ o ใช้กับกล่องที่อธิบายแถวปุ่ม ให้ตรงกับไอคอนบนปุ่มจริง */ icons?: ReactNode[];
  children?: ReactNode;
  btnClass?: string;
  noAbbr?: boolean;
  plain?: boolean;
  wide?: TipWidth;
  lane?: TipLane;
}) {
  // หัวกล่องในทะเบียนหมายเหตุชนะหัวที่หน้าส่งมา แก้ที่หน้าตั้งค่าหมายเหตุแล้วกล่องจริงเปลี่ยนตาม (BUGS ข้อ 490)
  useSyncExternalStore(onTipsChange, tipsVersion);
  const tip = liveTip(tip0);
  const title = tip.title ?? title0;
  const guide = useContext(TipGuideCtx),
    read = guide?.open(tip0);
  const { open, pos, btn, box, close, toggle } = useTipBox({ wide, lane });

  return (
    <>
      <button
        ref={btn}
        type="button"
        className={btnClass ?? "infob"}
        aria-label={`${title} คืออะไร`}
        title={`${title} คืออะไร`}
        aria-expanded={open}
        data-info={title}
        onClick={(e) => {
          e.stopPropagation();
          toggle();
        }}
      >
        {children ?? INFO}
      </button>
      {open &&
        createPortal(
          <div
            ref={box}
            className={"infotip pop-in" + (plain ? " plain" : "")}
            role="dialog"
            aria-label={`คำอธิบาย ${title}`}
            data-tip={title}
            data-side={pos?.up ? "บน" : "ล่าง"}
            style={
              pos ? { top: pos.top, left: pos.left, maxHeight: pos.max } : { top: 0, left: 0, visibility: "hidden" }
            }
          >
            <TipBody title={title} tip={tip} noAbbr={noAbbr} icons={icons} onClose={close} />
            {read && (
              <button
                type="button"
                className="tipmore"
                onClick={() => {
                  close();
                  read();
                }}
                data-tip-guide
              >
                <IcGuide size={14} />
                {guide?.label}
              </button>
            )}
          </div>,
          document.body,
        )}
    </>
  );
}

/** ส่วนในของกล่อง ⓘ หัวกล่อง ย่อหน้า แถวตัวเลือก ข้อดี ข้อเสีย แนะนำ · กล่องจริงกับตัวอย่างในหน้าตั้งค่าหมายเหตุใช้ชิ้นนี้ตัวเดียวกัน (BUGS ข้อ 490 พี่กันสั่ง "มันต้องคืออันเดียวกันนะ แบบ 1:1") */
/** เครื่องหมายที่กล่องหมายเหตุวาดให้ดูของจริง รูปกับสีเดียวกับในหน้า (BUGS ข้อ 792) */
const MARKS: Record<string, ReactNode> = {
  ok: <IbTick size={14} />,
  no: <IcClose size={13} />,
  unknown: <IcUnknown size={14} />,
  right: <IbNext size={14} />,
  tall: <IbSnapEnd size={14} />,
  ratio: <IbCrop size={14} />,
  face: <IcTall size={14} />,
  flush: <IbJumpEnd size={14} />,
  auto: <IbWand size={14} />,
  own: <IbProps size={14} />,
  ...Object.fromEntries([..."ABCDEFGH"].map((c) => [`cup${c}`, <CupBadge key={c} cup={c} />])),
};

export function TipBody({
  title,
  tip,
  noAbbr,
  icons,
  onClose,
}: {
  title: string;
  tip: Tip;
  noAbbr?: boolean;
  icons?: ReactNode[];
  onClose?: () => void;
}) {
  const ex = abbrer(!noAbbr);
  return (
    <>
      <div className="tiph">
        <b>{ex(title)}</b>
        <button
          type="button"
          className="icon-btn"
          style={{ width: 26, height: 26, flex: "none" }}
          aria-label="ปิดคำอธิบาย"
          onClick={onClose}
        >
          <IcClose />
        </button>
      </div>
      <p className="tw">{ex(tip.w)}</p>
      {tip.o?.map(([n, e, p, c], i) => (
        <div className="to" key={n}>
          <b className={icons?.[i] ? "tmark" : tip.marks?.[i] && `tmark ${tip.marks[i]}`}>
            {icons?.[i] ?? MARKS[tip.marks?.[i] ?? ""]}
            {ex(n)}
          </b>{" "}
          {ex(e)}
          {p && (
            <div className="tp">
              <span>ข้อดี</span>
              <div>{ex(p)}</div>
            </div>
          )}
          {c && (
            <div className="tc">
              <span>ข้อเสีย</span>
              <div>{ex(c)}</div>
            </div>
          )}
        </div>
      ))}
      {tip.p && (
        <div className="tp top">
          <span>ข้อดี</span>
          <div>{ex(tip.p)}</div>
        </div>
      )}
      {tip.c && (
        <div className="tc top">
          <span>ข้อเสีย</span>
          <div>{ex(tip.c)}</div>
        </div>
      )}
      {tip.r && (
        <div className="tr">
          <span>แนะนำ</span>
          {ex(tip.r)}
        </div>
      )}
    </>
  );
}
