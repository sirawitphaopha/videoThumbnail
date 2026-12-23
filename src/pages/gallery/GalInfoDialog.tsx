/* หน้าต่างรายละเอียดภาพของหน้าคลังภาพ คล้าย MediaInfo (BUGS ข้อ 203.47 "อยากให้คลิกขวาเเล้วมีปุ่มดูรายละเอียดภาพ คล้าย media infor")
   ส่วนบน ข้อมูลของภาพหรือฉากในคลัง (galleryFacts.ts)
   ส่วนล่าง ข้อความ MediaInfo ของไฟล์ที่บันทึกไว้ (คำสั่ง media_info ตัวเดียวกับหน้า MediaInfo) ยังไม่บันทึกบอกว่ายังไม่มีไฟล์ · ฉากไม่มีส่วนนี้
   ใช้หน้าตาข้อความ .mi .mih .mir ชุดเดียวกับหน้า MediaInfo กับแผง MediaInfo ของหน้าดูหนัง */
import { useEffect, useState } from "react";
import Dialog from "../../components/Dialog";
import { IcClose } from "../../components/icons";
import { CardIcon, Phr, Skel } from "../../components/ui";
import { infoApi, type MiSection } from "../../lib/api";
import type { GalItem } from "./galleryCalc";
import { factRows } from "./galleryFacts";
import { tableOf } from "./galleryThumbs";

type Told = { file: string; sections?: MiSection[]; error?: string };

export default function GalInfoDialog({ it, onClose }: { it: GalItem; onClose: () => void }) {
  const [told, setTold] = useState<Told | null>(null),
    [size, setSize] = useState<{ path: string; text: string } | null>(null);
  const { path, missing } = it.m,
    saved = it.kind === "scene" ? null : it.saved,
    file = saved?.exists ? saved.path : null;
  useEffect(() => {
    if (!file) return;
    let live = true;
    infoApi.mediaInfo(file).then(
      (r) => live && setTold({ file, sections: r.sections }),
      (e) => live && setTold({ file, error: String(e) }),
    );
    return () => {
      live = false;
    };
  }, [file]);
  useEffect(() => {
    if (missing) return;
    let live = true;
    tableOf(path).then(
      (t) => live && t.w && t.h && setSize({ path, text: `${t.w} × ${t.h}` }),
      () => {},
    );
    return () => {
      live = false;
    };
  }, [path, missing]);
  const now = told?.file === file ? told : null,
    rows = factRows(it, size?.path === path ? size.text : null),
    names = [...rows, ...(now?.sections ?? []).flatMap((s) => s.rows)].map(([k]) => k.length),
    keyCh = Math.min(26, Math.max(14, ...names) + 1);
  const scene = it.kind === "scene";
  return (
    // หัวตรึง มีปุ่มปิด กดพื้นข้างนอกปิด (kind menu) เลื่อนเฉพาะเนื้อหา (BUGS ข้อ 203.48 "ไม่มีปุ่มปิด เเละขอตรึงคำว่า รายละเอียดภาพไว้")
    <Dialog
      open
      onClose={onClose}
      kind="menu"
      width={720}
      // ฉากมีไม่กี่แถว สูงเท่าเนื้อหา
      height={scene ? undefined : "calc(100vh - 64px)"}
      title={
        <span className="galinfo-head">
          <span>{scene ? "รายละเอียดฉาก" : "รายละเอียดภาพ"}</span>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose} data-galinfo-close>
            <IcClose size={14} />
            ปิด
          </button>
        </span>
      }
    >
      <div className="galinfo-scroll" data-galinfo-scroll>
        <div className="mi galinfo" style={{ "--mik": `${keyCh}ch` } as React.CSSProperties} data-galinfo>
          <Section title={scene ? "ฉากในคลัง" : "ภาพในคลัง"} rows={rows} />
          {!scene && <MediaInfo file={file} lost={!!saved} told={now} />}
        </div>
      </div>
    </Dialog>
  );
}

function Section({ title, rows }: { title: string; rows: [string, string][] }) {
  return (
    <div>
      <div className="mih">
        <span>{title}</span>
      </div>
      {rows.map(([k, v], i) => (
        <div key={i} className="mir">
          <span>{k}</span>
          <span>:</span>
          <span>{v}</span>
        </div>
      ))}
    </div>
  );
}

function MediaInfo({ file, lost, told }: { file: string | null; lost: boolean; told: Told | null }) {
  if (!file)
    return (
      <Section
        title="MediaInfo"
        rows={[["ไฟล์", lost ? "ไฟล์ที่บันทึกไว้หายไปแล้ว" : "ภาพนี้ยังไม่ได้บันทึกเป็นไฟล์ บันทึกก่อนแล้วจึงดู MediaInfo ได้"]]}
      />
    );
  if (told?.error)
    return (
      <div className="stat bad">
        <CardIcon kind="bad" />
        <div>
          <b>อ่าน MediaInfo ไม่ได้</b>
          <Phr>{told.error}</Phr>
        </div>
      </div>
    );
  if (!told?.sections)
    return (
      <div aria-busy="true" data-galinfo-skel>
        {Array.from({ length: 10 }, (_, i) => (
          <Skel key={i} w={`${40 + ((i * 37) % 50)}%`} h={12} style={{ margin: "8px 0" }} />
        ))}
      </div>
    );
  return told.sections.map((s, i) => <Section key={i} title={s.title} rows={s.rows} />);
}
