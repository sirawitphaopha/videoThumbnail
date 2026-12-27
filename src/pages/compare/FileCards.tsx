/* แถวไฟล์ที่เทียบ ชื่อ ขนาด บิตเรต ค่าที่ใช้เข้ารหัส เลขเฟรมกับชนิดเฟรม และเลื่อนให้ตรง (แผน encode ชั้น 4.1) */
import { useState } from "react";
import { IbCross, IbFramePrev, IbFrameNext, IbPencil, IbTick, IcPlus, IcRefresh } from "../../components/icons";
import { IcFilmRoll, IcWarn } from "../../components/icons/encode";
import ThaiInput from "../../components/ThaiInput";
import { pickCompareFiles, type CompareFile } from "../../lib/api/compare";
import { MOST_FILES } from "../../lib/compare/timing";
import { IcKeep } from "./compareIcons";
import { count, factsOf, KINDS, lineOf, SURES } from "./compareMarks";
import type { ComparePg } from "./ComparePage";

export default function FileCards({ pg }: { pg: ComparePg }) {
  const { files } = pg.cmp.doc;
  return (
    <div className="cmp-files">
      {files.map((f, i) => (
        <FileCard key={f.path} pg={pg} f={f} n={i + 1} />
      ))}
      {files.length < MOST_FILES && (
        <button
          type="button"
          className="cmp-more"
          title="เทียบได้ถึงสี่ไฟล์ เลือกได้หลายไฟล์ หรือลากมาวางในหน้านี้"
          onClick={() => void pickCompareFiles().then(pg.cmp.add)}
          data-cmp-add
        >
          <IcPlus size={16} />
          เพิ่มไฟล์
        </button>
      )}
    </div>
  );
}

type CardProps = { pg: ComparePg; f: CompareFile; n: number };
function FileCard({ pg, f, n }: CardProps) {
  const { cmp, modes, shots } = pg,
    { base, on } = cmp.doc,
    { shown } = shots,
    [naming, setNaming] = useState<string | null>(null),
    kind = KINDS[f.kind],
    isBase = f.path === base,
    seen = !!shown?.cells.some((c) => c.path === f.path),
    named = () => {
      const label = naming?.trim();
      if (label) cmp.change(f.path, (x) => ({ ...x, label }));
      setNaming(null);
    };
  return (
    <div
      className={"cmp-card" + (f.path === on ? " on" : seen ? " seen" : "")}
      data-cmp-file={n}
      data-on={f.path === on || undefined}
      data-kind={f.kind}
      data-sure={f.sure}
      data-base={isBase || undefined}
    >
      {naming === null ? (
        <button
          type="button"
          className="cmp-pick"
          aria-pressed={f.path === on}
          title={f.path}
          onClick={() => modes.pick(f.path)}
          data-cmp-pick
        >
          <span className="cmp-l1">
            <b className="cmp-n">{n}</b>
            <span className="cmp-name" data-elip>
              {f.label}
            </span>
            {isBase && (
              <span className="cmp-tag">
                <IcFilmRoll size={12} />
                ต้นฉบับ
              </span>
            )}
          </span>
          <span className="cmp-l2">
            {factsOf(f.facts).map((x) => (
              <span key={x}>{x}</span>
            ))}
          </span>
          <span className="cmp-l3" title={kind.name}>
            <kind.Mark size={13} />
            <span data-elip>{lineOf(f.facts)}</span>
          </span>
        </button>
      ) : (
        <div className="cmp-naming">
          <ThaiInput
            label="ชื่อที่แสดงของไฟล์นี้"
            value={naming}
            onChange={setNaming}
            autoFocus
            onBlur={named}
            onKeyDown={(e) => {
              if (e.key === "Enter") named();
              if (e.key !== "Escape") return;
              e.stopPropagation();
              setNaming(null);
            }}
            inputProps={{ "data-cmp-name": n }}
          />
        </div>
      )}
      <FileLink pg={pg} f={f} isBase={isBase} />
      {naming === null && (
        <span className="cmp-tools">
          {!isBase && (
            <button
              type="button"
              className="icon-btn"
              aria-label="ใช้ไฟล์นี้เป็นต้นฉบับ"
              title="ใช้ไฟล์นี้เป็นต้นฉบับ ขนาดภาพและจุดต่างของทุกไฟล์เทียบกับไฟล์นี้"
              onClick={() => cmp.setBase(f.path)}
              data-cmp-base={n}
            >
              <IcFilmRoll size={14} />
            </button>
          )}
          <button
            type="button"
            className="icon-btn"
            aria-label="เปลี่ยนชื่อที่แสดง"
            title="เปลี่ยนชื่อที่แสดงในหน้านี้ ชื่อไฟล์จริงไม่เปลี่ยน"
            onClick={() => setNaming(f.label)}
            data-cmp-rename={n}
          >
            <IbPencil size={14} />
          </button>
          <button
            type="button"
            className="icon-btn"
            aria-label="เอาไฟล์นี้ออก"
            title="เอาออกจากการเทียบ ไฟล์จริงอยู่ที่เดิม"
            onClick={() => cmp.remove(f.path)}
            data-cmp-remove={n}
          >
            <IbCross size={14} />
          </button>
        </span>
      )}
    </div>
  );
}

/** เฟรมของไฟล์นี้ที่อยู่บนจอ กับการจับคู่กับต้นฉบับ */
function FileLink({ pg, f, isBase }: { pg: ComparePg; f: CompareFile; isBase: boolean }) {
  const { links, shots } = pg,
    shot = shots.shotOf(f.path),
    trouble = links.trouble(f),
    loose = links.loose(f),
    sure = f.sure === "none" ? null : SURES[f.sure];
  if (links.waiting(f))
    return (
      <span className="cmp-l4" role="status" data-cmp-matching>
        <span className="spinner" aria-hidden="true" />
        กำลังหาเฟรมที่ตรงกัน
      </span>
    );
  const frame = shot?.frame ?? null;
  return (
    <span className="cmp-l4">
      <b className="cmp-type" data-type={shot?.type} title="ชนิดของเฟรมนี้">
        {shot?.type || "–"}
      </b>
      <span className="cmp-no" data-cmp-no={frame ?? undefined}>
        เฟรม {frame === null ? "–" : count(frame)}
      </span>
      {!isBase && (
        <span className="cmp-link">
          {trouble ? (
            <button
              type="button"
              className="cmp-off"
              aria-label="ยังไม่ตรงกับต้นฉบับ หาเฟรมที่ตรงกันอีกครั้ง"
              title={`${trouble} กดเพื่อหาอีกครั้งจากเฟรมที่ดูอยู่ หรือเลื่อนเองด้วยปุ่มข้างขวา`}
              onClick={() => links.matchAgain(f.path)}
              data-cmp-match
            >
              <IcWarn size={13} />
              <span>ยังไม่ตรง</span>
              <IcRefresh size={12} />
            </button>
          ) : (
            sure && (
              <span className="cmp-sure" title={sure.name} aria-label={sure.name} role="img">
                <sure.Mark size={13} />
              </span>
            )
          )}
          {([-1, 1] as const).map((dir) => (
            <button
              key={dir}
              type="button"
              className="icon-btn"
              aria-label={dir < 0 ? "ถอยไฟล์นี้หนึ่งเฟรม" : "เดินหน้าไฟล์นี้หนึ่งเฟรม"}
              title={`${dir < 0 ? "ถอย" : "เดินหน้า"}เฉพาะไฟล์นี้หนึ่งเฟรม ใช้ตอนภาพไม่ตรงกับต้นฉบับ`}
              onClick={() => links.nudge(f.path, dir)}
              data-cmp-shift={dir}
            >
              {dir < 0 ? <IbFramePrev size={14} /> : <IbFrameNext size={14} />}
            </button>
          ))}
          <button
            type="button"
            className={"icon-btn cmp-keep" + (loose ? " ask" : " off")}
            aria-label="จำการจับคู่นี้ไว้"
            aria-disabled={!loose || undefined}
            title={
              loose
                ? "จำระยะที่เลื่อนไว้กับคู่ไฟล์นี้ เปิดครั้งหน้าตรงกันเลย"
                : f.sure === "manual"
                  ? "จำระยะของคู่นี้ไว้แล้ว"
                  : "เลื่อนเองก่อน จึงมีระยะให้จำ"
            }
            onClick={() => loose && void links.keep(f)}
            data-cmp-keep={loose ? "ask" : f.sure === "manual" ? "kept" : ""}
          >
            {links.keeping === f.path ? (
              <span className="spinner" aria-hidden="true" />
            ) : !loose && f.sure === "manual" ? (
              <IbTick size={14} />
            ) : (
              <IcKeep size={14} />
            )}
          </button>
        </span>
      )}
    </span>
  );
}
