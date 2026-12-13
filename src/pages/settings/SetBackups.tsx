/* แถวค่าตั้งของสำเนาที่โปรแกรมเก็บให้ (BUGS ข้อ 485 พี่กันสั่ง "ที่ทำเพิ่มมา ก่อนเรานอน อันไหนควรคลิกขวาได้ อันไหนควรมีในตั้งค่า เอาใส่ด้วยนะ")
   ① ปกเดิมที่เก็บไว้ตอนเปลี่ยนปกใน MKV (ข้อ 482.2) อยู่การ์ดใส่โปสเตอร์ เลือกจำนวนรูปต่อเรื่อง บอกจำนวนรูปกับขนาด ปุ่มเปิดโฟลเดอร์
   ② สำเนาคลังหนังหลายชั้น (ข้อ 482.5) อยู่การ์ดโฟลเดอร์หนัง บอกจำนวนสำเนา ล่าสุดเมื่อไหร่ ปุ่มเปิดโฟลเดอร์
   ยังไม่มีอะไรเก็บไว้ ปุ่มเปิดโฟลเดอร์จางพร้อมเหตุผล · อ่านไม่ได้บอกตรง ๆ ไม่เขียนว่าศูนย์ */
import { useEffect, useState } from "react";
import Dropdown from "../../components/Dropdown";
import InfoTip from "../../components/InfoTip";
import { IcFolder } from "../../components/icons";
import { Phr } from "../../components/ui";
import { useToast } from "../../components/Toasts";
import { api, posterApi, type Settings } from "../../lib/api";
import { fmtSize } from "../../lib/format";
import { fillTip, tip } from "../../lib/tips";

const when = (t: number) => new Date(t * 1000).toLocaleString("th-TH", { dateStyle: "medium", timeStyle: "short" });

function OpenBtn({ path, why, attr }: { path: string | null; why: string; attr: string }) {
  const toast = useToast();
  return <button type="button" className={"btn btn-sm " + (path ? "btn-ghost" : "btn-wait")} aria-disabled={path ? undefined : true} title={path ? "เปิดโฟลเดอร์ใน Explorer" : why}
    onClick={() => { if (path) api.revealMovie(path).catch((e) => toast({ kind: "bad", title: "เปิดโฟลเดอร์ไม่ได้", detail: String(e) })); }} {...{ [attr]: "" }}><IcFolder size={15} />เปิดโฟลเดอร์</button>;
}

export function OldCoverRow({ settings, set, shown }: { settings: Settings; set: (p: Partial<Settings>) => void; shown: boolean }) {
  const [st, setSt] = useState<Awaited<ReturnType<typeof posterApi.oldCoverStats>> | null | "err">(null);
  useEffect(() => { if (shown) posterApi.oldCoverStats().then(setSt, () => setSt("err")); }, [shown]);
  const keep = settings.oldCoverKeep ?? 10;
  const txt = st === "err" ? "อ่านรายการปกเดิมไม่ได้" : st == null ? "กำลังดูปกเดิมที่เก็บไว้" : st.count ? `ตอนนี้เก็บไว้ ${st.count} รูปจาก ${st.movies} เรื่อง รวม ${fmtSize(st.bytes)}` : "ยังไม่มีปกเดิมที่เก็บไว้";
  return (
    <div className="setrow" data-poster-row="oldcover"><div className="lbl"><span>ปกเดิมที่เก็บไว้ <InfoTip title="ปกเดิมที่เก็บไว้" tip={tip("SetBackups.inline")} /></span>
      <span className="small" data-oldcover-stat><Phr>{txt}</Phr></span></div>
      <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
        <Dropdown label="ปกเดิมเรื่องละกี่รูป" value={String(keep)} onChange={(v) => set({ oldCoverKeep: Number(v) })} options={["3", "5", "10", "20", "50"].map((v) => ({ value: v, label: `เรื่องละ ${v} รูป` }))} />
        <OpenBtn path={st && st !== "err" ? st.dir : null} why="ยังไม่มีปกเดิมที่เก็บไว้" attr="data-oldcover-open" />
      </span></div>
  );
}

export function SnapshotRow({ settings, set, shown }: { settings: Settings; set: (p: Partial<Settings>) => void; shown: boolean }) {
  const hours = settings.snapshotHours ?? 48, days = settings.snapshotDays ?? 30;
  const [st, setSt] = useState<Awaited<ReturnType<typeof posterApi.librarySnapshots>> | null | "err">(null);
  useEffect(() => { if (shown) posterApi.librarySnapshots().then(setSt, () => setSt("err")); }, [shown]);
  const txt = st === "err" ? "อ่านสำเนาคลังหนังไม่ได้" : st == null ? "กำลังดูสำเนาคลังหนัง" : st.count && st.newest ? `มี ${st.count} สำเนา รวม ${fmtSize(st.bytes)} ล่าสุดเมื่อ ${when(st.newest)}` : "ยังไม่มีสำเนา จะเริ่มเก็บเมื่อชั้นวางบันทึกครั้งถัดไป";
  return (
    <div className="setrow" data-files-row="snapshots"><div className="lbl"><span>สำเนาคลังหนัง <InfoTip title="สำเนาคลังหนัง" tip={fillTip(tip("SetBackups.inline-2"), { hours, days })} /></span>
      <span className="small" data-snapshot-stat><Phr>{txt}</Phr></span></div>
      <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
        <Dropdown label="สำเนารายชั่วโมงเก็บกี่ชั่วโมง" value={String(hours)} onChange={(v) => set({ snapshotHours: Number(v) })} options={["24", "48", "72", "168"].map((v) => ({ value: v, label: `ทุกชั่วโมง ${v} ชม.` }))} />
        <Dropdown label="สำเนาวันละไฟล์เก็บกี่วัน" value={String(days)} onChange={(v) => set({ snapshotDays: Number(v) })} options={["7", "14", "30", "60", "90", "180"].map((v) => ({ value: v, label: `วันละไฟล์ ${v} วัน` }))} />
        <OpenBtn path={st && st !== "err" ? st.file : null} why="ยังไม่มีสำเนาคลังหนัง" attr="data-snapshot-open" />
      </span></div>
  );
}
