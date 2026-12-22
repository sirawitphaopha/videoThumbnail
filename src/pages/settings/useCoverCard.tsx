/* งานของปกหนึ่งเรื่อง ยืนยันและจับคู่ เก็บปกเดิม บันทึก PNG เทียบรูป หมุนพลิกเอียง ดูปกเต็มจอ
   ใช้ร่วมกันสองหน้าตา การ์ดเล็กในหน้าตรวจทานปก (CoverCard) กับหน้าต่างตั้งค่าปก (CoverSetup) · แยกจาก SetAdultCovers.tsx (BUGS ข้อ 741) */
import { useState, type ReactNode } from "react";
import CropDialog from "../../components/CropDialog";
import ImageCompare, { type CompareImg } from "../../components/ImageCompare";
import { IbCrop, IbRotR, IbTick } from "../../components/icons";
import { chosenPath, javApi, posterApi, thumbUrl, type CoverRec, type PosterInfo } from "../../lib/api";
import { coverUrl, differs as differsOf, uncropped } from "./coverState";
import AdultCropEditor from "./AdultCropEditor";
import CoverOverAsk, { overPics, type OverSay } from "./CoverOverAsk";
import { cutColumn } from "./cutImage";
import {
  CROP_FINE_TIP,
  CROP_TURN_TIP,
  cropPatch,
  geoOfRec,
  imagesOf,
  partOfRec,
  VIEW_NOTE,
  type LocalCover,
} from "./coverParts";
import { fileInfo } from "../../lib/imgText";
import type { SetOpen } from "./setCtx";

/** ภาพที่กดเปิดดูเต็มจอ ต้นฉบับ ปกที่ครอป หรือสัน */
export type ViewTab = "full" | "crop" | "spine";

export type CoverCardProps = {
  rec: CoverRec;
  local?: LocalCover[];
  /** งานอื่นกำลังทำกับปกเรื่องนี้ ปุ่มในการ์ดรอก่อน */
  wait?: boolean;
  onChange: (r: CoverRec) => void;
  onView: (imgs: CompareImg[], i: number) => void;
  toast: SetOpen["toast"];
};

type Patch = Parameters<typeof javApi.coverUpdate>[1];

export function useCoverCard({ rec, local = [], wait = false, onChange, onView, toast }: CoverCardProps) {
  const path = chosenPath(rec);
  const differs = differsOf(rec);
  const [working, setBusy] = useState(false);
  const busy = working || wait;
  const [comparing, setComparing] = useState(false);
  // ครอปแบบเต็มด้วยหน้าต่างครอปของโปรแกรม กรอบเล็ก มุมจับ 4 มุม ซูม หมุน พลิก เอียง (BUGS ข้อ 404.1 404.2 พี่กัน "เอาระบบครอปทุกอย่างมาใส่")
  const [full, setFull] = useState<PosterInfo | null>(null);
  const [pixel, setPixel] = useState(false);
  const [asking, setAsking] = useState<{ load: ReturnType<typeof overPics>; answer: (say: OverSay) => void } | null>(
    null,
  );
  const imgs = imagesOf(rec, local);
  const run = async (f: () => Promise<CoverRec | void>, ok?: string) => {
    setBusy(true);
    try {
      const r = await f();
      if (r) onChange(r);
      if (ok) toast({ kind: "ok", title: ok });
      return true;
    } catch (e) {
      toast({ kind: "bad", title: "ทำไม่สำเร็จ", detail: String(e) });
      return false;
    } finally {
      setBusy(false);
    }
  };
  /** เก็บค่าที่ส่งมา นับว่าคนตรวจแล้ว แล้วจับคู่ปกกับหนังทุกไฟล์ของรหัสนี้ */
  const confirm = async (patch: Patch = {}, ok = `จับคู่ปก ${rec.code} แล้ว`): Promise<boolean> => {
    // คนจับคู่ไว้เองแล้วดึงใหม่ ถามก่อนทับ ไม่ตอบถือว่าไม่ทำอะไร หน้าครอปที่เปิดอยู่ยังอยู่ (BUGS ข้อ 794)
    if (rec.askOver && path) {
      const load = overPics(rec.code, path, patch.geo ?? { ...geoOfRec(rec), ...patch });
      const say = await new Promise<OverSay>((answer) => setAsking({ load, answer }));
      setAsking(null);
      if (say === "no") return false;
      if (say === "keep") return run(() => javApi.coverUpdate(rec.code, { keepOld: true }), "เก็บภาพเดิมไว้ ไม่ทับ");
    }
    return run(async () => {
      await javApi.coverUpdate(rec.code, { ...patch, confirmed: true });
      return javApi.coverLink(rec.code);
    }, ok);
  };
  const keepOld = () => void run(() => javApi.coverUpdate(rec.code, { confirmed: true }), "เก็บปกเดิมไว้ ไม่จับคู่ปกจากเว็บ");
  const savePng = () =>
    run(async () => {
      const f = await javApi.coverExportPng(rec.code);
      toast({ kind: "ok", title: "บันทึกปกตั้งเป็น PNG แล้ว", detail: f });
    });
  const openFull = () =>
    void run(async () => {
      if (!path) throw new Error("ยังไม่มีรูปปก");
      setFull(await posterApi.open(path, "link"));
    });
  const closeFull = () => {
    setFull(null);
    posterApi.clear("link").catch(() => {});
  };
  /** ดูเต็มจอ เปิดที่ภาพไหนก็สลับดูได้ครบ ปก สัน ต้นฉบับทุกใบ (BUGS ข้อ 412 773) · ปกทำภาพครอปจริงจากฝั่ง Rust ขนาดเท่าที่ครอป ไม่ปรับเป็น 2 : 3 (ข้อ 774) สันตัดในหน้าจอ */
  const openView = (at: ViewTab) =>
    void run(async () => {
      if (!path) throw new Error("ยังไม่มีรูปปก");
      const shots: CompareImg[] = [];
      const crop = thumbUrl((await posterApi.view(path, geoOfRec(rec))).preview);
      // สองใบนี้ครอปตอนดู ไม่มีไฟล์แยก บอกว่ามาจากไฟล์ไหน (BUGS ข้อ 805)
      const from = fileInfo(path);
      const part = (what: string) => ({
        name: `${what}ของ ${from.name}`,
        format: "ครอปตอนดู ไม่มีไฟล์แยก",
        storage: from.storage,
      });
      if (crop) shots.push({ label: "ปก", src: crop, info: part("ปก") });
      const full = coverUrl(path, rec.at);
      if (rec.spine && full)
        shots.push({ label: "สัน", src: await cutColumn(full, rec.spine.x, rec.spine.w), info: part("สัน") });
      const tab = { crop: 0, spine: shots.findIndex((x) => x.label === "สัน"), full: shots.length }[at];
      onView([...shots, ...imgs], Math.max(0, tab));
    });
  // ปุ่มทุกปุ่มมีไอคอน (BUGS ข้อ 381 พี่กันสั่ง "อันไหนควรมี icon ต้องมี")
  /** why กดไม่ได้เพราะอะไร · tip ชี้แล้วบอกว่าปุ่มทำอะไร */
  const btn = (
    icon: ReactNode,
    label: string,
    on: () => void,
    { why, main, tip }: { why?: string; main?: boolean; tip?: string } = {},
  ) => (
    <button
      type="button"
      className={"btn btn-sm " + (busy || why ? "btn-wait" : main ? "btn-main" : "btn-ghost")}
      aria-disabled={busy || !!why || undefined}
      title={busy ? "กำลังทำงาน รอให้เสร็จก่อน" : (why ?? tip)}
      onClick={() => {
        if (!busy && !why) on();
      }}
    >
      {icon}
      {label}
    </button>
  );
  /** ยังไม่มีปกให้ใช้ ปุ่มที่ต้องมีปกก่อนบอกให้ครอป ไม่ขึ้นว่ายืนยันได้ (BUGS ข้อ 802) */
  const noCover = uncropped(rec) ? "ยังไม่มีปก รูปนี้ไม่มีสัน กดครอปละเอียดหรือครอป/แปลงรูปก่อน" : undefined;
  /** ปุ่มยืนยัน · จับคู่แล้วกดไม่ได้ ทั้งที่คนยืนยันเองและระบบจับคู่ให้ตอนมั่นใจ จนกว่าจะเปลี่ยนครอปหรือเปลี่ยนปก ฝั่ง Rust ล้างสถานะให้ตอนเปลี่ยน (BUGS ข้อ 748 761) */
  const confirmBtn = (size: number, patch?: () => Parameters<typeof confirm>[0], wait?: string) => {
    const done = rec.linked;
    // ยังไม่มีปก บอกให้ไปกดปุ่มครอป กดตรงนี้ไม่ได้ สีต่างจากปุ่มเหลืองที่แปลว่าทำไปแล้ว (BUGS ข้อ 803.1)
    if (noCover && !patch && !done)
      return (
        <button type="button" className="btn btn-sm jcov-need" aria-disabled title={noCover}>
          <IbCrop size={size} />
          ครอปรูปก่อนจับคู่
        </button>
      );
    return btn(
      <IbTick size={size} />,
      done ? "จับคู่แล้ว" : differs ? "ใช้ปกจากเว็บ" : "ยืนยันและจับคู่",
      () => void confirm(patch?.()),
      { why: wait ?? (done ? "จับคู่กับหนังแล้ว เปลี่ยนครอปหรือเปลี่ยนปกแล้วจะกดได้อีก" : undefined), main: true },
    );
  };
  /** สองปุ่มครอปเอง อยู่คู่กันทุกที่ (BUGS ข้อ 745 790) · ยังไม่มีปก เป็นปุ่มหลักที่ต้องกด จึงเด่น (ข้อ 803.2) */
  const cropBtns = (
    <>
      {btn(<IbCrop size={13} />, "ครอปละเอียด", () => setPixel(true), {
        main: !!noCover,
        tip: CROP_FINE_TIP,
      })}
      {btn(<IbRotR size={13} />, "ครอป/แปลงรูป", openFull, { main: !!noCover, tip: CROP_TURN_TIP })}
    </>
  );
  /** หน้าต่างที่เปิดซ้อนจากการ์ดนี้ */
  const dialogs = (
    <>
      {asking && <CoverOverAsk code={rec.code} load={asking.load} onSay={asking.answer} />}
      {pixel && path && (
        <AdultCropEditor
          code={rec.code}
          src={coverUrl(path, rec.at) ?? ""}
          path={path}
          {...partOfRec(rec)}
          turn={rec.geo ?? undefined}
          fresh={!rec.linked}
          onClose={() => setPixel(false)}
          onSave={(x, w, y, h) =>
            confirm(cropPatch(rec, { x, w, y, h }), `ครอปละเอียดและจับคู่ปก ${rec.code} แล้ว ระบบจำไว้เรียนรู้`)
          }
        />
      )}
      {full && (
        <CropDialog
          key={full.path}
          info={full}
          adult
          target="link"
          defaultFormat="png"
          defaultQuality={90}
          start={{ geo: geoOfRec(rec), format: "png", quality: 90, render: null as never }}
          link={{
            movie: rec.code,
            orient: "tall",
            onOrient: () => toast({ kind: "info", title: "ปกหนังผู้ใหญ่ใช้ช่องปกตั้งอย่างเดียว", detail: "ปกนอนคือรูปเต็มอยู่แล้ว" }),
          }}
          onCancel={closeFull}
          onPickImage={() => toast({ kind: "info", title: "เปลี่ยนรูปได้จากปกจากทุกเว็บในการ์ด" })}
          onUse={(c) => {
            closeFull();
            void confirm({ geo: c.geo }, `ครอปแล้วจับคู่ปก ${rec.code}`);
          }}
        />
      )}
      {comparing && imgs.length > 1 && (
        <ImageCompare images={imgs} note={VIEW_NOTE(rec)} onClose={() => setComparing(false)} />
      )}
    </>
  );
  return {
    path,
    src: coverUrl(path, rec.at) ?? "",
    differs,
    busy,
    imgs,
    run,
    confirm,
    confirmBtn,
    keepOld,
    savePng,
    openFull,
    openView,
    compare: () => setComparing(true),
    btn,
    cropBtns,
    noCover,
    dialogs,
  };
}
export type CoverWork = ReturnType<typeof useCoverCard>;
