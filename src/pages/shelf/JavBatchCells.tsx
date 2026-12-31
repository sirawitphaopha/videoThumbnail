/* ช่องในแถวของหน้าต่างดึงข้อมูลจากรหัส แยกจาก JavBatchDialog.tsx ให้คอมโพเนนต์หลักไม่เกิน 200 บรรทัด (BUGS ข้อ 430) เนื้อเดิมไม่แก้ */
import { useState, type Dispatch, type SetStateAction } from "react";
import ThaiInput from "../../components/ThaiInput";
import { IbPencil, IcCopy, IcLink, IcPaste, IcPoster, IcRefresh } from "../../components/icons";
import CtxMenu, { copyText } from "../../components/CtxMenu";
import { L } from "../../lib/ctxLabels";
import HoverBig from "../../components/HoverBig";
import { EDITION_LABEL, chosenPath, infoApi, javApi, thumbUrl, type CoverRec } from "../../lib/api";
import OnlineOffHint, { isOnlineOff } from "./OnlineOffHint";
import JavAsked from "./JavAsked";
import JavFetchErr from "./JavFetchErr";
import { SamplePill } from "./javSample";
import type { ImagesView } from "../../components/ImagesViewer";
import { CoverWait, InfoWait } from "./JavBatchWait";
import { methodOf, TallPreview } from "../settings/coverParts";
import { coverUrl, waitWhy } from "../settings/coverState";
import CoverSetup from "../settings/CoverSetup";
import { useSay } from "../../components/Say";
import { actressLabel } from "../../lib/javMeta";
import { studioName } from "../../lib/studioNames";
import FitValue from "./FitValue";
import { sameCode, type Row } from "./JavBatchDialog";

/** เว็บที่ใช้หาชื่อนักแสดง · FC2 กับเรื่องไม่เซ็นเซอร์ (1Pondo Caribbeancom และพวก) JavLibrary ไม่มี ใช้ JavDB · รหัสค่ายทั่วไปใช้ JavLibrary
 *  (BUGS ข้อ 584.22 พี่กัน "ไม่เอาเว็บตั้งต้นเป็น jaclibary เพราะมันไม่มีค่ายนี้") */
export function castSite(r: Row): "javdb" | "javlibrary" {
  const code = r.code.trim().toUpperCase();
  const uc =
    code.startsWith("FC2") ||
    /^\d{6}[-_]\d{2,3}$/.test(code) ||
    r.tags.includes("uncensored") ||
    /無修正/.test(r.meta?.titleOrig ?? "");
  return uc ? "javdb" : "javlibrary";
}

/** ป้ายความละเอียดจริงจากช่องวิดีโอของคลัง ("1920 × 1080 H.264 …") แบบเดียวกับ media/probe.rs res_label ด้านยาว · 2160p เขียน 4K
 *  (BUGS ข้อ 584.27 พี่กันสั่ง "ใส่หน่อย" ต่อจากคำถาม "เธอใส่ tag ขนาดวิดีโอยัง") */
export function realRes(video: string | null): { label: string; size: string } | null {
  const m = video?.match(/^(\d+)\s*[×xX]\s*(\d+)/);
  if (!m) return null;
  const a = +m[1],
    b = +m[2],
    w = Math.max(a, b),
    h = Math.min(a, b);
  // 1080 เขียน FHD 720 เขียน HD (ข้อ 584.28 พี่กัน "1080 ใช้ FHD 720 ใช้ HD")
  const label = w >= 3800 ? "4K" : w >= 2500 ? "1440p" : w >= 1900 ? "FHD" : w >= 1260 ? "HD" : `${h}p`;
  return { label, size: `${a} × ${b}` };
}

export type Step = { code: string; source: string; n: number; total: number; t0: number };

/** แก้รหัสหลังดึงแล้ว ข้อมูลกับปกของรหัสเดิมล้างทิ้ง ต้องดึงใหม่ ไม่เอาข้อมูลเรื่องเดิมไปลงรหัสใหม่ (AUDIT-2026-12-12 ข้อ 34 · BUGS ข้อ 450.7) */
export function codeChanged(x: Row, v: string, confidence: Row["confidence"] = "none"): Row {
  const keep = !x.meta || !v.trim() || sameCode(x.meta.code, v);
  // พิมพ์รหัสเองแล้ว ผลเก่าที่บอกว่าหาไม่เจอเป็นของรหัสเดิม
  const next = { ...x, code: v, confidence, err: "" };
  return keep ? next : { ...next, meta: null, cover: null };
}

export function CodeCell({ r, i, setRows }: { r: Row; i: number; setRows: Dispatch<SetStateAction<Row[]>> }) {
  const { say, said } = useSay();
  // คลิกขวาที่ช่องรหัส เมนูกลางของโปรแกรม คัดลอก วาง แกะใหม่ (BUGS ข้อ 584.8 พี่กัน "รหัสที่แกะได้ ต้องแก้ไขได้ คลิกขวาคัดลอกได้")
  // โปรแกรมปิดเมนูคลิกขวาของเบราว์เซอร์ทั้งโปรแกรม (BUGS ข้อ 203.78) ช่องนี้จึงต้องมีเมนูของตัวเอง
  const [ctx, setCtx] = useState<{ x: number; y: number } | null>(null);
  const setCode = (v: string, sure?: Row["confidence"]) =>
    setRows((prev) => prev.map((x, k) => (k === i ? codeChanged(x, v, sure) : x)));
  return (
    <td>
      <div
        style={{ width: 150 }}
        onContextMenu={(e) => {
          e.preventDefault();
          setCtx({ x: e.clientX, y: e.clientY });
        }}
        title="แก้รหัสได้ คลิกขวาเพื่อคัดลอกหรือวาง"
        data-jav-code
      >
        <ThaiInput className="jcode-in" label={`รหัสของ ${r.movie.name}`} value={r.code} onChange={(v) => setCode(v)} />
      </div>
      <div style={{ marginTop: 3 }} className="jedit">
        <span className={"javpill " + (r.confidence === "exact" ? "ok" : "warn")}>
          {!r.code.trim()
            ? "อ่านไม่ออก"
            : r.confidence === "exact"
              ? "แม่นยำ"
              : r.confidence === "guess"
                ? "ไม่แน่ใจ เดาจากชื่อ"
                : "กรอกเอง"}
        </span>
        <SamplePill m={r.movie} />
        {/* ป้ายรุ่นจากชื่อไฟล์ สีเขียวหัวเป็ด ต่างจากป้ายแม่นยำสีเขียวอ่อน ไม่เซ็นเซอร์กับหลุดคงสีเดิม (BUGS ข้อ 584.8 พี่กัน "recude mosaic ใส่สีให้ตา่าง") */}
        {/* ความละเอียดจริงของไฟล์ ป้ายความละเอียดจากชื่อไฟล์ไม่ขึ้นซ้ำเมื่อรู้ค่าจริงแล้ว (ข้อ 584.27) */}
        {(() => {
          const rr = realRes(r.movie.video);
          return rr ? (
            <span className="javpill res" title={`ความละเอียดจริงของไฟล์ ${rr.size}`} data-jav-res>
              {rr.label}
            </span>
          ) : null;
        })()}
        {r.tags
          .filter((t) => !(realRes(r.movie.video) && ["4k", "1080p", "720p"].includes(t)))
          .map((t) => (
            <span
              key={t}
              className={"javpill " + (t === "uncensored" || t === "leak" ? "uc" : "tag")}
              data-jav-edition={t}
            >
              {EDITION_LABEL[t] ?? t}
            </span>
          ))}
      </div>
      {said}
      {ctx && (
        <CtxMenu
          menu="javCode"
          title={r.code.trim() || "ช่องรหัส"}
          x={ctx.x}
          y={ctx.y}
          onClose={() => setCtx(null)}
          groups={[
            [
              {
                id: "copyCode",
                label: L("copyCode"),
                icon: <IcCopy size={15} />,
                why: r.code.trim() ? null : "ช่องรหัสว่าง",
                run: () =>
                  void copyText(r.code.trim()).then(
                    () => say({ kind: "ok", title: "คัดลอกรหัสแล้ว", detail: r.code.trim() }),
                    (e) => say({ kind: "bad", title: "คัดลอกไม่ได้", detail: String(e) }),
                  ),
              },
              {
                id: "pasteCode",
                label: L("pasteCode"),
                icon: <IcPaste size={15} />,
                run: () =>
                  void infoApi.clipboardText().then(
                    (s) => {
                      const v = s.trim().split(/\s+/)[0] ?? "";
                      if (v) setCode(v.toUpperCase());
                      else say({ kind: "warn", title: "คลิปบอร์ดว่าง" });
                    },
                    (e) => say({ kind: "bad", title: "อ่านคลิปบอร์ดไม่ได้", detail: String(e) }),
                  ),
              },
              {
                id: "reparseCode",
                label: L("reparseCode"),
                icon: <IcRefresh size={15} />,
                run: () =>
                  void javApi.parseCode(r.movie.name + "." + r.movie.ext).then((p) => {
                    if (p.code) setCode(p.code, p.confidence);
                    else say({ kind: "warn", title: "แกะรหัสจากชื่อไฟล์ไม่ได้" });
                  }),
              },
            ],
          ]}
        />
      )}
    </td>
  );
}

export function InfoCell({
  r,
  mode,
  step,
  onSettings,
  onFindCast,
  onRename,
}: {
  r: Row;
  mode: "romaji" | "kanji" | "both";
  step: Step | null;
  onSettings?: () => void;
  /** เปิดหน้าต่างเตือนของแถวนี้ ให้เปลี่ยนชื่อไฟล์ (BUGS ข้อ 1398) */
  onRename: () => void;
  /** เปิด JavLibrary ในหน้าต่างเว็บที่หน้าเรื่องนี้ เติมชื่อนักแสดงที่ตัวดึงอัตโนมัติเอามาไม่ได้ (BUGS ข้อ 584.7) */ onFindCast?: () => void;
}) {
  // ชื่อค่ายแบบเดียวกับหน้าอื่น ญี่ปุ่นกับอังกฤษเป็นค่ายเดียว (BUGS ข้อ 1417.6)
  const studio = studioName(r.meta?.studioEn || r.meta?.studio || "");
  return (
    <td>
      {r.busy ? (
        <InfoWait step={step?.code === r.code.trim().toUpperCase() ? step : null} />
      ) : r.err ? (
        isOnlineOff(r.err) ? (
          <OnlineOffHint err={r.err} onSettings={onSettings} />
        ) : (
          <JavFetchErr err={r.err} onRename={onRename} />
        )
      ) : r.meta ? (
        <>
          {r.warn && (
            <div className="small jbatch-hold" data-jav-rowwarn>
              {r.warn}
            </div>
          )}
          {/* ชื่อเรื่องญี่ปุ่นบรรทัดแรก ชื่ออังกฤษใต้ลงมา อยู่ในช่องข้อมูลเลย ไม่แยกแถวที่สองที่ล้นขวา (BUGS ข้อ 580.7 พี่กันถาม "ชื่อญี่ปุ่นอยุ่ไหน" · เดิมแถวที่สองข้อ 378) */}
          {r.meta.titleOrig && (
            <div className="jinfo-ja" lang="ja" title={r.meta.titleOrig} data-jav-title-ja>
              {r.meta.titleOrig}
            </div>
          )}
          {r.meta.titleEn && (
            <div className="jinfo-en" title={r.meta.titleEn} data-jav-title-en>
              {r.meta.titleEn}
            </div>
          )}
          {/* การ์ดสามใบกว้างเท่ากัน หัวเล็กบอกช่อง ค่าตัวหนา ช่องที่ว่างขึ้นขีดจาง การ์ดไม่หาย แถวสมมาตรทุกเรื่อง
              (BUGS ข้อ 584.4 พี่กัน "ชื่อนักแสดง ค่าย เเละวันขาย เราอยากให้เด่นขึ้น ใส่การ์ดได้ เเละเรียงกันให้สมมาตร แย่งเนื้อที่สามช่วงเลย") */}
          <div className="jinfo-cards" data-jav-info-cards>
            <div className="jinfo-card" data-jav-card="actresses">
              <span className="jinfo-k">นักแสดง</span>
              <FitValue text={r.meta.actresses.map((a) => actressLabel(a, mode)).join(", ")} none="ยังไม่ได้ชื่อนักแสดง" />
              {/* ตัวดึงอัตโนมัติโดน Cloudflare ของ JavLibrary กัน (ตอบ 403) และ r18.dev ไม่มีชื่อนักแสดงของบางค่าย เช่น SOD
                  เปิดหน้าเรื่องในหน้าต่างเว็บของโปรแกรม ผ่านด่านครั้งเดียว อ่านหน้าแล้วเติมเฉพาะช่องที่ว่าง (BUGS ข้อ 584.7 พี่กัน "เราดูใน javlivary มันมีนะ สามคนเลย") */}
              {!r.meta.actresses.length && onFindCast && (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm jinfo-find"
                  title={`เปิดหน้าเรื่องนี้ใน ${castSite(r) === "javdb" ? "JavDB" : "JavLibrary"} ผ่านหน้าต่างเว็บ แล้วอ่านชื่อนักแสดงมาเติม`}
                  onClick={onFindCast}
                  data-jav-find-cast={castSite(r)}
                >
                  <IcLink size={12} />
                  หาจาก {castSite(r) === "javdb" ? "JavDB" : "JavLibrary"}
                </button>
              )}
            </div>
            <div className="jinfo-card" data-jav-card="studio">
              <span className="jinfo-k">ค่าย</span>
              <FitValue text={studio} none="ไม่มีข้อมูล" />
            </div>
            <div className="jinfo-card" data-jav-card="release">
              <span className="jinfo-k">วางขาย</span>
              <FitValue text={r.meta.releaseDate} none="ไม่มีข้อมูล" />
            </div>
          </div>
          <JavAsked key={r.meta.code} asked={r.meta.asked ?? []} />
          {r.manual && r.meta !== r.manual && (
            <div style={{ marginTop: 3 }}>
              <span
                className="javpill warn"
                data-jav-manual-keep
                title="ข้อมูลเดิมของเรื่องนี้แก้เองไว้ บันทึกแล้วคงช่องที่แก้เอง เติมเฉพาะช่องที่ว่าง"
              >
                แก้เองไว้ เติมเฉพาะช่องที่ว่าง
              </span>
            </div>
          )}
        </>
      ) : !r.code.trim() ? (
        <span className="jerr-head">
          <span className="toolbad">อ่านรหัสจากชื่อไฟล์ไม่ออก</span>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onRename} data-jav-miss-open="unread">
            <IbPencil size={12} />
            เปลี่ยนชื่อไฟล์
          </button>
        </span>
      ) : (
        <span className="small" style={{ color: "var(--txt3)" }}>
          ยังไม่ได้ดึง
        </span>
      )}
    </td>
  );
}

export function CoverCell({ r, onSet }: { r: Row; onSet: (code: string) => void }) {
  const setCoverOf = onSet;
  /** กำลังดึงใหม่ ปกที่มีเป็นของรอบเก่า ขึ้นโครงจางจนได้ของใหม่ (BUGS ข้อ 817.1) */
  const wait = r.busy || r.coverBusy;
  const noSet = wait || !r.cover || r.cover.nowPrinting;
  return (
    // กริดอยู่ในกล่องข้างใน ช่องยังเป็นช่องตาราง เส้นใต้แถวไม่ขาด (BUGS ข้อ 580.7 · เดิมตั้งกริดที่ td เอง เส้นใต้ขึ้นแค่ช่องนี้)
    <td data-jav-cover>
      <div className="jcov-cell">
        {r.coverBusy ? (
          <CoverWait label="กำลังโหลดปก" />
        ) : r.busy ? (
          <CoverWait label="รอปก" />
        ) : (
          r.cover &&
          (r.cover.nowPrinting ? (
            <span className="javpill warn" title={r.cover.note}>
              ปกยังไม่ออก
            </span>
          ) : (
            (() => {
              const c = r.cover!;
              const src = coverUrl(chosenPath(c), c.at) ?? "",
                ratio = 800 / 538,
                high = Math.min(162, Math.floor(112 / (c.w * ratio)));
              return src ? (
                <>
                  {/* ชี้แล้วขึ้นปกเต็มแนวนอนข้างรูป แบบเดียวกับตารางชั้นวาง กดแล้วขยายเต็มจอ · ปกตั้งสูง 150 (ข้อ 584.19 ขยายอีก 25% · รอบแรก 120 เดิม 80)
              (BUGS ข้อ 584.5 พี่กัน "เอาเมาส์ชี้เเล้วมันจะเเสดง popup … ภาพตัวเต็มนั้นคือเเนวนอน" · "ขยายขนาดในหน้านี้อีกสัก 50%") */}
                  <HoverBig src={src} ratio={ratio} name={`ปกเต็มของ ${c.code}`} clickOpen>
                    {/* ปกสูง 162 เต็มแถว เหมือนอยู่กึ่งกลางแถว (ข้อ 584.21) · กว้างไม่เกิน 112 คอลัมน์ไม่ขยับ (ข้อ 584.20)
                ปกที่ไม่ได้ครอป (รูปเต็มแบบ FC2) แสดงรูปจริงตามสัดส่วนในกรอบเดียวกัน เดิมคิดสัดส่วน 800 × 538 ตายตัวแล้วกว้างเกินช่อง */}
                    <span className="jcov-duo">
                      {/* สันกล่องข้างปก สูงเท่ากัน ตัดจากปกกางใบเดียวกัน (BUGS ข้อ 1433) */}
                      {c.spine && c.w < 0.999 && (
                        <span title="สันกล่อง" data-jav-spine>
                          <TallPreview src={src} x={c.spine.x} w={c.spine.w} height={high} ratio={ratio} min={4} />
                        </span>
                      )}
                      {c.w >= 0.999 ? (
                        <img className="jcov-whole" src={src} alt="" draggable={false} />
                      ) : (
                        <TallPreview src={src} x={c.x} w={c.w} height={high} ratio={ratio} />
                      )}
                    </span>
                  </HoverBig>
                  {/* ป้ายกับปุ่มอยู่ขวาของรูป แถวไม่สูงยาว (BUGS ข้อ 407 พี่กัน "ที่ว่างเยอะไป") */}
                  <span className="jcov-side">
                    <span className={"javpill " + (methodOf(c).sure ? "ok" : "warn")}>{methodOf(c).text}</span>
                    {/* บอกแค่ว่ามีปกหนัง ไม่ต้องบอกว่าเป็นปกดีวีดี (BUGS ข้อ 584.18) */}
                    {c.digital && c.dvd && (
                      <span className="javpill" data-jav-has-cover>
                        มีปกหนัง
                      </span>
                    )}
                    {c.watermark && (
                      <span className="javpill warn" data-jav-watermark>
                        ปกจากเว็บมีลายน้ำ {c.watermark}
                      </span>
                    )}
                    {/* จับคู่แล้ว กดยืนยันแล้วจับคู่ให้ หรือต้องจับคู่เองเพราะอะไร (BUGS ข้อ 761 พี่กัน "เเละมีป้ายเตืือนบอก") */}
                    <PairPill c={c} />
                    {c.existing && c.existing.verdict !== "same" && (
                      <span className="javpill warn" data-jav-cover-differs>
                        ปกเดิมต่าง {c.existing.dhash} บิต
                      </span>
                    )}
                  </span>
                </>
              ) : null;
            })()
          ))
        )}
        {/* ยังไม่มีปก ขึ้นกรอบปกว่างแถบเอียงแบบชั้นวาง ขนาดเท่าปกเล็ก (BUGS ข้อ 583.1 พี่กันสั่ง "ตอนปกยังไม่ขึ้น ก้ใส่ปกว่างไว้ด้วย") */}
        {!r.coverBusy && !r.busy && (!r.cover || (!r.cover.nowPrinting && !thumbUrl(chosenPath(r.cover)))) && (
          <span className="jcov-empty" aria-label="ยังไม่มีปก" data-jav-cover-empty />
        )}
        {/* เดิมพาไปหน้าใส่โปสเตอร์ กดกลับไม่ได้ ตอนนี้เปิดการ์ดตรวจทานปกซ้อนบนหน้าต่างนี้ (BUGS ข้อ 410) */}
        <button
          type="button"
          className={"btn btn-sm " + (noSet ? "btn-wait" : "btn-ghost")}
          aria-disabled={noSet || undefined}
          title={
            wait
              ? "กำลังดึงเรื่องนี้อยู่ ได้ปกใหม่แล้วค่อยตั้งค่า"
              : !r.cover
                ? "ยังไม่มีปก ดึงข้อมูลจากรหัสก่อน"
                : r.cover.nowPrinting
                  ? "ปกยังไม่ออก"
                  : "ครอป เลือกปก เทียบรูป และจับคู่ปกของเรื่องนี้"
          }
          onClick={() => {
            if (r.cover && !noSet) setCoverOf(r.cover.code);
          }}
          data-jav-cover-set
        >
          <IcPoster size={13} />
          ตั้งค่าปก
        </button>
      </div>
    </td>
  );
}

/** ปกเรื่องนี้จะจับคู่ให้เองไหมตอนกดยืนยันที่เลือก */
function PairPill({ c }: { c: CoverRec }) {
  const why = waitWhy(c);
  if (why)
    return (
      <span
        className="javpill warn"
        title="กดยืนยันที่เลือกแล้วบันทึกแค่ข้อมูล กดตั้งค่าปกเพื่อครอปและจับคู่ตอนนี้ หรือไปทำทีหลังในตั้งค่า หัวข้อปกหนังผู้ใหญ่"
        data-jav-pair="wait"
      >
        {why}
      </span>
    );
  return (
    <span
      className="javpill ok"
      title={c.linked ? "ปกนี้จับคู่กับหนังแล้ว" : "กดยืนยันที่เลือกแล้วจับคู่ปกนี้ให้ทันที"}
      data-jav-pair={c.linked ? "done" : "ready"}
    >
      {c.linked ? "จับคู่แล้ว" : "พร้อมจับคู่"}
    </span>
  );
}

/** การ์ดตรวจทานปกของเรื่องที่กดตั้งค่าปก ซ้อนบนหน้าต่างดึงข้อมูล ปิดแล้วอยู่ที่เดิม (BUGS ข้อ 410) */
export function CoverSetDialog({
  rec,
  onClose,
  onView,
  onChange,
}: {
  rec: CoverRec | null;
  onClose: () => void;
  onView: (view: ImagesView) => void;
  onChange: (r: CoverRec) => void;
}) {
  return rec ? (
    <CoverSetup
      key={rec.code}
      rec={rec}
      onClose={onClose}
      onView={(imgs, i) => onView({ imgs, i })}
      onChange={onChange}
    />
  ) : null;
}
