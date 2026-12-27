/* หน้าต่างเปิดหนังจากแผ่น (แผน encode ชั้น 5.3) · เลือกแผ่น เลือกเรื่อง คัดลอกออกมาเป็น MKV โดยไม่เข้ารหัสใหม่ แล้วเข้าคิวให้เลย */
import Dialog from "../../../components/Dialog";
import { IbCross, IbPlay, IbStop, IbTick, IcFile, IcFolder } from "../../../components/icons";
import { IcDisc, IcWarn } from "../../../components/icons/encode";
import ThaiInput from "../../../components/ThaiInput";
import { Phr, Skel } from "../../../components/ui";
import type { Disc, DiscTitle } from "../../../lib/api/disc";
import { langsText, pictureText } from "../../../lib/encode/disc";
import { fmtDuration, fmtSize } from "../../../lib/format";
import "../../../styles/encode/disc.css";
import { titled } from "../marks";
import { pickDiscFile, pickDiscFolder, pickOutFolder } from "../pick";
import type { EncodePg } from "../useEncodePage";
import { useDisc, type DiscTools } from "./useDisc";

export default function DiscDialog({ pg, path }: { pg: EncodePg; path?: string }) {
  const tools = useDisc(pg, path),
    { state, picked, name, copying, go, stop } = tools,
    close = () => !copying && pg.setDlg(null);
  const why = copying
    ? "กำลังคัดลอก"
    : state.kind !== "list"
      ? "เลือกแผ่นก่อน"
      : !picked.length
        ? "เลือกเรื่องก่อน"
        : !name.trim()
          ? "ตั้งชื่อไฟล์ก่อน"
          : !pg.set.dir
            ? "เลือกโฟลเดอร์เก็บไฟล์ก่อน"
            : null;
  return (
    <Dialog
      open
      width={720}
      onClose={close}
      title={titled(<IcDisc size={17} />, "เปิดหนังจากแผ่น")}
      actions={
        <>
          {copying ? (
            <button type="button" className="btn btn-danger" onClick={stop} data-disc-stop>
              <IbStop size={14} />
              หยุด
            </button>
          ) : (
            <button type="button" className="btn btn-ghost" onClick={close}>
              <IbCross size={14} />
              ยกเลิก
            </button>
          )}
          <button
            type="button"
            className={"btn " + (why ? "btn-wait" : "btn-main")}
            aria-disabled={!!why || undefined}
            title={why ?? undefined}
            onClick={() => !why && void go()}
            data-disc-go
          >
            <IbPlay size={14} />
            คัดลอกแล้วเข้าคิว
          </button>
        </>
      }
    >
      <div className="enc-dlg" data-enc-dlg="disc" data-disc-state={state.kind}>
        <p className="small">
          <Phr>
            โฟลเดอร์ Blu-ray DVD หรือไฟล์ ISO ที่ไม่ได้เข้ารหัสกันสำเนา โปรแกรมคัดลอกเรื่องที่เลือกออกมาเป็น MKV ภาพกับเสียงเท่าในแผ่นทุกบิต
            แผ่นไม่ถูกแตะ
          </Phr>
        </p>
        <Ask tools={tools} />
        {state.kind === "read" && <Reading told={tools.reading} />}
        {state.kind === "bad" && (
          <p className="enc-dlgbad" role="alert" data-disc-bad>
            <Phr>{state.text}</Phr>
          </p>
        )}
        {state.kind === "list" && <Titles tools={tools} disc={state.disc} />}
        {state.kind === "list" && <Out pg={pg} tools={tools} />}
        {copying && (
          <div className="disc-go" role="status" data-disc-copying>
            <span>
              กำลังคัดลอก{copying.of > 1 ? `เรื่องที่ ${copying.n} จาก ${copying.of}` : ""} {Math.floor(copying.pct)}%
            </span>
            <progress max={100} value={copying.pct} aria-label="คัดลอกไปแล้ว" />
          </div>
        )}
        {tools.warned.map((text) => (
          <p key={text} className="enc-dlgbad disc-warn" role="alert" data-disc-warned>
            <IcWarn size={15} />
            <Phr>{text}</Phr>
          </p>
        ))}
        {tools.failed && (
          <p className="enc-dlgbad" role="alert" data-disc-failed>
            <Phr>{tools.failed.join("  ")}</Phr>
          </p>
        )}
      </div>
    </Dialog>
  );
}

function Ask({ tools }: { tools: DiscTools }) {
  const { path, insert, copying } = tools;
  const pick = async (ask: () => Promise<string | null>) => {
    const p = copying ? null : await ask();
    if (p) insert(p);
  };
  return (
    <div className="disc-ask">
      <button
        type="button"
        className="btn btn-ghost btn-sm"
        aria-disabled={!!copying || undefined}
        title="โฟลเดอร์ที่มี BDMV หรือ VIDEO_TS อยู่ข้างใน หรือไดรฟ์ของแผ่น"
        onClick={() => void pick(pickDiscFolder)}
        data-disc-folder
      >
        <IcFolder size={15} />
        เลือกโฟลเดอร์ของแผ่น
      </button>
      <button
        type="button"
        className="btn btn-ghost btn-sm"
        aria-disabled={!!copying || undefined}
        title="Windows เปิดไฟล์นี้เป็นไดรฟ์ให้ชั่วคราว อ่านเสร็จแล้วถอดคืนเอง"
        onClick={() => void pick(pickDiscFile)}
        data-disc-iso
      >
        <IcFile size={15} />
        เลือกไฟล์ ISO
      </button>
      {path && (
        <span className="disc-path" data-elip title={path} data-disc-path>
          {path}
        </span>
      )}
    </div>
  );
}

const Reading = ({ told }: { told: string }) => (
  <div className="disc-list" aria-label="กำลังอ่านแผ่น" data-disc-reading>
    <p className="small" role="status" data-disc-told>
      {told || "กำลังเปิดแผ่น"}
    </p>
    {[1, 2, 3].map((k) => (
      <Skel key={k} w="100%" h={58} r={10} />
    ))}
  </div>
);

function Titles({ tools, disc }: { tools: DiscTools; disc: Disc }) {
  return (
    <>
      <div className="disc-list" role="group" aria-label="เรื่องในแผ่น">
        {disc.titles.map((t) => (
          <Title
            key={t.id}
            t={t}
            on={tools.picked.includes(t.id)}
            locked={!!tools.copying}
            onPick={() => tools.toggle(t.id)}
          />
        ))}
        {!disc.titles.length && (
          <p className="enc-dlgbad disc-warn">
            <IcWarn size={15} />
            ในแผ่นไม่มีเรื่องที่ยาวเกินหนึ่งนาที
          </p>
        )}
      </div>
      {disc.short > 0 && (
        <p className="small" data-disc-short>
          มีคลิปสั้นกว่าหนึ่งนาทีอีก {disc.short} รายการ เช่นเมนูกับโลโก้ ไม่ได้แสดง
        </p>
      )}
      {disc.over > 0 && (
        <p className="small" data-disc-over>
          แสดงเรื่องที่ยาวสุด {disc.titles.length} เรื่อง ยังมีอีก {disc.over} เรื่อง
        </p>
      )}
      {disc.broken > 0 && (
        <p className="enc-dlgbad disc-warn" role="status" data-disc-broken>
          <IcWarn size={15} />
          <Phr>{`เปิดไม่ได้ ${disc.broken} เรื่อง จึงไม่ได้แสดง แผ่นอาจมีรอยหรือคัดลอกมาไม่ครบ`}</Phr>
        </p>
      )}
    </>
  );
}

type TitleProps = { t: DiscTitle; on: boolean; locked: boolean; onPick: () => void };
function Title({ t, on, locked, onPick }: TitleProps) {
  const facts = [t.chapters && `${t.chapters} บท`, pictureText(t), t.size && fmtSize(t.size)].filter(Boolean),
    sound = t.audio.length ? `เสียง ${langsText(t.audio)}` : "ไม่มีเสียง",
    subs = t.subs.length ? `ซับ ${langsText(t.subs)}` : "ไม่มีซับ";
  return (
    <button
      type="button"
      className={"enc-drive disc-title" + (on ? " on" : "")}
      role="checkbox"
      aria-checked={on}
      aria-disabled={locked || undefined}
      onClick={() => !locked && onPick()}
      data-disc-title={t.id}
    >
      <span className={"cbx " + (on ? "on" : "off")} aria-hidden="true">
        {on && <IbTick size={12} />}
      </span>
      <b className="disc-long">{fmtDuration(t.seconds)}</b>
      <span className="enc-drive-n">
        <span className="disc-facts">
          {facts.map((f) => (
            <span key={String(f)}>{f}</span>
          ))}
        </span>
        <small className="disc-facts" title={`${sound}  ${subs}`}>
          <span data-elip>{sound}</span>
          <span data-elip>{subs}</span>
        </small>
      </span>
    </button>
  );
}

function Out({ pg, tools }: { pg: EncodePg; tools: DiscTools }) {
  const { dir } = pg.set,
    many = tools.picked.length > 1;
  return (
    <div className="disc-out">
      <span className="disc-k">ชื่อไฟล์</span>
      <ThaiInput
        value={tools.name}
        onChange={tools.setName}
        label="ชื่อไฟล์"
        disabled={!!tools.copying}
        suffix={many ? " 01.mkv" : ".mkv"}
        inputProps={{ "data-disc-name": "" }}
      />
      <span className="disc-k">เก็บที่</span>
      <span className="disc-dir">
        <span className="disc-path" data-elip title={dir || undefined} data-disc-dir>
          {dir || "ยังไม่ได้เลือกโฟลเดอร์"}
        </span>
        <button
          type="button"
          className={"btn btn-sm " + (dir ? "btn-ghost" : "btn-ok")}
          aria-disabled={!!tools.copying || undefined}
          onClick={async () => {
            const to = tools.copying ? null : await pickOutFolder();
            if (to) await pg.saveSet({ dir: to });
          }}
          data-disc-dirpick
        >
          <IcFolder size={14} />
          {dir ? "เปลี่ยน" : "เลือกโฟลเดอร์"}
        </button>
      </span>
    </div>
  );
}
