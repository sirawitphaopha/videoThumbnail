/* บรรทัดใต้ตัวเลข บอกว่าเก็บที่ไหน กำลังทำถึงไหน เสร็จแล้วหรือพลาดเพราะอะไร (BUGS ข้อ 1113)
   สูงเท่ากันทุกสภาพ · เสร็จแล้วอยู่จนแก้ค่าหรือปิด เพราะมีปุ่มให้กดต่อ */
import { useEffect, useState } from "react";
import { IbStop, IcFolder, IcGallery } from "../../../components/icons";
import { IcWarn } from "../../../components/icons/encode";
import { useToast } from "../../../components/Toasts";
import { CardIcon } from "../../../components/ui";
import { api, grabApi } from "../../../lib/api";
import { fmtSize } from "../../../lib/format";
import { requestGalleryJump } from "../../../lib/galleryJump";
import { useSettings } from "../../../lib/settings";
import type { AnimPg } from "./useAnim";

/** โฟลเดอร์ที่ไฟล์จะไปอยู่ ตั้งแยกไว้ใช้ที่ตั้ง ไม่ตั้งอยู่กับภาพเฟรมของเรื่อง */
function useDest(path: string) {
  const { settings } = useSettings(),
    own = settings?.anim?.dir ?? "",
    [frames, setFrames] = useState("");
  useEffect(() => {
    let live = true;
    grabApi
      .dir(path)
      .then((d) => {
        if (live) setFrames(d ?? "");
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [path]);
  return own || frames;
}

export default function AnimState({ pg, onGallery }: { pg: AnimPg; onGallery?: () => void }) {
  const { making, blocked, long, req, spec, frames } = pg,
    { state } = making,
    dest = useDest(req.path),
    toast = useToast();
  const reveal = (file: string) => {
    // รุ่นทดสอบ ตัวตรวจตั้ง window.__openDry จดว่ากดแทนการเปิด Explorer ที่จะเด้งขึ้นจอ
    const w = window as unknown as { __openDry?: boolean; __openDryLog?: string[] };
    if (import.meta.env.DEV && w.__openDry) {
      (w.__openDryLog ??= []).push(file);
      return;
    }
    api.revealMovie(file).catch((e: unknown) => toast({ kind: "bad", title: "เปิดโฟลเดอร์ไม่ได้", detail: String(e) }));
  };
  if (state.at === "making")
    return (
      <div className="an-state" role="status" data-an-state="making">
        <span className="spinner" aria-hidden="true" />
        <b>{state.stopping ? "กำลังหยุด" : `กำลังทำไฟล์ ${Math.round(state.done * 100)}%`}</b>
        <progress className="an-prog" value={state.done} aria-label="ความคืบหน้า" />
        <button type="button" className="btn btn-ghost btn-sm" onClick={making.stop} data-an-stop>
          <IbStop size={12} />
          หยุด
        </button>
      </div>
    );
  if (state.at === "failed")
    return (
      <div className="an-state bad" role="alert" data-an-state="failed" data-an-error>
        <CardIcon kind="bad" />
        <span className="an-words" title={state.why}>
          <b>ยังไม่ได้ไฟล์</b> {state.why}
        </span>
      </div>
    );
  if (state.at === "made") {
    const { file, bytes, notes } = state.made,
      why = !req.movie ? "หนังเรื่องนี้ไม่อยู่บนชั้น คลังภาพจึงไม่มีภาพของเรื่องนี้" : !onGallery && "เปิดคลังภาพจากหน้านี้ไม่ได้";
    return (
      <div className="an-state good" role="status" data-an-state="made" data-an-file={file}>
        <CardIcon kind="done" />
        <span className="an-words" title={[file, ...notes].join("\n")}>
          <b>บันทึกแล้ว {fmtSize(bytes)}</b> {file.split(/[\\/]/).pop()}
          {notes.length > 0 && <small>{notes.join(" และ ")}</small>}
        </span>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => reveal(file)} data-an-reveal>
          <IcFolder size={15} />
          เปิดโฟลเดอร์
        </button>
        <button
          type="button"
          className={"btn btn-ghost btn-sm" + (why ? " an-off" : "")}
          aria-disabled={!!why || undefined}
          title={why || "ไปที่ภาพนี้ในคลังภาพ"}
          onClick={() => {
            if (why) return;
            requestGalleryJump(
              `${req.path}|${frames?.first ?? Math.round(spec.from * (pg.movie.film?.fps ?? 24))}|${file}`,
            );
            onGallery?.();
          }}
          data-an-gallery
        >
          <IcGallery size={15} />
          ดูในคลังภาพ
        </button>
      </div>
    );
  }
  if (blocked && !long)
    return (
      <div className="an-state warn" role="status" data-an-state="blocked" data-an-why="save">
        <IcWarn size={15} />
        <span className="an-words">{blocked}</span>
      </div>
    );
  return (
    <div className="an-state" data-an-state="ready">
      <IcFolder size={15} />
      <span className="an-words" title={dest || undefined}>
        {dest ? `เก็บที่ ${dest}` : ""}
      </span>
    </div>
  );
}
