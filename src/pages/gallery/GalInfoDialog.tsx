/* หน้าต่างรายละเอียดภาพของหน้าคลังภาพ คล้าย MediaInfo (BUGS ข้อ 203.47 "อยากให้คลิกขวาเเล้วมีปุ่มดูรายละเอียดภาพ คล้าย media infor")
   ส่วนบน ข้อมูลของภาพในคลัง เรื่อง เวลาในหนัง เฟรม ขนาดภาพของหนัง วันที่กดหัวใจ วันที่บันทึก ที่อยู่ไฟล์
   ส่วนล่าง ข้อความ MediaInfo ของไฟล์ที่บันทึกไว้ (คำสั่ง media_info ตัวเดียวกับหน้า MediaInfo) ยังไม่บันทึกบอกว่ายังไม่มีไฟล์
   ใช้หน้าตาข้อความ .mi .mih .mir ชุดเดียวกับหน้า MediaInfo กับแผง MediaInfo ของหน้าดูหนัง */
import { useEffect, useState } from "react";
import Dialog from "../../components/Dialog";
import { CardIcon, Phr, Skel } from "../../components/ui";
import { infoApi, type MiSection } from "../../lib/api";
import { clock } from "../framegrab/grabCalc";
import { tableOf } from "./galleryThumbs";
import type { GalItem } from "./galleryCalc";

const n2 = (v: number) => v.toLocaleString("en-US");
const when = (at: number | null | undefined) => (at ? new Date(at).toLocaleString("th-TH", { dateStyle: "medium", timeStyle: "medium" }) : null);

export default function GalInfoDialog({ it, onClose }: { it: GalItem; onClose: () => void }) {
  const [mi, setMi] = useState<MiSection[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [dim, setDim] = useState<string | null>(null);
  const file = it.saved?.exists ? it.saved.path : null;
  useEffect(() => {
    let live = true;
    setMi(null); setErr(null);
    if (file) infoApi.mediaInfo(file).then((r) => { if (live) setMi(r.sections); }).catch((e) => { if (live) setErr(String(e)); });
    if (!it.m.missing) tableOf(it.m.path).then((t) => { if (live && t.w && t.h) setDim(`${t.w} × ${t.h}`); }).catch(() => {});
    return () => { live = false; };
  }, [file, it.m.path, it.m.missing]);
  const likeAt = it.liked ? (it.m.likes ?? []).find((l) => l.n === it.n)?.at : undefined;
  const rows: [string, string][] = [
    ["เรื่อง", it.m.name],
    ...(it.ms >= 0 ? [["เวลาในหนัง", clock(it.ms)] as [string, string]] : []),
    ["เฟรม", n2(it.n)],
    ...(dim ? [["ขนาดภาพของหนัง", dim] as [string, string]] : []),
    ["หัวใจ", it.liked ? `กดหัวใจไว้${when(likeAt) ? ` เมื่อ ${when(likeAt)}` : ""}` : "ยังไม่ได้กดหัวใจ"],
    ["บันทึกเป็นไฟล์", it.saved ? (it.saved.exists ? `บันทึกแล้ว${when(it.saved.at) ? ` เมื่อ ${when(it.saved.at)}` : ""}` : "เคยบันทึก แต่ไฟล์หายไปแล้ว") : "ยังไม่ได้บันทึก"],
    ...(it.saved ? [["ที่อยู่ไฟล์", it.saved.path] as [string, string]] : []),
  ];
  const keyCh = Math.min(26, Math.max(14, ...[...rows, ...(mi ?? []).flatMap((s) => s.rows)].map(([k]) => k.length)) + 1);
  return (
    // หัวตรึง มีปุ่มปิด กดพื้นข้างนอกปิด (kind menu) เลื่อนเฉพาะเนื้อหา (BUGS ข้อ 203.48 "ไม่มีปุ่มปิด เเละขอตรึงคำว่า รายละเอียดภาพไว้")
    <Dialog open onClose={onClose} kind="menu" width={720} height="calc(100vh - 64px)" title={<span className="galinfo-head"><span>รายละเอียดภาพ</span><button type="button" className="btn btn-ghost btn-sm" onClick={onClose} data-galinfo-close>ปิด</button></span>}>
      <div className="galinfo-scroll" data-galinfo-scroll>
      <div className="mi galinfo" style={{ "--mik": `${keyCh}ch` } as React.CSSProperties} data-galinfo>
        <div><div className="mih"><span>ภาพในคลัง</span></div>
          {rows.map(([k, v]) => <div key={k} className="mir"><span>{k}</span><span>:</span><span>{v}</span></div>)}</div>
        {!file ? <div><div className="mih"><span>MediaInfo</span></div><div className="mir"><span>ไฟล์</span><span>:</span><span>{it.saved ? "ไฟล์ที่บันทึกไว้หายไปแล้ว" : "ภาพนี้ยังไม่ได้บันทึกเป็นไฟล์ บันทึกก่อนแล้วจึงดู MediaInfo ได้"}</span></div></div>
          : err ? <div className="stat bad"><CardIcon kind="bad" /><div><b>อ่าน MediaInfo ไม่ได้</b><Phr>{err}</Phr></div></div>
          : !mi ? <div aria-busy="true" data-galinfo-skel>{Array.from({ length: 10 }, (_, i) => <Skel key={i} w={`${40 + ((i * 37) % 50)}%`} h={12} style={{ margin: "8px 0" }} />)}</div>
          : mi.map((s, i) => (
            <div key={i}>
              <div className="mih"><span>{s.title}</span></div>
              {s.rows.map(([k, v], j) => <div key={j} className="mir"><span>{k}</span><span>:</span><span>{v}</span></div>)}
            </div>
          ))}
      </div>
      </div>
    </Dialog>
  );
}
