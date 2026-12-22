/* แถวประกอบของปกหนึ่งเรื่อง ป้ายบอกที่มา ปกสองแบบ รูปที่โหลดไว้ ปกเดิมในเครื่อง · ใช้ร่วมกันระหว่างการ์ดเล็กกับหน้าต่างตั้งค่าปก (BUGS ข้อ 741) */
import { useEffect, useState, type ReactNode } from "react";
import { IbBack, IbTick, IcCompare, IcTall, IcWide } from "../../components/icons";
import { javApi, thumbUrl, type CoverRec } from "../../lib/api";
import { VERDICT } from "../../lib/imgText";
import { methodOf, type LocalCover } from "./coverParts";
import { coverUrl, waiting } from "./coverState";
import type { CoverWork } from "./useCoverCard";

/** ป้ายบอกอยู่แล้วว่ายังไม่ได้ครอป ไม่ต้องครอป หรือคนครอปเอง ไม่ต่อคำว่าไม่มั่นใจ คำนั้นบอกเฉพาะที่ระบบเดา */
const WHOLE = new Set(["noSpine", "notCover", "square", "portrait", "manual"]);

export function CoverPills({ rec }: { rec: CoverRec }) {
  const how = methodOf(rec);
  return (
    <>
      <span className={"javpill " + (how.sure ? "ok" : "warn")}>
        {how.text}
        {rec.confident || WHOLE.has(rec.method) ? "" : " ไม่มั่นใจ"}
      </span>
      <span className={"javpill " + (rec.linked || !waiting(rec) ? "ok" : "warn")} data-jcov-state>
        {rec.linked ? "จับคู่แล้ว" : waiting(rec) ? "รอจับคู่" : "เก็บปกเดิม"}
      </span>
      {rec.watermark && (
        <span
          className="javpill warn"
          title="ปกฉบับดาวน์โหลดหรือปกจากเว็บมีลายน้ำ ระบบใช้ปกกล่องดีวีดีแทนเมื่อมี"
          data-jcov-watermark
        >
          ปกจากเว็บมีลายน้ำ {rec.watermark}
        </span>
      )}
    </>
  );
}

/** ปกฉบับดาวน์โหลดกับปกกล่องดีวีดี ใช้เฉพาะเรื่องเก่าที่ยังไม่มีรายการปกจากทุกเว็บ ในรายการนั้นมีสองรูปนี้อยู่แล้ว
    รูปเดียวกันขนาดเท่ากันไม่มีอะไรให้เลือก ไม่ขึ้นแถวนี้ (BUGS ข้อ 374.1 749.1) */
export function TwoTypes({ rec, w }: { rec: CoverRec; w: CoverWork }) {
  // ขนาดจริงของปกสองแบบ เทียบกันบนปุ่ม (BUGS ข้อ 405 พี่กัน "ขึ้นขนาดภาพให้ด้วย เทียบกัน")
  const { digital, dvd, at } = rec;
  const [dims, setDims] = useState<{ digital?: string; dvd?: string }>({});
  useEffect(() => {
    let live = true;
    for (const [k, f] of [
      ["digital", digital],
      ["dvd", dvd],
    ] as const) {
      const u = coverUrl(f, at);
      if (!u) continue;
      const im = new Image();
      im.onload = () => {
        if (live) setDims((d) => ({ ...d, [k]: `${im.naturalWidth} × ${im.naturalHeight}` }));
      };
      im.src = u;
    }
    return () => {
      live = false;
    };
  }, [digital, dvd, at]);
  const twin = rec.between?.verdict === "same" && dims.digital === dims.dvd;
  if (rec.nowPrinting || !digital || !dvd || twin) return null;
  const pick = (k: "digital" | "dvd", icon: ReactNode, name: string) => {
    const on = rec.chosen === k,
      size = dims[k];
    return w.btn(
      on ? <IbTick size={13} /> : icon,
      name + (size ? ` ${size}` : ""),
      () => void w.run(() => javApi.coverUpdate(rec.code, { chosen: k })),
      { why: on ? "ใช้แบบนี้อยู่" : undefined },
    );
  };
  // คำบอกอยู่บรรทัดของตัวเอง ปุ่มอยู่แถวเดียวกัน (BUGS ข้อ 409 พี่กัน "ปกสองอันนี้ ควรอยู่เเถวเดียวกัน")
  return (
    <div className="jcov-row small" data-jcov-types>
      <span className="jcov-two-t">
        มีปกสองแบบ{rec.between ? ` ต่างกัน ${rec.between.dhash} บิต (${VERDICT[rec.between.verdict]})` : ""}
      </span>
      {pick("digital", <IcWide size={13} />, rec.watermark ? "ปกจากเว็บ (มีลายน้ำ)" : "ปกฉบับดาวน์โหลด")}
      {pick("dvd", <IcTall size={13} />, "ปกกล่องดีวีดี")}
      {w.btn(<IcCompare size={13} />, "เทียบรูป", w.compare)}
    </div>
  );
}

/** รูปที่โหลดไว้เองในโฟลเดอร์ที่ตั้ง (BUGS ข้อ 411) */
export function LocalRow({ local, w }: { local: LocalCover[]; w: CoverWork }) {
  const [one] = local;
  if (!one) return null;
  return (
    <div className="jcov-row small" data-jcov-local>
      <span className="jcov-two-t">
        รูปที่โหลดไว้ {local.length} รูป
        {one.vsChosen ? ` ต่างจากปกที่ใช้ ${one.vsChosen.dhash} บิต (${VERDICT[one.vsChosen.verdict]})` : ""}
      </span>
      {w.btn(<IcCompare size={13} />, "เทียบรูป", w.compare)}
    </div>
  );
}

/** ปกเดิมในเครื่องไม่ตรงกับปกจากเว็บ วางข้างกันให้เลือก ไม่ตัดสินเอง (BUGS ข้อ 370.5) */
export function DiffersRow({ rec, w }: { rec: CoverRec; w: CoverWork }) {
  if (!w.differs || !rec.existing || !rec.existingPath) return null;
  return (
    <div className="jcov-row small" data-jcov-differs>
      <img className="jcov-old" src={thumbUrl(rec.existingPath) ?? ""} alt="ปกเดิม" draggable={false} />
      <span>
        ปกเดิมในเครื่องต่างจากปกจากเว็บ {rec.existing.dhash} บิต ({VERDICT[rec.existing.verdict]}) เลือกเองว่าจะใช้ปกไหน
      </span>
      {w.btn(<IcCompare size={13} />, "เทียบรูป", w.compare)}
      {w.btn(<IbBack size={13} />, "เก็บปกเดิม", w.keepOld)}
    </div>
  );
}
