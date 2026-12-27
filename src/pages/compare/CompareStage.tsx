/* เวทีภาพของหน้าเทียบเฟรม จัดช่องตามแบบที่ดู ป้ายบนภาพ และสภาพระหว่างรอ (แผน encode ชั้น 4.1)
   ป้ายบอกทุกอย่างที่ทำกับภาพ ย่อ ขยาย แปลง HDR จุดต่าง · อยู่นอกช่องที่รับเมาส์ กดปุ่มในป้ายแล้วภาพไม่เลื่อน */
import InfoTip from "../../components/InfoTip";
import { IcPlus, IcRefresh } from "../../components/icons";
import { IcWarn } from "../../components/icons/encode";
import { Phr, Range } from "../../components/ui";
import { pickCompareFiles, type CompareFile } from "../../lib/api/compare";
import { unfair } from "../../lib/compare/timing";
import { tip } from "../../lib/tips";
import { IcDiff, IcFlip } from "./compareIcons";
import { count, frameSize, noteMark } from "./compareMarks";
import type { ComparePg } from "./ComparePage";
import Pane, { type Layer } from "./Pane";
import { GAINS } from "./useModes";
import type { Cell } from "./useShots";

const FAIR_TIP = tip("compare.FAIR"),
  DIFF_TIP = tip("compare.DIFF");

export default function CompareStage({ pg }: { pg: ComparePg }) {
  const { cmp, shots, look, modes } = pg,
    { files } = cmp.doc,
    { shown, busy } = shots,
    grid = look.grid;
  const panes = (() => {
    if (!shown) return null;
    const { mode, cells, all } = shown,
      caps = (list: Cell[], first = true) => <Caps pg={pg} cells={list} fair={first} />;
    if (mode === "side")
      return cells.map((cell, i) => (
        <Pane key={cell.path} pg={pg} box={grid[i]!} layers={[{ cell }]}>
          {caps([cell], !i)}
        </Pane>
      ));
    const [a, b] = cells,
      layers: Layer[] =
        mode === "wipe" && a && b
          ? [
              { cell: a, side: "left" },
              { cell: b, side: "right" },
            ]
          : all.map((cell) => ({ cell, hidden: cell.path !== a?.path }));
    return (
      <Pane
        pg={pg}
        box={grid[0]!}
        layers={layers}
        onPick={mode === "one" && files.length > 1 ? () => modes.turn(1) : undefined}
      >
        {caps(cells)}
      </Pane>
    );
  })();
  const late = files.find((f) => f.path === shots.waiting);
  return (
    <div className="cmp-stage" ref={look.ref} data-cmp-stage data-mode={shown?.mode} data-busy={busy || undefined}>
      {panes ?? <span className="cmp-ghost" aria-hidden="true" />}
      {busy && (
        <span className="cmp-busy" role="status" data-cmp-busy>
          <span className="spinner" aria-hidden="true" />
          {late && pg.links.waiting(late) ? "กำลังหาเฟรมที่ตรงกันของ " : "กำลังโหลดภาพของ "}
          <b data-elip>{late?.label ?? "ไฟล์นี้"}</b>
        </span>
      )}
      {!!modes.gain && files.length > 1 && <GainBar pg={pg} />}
      {files.length === 1 && <NeedMore pg={pg} />}
    </div>
  );
}

/** ป้ายของทุกไฟล์ในช่องนี้ · fair ช่องแรกบอกเรื่องชนิดเฟรมแทนทุกช่อง */
function Caps({ pg, cells, fair }: { pg: ComparePg; cells: Cell[]; fair: boolean }) {
  const { shots, cmp } = pg,
    kinds = fair ? unfair((shots.shown?.all ?? []).map((c) => shots.shotOf(c.path)?.type ?? "")) : [];
  return (
    <>
      {cells.map((cell, i) => {
        const at = cmp.doc.files.findIndex((f) => f.path === cell.path),
          f = cmp.doc.files[at];
        return (
          f && (
            <div key={cell.path} className={"cmp-caps" + (i ? " right" : "") + (cells.length > 1 ? " half" : "")}>
              <Cap pg={pg} f={f} n={at + 1} cell={cell} />
              {!i && !!kinds.length && (
                <span className="cmp-chip warn" data-cmp-fair={kinds.join("")}>
                  <IcWarn size={13} />
                  เฟรม {kinds.join(" กับ ")} เทียบกันไม่ยุติธรรม
                  <InfoTip title="ชนิดของเฟรม" tip={FAIR_TIP} />
                </span>
              )}
            </div>
          )
        );
      })}
      {cells.map((cell, i) => (
        <Fault key={cell.path} pg={pg} cell={cell} part={cells.length < 2 ? "" : i ? " right" : " left"} />
      ))}
    </>
  );
}

function Cap({ pg, f, n, cell }: { pg: ComparePg; f: CompareFile; n: number; cell: Cell }) {
  const shot = pg.shots.shotOf(f.path),
    notes = shot?.notes ?? [];
  return (
    <>
      <span className="cmp-cap" data-cmp-cap={n}>
        <b className="cmp-n">{n}</b>
        <span className="cmp-capname" data-elip>
          {f.label}
        </span>
        {shot && (
          <>
            <span data-cmp-real>{frameSize(shot)}</span>
            <span>
              {shot.type && <b className="cmp-type">{shot.type}</b>} {shot.frame !== null && count(shot.frame)}
            </span>
          </>
        )}
      </span>
      {notes.map((x) => (
        <span key={x} className="cmp-chip" data-cmp-note={n}>
          {noteMark(x)}
          <span>{x}</span>
        </span>
      ))}
      {cell.diff && (
        <span className="cmp-chip" data-cmp-note={n}>
          <IcDiff size={13} />
          จุดที่ต่างจากต้นฉบับ ขยาย {pg.shots.shown?.gain} เท่า ไม่ใช่ภาพของไฟล์
        </span>
      )}
      {pg.links.trouble(f) && (
        <span className="cmp-chip warn" data-cmp-note={n}>
          <IcWarn size={13} />
          <span>เฟรมนี้อาจไม่ตรงกับต้นฉบับ ยังจับคู่ไม่ได้</span>
        </span>
      )}
    </>
  );
}

/** ไฟล์นี้ไม่มีภาพให้ดู กำลังหาเฟรมที่ตรงกัน หรือขอภาพไม่ได้ */
function Fault({ pg, cell, part }: { pg: ComparePg; cell: Cell; part: string }) {
  const { shots } = pg,
    pic = shots.picOf(cell);
  if (cell.wait)
    return (
      <div className={"cmp-fault wait" + part} role="status">
        <span className="spinner" aria-hidden="true" />
        กำลังหาเฟรมที่ตรงกัน
      </div>
    );
  if (pic?.state !== "bad") return null;
  return (
    <div className={"cmp-fault" + part} role="alert" data-cmp-fault={cell.path}>
      <IcWarn size={26} />
      <span>
        <Phr>{pic.why}</Phr>
      </span>
      <button type="button" className="btn btn-sm btn-ghost" onClick={() => shots.again(cell)} data-cmp-again>
        <IcRefresh size={14} />
        ลองใหม่
      </button>
    </div>
  );
}

/** ขยายจุดต่าง ทีละเท่าตัว 1 ถึง 32 */
function GainBar({ pg: { modes } }: { pg: ComparePg }) {
  const at = GAINS.indexOf(modes.gain);
  return (
    <div className="cmp-gain" data-cmp-gain={modes.gain}>
      <IcDiff size={14} />
      <Range
        value={at}
        min={0}
        max={GAINS.length - 1}
        ticks={GAINS.map((_, i) => i)}
        label="ขยายจุดต่าง"
        format={(i) => `${GAINS[i]} เท่า`}
        onChange={(i) => modes.setGain(GAINS[i]!)}
      />
      <span className="cmp-gain-n">ขยาย {modes.gain} เท่า</span>
      <InfoTip title="จุดต่าง" tip={DIFF_TIP} />
    </div>
  );
}

function NeedMore({ pg }: { pg: ComparePg }) {
  return (
    <div className="cmp-need" data-cmp-need>
      <IcFlip size={28} />
      <b>เพิ่มอีกไฟล์เพื่อเทียบ</b>
      <span>ไฟล์ที่แปลงแล้ว หรือเรื่องเดียวกันจากที่อื่นก็ได้</span>
      <span>โปรแกรมหาเฟรมที่ตรงกันให้</span>
      <button
        type="button"
        className="btn btn-main"
        onClick={() => void pickCompareFiles().then(pg.cmp.add)}
        data-cmp-add
      >
        <IcPlus size={16} />
        เพิ่มไฟล์
      </button>
    </div>
  );
}
