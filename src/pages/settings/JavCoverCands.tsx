/* ปกจากทุกเว็บในการ์ดตรวจทานปก (BUGS ข้อ 476.1 476.2 476.3)
   พี่กันสั่ง "ตอนเราดึงข้อมูลมาตั้งแต่ต้น ให้ระบบมันดึงภาพมาให้เรากดเลือกได้ไหม ว่าจะเอาความละเอียดไหน"
   แต่ละตัวบอกเว็บที่ให้ไฟล์นี้ ขนาดภาพจริง ขนาดไฟล์ นามสกุล ลายน้ำ · กดรูปดูเต็ม · กดเทียบทั้งหมดวางทุกรูปข้างกัน
   ไฟล์เดียวกันเป๊ะจากหลายเว็บฝั่ง Rust รวมเป็นตัวเดียวแล้ว (covers_cands.rs) ที่นี่แสดงชื่อทุกเว็บที่ให้ไฟล์นั้น */
import { useState } from "react";
import ImageCompare, { type CompareImg } from "../../components/ImageCompare";
import SideScroll from "../../components/SideScroll";
import { IbTick, IcClose, IcCompare, IcPoster, IcUnknown } from "../../components/icons";
import { javApi, type AskedSite, type CoverCand, type CoverRec } from "../../lib/api";
import { coverUrl, KIND_LABEL } from "./coverState";

/** ขนาดไฟล์อ่านง่าย 128 KB 1.4 MB */
export function fileSize(b: number): string {
  return b >= 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`;
}

/** รูปใหญ่ของ FANZA ต้องกว้างถึงเท่านี้ เท่าเกณฑ์ของตัวดึง (fetch_hires.rs MIN_WIDTH) */
const BIG_WIDTH = 1000;
const SMALL = "FANZA รูปเล็ก";
const BIG = "FANZA รูปใหญ่";
/** ติดชื่อรูปใหญ่แต่รูปจริงไม่ใหญ่ ที่เก็บรูปใหญ่ของ FANZA บางเรื่องมีแค่กว้าง 800 (BUGS ข้อ 769) */
export const fakeBig = (c: CoverCand): boolean => c.sites.includes(BIG) && c.w < BIG_WIDTH;
/** รูปจากที่เก็บของ FANZA ไม่ว่าเว็บไหนส่งลิงก์มา */
const atFanza = (c: CoverCand): boolean => c.urls.some((u) => u.includes(".dmm.co.jp/"));
/** ชื่อเว็บของปกใบนี้ · รูปจากที่เก็บของ FANZA ขึ้นชื่อ FANZA ก่อนเว็บที่ส่งลิงก์มาให้ รูปเล็กหรือรูปใหญ่ดูจากขนาดจริง (BUGS ข้อ 757 769 771) */
function sitesOf(c: CoverCand): string[] {
  const rest = c.sites.filter((s) => !s.startsWith("FANZA"));
  if (!atFanza(c) && rest.length === c.sites.length) return rest;
  return [c.w < BIG_WIDTH ? SMALL : BIG, ...rest];
}

/** ป้ายของตัวเลือกในตัวดูรูปและหน้าต่างเทียบ เว็บ ขนาดภาพ ขนาดไฟล์ นามสกุล */
export function candLabel(c: CoverCand): string {
  return `${sitesOf(c).join(" + ")}  ${c.w} × ${c.h}  ${fileSize(c.bytes)} ${c.ext.toUpperCase()}`;
}

/** ชื่อไฟล์กับโฟลเดอร์จากที่อยู่เต็ม ให้แผงข้อมูลรูป */
export const fileInfo = (path: string): { name: string; storage: string; format: string } => {
  const at = Math.max(path.lastIndexOf("\\"), path.lastIndexOf("/")),
    name = path.slice(at + 1);
  return { name, storage: path.slice(0, Math.max(0, at)), format: name.slice(name.lastIndexOf(".") + 1).toUpperCase() };
};

/** รูปของตัวเลือกหนึ่งใบ พร้อมข้อมูลไฟล์จริงกับลิงก์ที่ได้มา (BUGS ข้อ 805) */
function candImage(rec: CoverRec, c: CoverCand): CompareImg[] {
  const src = coverUrl(c.path, rec.at);
  if (!src) return [];
  const kind = c.look
    ? `${KIND_LABEL[c.look.kind]}${c.look.kind === "spine" ? ` มั่นใจ ${Math.round(c.look.sure)}%` : ""}`
    : "";
  const note = [`ได้จาก ${sitesOf(c).join(" + ")}`, kind, c.watermark && `มีลายน้ำ ${c.watermark}`, ...c.urls];
  return [
    {
      label: candLabel(c),
      src,
      info: {
        ...fileInfo(c.path),
        format: c.ext.toUpperCase(),
        sizeBytes: c.bytes,
        note: note.filter(Boolean).join("\n"),
      },
    },
  ];
}

/** รูปของตัวเลือกทุกตัว ตัวที่ใช้อยู่ขึ้นก่อน */
export function candImages(rec: CoverRec): CompareImg[] {
  const list = [...(rec.cands ?? [])].sort((a, b) => Number(inUse(rec, b)) - Number(inUse(rec, a)));
  return list.flatMap((c) => candImage(rec, c));
}

/** ใบนี้ใช้อยู่ไหม · เลือกเป็นปกกล่องดีวีดีหรือปกฉบับดาวน์โหลดไว้ ใบเดียวกันในรายการต้องขึ้นว่าใช้อยู่ด้วย (BUGS ข้อ 741) */
export function inUse(rec: CoverRec, c: CoverCand): boolean {
  if (rec.chosen === "dvd") return c.path === rec.dvd || c.sites.some((s) => s === SMALL || s === "FANZA กล่องดีวีดี");
  if (rec.chosen === "digital") return c.path === rec.digital;
  return rec.chosen === `cand:${c.id}`;
}

/** ไม่ได้ปกเพราะอะไร เป็นภาษาคน · silent คือติดต่อเว็บไม่ได้หรือโดนกัน ยังไม่รู้ว่ามีปกไหม ต่างจากเว็บที่ตอบว่าไม่มี */
export function whyNot(x: AskedSite): { text: string; silent: boolean } {
  if (!x.err) return { text: "ไม่มีปกเรื่องนี้", silent: false };
  if (/error: 403|cloudflare.*(ด่าน|กัน)|โดนกัน|ถูกกัน/i.test(x.err))
    return { text: "เว็บกันโปรแกรมไว้ ยังไม่รู้ว่ามีปกไหม", silent: true };
  if (/DNS|timed? ?out|หมดเวลา|ติดต่อ.*ไม่ได้|error: 5\d\d/i.test(x.err))
    return { text: "ติดต่อเว็บไม่ได้ ยังไม่รู้ว่ามีปกไหม", silent: true };
  // หน้าที่ได้มาไม่ใช่หน้าเรื่อง มักเป็นด่านของเว็บ
  if (/แกะข้อมูล.*ไม่สำเร็จ/.test(x.err)) return { text: "อ่านหน้าเว็บไม่ได้ ยังไม่รู้ว่ามีปกไหม", silent: true };
  return { text: "ไม่มีเรื่องนี้", silent: false };
}

/** รายชื่อเว็บที่ถามตอนดึง ครบทุกเว็บ ได้ปก ไม่มี แล้วเว็บที่ไม่ตอบ ชี้แล้วบอกเหตุผล (BUGS ข้อ 771) */
function Asked({ rec }: { rec: CoverRec }) {
  const list = (rec.asked ?? []).map((x) => ({ site: x.site, got: x.cover, ...whyNot(x) }));
  const got = list.filter((x) => x.got);
  const none = list.filter((x) => !x.got && !x.silent);
  const silent = list.filter((x) => !x.got && x.silent);
  return (
    <div className="small jcov-asked" data-jcov-asked={list.length}>
      {list.length ? (
        <>
          <span>
            ถาม {list.length} ที่ ได้ปก {got.length}
            {silent.length > 0 && ` ไม่ตอบ ${silent.length}`}
          </span>
          {[...got, ...none, ...silent].map((x) => (
            <span key={x.site} className={x.got ? "ok" : x.silent ? "warn" : ""} title={x.got ? "ได้ปกจากที่นี่" : x.text}>
              {x.got ? <IbTick size={11} /> : x.silent ? <IcUnknown size={11} /> : <IcClose size={10} />}
              {x.site}
            </span>
          ))}
        </>
      ) : (
        "ยังไม่มีรายชื่อเว็บที่ถาม ดึงใหม่แล้วจะขึ้น"
      )}
    </div>
  );
}

export default function JavCoverCands(p: {
  rec: CoverRec;
  /** แถวเดียวเลื่อนซ้ายขวา ใช้ในหน้าต่างตั้งค่าปก · ไม่ใส่คือแถวละสามใบ */ row?: boolean;
  busy: boolean;
  run: (f: () => Promise<CoverRec | void>, ok?: string) => void;
  onView: (imgs: CompareImg[], i: number) => void;
}) {
  const { rec } = p;
  const cands = rec.cands ?? [];
  const [comparing, setComparing] = useState(false);
  if (cands.length === 0) return null;
  const imgs = cands.flatMap((c) => candImage(rec, c));
  const widest = Math.max(...cands.map((c) => c.w));
  const cards = cands.map((c, i) => {
    const on = inUse(rec, c);
    const src = coverUrl(c.path, rec.at) ?? "";
    return (
      <div key={c.id} className={"jcov-cand" + (on ? " on" : "")} data-jcov-cand={c.id}>
        <button
          type="button"
          className="jcov-cand-img"
          onClick={() => p.onView(imgs, i)}
          title="กดดูรูปเต็ม"
          aria-label={`ดูรูปเต็ม ${sitesOf(c).join(" + ")}`}
        >
          <img src={src} alt="" draggable={false} />
        </button>
        <span className="jcov-cand-site" title={c.urls.join("\n")} data-jcov-cand-sites>
          {sitesOf(c).join(" + ")}
        </span>
        {c.watermark && (
          <span className="javpill warn" data-jcov-cand-wm>
            ลายน้ำ {c.watermark}
          </span>
        )}
        {c.look && (
          <span
            className={"javpill jcov-cand-kind " + (c.look.kind === "spine" ? "ok" : "warn")}
            title={c.look.kind === "spine" ? `มั่นใจว่าขอบสันถูก ${Math.round(c.look.sure)}%` : "ไม่มีสันให้ตัด ระบบไม่ครอปให้"}
            data-jcov-cand-kind={c.look.kind}
          >
            {KIND_LABEL[c.look.kind]}
          </span>
        )}
        {/* ขนาดภาพ ขนาดไฟล์ ปุ่ม ชิดล่าง ชื่อเว็บยาวกี่บรรทัดหรือมีป้ายลายน้ำก็อยู่ระดับเดียวกันทุกใบ (BUGS ข้อ 755) */}
        <span className="small jcov-cand-dim" data-jcov-cand-dim>
          {c.w} × {c.h}
          {c.w === widest && cands.some((o) => o.w < widest) ? <b className="jcov-cand-best"> ใหญ่สุด</b> : null}
        </span>
        <span className="small" data-jcov-cand-file>
          {fileSize(c.bytes)} {c.ext.toUpperCase()}
        </span>
        <button
          type="button"
          className={"btn btn-sm " + (on || p.busy ? "btn-wait" : "btn-ghost")}
          aria-disabled={on || p.busy || undefined}
          title={on ? "ใช้ปกนี้อยู่" : p.busy ? "กำลังทำงาน รอให้เสร็จก่อน" : "ใช้ปกนี้ ระบบคิดกรอบครอปให้ใหม่ กดยืนยันแล้วจึงจับคู่"}
          onClick={() => {
            if (!on && !p.busy) p.run(() => javApi.coverUpdate(rec.code, { chosen: `cand:${c.id}` }));
          }}
          data-jcov-cand-use
        >
          {/* ทุกปุ่มในการ์ดมีไอคอน (BUGS ข้อ 381 ตัวตรวจ check-jav-covers ตกที่นี่ 25 ปุ่ม แคลร์เจอตอนลองบนโปรแกรมจริงข้อ 583.6) */}
          {on ? (
            <>
              <IbTick size={13} />
              ใช้อยู่
            </>
          ) : (
            <>
              <IcPoster size={13} />
              ใช้ปกนี้
            </>
          )}
        </button>
      </div>
    );
  });
  return (
    <div className="jcov-cands" data-jcov-cands={cands.length}>
      <div className="jcov-row small">
        <span className="jcov-two-t">
          ปกจากทุกเว็บ {cands.length} แบบ{rec.picked ? " เลือกเองไว้แล้ว" : ""}
        </span>
        {cands.length > 1 && (
          <button
            type="button"
            className="btn btn-sm btn-ghost"
            onClick={() => setComparing(true)}
            title="วางทุกรูปข้างกัน ซูมเลื่อนพร้อมกัน"
            data-jcov-cands-compare
          >
            <IcCompare size={13} />
            เทียบทั้งหมด
          </button>
        )}
      </div>
      {p.row ? (
        <SideScroll className="jcov-cand-list">{cards}</SideScroll>
      ) : (
        <div className="jcov-cand-list">{cards}</div>
      )}
      <Asked rec={rec} />
      {comparing && (
        <ImageCompare
          images={imgs}
          start="all"
          note={`ปกจากทุกเว็บ ${cands.length} แบบ`}
          onClose={() => setComparing(false)}
        />
      )}
    </div>
  );
}
