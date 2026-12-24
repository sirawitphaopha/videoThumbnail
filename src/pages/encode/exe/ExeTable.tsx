/* ตารางตัวเข้ารหัส กลุ่มละชนิดภาพ ตัวที่แนบอยู่บนสุดของกลุ่ม (แผน encode ชั้น 3.2)
   ไฟล์หายหรือเปลี่ยนไปหลังลองผ่าน แถวยังอยู่พร้อมเหตุผลและปุ่มลองอีกครั้ง */
import {
  IbOriginal,
  IbPencil,
  IbTick,
  IbTrash,
  IcBrand,
  IcFolder,
  IcRefresh,
  IcSearch,
} from "../../../components/icons";
import { IcNothing } from "../../../components/icons/encode";
import { IcCodec } from "../../../components/icons/guide";
import { CardIcon, Phr, Skel } from "../../../components/ui";
import type { EncoderExe, ExeItem } from "../../../lib/api";
import { codecIn } from "../../../lib/encode/describe";
import type { Trying } from "../../../lib/encode/exes";
import { exesOf } from "../../../lib/encode/exeList";
import { encodeTable } from "../../../lib/encode/shared";
import { fmtDateTime } from "../../../lib/format";
import { exeMark } from "./exeMarks";

/** find ไฟล์ที่ย้ายไป ชี้ที่อยู่ใหม่แล้ว Rust รู้เองว่าเป็นตัวเดิม เรื่องในคิวใช้ต่อได้ */
export type ExeDo = Record<"setDefault" | "retry" | "find" | "open" | "remove", (exe: EncoderExe) => void>;
type Shared = { trying: Trying | null; doIt: ExeDo };

export default function ExeTable({
  list,
  defaults,
  ...shared
}: Shared & { list: ExeItem[]; defaults: Record<string, string> }) {
  const table = encodeTable.use().data,
    codecs = [...new Set(list.map((x) => x.exe.codec))];
  return (
    <table className="ex-table">
      <colgroup>
        <col className="ex-c-name" />
        <col />
        <col className="ex-c-acts" />
      </colgroup>
      {codecs.map((id) => {
        const all = exesOf(list, id),
          codec = codecIn(table, id),
          // ค่าตั้งต้นชี้ตัวที่ไม่อยู่ในรายชื่อแล้ว โปรแกรมใช้ตัวที่แนบ
          chosen = all.some((x) => x.exe.id === defaults[id]) ? defaults[id] : "";
        return (
          <tbody key={id} data-ex-codec={id}>
            <tr className="ex-kind">
              <th colSpan={3} scope="rowgroup">
                <IcCodec size={15} />
                {codec?.format ?? id}
                {codec && codec.label !== codec.format && <span>{codec.label}</span>}
              </th>
            </tr>
            {all.map((x) => (
              <Row key={x.exe.id} x={x} alone={all.length < 2} chosen={x.exe.id === chosen} {...shared} />
            ))}
          </tbody>
        );
      })}
    </table>
  );
}

/** ป้ายว่าเป็นตัวแบบไหน */
function Kind({ exe }: { exe: EncoderExe }) {
  const [icon, text, title] = !exe.id
    ? [<IcBrand key="i" size={12} />, "แนบมาด้วย", "มากับโปรแกรม ใช้ได้ทันที"]
    : exe.mod
      ? [<IbPencil key="i" size={12} />, "แก้เพิ่ม", "มีคนแก้จากต้นฉบับแล้วเผยแพร่ต่อ อาจมีค่าที่ต้นฉบับไม่มี"]
      : [<IbOriginal key="i" size={12} />, "ต้นฉบับ", "ตรงกับที่ผู้พัฒนาตัวเข้ารหัสเผยแพร่"];
  return (
    <span className={"ex-badge" + (exe.mod ? " mod" : "")} title={title} data-ex-kind>
      {icon}
      {text}
    </span>
  );
}

/** ที่อยู่ยาวตัดตรงกลาง ไดรฟ์กับชื่อไฟล์เห็นเสมอ */
function Path({ path }: { path: string }) {
  const at = path.lastIndexOf("\\");
  return (
    <span className="ex-path" title={path} data-ex-path>
      <span>{path.slice(0, at)}</span>
      <span>{path.slice(at)}</span>
    </span>
  );
}

/** ค่าที่มีเพิ่ม เกินนี้บอกเป็นจำนวน */
const NAMED = 3;
function Adds({ names }: { names: string[] }) {
  if (!names.length) return null;
  return (
    <span className="ex-adds" title={names.join("\n")} data-ex-adds>
      {names.length > NAMED ? `มีค่าเพิ่มจากต้นฉบับ ${names.length} ค่า เช่น ` : "มีค่าเพิ่มจากต้นฉบับ "}
      {names.slice(0, NAMED).map((name) => (
        <code key={name}>{name}</code>
      ))}
    </span>
  );
}

function Row({
  x: { exe, state, why },
  alone,
  chosen,
  trying,
  doIt,
}: Shared & { x: ExeItem; alone: boolean; chosen: boolean }) {
  const own = exe.id !== "",
    busy = trying?.path === exe.path,
    broken = state === "gone" || state === "changed",
    wait = trying ? "รอให้ลองตัวที่กำลังลองอยู่เสร็จก่อน" : null;
  return (
    <tr
      className={"ex-row" + (broken ? " broken" : "")}
      data-ex={exe.id}
      data-state={state}
      data-default={chosen ? "" : undefined}
    >
      <td>
        <span className="ex-name" data-ex-name>
          {exeMark(state, 16)}
          <b>{exe.name}</b>
        </span>
        <span className="ex-ver" data-ex-version>
          {exe.version}
        </span>
      </td>
      <td>
        <span className="ex-line">
          <Kind exe={exe} />
          {exe.tried && <span className="ex-tried">ลองผ่านเมื่อ {fmtDateTime(Number(exe.tried) / 1000)}</span>}
        </span>
        <Path path={exe.path} />
        <Adds names={exe.adds} />
        {why && (
          <span className={"ex-why" + (broken ? " bad" : "")} data-ex-why>
            {broken ? <CardIcon kind="bad" /> : <IcNothing size={14} />}
            <span>
              <Phr>{why}</Phr>
            </span>
          </span>
        )}
      </td>
      <td>
        {!alone &&
          (chosen ? (
            <span className="ex-chosen">
              <IbTick size={14} />
              ค่าตั้งต้น
            </span>
          ) : (
            !broken && (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                title={`ไฟล์ที่เพิ่มเข้าคิวหลังจากนี้เข้ารหัสด้วย ${exe.name}`}
                onClick={() => doIt.setDefault(exe)}
                data-ex-default
              >
                <IbTick size={14} />
                ใช้เป็นค่าตั้งต้น
              </button>
            )
          ))}
        {state === "changed" && (
          <button
            type="button"
            className={"btn btn-sm " + (wait ? "btn-wait" : "btn-ghost")}
            aria-disabled={!!wait || undefined}
            title={wait ?? "ลองเข้ารหัสด้วยไฟล์ที่อยู่นี้ใหม่ ผ่านแล้วใช้ต่อได้"}
            onClick={() => !wait && doIt.retry(exe)}
            data-ex-retry
          >
            <IcRefresh size={14} />
            {busy ? "กำลังลอง…" : "ลองอีกครั้ง"}
          </button>
        )}
        {state === "gone" && (
          <button
            type="button"
            className={"btn btn-sm " + (wait ? "btn-wait" : "btn-ghost")}
            aria-disabled={!!wait || undefined}
            title={wait ?? "ย้ายไฟล์ไปที่อื่นแล้ว ชี้ที่อยู่ใหม่ เรื่องในคิวที่เลือกตัวนี้ไว้ใช้ต่อได้"}
            onClick={() => !wait && doIt.find(exe)}
            data-ex-find
          >
            <IcSearch size={14} />
            ชี้ที่อยู่ใหม่
          </button>
        )}
        {own && (
          <span className="ex-pair">
            {state !== "gone" && (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                title="เปิดโฟลเดอร์ที่เก็บไฟล์นี้"
                onClick={() => doIt.open(exe)}
                data-ex-open
              >
                <IcFolder size={14} />
                โฟลเดอร์
              </button>
            )}
            <button
              type="button"
              className="btn btn-bad btn-sm"
              title="เอาออกจากรายชื่อ ไฟล์ในเครื่องยังอยู่"
              onClick={() => doIt.remove(exe)}
              data-ex-remove
            >
              <IbTrash size={14} />
              เอาออก
            </button>
          </span>
        )}
      </td>
    </tr>
  );
}

/** โครงจางระหว่างอ่านรายชื่อ รูปร่างเท่าแถวของตัวที่แนบ */
export const ExeWaiting = () => (
  <table className="ex-table" aria-hidden="true" data-ex-waiting>
    <colgroup>
      <col className="ex-c-name" />
      <col />
      <col className="ex-c-acts" />
    </colgroup>
    {[92, 70, 110, 84].map((w) => (
      <tbody key={w}>
        <tr className="ex-kind">
          <th colSpan={3}>
            <Skel w={w} h={14} />
          </th>
        </tr>
        <tr className="ex-row">
          <td>
            <Skel w={w - 10} h={14} />
            <Skel w={34} h={11} style={{ marginTop: 6 }} />
          </td>
          <td>
            <Skel w={96} h={16} r={8} />
            <Skel w="70%" h={12} style={{ marginTop: 6 }} />
          </td>
          <td />
        </tr>
      </tbody>
    ))}
  </table>
);
