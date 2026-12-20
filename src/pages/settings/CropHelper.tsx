/* ตัวช่วยหาสันในหน้าครอปละเอียด เครต jacket-split ดูรูปแล้วบอกว่ามีสันไหม ขอบอยู่จุดไหน กดแล้ววางกรอบให้ (BUGS ข้อ 787.2)
   ดูอย่างเดียว ไม่บันทึก คนลากกรอบต่อเองได้ */
import { useEffect, useState } from "react";
import InfoTip from "../../components/InfoTip";
import { IbCrop, IbJumpEnd, IbTick, IbWand, IbProps, IcTall } from "../../components/icons";
import type { JacketHelp } from "../../lib/api";
import { askLook, peekLook } from "../../lib/jacketLook";
import { tip } from "../../lib/tips";
import { KIND_LABEL } from "./coverState";
import { frameOf, type Frame, type Part, type Size } from "./pixelStage";
import type { PixelCrop } from "./usePixelCrop";

type Way = "ครอปอัตโนมัติ" | "ตามสัน" | "ตามหน้า" | "ชิดขอบขวา";
const HELP_TIP = tip("CropHelper.HELP_TIP");

/** ตอนนี้เส้นกรอบอยู่ตรงที่ควรอยู่ไหม บอกเป็นประโยคเดียว เปลี่ยนตามทุกครั้งที่ขยับ (BUGS ข้อ 879.9) */
export function placeOf(h: JacketHelp, nat: Size, f: Frame): { ok: boolean; text: string } {
  const line = (part: number) => Math.round(part * nat.w);
  if (h.kind === "spine") {
    const off = f.left - line(h.frontX);
    if (!off) return { ok: true, text: "เส้นซ้ายตรงท้ายสันพอดี" };
    return { ok: false, text: off > 0 ? `ตัดเข้าปกหน้าไป ${off} จุด` : `ติดสันมา ${-off} จุด` };
  }
  if (h.faceX !== null && f.left === line(h.faceX)) return { ok: true, text: "หน้านักแสดงอยู่กลางกรอบแล้ว" };
  if (f.right === nat.w && f.left === line(1 - h.posterW)) return { ok: true, text: "กรอบชิดขอบขวาพอดี" };
  return { ok: false, text: "ไม่มีสันให้เทียบ ดูตัวอย่างข้างล่าง" };
}

export default function CropHelper({
  crop,
  path,
  reset,
}: {
  crop: PixelCrop;
  path: string;
  /** ปุ่มคืนกรอบเดิม ท้ายแถว */ reset: React.ReactNode;
}) {
  const { nat, frame, glide, setEdge, setMarks } = crop;
  /** คนบอกเองว่ามีหรือไม่มีสัน · ว่างให้เครตตัดสิน */
  const [told, setTold] = useState<{ path: string; has: boolean } | null>(null);
  const has = told?.path === path ? told.has : null;
  const key = `${path}|${has}`;
  const [got, setGot] = useState<{ key: string; help: JacketHelp | null; err: string } | null>(null);
  useEffect(() => {
    let live = true;
    const mark = (help: JacketHelp | undefined) => setMarks(help?.kind === "spine" ? [help.spineX, help.frontX] : []);
    mark(peekLook(path, has));
    askLook(path, has).then(
      (help) => {
        if (!live) return;
        setGot({ key, help, err: "" });
        mark(help);
      },
      (e) => {
        if (live) setGot({ key, help: null, err: String(e) });
      },
    );
    return () => {
      live = false;
    };
  }, [path, has, key, setMarks]);
  /** ปุ่มที่กำลังทำ · ผลของปุ่มที่เพิ่งกด ขึ้นติ๊กครู่หนึ่งแล้วกลับเป็นปกติ */
  const [busy, setBusy] = useState<Way | null>(null);
  const [say, setSay] = useState<{ name: Way; ok: boolean } | null>(null);
  const [own, setOwn] = useState(false);
  useEffect(() => {
    if (!say) return;
    const t = setTimeout(() => setSay(null), 1400);
    return () => clearTimeout(t);
  }, [say]);
  if (!nat) return null;
  const now = got?.key === key ? got : null;
  const help = now?.help ?? peekLook(path, has);
  const spine = help?.kind === "spine";
  const at = (part: number) => Math.round(part * nat.w);
  /** หาสันใหม่แล้ววางกรอบ กดซ้ำได้ทุกครั้ง แม้กรอบอยู่ตรงนั้นแล้ว (BUGS ข้อ 879.3) */
  const run = async (name: Way, want: boolean | null, pick: (h: JacketHelp) => Part | null) => {
    if (busy) return;
    setBusy(name);
    setSay(null);
    try {
      const h = await askLook(path, want, true);
      const to = pick(h);
      setTold(want === null ? null : { path, has: want });
      if (to) {
        setEdge("left");
        // อัตโนมัติเริ่มจากเต็มรูปทุกครั้ง กดซ้ำก็เห็นเส้นวิ่งเข้าไปหาสัน · กำหนดเองวิ่งจากกรอบที่อยู่ตอนนี้ (BUGS ข้อ 879.8)
        await glide(want === null ? frameOf(nat, { x: 0, w: 1 }) : frame, frameOf(nat, to));
      }
      setSay({ name, ok: !!to });
    } catch (e) {
      setGot({ key, help: null, err: String(e) });
    } finally {
      setBusy(null);
    }
  };
  const flush = (h: JacketHelp): Part => ({ x: 1 - h.posterW, w: h.posterW });
  const byFace = (h: JacketHelp): Part | null => (h.faceX === null ? null : { x: h.faceX, w: h.posterW });
  const bySpine = (h: JacketHelp): Part | null => (h.kind === "spine" ? { x: h.frontX, w: h.frontW } : null);
  const button = (icon: React.ReactNode, name: Way, title: string, go: () => void) => {
    const done = say?.name === name ? say : null;
    return (
      <button
        type="button"
        className="btn btn-sm btn-ghost"
        aria-disabled={busy ? true : undefined}
        data-run={busy === name ? "1" : done?.ok ? "done" : undefined}
        title={title}
        onClick={go}
        data-pxc-help-put={name}
      >
        {done?.ok ? <IbTick size={14} /> : icon}
        {done && !done.ok ? "หาไม่เจอ" : name}
      </button>
    );
  };
  const place = help ? placeOf(help, nat, frame) : { ok: false, text: now?.err ? "ลากกรอบเองได้ตามปกติ" : "กำลังดูรูป…" };
  const score = help && `คะแนนขอบ ${help.score.toFixed(1)} ลายตัดกัน ${(help.density * 100).toFixed(1)}%`;
  return (
    <div className="pxc-card" data-pxc-help={help?.kind ?? ""}>
      <div className="pxc-lab pxc-help-head" role="status">
        <span className="pxc-help-name">
          ตัวช่วยหาสัน
          <InfoTip title="ตัวช่วยหาสัน" tip={HELP_TIP} />
        </span>
        {now?.err ? (
          <span className="javpill warn" title={now.err}>
            ดูรูปนี้ไม่ได้
          </span>
        ) : help ? (
          <span
            className={"javpill " + (help.level === "high" && spine ? "ok" : "warn")}
            title={spine ? `สันจุด ${at(help.spineX)} ถึง ${at(help.frontX)}\n${score}` : (score ?? undefined)}
            data-pxc-help-kind
          >
            {KIND_LABEL[help.kind]}
            {spine && ` มั่นใจ ${Math.round(help.sure)}%`}
          </span>
        ) : (
          <span className="small">กำลังดูรูป…</span>
        )}
      </div>
      <div className="pxc-actions">
        {button(
          <IbWand size={14} />,
          "ครอปอัตโนมัติ",
          "หาสันใหม่แล้ววางกรอบให้ กดซ้ำได้",
          () => void run("ครอปอัตโนมัติ", null, (h) => bySpine(h) ?? byFace(h) ?? flush(h)),
        )}
        <button
          type="button"
          className={"btn btn-sm " + (own ? "btn-main" : "btn-ghost")}
          aria-expanded={own}
          title="เลือกเองว่าจะให้วางกรอบแบบไหน"
          onClick={() => setOwn(!own)}
          data-pxc-help-own
        >
          <IbProps size={14} />
          กำหนดเอง
        </button>
        {reset}
      </div>
      {/* แถวนี้สูงเท่ากันทั้งสองแบบ กดกำหนดเองแล้วของข้างล่างไม่ขยับ (BUGS ข้อ 879.6 879.9) */}
      {!own && (
        <div className={"pxc-help-now" + (place.ok ? " ok" : "")} data-pxc-help-now>
          {place.ok && <IbTick size={14} />}
          {place.text}
        </div>
      )}
      <div className="pxc-actions" hidden={!own} data-pxc-help-ways>
        {button(
          <IbCrop size={14} />,
          "ตามสัน",
          "ปกนี้มีสัน วางกรอบตั้งแต่ท้ายสันถึงขอบขวา",
          () => void run("ตามสัน", true, bySpine),
        )}
        {button(
          <IcTall size={14} />,
          "ตามหน้า",
          "ปกนี้ไม่มีสัน วางกรอบให้หน้านักแสดงอยู่กลาง",
          () => void run("ตามหน้า", false, byFace),
        )}
        {button(
          <IbJumpEnd size={14} />,
          "ชิดขอบขวา",
          "ปกนี้ไม่มีสัน วางกรอบสัดส่วนปกดีวีดีชิดขอบขวา",
          () => void run("ชิดขอบขวา", false, flush),
        )}
      </div>
    </div>
  );
}
