/* หน้าต่างซ้อนของหน้า encode เปิดได้ทีละบาน (BUGS ข้อ 1069)
   ของที่ย้อนกลับยาก ส่งต้นฉบับลงถังขยะ ลบชุด ปิดเครื่อง ถามก่อนทุกครั้ง */
import { useEffect, useState } from "react";
import CodecPanel from "../../components/CodecPanel";
import Dialog from "../../components/Dialog";
import { IbTrash } from "../../components/icons";
import ThaiInput from "../../components/ThaiInput";
import { Phr } from "../../components/ui";
import { encodeApi, myPresetApi, type EncoderInfo, type EncodeItem, type MyPreset } from "../../lib/api";
import { withPick } from "../../lib/encode/describe";
import { fromPreset } from "../../lib/encode/presets";
import { myPresets } from "../../lib/encode/shared";
import { fmtSize } from "../../lib/format";
import DirDialog from "./DirDialog";
import { soundTrack } from "./soundTrack";
import type { EncodePg, SoundAsk } from "./useEncodePage";

export default function EncodeDialogs({ pg }: { pg: EncodePg }) {
  const { dlg, setDlg, acts } = pg,
    close = () => setDlg(null);
  return (
    <>
      {dlg?.kind === "dir" && <DirDialog pg={pg} start={dlg.start} />}
      {dlg?.kind === "trash" && <TrashAsk pg={pg} item={dlg.item} />}
      {dlg?.kind === "save" && <SaveAsk pg={pg} />}
      {dlg?.kind === "del" && <DeleteAsk pg={pg} preset={dlg.preset} />}
      {dlg?.kind === "sound" && <SoundPanel pg={pg} ask={dlg.ask} />}
      {dlg?.kind === "shutdown" && (
        <Dialog
          open
          confirm
          onClose={close}
          title="ปิดเครื่องเมื่อคิวเสร็จ"
          actions={
            <>
              <button type="button" className="btn btn-ghost" onClick={close}>
                ยกเลิก
              </button>
              <button
                type="button"
                className="btn btn-danger"
                onClick={() => {
                  close();
                  void acts.after("shutdown");
                }}
                data-enc-shutdown-go
              >
                ปิดเครื่องเมื่อเสร็จ
              </button>
            </>
          }
        >
          <div className="enc-dlg" data-enc-dlg="shutdown">
            <p>
              <Phr>พอคิวเสร็จทุกเรื่อง โปรแกรมนับถอยหลัง 60 วินาทีแล้วสั่งปิดเครื่อง ระหว่างนั้นกดยกเลิกได้</Phr>
            </p>
            <p>
              <Phr>บันทึกงานในโปรแกรมอื่นไว้ก่อน ค่านี้ใช้รอบเดียว เปิดโปรแกรมใหม่แล้วกลับเป็นไม่ทำอะไร</Phr>
            </p>
          </div>
        </Dialog>
      )}
      <Dialog
        open={!!acts.refused?.open}
        onClose={acts.closeRefused}
        title={acts.refused?.problem.title ?? ""}
        actions={
          <button type="button" className="btn btn-main" onClick={acts.closeRefused}>
            ปิด
          </button>
        }
      >
        <div className="enc-dlg" data-enc-dlg="problem">
          {acts.refused?.problem.detail.map((x) => (
            <p key={x}>
              <Phr>{x}</Phr>
            </p>
          ))}
          <p className="small">ยังไม่ได้เริ่มสักเรื่อง คิวกับค่าที่ตั้งไว้ยังอยู่ครบ</p>
        </div>
      </Dialog>
    </>
  );
}

function TrashAsk({ pg, item }: { pg: EncodePg; item: EncodeItem }) {
  const { acts, setDlg } = pg,
    busy = acts.busy === "trash",
    r = item.result;
  const go = async () => {
    if (busy) return;
    await acts.trash(item);
    setDlg(null);
  };
  return (
    <Dialog
      open
      confirm
      splitActions
      width={520}
      onClose={() => {
        if (!busy) setDlg(null);
      }}
      title="ส่งไฟล์ต้นฉบับลงถังขยะ"
      actions={
        <>
          <button
            type="button"
            className="btn btn-danger"
            aria-disabled={busy || undefined}
            onClick={() => void go()}
            data-enc-trash-go
          >
            <IbTrash size={15} />
            {busy ? "กำลังส่งลงถังขยะ…" : "ส่งลงถังขยะ"}
          </button>
          <button
            type="button"
            className="btn btn-ghost"
            aria-disabled={busy || undefined}
            onClick={() => !busy && setDlg(null)}
          >
            เก็บต้นฉบับไว้
          </button>
        </>
      }
    >
      <div className="enc-dlg" data-enc-dlg="trash">
        <FileLine label="ต้นฉบับที่จะส่งลงถังขยะ" path={item.job.src} size={r?.srcSize ?? item.source?.size ?? 0} />
        {r && <FileLine label="ไฟล์ใหม่ที่ตรวจผ่านแล้ว ยังอยู่ที่เดิม" path={r.path} size={r.size} />}
        <p className="small">เอาคืนจากถังขยะของ Windows ได้จนกว่าจะล้าง</p>
        <p className="small">ก่อนส่ง โปรแกรมเช็กอีกครั้งว่าไฟล์ใหม่ยังอยู่ครบ</p>
      </div>
    </Dialog>
  );
}

/** ไฟล์เดิมกับไฟล์ใหม่ชื่อซ้ำกันได้ ต้องเห็นโฟลเดอร์ด้วยจึงรู้ว่าอันไหน */
const FileLine = ({ label, path, size }: { label: string; path: string; size: number }) => (
  <div className="enc-file">
    <span className="small">{label}</span>
    <b className="brk">{path.split(/[\\/]/).pop()}</b>
    <span className="enc-file-at">
      <span className="brk">{path.replace(/[\\/][^\\/]*$/, "")}</span>
      <b>{fmtSize(size)}</b>
    </span>
  </div>
);

function SaveAsk({ pg }: { pg: EncodePg }) {
  const { target, choose, setDlg, acts } = pg,
    [name, setName] = useState(target.chosen.presetName.replace(/^แก้จาก /, "")),
    [busy, setBusy] = useState(false),
    why = name.trim() ? (busy ? "กำลังบันทึก" : null) : "ตั้งชื่อชุดก่อน";
  const go = async () => {
    if (why) return;
    setBusy(true);
    try {
      const p = await myPresetApi.save({ name: name.trim(), spec: target.chosen.spec });
      await myPresets.refresh();
      if (p) choose(fromMine(p));
      setDlg(null);
      acts.toast({ kind: "ok", title: `บันทึกชุด ${p?.name ?? name.trim()} แล้ว` });
    } catch (e) {
      setBusy(false);
      acts.bad(e, "บันทึกชุดไม่ได้");
    }
  };
  return (
    <Dialog
      open
      onClose={() => !busy && setDlg(null)}
      title="บันทึกเป็นชุดของฉัน"
      actions={
        <>
          <button type="button" className="btn btn-ghost" onClick={() => !busy && setDlg(null)}>
            ยกเลิก
          </button>
          <button
            type="button"
            className={"btn " + (why ? "btn-wait" : "btn-main")}
            aria-disabled={!!why || undefined}
            title={why ?? undefined}
            onClick={() => void go()}
            data-enc-save-go
          >
            {busy ? "กำลังบันทึก…" : "บันทึก"}
          </button>
        </>
      }
    >
      <div className="enc-dlg" data-enc-dlg="save">
        <ThaiInput
          value={name}
          onChange={setName}
          label="ชื่อชุด"
          placeholder="ชื่อชุด"
          autoFocus
          selectOnFocus
          onKeyDown={(e) => {
            if (e.key === "Enter") void go();
          }}
          inputProps={{ "data-enc-save-name": "" }}
        />
        <p className="small">
          <Phr>เก็บทุกค่าที่ตั้งอยู่ รวมกล่องไฟล์ เสียง และของที่เก็บ ยกเว้นขอบภาพที่ตัด เพราะแต่ละเรื่องขอบไม่เท่ากัน ชื่อซ้ำจะต่อท้ายด้วย (2)</Phr>
        </p>
      </div>
    </Dialog>
  );
}
const fromMine = (p: MyPreset) => ({ id: p.id, name: p.name, spec: p.spec });

function DeleteAsk({ pg, preset }: { pg: EncodePg; preset: MyPreset }) {
  const { acts, setDlg, choose } = pg;
  const go = async () => {
    try {
      await myPresetApi.remove(preset.id);
      setDlg(null);
      // ค่าที่ตั้งอยู่ยังเหมือนเดิม แค่ไม่มีชุดให้อ้างแล้ว
      choose({ ...fromPreset({ ...preset, group: "", note: "" }), id: "", name: preset.name });
      await myPresets.refresh();
      acts.toast({ kind: "ok", title: `ลบชุด ${preset.name} แล้ว` });
    } catch (e) {
      acts.bad(e, "ลบชุดไม่ได้");
    }
  };
  return (
    <Dialog
      open
      confirm
      splitActions
      onClose={() => setDlg(null)}
      title={`ลบชุด ${preset.name}`}
      actions={
        <>
          <button type="button" className="btn btn-danger" onClick={() => void go()} data-enc-del-go>
            <IbTrash size={15} />
            ลบชุดนี้
          </button>
          <button type="button" className="btn btn-ghost" onClick={() => setDlg(null)}>
            เก็บไว้
          </button>
        </>
      }
    >
      <div className="enc-dlg" data-enc-dlg="del">
        <p>
          <Phr>ลบแล้วเอาคืนไม่ได้ ถ้าอยากเก็บไว้ใช้ทีหลังให้กดส่งออกเป็นไฟล์ก่อน เรื่องในคิวที่ใช้ชุดนี้อยู่ยังใช้ค่าเดิมต่อ</Phr>
        </p>
      </div>
    </Dialog>
  );
}

/** แผงแปลงเสียงตัวเดียวกับหน้ากราฟเสียง ใช้กับแทร็กเดียวหรือเป็นกฎของทุกแทร็ก */
function SoundPanel({ pg, ask }: { pg: EncodePg; ask: SoundAsk }) {
  const [encoders, setEncoders] = useState<EncoderInfo[] | null>(null);
  useEffect(() => {
    encodeApi.status().then(setEncoders, () => setEncoders([]));
  }, []);
  const { target, setTracks, setAudioRule, setDlg } = pg,
    it = target.items.find((x) => x.source),
    a = it?.source?.audio.find((x) => ask.stream === null || x.stream === ask.stream);
  return (
    <CodecPanel
      encodePage
      track={soundTrack(it, a, ask)}
      encoders={encoders}
      title={
        ask.stream === null
          ? target.items.length
            ? `ทุกแทร็กของ ${target.items.length} เรื่อง`
            : "ทุกแทร็กของไฟล์ที่จะเพิ่ม"
          : undefined
      }
      onClose={() => setDlg(null)}
      onApply={(spec, pair) => {
        setDlg(null);
        const base = target.chosen.spec.audio;
        const rule = spec
          ? { mode: "convert" as const, alsoCopy: pair, spec }
          : { ...base, mode: "copy" as const, alsoCopy: false };
        if (ask.stream === null) setAudioRule(rule);
        else if (it) setTracks(it, withPick(it.job.tracks, { stream: ask.stream, keep: true, audio: rule }));
      }}
    />
  );
}
