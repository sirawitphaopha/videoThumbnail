/* แถวค่าตั้งของสำเนาที่โปรแกรมเก็บให้ (BUGS ข้อ 485 พี่กันสั่ง "ที่ทำเพิ่มมา ก่อนเรานอน อันไหนควรคลิกขวาได้ อันไหนควรมีในตั้งค่า เอาใส่ด้วยนะ")
   ① ปกเดิมที่เก็บไว้ตอนเปลี่ยนปกใน MKV (ข้อ 482.2) อยู่การ์ดใส่โปสเตอร์ เลือกจำนวนรูปต่อเรื่อง บอกจำนวนรูปกับขนาด ปุ่มเปิดโฟลเดอร์
   ② สำเนาคลังหนังหลายชั้น (ข้อ 482.5) อยู่การ์ดโฟลเดอร์หนัง บอกจำนวนสำเนา ล่าสุดเมื่อไหร่ ปุ่มเปิดโฟลเดอร์
   ยังไม่มีอะไรเก็บไว้ ปุ่มเปิดโฟลเดอร์จางพร้อมเหตุผล · อ่านไม่ได้บอกตรง ๆ ไม่เขียนว่าศูนย์ */
import { Swap } from "../../components/icons";
import { Check as LuCheck } from "lucide-react";
import { useEffect, useState } from "react";
import Dialog from "../../components/Dialog";
import { kb } from "../../lib/popup";
import Dropdown from "../../components/Dropdown";
import InfoTip from "../../components/InfoTip";
import { IcFolder } from "../../components/icons";
import { Phr } from "../../components/ui";
import { useToast } from "../../components/Toasts";
import { api, posterApi, thumbUrl, type OldCoverGroup, type Settings } from "../../lib/api";
import { fmtSize } from "../../lib/format";
import { fillTip, tip } from "../../lib/tips";
import { useOnChange } from "../../lib/useOnChange";

const when = (t: number) => new Date(t * 1000).toLocaleString("th-TH", { dateStyle: "medium", timeStyle: "short" });

function OpenBtn({ path, why, attr }: { path: string | null; why: string; attr: string }) {
  const toast = useToast();
  return (
    <button
      type="button"
      className={"btn btn-sm " + (path ? "btn-ghost" : "btn-wait")}
      aria-disabled={path ? undefined : true}
      title={path ? "เปิดโฟลเดอร์ใน Explorer" : why}
      onClick={() => {
        if (path)
          api.revealMovie(path).catch((e) => toast({ kind: "bad", title: "เปิดโฟลเดอร์ไม่ได้", detail: String(e) }));
      }}
      {...{ [attr]: "" }}
    >
      <IcFolder size={15} />
      เปิดโฟลเดอร์
    </button>
  );
}

const STATE_WORD: Record<OldCoverGroup["state"], string> = {
  lib: "อยู่ในคลัง",
  offline: "ไดรฟ์ไม่ได้เสียบ",
  missing: "หาไฟล์ไม่เจอ",
};

/** หน้าต่างล้างปกเดิมแบบเลือกเอง (BUGS ข้อ 601.5.1 พี่กันเคาะ "เอา แบบเลือกเอง")
    แถวละเรื่อง รูปเล็ก จำนวนรูป ขนาดรวม สถานะไฟล์หนัง · เปิดมาไม่ติ๊กอะไรไว้ · ปุ่มเลือกเฉพาะที่หาไฟล์ไม่เจอ ไม่รวมไดรฟ์ที่ไม่ได้เสียบ · ลงถังขยะ ไม่ลบถาวร */
function OldCoverClean({ open, onClose, onDone }: { open: boolean; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const [rows, setRows] = useState<OldCoverGroup[] | null | "err">(null);
  const [on, setOn] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  useOnChange([open], () => {
    if (!open) return;
    setRows(null);
    setOn(new Set());
  });
  useEffect(() => {
    if (open) {
      posterApi.oldCoverGroups().then(setRows, () => setRows("err"));
    }
  }, [open]);
  const list = Array.isArray(rows) ? rows : [];
  const pick = list.filter((g) => on.has(g.key));
  const flip = (k: string) =>
    setOn((s) => {
      const n = new Set(s);
      if (n.has(k)) n.delete(k);
      else n.add(k);
      return n;
    });
  const go = async () => {
    if (busy || !pick.length) return;
    setBusy(true);
    try {
      const { sent, left } = await posterApi.oldCoverTrash(pick.map((g) => g.key));
      if (sent) toast({ kind: "ok", title: `ส่งปกเดิม ${sent} รูปจาก ${pick.length} เรื่องลงถังขยะแล้ว` });
      if (left)
        toast({
          kind: "bad",
          title: `ส่งปกเดิมลงถังขยะไม่ได้ ${left} รูป`,
          detail: "รูปยังอยู่และยังอยู่ในรายการ โปรแกรมอื่นอาจเปิดรูปอยู่ ลองใหม่อีกครั้ง",
        });
      onDone();
      onClose();
    } catch (e) {
      toast({ kind: "bad", title: "ล้างปกเดิมไม่สำเร็จ", detail: String(e) });
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog
      open={open}
      onClose={onClose}
      kind="menu"
      width={560}
      title="ล้างปกเดิมที่เก็บไว้"
      actions={
        <>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>
            ปิด
          </button>
          <button
            type="button"
            className={"btn btn-sm " + (busy ? "btn-wait" : pick.length ? "btn-danger" : "btn-wait")}
            aria-disabled={busy || !pick.length || undefined}
            title={pick.length ? undefined : "ยังไม่ได้เลือกเรื่อง"}
            onClick={go}
            data-oldclean-go
          >
            {busy ? <span className="spinner" aria-hidden="true" /> : null}
            {busy ? "กำลังส่งลงถังขยะ…" : `ส่งลงถังขยะ ${pick.length} เรื่อง`}
          </button>
        </>
      }
    >
      <div className="small">ไฟล์หนังหาไม่เจอไม่ได้แปลว่าลบแล้ว ไดรฟ์นอกอาจแค่ไม่ได้เสียบ ปกที่เลือกไปอยู่ในถังขยะของ Windows กู้คืนได้</div>
      <div style={{ display: "flex", gap: 6, margin: "6px 0" }}>
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          data-oldclean-missing
          onClick={() => setOn(new Set(list.filter((g) => g.state === "missing").map((g) => g.key)))}
        >
          เลือกเฉพาะที่หาไฟล์ไม่เจอ
        </button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setOn(new Set())}>
          ไม่เลือก
        </button>
      </div>
      <div data-oldclean-list style={{ maxHeight: 360, overflowY: "auto" }}>
        {rows === "err" ? (
          <div className="hint e">อ่านรายการปกเดิมไม่ได้</div>
        ) : rows === null ? (
          <div className="small" style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <span className="spinner" aria-hidden="true" />
            กำลังอ่านปกเดิม…
          </div>
        ) : list.length === 0 ? (
          <div className="small">ยังไม่มีปกเดิมที่เก็บไว้</div>
        ) : (
          list.map((g) => {
            const sel = on.has(g.key);
            return (
              <div
                key={g.key}
                className="imgrow"
                aria-checked={sel}
                {...kb(() => flip(g.key))}
                role="checkbox"
                data-oldclean-row={g.state}
              >
                <span className={"cbx " + (sel ? "on" : "off")}>
                  {sel && (
                    <Swap
                      L={LuCheck}
                      c={
                        <svg
                          width="11"
                          height="11"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="#fff"
                          strokeWidth="4"
                          aria-hidden="true"
                        >
                          <path d="M5 12.5l4.5 4.5L19 7.5" />
                        </svg>
                      }
                    />
                  )}
                </span>
                {g.thumb ? (
                  <img className="imgth" src={thumbUrl(g.thumb) ?? undefined} alt="" />
                ) : (
                  <span className="imgth" />
                )}
                <div style={{ minWidth: 0, wordBreak: "break-all" }}>
                  {g.name}
                  <div className="small">
                    <span className="nw">{g.count} รูป</span> · <span className="nw">{fmtSize(g.bytes)}</span>
                  </div>
                </div>
                <div style={{ fontSize: 12.5, whiteSpace: "nowrap" }}>
                  <span className={"extag " + (g.state === "lib" ? "ok" : "extcv")}>{STATE_WORD[g.state]}</span>
                </div>
              </div>
            );
          })
        )}
      </div>
    </Dialog>
  );
}

export function OldCoverRow({
  settings,
  set,
  shown,
}: {
  settings: Settings;
  set: (p: Partial<Settings>) => void;
  shown: boolean;
}) {
  const [st, setSt] = useState<Awaited<ReturnType<typeof posterApi.oldCoverStats>> | null | "err">(null);
  const [clean, setClean] = useState(false);
  const reload = () => posterApi.oldCoverStats().then(setSt, () => setSt("err"));
  useEffect(() => {
    if (shown) reload();
  }, [shown]);
  const keep = settings.oldCoverKeep ?? 10;
  const txt =
    st === "err"
      ? "อ่านรายการปกเดิมไม่ได้"
      : st == null
        ? "กำลังดูปกเดิมที่เก็บไว้"
        : st.count
          ? `ตอนนี้เก็บไว้ ${st.count} รูปจาก ${st.movies} เรื่อง รวม ${fmtSize(st.bytes)}`
          : "ยังไม่มีปกเดิมที่เก็บไว้";
  return (
    <div className="setrow" data-poster-row="oldcover">
      <div className="lbl">
        <span>
          ปกเดิมที่เก็บไว้ <InfoTip title="ปกเดิมที่เก็บไว้" tip={tip("SetBackups.inline")} />
        </span>
        <span className="small" data-oldcover-stat>
          <Phr>{txt}</Phr>
        </span>
      </div>
      <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
        <Dropdown
          label="ปกเดิมเรื่องละกี่รูป"
          value={String(keep)}
          onChange={(v) => set({ oldCoverKeep: Number(v) })}
          options={["3", "5", "10", "20", "50"].map((v) => ({ value: v, label: `เรื่องละ ${v} รูป` }))}
        />
        <button
          type="button"
          className={"btn btn-sm " + (st && st !== "err" && st.count ? "btn-ghost" : "btn-wait")}
          aria-disabled={st && st !== "err" && st.count ? undefined : true}
          title={st && st !== "err" && st.count ? "เลือกปกเดิมที่จะส่งลงถังขยะ" : "ยังไม่มีปกเดิมที่เก็บไว้"}
          data-oldcover-clean
          onClick={() => {
            if (st && st !== "err" && st.count) setClean(true);
          }}
        >
          ล้างปกเดิม…
        </button>
        <OpenBtn path={st && st !== "err" ? st.dir : null} why="ยังไม่มีปกเดิมที่เก็บไว้" attr="data-oldcover-open" />
      </span>
      <OldCoverClean open={clean} onClose={() => setClean(false)} onDone={reload} />
    </div>
  );
}

export function SnapshotRow({
  settings,
  set,
  shown,
}: {
  settings: Settings;
  set: (p: Partial<Settings>) => void;
  shown: boolean;
}) {
  const hours = settings.snapshotHours ?? 48,
    days = settings.snapshotDays ?? 30;
  const [st, setSt] = useState<Awaited<ReturnType<typeof posterApi.librarySnapshots>> | null | "err">(null);
  useEffect(() => {
    if (shown) posterApi.librarySnapshots().then(setSt, () => setSt("err"));
  }, [shown]);
  const txt =
    st === "err"
      ? "อ่านสำเนาคลังหนังไม่ได้"
      : st == null
        ? "กำลังดูสำเนาคลังหนัง"
        : st.count && st.newest
          ? `มี ${st.count} สำเนา รวม ${fmtSize(st.bytes)} ล่าสุดเมื่อ ${when(st.newest)}`
          : "ยังไม่มีสำเนา จะเริ่มเก็บเมื่อชั้นวางบันทึกครั้งถัดไป";
  return (
    <div className="setrow" data-files-row="snapshots">
      <div className="lbl">
        <span>
          สำเนาคลังหนัง <InfoTip title="สำเนาคลังหนัง" tip={fillTip(tip("SetBackups.inline-2"), { hours, days })} />
        </span>
        <span className="small" data-snapshot-stat>
          <Phr>{txt}</Phr>
        </span>
      </div>
      <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
        <Dropdown
          label="สำเนารายชั่วโมงเก็บกี่ชั่วโมง"
          value={String(hours)}
          onChange={(v) => set({ snapshotHours: Number(v) })}
          options={["24", "48", "72", "168"].map((v) => ({ value: v, label: `ทุกชั่วโมง ${v} ชม.` }))}
        />
        <Dropdown
          label="สำเนาวันละไฟล์เก็บกี่วัน"
          value={String(days)}
          onChange={(v) => set({ snapshotDays: Number(v) })}
          options={["7", "14", "30", "60", "90", "180"].map((v) => ({ value: v, label: `วันละไฟล์ ${v} วัน` }))}
        />
        <OpenBtn path={st && st !== "err" ? st.file : null} why="ยังไม่มีสำเนาคลังหนัง" attr="data-snapshot-open" />
      </span>
    </div>
  );
}
