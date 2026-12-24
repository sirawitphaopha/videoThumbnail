/* ปุ่มข้ามเพลงเปิดเพลงปิด กับแถบแก้ช่วงเพลง ลอยบนภาพของหน้าดูหนัง (แผน encode ชั้น 6.1 · BUGS ข้อ 1185)
   ปุ่มอยู่ขวาเหนือแนวซับ แถบแก้อยู่กลางเหนือแถบล่าง · ติด data-overmpv ภาพของ mpv เจาะช่องตรงนั้น หนังเล่นต่อ */
import { IbPencil, IbSave, IcClose } from "../../components/icons";
import { IcMarkIn, IcMarkOut, IcNoSong, IcSkipSong } from "../../components/icons/watch";
import { clock } from "../framegrab/grabCalc";
import { SONG_NAME, songWhy } from "./songCalc";
import type { SongDesk } from "./useSongs";

export default function SongBar({ desk }: { desk: SongDesk }) {
  const { now, edit } = desk;
  if (edit) return <SongEdit desk={desk} edit={edit} />;
  if (!now) return null;
  const name = SONG_NAME[now.which],
    mark = now.which === "op" ? { "data-skip-intro": true } : { "data-skip-outro": true };
  return (
    <div className="wsg-skip" data-overmpv>
      <button type="button" className="btn btn-main" onClick={() => desk.skip(now)} {...mark}>
        <IcSkipSong />
        ข้าม{name}
      </button>
      <button
        type="button"
        className="btn btn-ghost wsg-pen"
        aria-label={`แก้ช่วง${name}`}
        title={`แก้ช่วง${name}`}
        onClick={() => desk.open(now.which)}
        data-skip-edit={now.which}
      >
        <IbPencil size={15} />
      </button>
    </div>
  );
}

function SongEdit({ desk, edit }: { desk: SongDesk; edit: NonNullable<SongDesk["edit"]> }) {
  const name = SONG_NAME[edit.which],
    why = songWhy(edit.from, edit.to);
  return (
    <div className="wsg-edit" role="group" aria-label={`แก้ช่วง${name}`} data-skip-form={edit.which} data-overmpv>
      <b>{name}</b>
      <Edge desk={desk} side="from" at={edit.from} />
      <Edge desk={desk} side="to" at={edit.to} />
      <span className="wsg-ends">
        <button
          type="button"
          className="btn btn-main btn-sm"
          disabled={!!why || edit.busy}
          title={why ?? undefined}
          onClick={() => edit.from !== null && edit.to !== null && desk.save([edit.from, edit.to])}
          data-skip-save
        >
          <IbSave />
          {edit.busy ? "กำลังบันทึก" : "บันทึก"}
        </button>
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          disabled={edit.busy}
          onClick={() => desk.save(null)}
          data-skip-none
        >
          <IcNoSong />
          ไม่มี{name}
        </button>
        <button
          type="button"
          className="btn btn-ghost btn-sm wsg-close"
          aria-label="เลิกแก้"
          title="เลิกแก้"
          onClick={desk.cancel}
          data-skip-cancel
        >
          <IcClose />
        </button>
      </span>
    </div>
  );
}

/** เวลาของปลายหนึ่ง กดแล้วไปดูเฟรมนั้น กับปุ่มตั้งเป็นเฟรมที่ดูอยู่ */
function Edge({ desk, side, at }: { desk: SongDesk; side: "from" | "to"; at: number | null }) {
  const first = side === "from",
    name = first ? "จุดเริ่ม" : "จุดจบ",
    hint = first ? "เฟรมแรกของเพลง" : "เฟรมแรกหลังเพลงจบ";
  return (
    <span className="wsg-edge">
      <button
        type="button"
        className="wsg-time"
        disabled={at === null}
        title={at === null ? "ยังไม่ได้ตั้งจุดนี้" : `ไปดู${hint}`}
        onClick={() => at !== null && desk.go(at)}
        data-skip-time={side}
      >
        {name} {at === null ? "ยังไม่ได้ตั้ง" : clock(at)}
      </button>
      <button
        type="button"
        className="btn btn-ghost btn-sm"
        title={`ตั้งเฟรมที่ดูอยู่เป็น${hint}`}
        onClick={() => desk.setEdge(side)}
        data-skip-set={side}
      >
        {first ? <IcMarkIn /> : <IcMarkOut />}
        ตั้งตรงนี้
      </button>
    </span>
  );
}
