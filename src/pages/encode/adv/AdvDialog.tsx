/* หน้าต่างตั้งค่าละเอียดแบบ MeGUI ห้าแท็บชื่อเดิม คำสั่งจริงอยู่ล่างตลอด (BUGS ข้อ 1075 · แผนชั้น 1.4 · รายงานข้อ 15)
   ค่าทุกตัวอ่านจาก src/lib/encode/data/fields ชุดเดียวกับ Rust และคู่มือ · กดใช้จึงส่งเข้าคิว ยกเลิกหรือ Esc แล้วคิวเหมือนเดิม
   mine คือกำลังแก้ชุดของฉัน ไม่ใช่ค่าของคิว */
import Dialog from "../../../components/Dialog";
import { IbCross, IbSave, IbTick, IbTools, IbTrash, IbUndo } from "../../../components/icons";
import { CardIcon, Phr } from "../../../components/ui";
import type { EncodeTable, MyPreset } from "../../../lib/api";
import type { AdvField } from "../../../lib/encode/advFields";
import { readyExes } from "../../../lib/encode/labValues";
import type { AdvHost } from "../dialogHosts";
import LabRoom from "../lab/LabRoom";
import { titled } from "../marks";
import SaveAsk from "../SaveAsk";
import AdvFoot from "./AdvFoot";
import AdvList from "./AdvList";
import AdvMatrix from "./AdvMatrix";
import AdvPaste from "./AdvPaste";
import { AdvTabs, AdvTop } from "./AdvTop";
import { useAdv, type Adv } from "./useAdv";

export default function AdvDialog({ pg, mine }: { pg: AdvHost; mine: MyPreset | null }) {
  // ตารางตัวเข้ารหัสมาพร้อมหน้า encode ปุ่มเปิดกดได้หลังมีตารางแล้วเท่านั้น
  return pg.table ? <Opened pg={pg} table={pg.table} mine={mine} /> : null;
}

function Opened({ pg, table, mine }: { pg: AdvHost; table: EncodeTable; mine: MyPreset | null }) {
  const adv = useAdv(pg, table, mine);
  const { over, setOver, codec, ready, close, rows } = adv,
    grid = over?.kind === "matrix" ? rows.find((r) => r.field.name === over.name)?.field : undefined;
  return (
    <>
      <Dialog
        open
        onClose={close}
        width={1560}
        height="calc(100vh - 48px)"
        title={<Title adv={adv} />}
        actions={<Acts adv={adv} />}
      >
        <div
          className="enc-dlg adv"
          data-encadv
          data-enc-dlg="adv"
          data-codec={codec.id}
          data-for={mine ? "preset" : "queue"}
          data-ready={ready ? "" : undefined}
        >
          <AdvTop adv={adv} table={table} />
          <AdvTabs adv={adv} />
          <AdvList adv={adv} />
          <AdvFoot adv={adv} />
        </div>
      </Dialog>
      {grid && (
        <AdvMatrix
          field={grid}
          text={adv.valueOf(grid.name)}
          onClose={() => setOver(null)}
          onUse={(text) => {
            adv.type(grid, text);
            setOver(null);
          }}
        />
      )}
      {over?.kind === "paste" && <AdvPaste adv={adv} path={over.path} />}
      {over?.kind === "save" && (
        <SaveAsk
          pg={pg}
          spec={adv.spec}
          name={adv.origin?.name ?? ""}
          onClose={() => setOver(null)}
          onSaved={adv.saved}
        />
      )}
      {over?.kind === "leave" && <Leave adv={adv} />}
      {over?.kind === "lab" && <Try adv={adv} field={over.field} />}
    </>
  );
}

/** ห้องลองค่าของช่องหนึ่ง หรือของตัวเข้ารหัสสองรุ่น · กดใช้แล้วค่าลงในหน้าต่างนี้ ยังไม่ลงคิว */
function Try({ adv, field }: { adv: Adv; field: AdvField | null }) {
  const { it, job, exe, states, find, type, setExe, setOver } = adv,
    row = field && states.find((s) => s.field.name === field.name);
  if (!it || !job) return null;
  return (
    <LabRoom
      what={field ? { kind: "field", field } : { kind: "exe", exes: readyExes(exe.all) }}
      now={row ? (row.kind === "bad" ? "" : row.text) || row.used : exe.id}
      item={it}
      job={job}
      onUse={(value) => {
        if (!field) return setExe(value);
        type(field, value);
        find.goto(field.name);
      }}
      onClose={() => setOver(null)}
    />
  );
}

/** กำลังตั้งให้ใคร */
function Title({ adv: { pg, mine } }: { adv: Adv }) {
  const { kind, items } = pg.target,
    n = items.length;
  const who = mine
    ? `ชุด ${mine.name}`
    : { new: "ไฟล์ที่จะเพิ่ม", all: `ทั้งคิว ${n} เรื่อง`, many: `${n} เรื่องที่เลือก`, one: items[0]?.title ?? "" }[kind];
  return (
    <span className="enc-dlgt adv-title">
      <IbTools size={17} />
      {mine ? "แก้" : "ตั้งค่าละเอียดให้"}
      <b data-elip title={who} data-enc-title data-adv-who>
        {who}
      </b>
    </span>
  );
}

function Acts({ adv }: { adv: Adv }) {
  const { mine, origin, codec, base, exe, stuck, changedAll, close, resetAll, setOver, apply, busy, find, typed } = adv,
    same = origin && origin.spec.video.encoder === codec.id,
    to = same || mine ? `ค่าของชุด ${mine?.name ?? origin?.name ?? ""}` : `ค่าตั้งต้นของ ${codec.label}`,
    sameExe = exe.id === (base.exe ?? ""),
    // ตัวเข้ารหัส ค่าที่พิมพ์เอง กับช่วงเวลาไม่ได้เป็นแถว แต่คืนได้เหมือนกัน
    clean = !changedAll && sameExe && adv.video.extra === base.extra && !adv.zones.length;
  const saveWhy = Object.keys(typed).length ? "แก้ค่าที่ใส่ผิดก่อน จึงบันทึกเป็นชุดได้" : null;
  return (
    <>
      <button
        type="button"
        className="btn btn-ghost"
        aria-disabled={clean || undefined}
        title={clean ? "ยังไม่ได้แก้ค่าไหน" : `กลับเป็น${to}ทุกช่อง`}
        onClick={() => !clean && resetAll()}
        data-adv-reset-all
      >
        <IbUndo size={15} />
        คืนทั้งหมด
      </button>
      <button
        type="button"
        className="btn btn-ghost"
        aria-disabled={!!saveWhy || undefined}
        title={saveWhy ?? "บันทึกค่าที่ตั้งอยู่เป็นชุดใหม่ของฉัน"}
        onClick={() => !saveWhy && setOver({ kind: "save" })}
        data-adv-save
      >
        <IbSave size={15} />
        บันทึกเป็นชุด
      </button>
      <span className="adv-sum">
        {stuck ? (
          <button
            type="button"
            className="adv-stuck"
            role="alert"
            onClick={() => stuck.name && find.goto(stuck.name)}
            data-adv-stuck
          >
            <CardIcon kind="bad" />
            <span>
              <Phr>{stuck.text}</Phr>
            </span>
          </button>
        ) : (
          <span data-adv-state>
            {changedAll ? `ต่างจาก${to} ${changedAll} ค่า` : sameExe ? `ตรงกับ${to}` : `ค่าตรงกับ${to}`}
            {!sameExe && ` ${changedAll ? "และ" : "แต่"}ใช้ตัวเข้ารหัสคนละตัว`}
            {adv.zones.length > 0 && ` แยกไว้ ${adv.zones.length} ช่วงเวลา`}
          </span>
        )}
      </span>
      <button type="button" className="btn btn-ghost" onClick={close} data-adv-cancel>
        <IbCross size={14} />
        ยกเลิก
      </button>
      <button
        type="button"
        className={"btn " + (stuck || busy ? "btn-wait" : "btn-main")}
        aria-disabled={!!stuck || busy || undefined}
        title={stuck?.text}
        onClick={() => void apply()}
        data-adv-ok
      >
        <IbTick size={15} />
        {mine ? (busy ? "กำลังบันทึก…" : "บันทึกลงชุด") : "ใช้ค่านี้"}
      </button>
    </>
  );
}

/** แก้ค้างไว้แล้วกดปิด */
function Leave({ adv: { changedAll, leave, over, setOver } }: { adv: Adv }) {
  const settings = over?.kind === "leave" && over.settings;
  return (
    <Dialog
      open
      confirm
      splitActions
      onClose={() => setOver(null)}
      title={titled(<IbTools size={17} />, "ปิดโดยไม่ใช้ค่าที่แก้")}
      actions={
        <>
          <button type="button" className="btn btn-danger" onClick={() => leave(settings)} data-adv-leave-go>
            <IbTrash size={15} />
            ทิ้งค่าที่แก้
          </button>
          <button type="button" className="btn btn-ghost" onClick={() => setOver(null)} data-adv-leave-stay>
            <IbUndo size={14} />
            กลับไปแก้ต่อ
          </button>
        </>
      }
    >
      <div className="enc-dlg" data-enc-dlg="adv-leave">
        <p>{changedAll ? `แก้ไว้ ${changedAll} ค่าและยังไม่ได้กดใช้` : "มีของที่แก้ไว้และยังไม่ได้กดใช้"}</p>
        <p>{settings ? "ไปหน้าตั้งค่าแล้วค่าในคิว" : "ปิดแล้วค่าในคิว"}จะเหมือนก่อนเปิดหน้าต่างนี้</p>
      </div>
    </Dialog>
  );
}
