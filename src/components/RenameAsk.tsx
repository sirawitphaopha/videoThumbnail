/* หน้าต่างชื่อหนังซ้ำกับเปลี่ยนชื่อหนังจากหน้าดูหนังกับหน้าเฟรม (BUGS ข้อ 170.5 ① · ROADMAP 28.31.1)
   ชื่อชน บอกว่าภาพของสองเรื่องจะลงโฟลเดอร์เดียวกัน บันทึกภาพไม่ได้จนกว่าจะเปลี่ยนชื่อ · มีปุ่มเปลี่ยนชื่อทั้งเรื่องนี้และเรื่องที่ชน
   ช่องเปลี่ยนชื่อเป็นตัวเดียวกับแผงขวาของชั้นวาง (RenameBox เรียก rename_movie) เปลี่ยนชื่อไฟล์หนังจริง ภาพเฟรมที่บันทึกไว้เปลี่ยนชื่อตาม
   หนังที่เปิดอยู่ในหน้าดูหนัง ปิดไฟล์ใน mpv ก่อน แล้วเปิดใหม่ที่เวลาเดิม · หน้าเฟรมตามชื่อใหม่เอง (FrameGrabPage ดูจากชั้นวาง) */
import { useEffect, useState } from "react";
import Dialog from "./Dialog";
import RenameBox from "./RenameBox";
import { CardIcon, Phr } from "./ui";
import { IbPencil } from "./icons";
import { vidApi, type Movie } from "../lib/api";
import { useLibrary } from "../lib/library";
import { closeRenameAsk, useRenameAsk } from "../lib/renameAsk";
import { getWatch, setWatch, watchOpen } from "../lib/watchJob";
import { getGrab, setGrab } from "../lib/grabJob";
import { useOnChange } from "../lib/useOnChange";

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
const fileOf = (p: string) => p.split(/[\\/]/).pop() ?? p;

export default function RenameAsk() {
  const ask = useRenameAsk();
  const { movies } = useLibrary();
  const [editing, setEditing] = useState<Movie | null>(null);
  const [paused, setPaused] = useState<{ movie: string; id: string | null; ms: number } | null>(null);
  const recOf = (p: string) => movies.find((m) => same(m.path, p)) ?? null;
  useOnChange([ask], () => setEditing(ask?.kind === "rename" ? recOf(ask.movie) : null));

  // หนังที่จะเปลี่ยนชื่อเปิดอยู่ในหน้าดูหนัง ปิดไฟล์ก่อน
  useEffect(() => {
    if (!editing) return;
    const w = getWatch();
    if (!w.movie || !same(w.movie, editing.path)) return;
    // oxlint-disable-next-line react/set-state-in-effect -- จำที่ดูค้างพร้อมกับสั่งตัวเล่นปิดไฟล์ ทำครั้งเดียวตอนเริ่มเปลี่ยนชื่อ
    setPaused({ movie: w.movie, id: w.id, ms: w.posMs });
    void vidApi.mpvStop(true).catch(() => {});
    setWatch({ movie: null, table: null, load: "idle", tracks: [], playing: false, still: null });
  }, [editing?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const reopen = (path: string | null) => {
    if (paused) {
      watchOpen(path ?? paused.movie, paused.id, paused.ms);
      setPaused(null);
    }
  };
  const done = (m: Movie, changed: boolean, old: string) => {
    if (changed) {
      const g = getGrab();
      if (g.movie && same(g.movie, old)) setGrab({ movie: m.path });
    }
    reopen(changed ? m.path : null);
    setEditing(null);
    // เปลี่ยนชื่อจากหน้าต่างชื่อชน เช็กใหม่ว่ายังชนไหม ไม่ชนแล้วปิด
    if (ask?.kind === "clash" && changed) closeRenameAsk();
    else if (ask?.kind === "rename") closeRenameAsk();
  };
  const close = () => {
    reopen(null);
    setEditing(null);
    closeRenameAsk();
  };
  if (!ask) return null;

  if (editing)
    return (
      <Dialog open onClose={close} kind="work" width={520} title={<>เปลี่ยนชื่อ {editing.name}</>}>
        <div data-rename-ask={ask.kind}>
          <RenameBox
            m={editing}
            onCancel={() => {
              if (ask.kind === "rename") close();
              else {
                reopen(null);
                setEditing(null);
              }
            }}
            onDone={(m, changed) => done(m, changed, editing.path)}
          />
          <div className="hint" style={{ marginTop: 8 }}>
            <Phr>ภาพเฟรมที่บันทึกไว้แล้วจะเปลี่ยนชื่อตามชื่อใหม่ของหนังด้วย</Phr>
          </div>
        </div>
      </Dialog>
    );

  if (ask.kind === "rename") return null;
  const me = recOf(ask.movie);
  const list = [
    { path: ask.movie, rec: me, self: true },
    ...ask.others.map((p) => ({ path: p, rec: recOf(p), self: false })),
  ];
  return (
    <Dialog
      open
      onClose={close}
      kind="work"
      width={560}
      title="ชื่อหนังซ้ำกับเรื่องอื่น บันทึกภาพไม่ได้"
      actions={
        <button type="button" className="btn btn-ghost" onClick={close}>
          ปิด
        </button>
      }
    >
      <div data-clash-ask>
        <div className="stat warn" style={{ marginTop: 0 }}>
          <CardIcon kind="warn" />
          <div>
            <Phr>
              {"หนังสองเรื่องนี้ชื่อเหมือนกัน ภาพเฟรมจะลงโฟลเดอร์เดียวกันจนแยกไม่ออก\nเปลี่ยนชื่อเรื่องใดเรื่องหนึ่งก่อน แล้วกดบันทึกอีกครั้ง"}
            </Phr>
          </div>
        </div>
        <div className="clashlist">
          {list.map((x) => (
            <div key={x.path} className="clashrow" data-clash-row={x.self ? "self" : "other"}>
              <div className="clashname">
                <b>{fileOf(x.path)}</b>
                {x.self && <span className="small"> เรื่องที่กำลังบันทึก</span>}
                <div className="small clashpath">{x.path}</div>
              </div>
              <button
                type="button"
                className={"btn btn-sm " + (x.rec ? "btn-ghost" : "btn-wait")}
                aria-disabled={!x.rec || undefined}
                title={x.rec ? "เปลี่ยนชื่อไฟล์หนังเรื่องนี้" : "ไฟล์นี้ไม่อยู่บนชั้นวาง จึงเปลี่ยนชื่อในโปรแกรมไม่ได้ ให้เปลี่ยนชื่อไฟล์ใน Explorer"}
                onClick={() => {
                  if (x.rec) setEditing(x.rec);
                }}
                data-clash-rename
              >
                <IbPencil size={15} />
                เปลี่ยนชื่อ
              </button>
            </div>
          ))}
        </div>
      </div>
    </Dialog>
  );
}
