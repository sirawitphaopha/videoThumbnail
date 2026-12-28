/* คืนปกเดิมที่เก็บไว้ตอนเปลี่ยนปกใน MKV (AUDIT-2026-12-12 ข้อ 77 · BUGS ข้อ 482.2 พี่กันสั่ง "ทำต่อ")
   ต้นแบบ MKVToolNix GUI หน้า Header editor เก็บไฟล์แนบออกมาก่อนลบ · ที่นี่เก็บให้เองทุกครั้งที่เปลี่ยนปก เรื่องละไม่เกิน 10 รูป
   เปิดจากคลิกขวาที่หนังบนชั้นวาง ข้อ คืนปกเดิม · กดคืนแล้วปกที่อยู่ในไฟล์ตอนนั้นถูกเก็บไว้ก่อน คืนกลับได้อีกทาง
   ฝั่ง Rust src-tauri/src/cover/poster/oldcover.rs */
import { useEffect, useState } from "react";
import Dialog from "../../components/Dialog";
import { useToast } from "../../components/Toasts";
import { posterApi, thumbUrl, type Movie, type OldCover } from "../../lib/api";

const when = (t: number) => new Date(t * 1000).toLocaleString("th-TH", { dateStyle: "medium", timeStyle: "short" });
const kb = (n: number) =>
  n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`;

export default function OldCoverDialog(p: { m: Movie; onClose: () => void }) {
  const toast = useToast();
  const [list, setList] = useState<OldCover[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const load = () =>
    posterApi
      .oldCovers(p.m.path)
      .then((l) => {
        setList(l);
        setErr(null);
      })
      .catch((e) => setErr(String(e)));
  useEffect(() => {
    void load();
  }, [p.m.path]); // eslint-disable-line react-hooks/exhaustive-deps
  const restore = async (c: OldCover) => {
    if (busy) return;
    setBusy(c.id);
    try {
      const name = await posterApi.restoreOld(p.m.path, c.id);
      toast({ kind: "ok", title: "คืนปกเดิมแล้ว", detail: `${p.m.name} ได้ ${name} คืน ปกที่อยู่ในไฟล์ก่อนหน้าเก็บไว้ในรายการนี้แล้ว` });
      await load();
    } catch (e) {
      toast({ kind: "bad", title: "คืนปกเดิมไม่สำเร็จ", detail: String(e) });
    } finally {
      setBusy(null);
    }
  };
  return (
    <Dialog
      open
      onClose={p.onClose}
      kind="menu"
      width={620}
      title={`ปกเดิมของ ${p.m.name}`}
      actions={
        <button
          type="button"
          className={"btn " + (busy ? "btn-wait" : "btn-ghost")}
          aria-disabled={busy ? true : undefined}
          title={busy ? "กำลังคืนปก รอให้เสร็จก่อน" : undefined}
          onClick={() => {
            if (!busy) p.onClose();
          }}
        >
          ปิด
        </button>
      }
    >
      <div className="small" style={{ marginBottom: 10 }}>
        ทุกครั้งที่เปลี่ยนปกในไฟล์ MKV โปรแกรมเก็บปกเดิมไว้ให้ เรื่องละไม่เกิน 10 รูป กดคืนแล้วปกที่อยู่ในไฟล์ตอนนี้ก็ถูกเก็บไว้ก่อน
      </div>
      {err ? (
        <div className="small" style={{ color: "var(--bad)" }} data-oldcover-err>
          อ่านรายการปกเดิมไม่ได้ {err}
        </div>
      ) : list == null ? (
        <div className="oldcov-grid" aria-busy="true">
          {[0, 1, 2].map((i) => (
            <div key={i} className="oldcov-card skel" />
          ))}
        </div>
      ) : list.length === 0 ? (
        <div className="small" data-oldcover-empty>
          ยังไม่มีปกเดิมที่เก็บไว้ของเรื่องนี้ ปกจะถูกเก็บตอนเปลี่ยนโปสเตอร์ครั้งถัดไป
        </div>
      ) : (
        <div className="oldcov-grid" data-oldcover-list={list.length}>
          {list.map((c) => (
            <div key={c.id} className="oldcov-card" data-oldcover={c.id}>
              <img src={thumbUrl(c.file) ?? ""} alt={c.name} className={c.width > c.height ? "land" : ""} />
              <div className="oldcov-meta">
                <b>{c.name}</b>
                <span className="small">
                  {c.width} × {c.height} {kb(c.size)}
                </span>
                <span className="small">เก็บเมื่อ {when(c.at)}</span>
              </div>
              <button
                type="button"
                className={"btn btn-sm " + (busy ? "btn-wait" : "btn-ghost")}
                aria-disabled={busy ? true : undefined}
                title={busy ? "กำลังคืนปกอีกรูป รอให้เสร็จก่อน" : "ใส่รูปนี้กลับเข้าไฟล์ แทนปกแนวเดียวกันที่อยู่ตอนนี้"}
                onClick={() => void restore(c)}
                data-oldcover-restore={c.id}
              >
                {busy === c.id ? "กำลังคืน…" : "คืนปกนี้"}
              </button>
            </div>
          ))}
        </div>
      )}
    </Dialog>
  );
}
