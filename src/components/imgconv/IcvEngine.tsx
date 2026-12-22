/* เลือกตัวแปลงกับชนิดไฟล์ผล
   แยกจาก IcvLeft.tsx ตอนต่อการจัดเส้นฐาน (BUGS ข้อ 983.1) เนื้อโค้ดยกมาทั้งก้อน */
import InfoTip from "../InfoTip";
import { Seg } from "../ui";
import { IbRevert } from "../icons";
import { OPTS0, ENGINE_TIP, OUT_TIP } from "./icvData";
import { row } from "./icvRow";
import type { IcvCtx } from "./icvCtx";

/** ตัวแปลง ค่าตั้งต้น และชนิดไฟล์ */
export function IcvEngine({ pg }: { pg: IcvCtx }) {
  const { bdBad, busy, engine, opts, set, setOpts, tools } = pg;
  return (
    <>
      <div className="icv-head">
        ตัวแปลง
        <InfoTip title="ตัวแปลงซับภาพ" tip={ENGINE_TIP} />
        <button
          type="button"
          className="btn btn-ghost btn-sm icv-reset"
          onClick={() => setOpts({ ...OPTS0, out: opts.out })}
          data-icv-reset
        >
          <IbRevert size={14} />
          ค่าตั้งต้น
        </button>
      </div>
      <div className="icv-engs" role="radiogroup" aria-label="ตัวแปลงซับภาพ">
        {(
          [
            [
              "bdsup",
              "BDSup2Sub++",
              "ย่อขยายภาพ เปลี่ยนอัตราเฟรม และย้ายตำแหน่งได้",
              tools && !tools.bdsupOk
                ? "ยังไม่มี BDSup2Sub++ ในโฟลเดอร์เครื่องมือ"
                : bdBad
                  ? tools?.seconvOk
                    ? "อ่านไฟล์นี้ไม่ได้ จึงใช้ Subtitle Edit แทน"
                    : "อ่านไฟล์นี้ไม่ได้"
                  : undefined,
            ],
            [
              "seconv",
              "Subtitle Edit",
              "ใช้แทนเมื่อ BDSup2Sub++ อ่านไฟล์ไม่ได้",
              tools && !tools.seconvOk ? "ยังไม่มี Subtitle Edit ในโฟลเดอร์เครื่องมือ" : undefined,
            ],
          ] as const
        ).map(([k, name, note, no]) => (
          <button
            key={k}
            type="button"
            role="radio"
            aria-checked={engine === k}
            aria-disabled={busy || !!no || undefined}
            title={no}
            className={"icv-eng" + (engine === k ? " on" : "") + (no ? " off" : "")}
            onClick={() => {
              if (!busy && !no) set("engine", k);
            }}
            data-icv-engine={k}
            data-icv-bdbad={k === "bdsup" && bdBad ? "" : undefined}
          >
            <span className="icv-engt">
              <b>{name}</b>
              {k === "bdsup" && !no && <span className="icv-badge">แนะนำ</span>}
            </span>
            <span className="small">{no ?? note}</span>
          </button>
        ))}
      </div>
      {row(
        <>
          ชนิดไฟล์
          <InfoTip title="ชนิดไฟล์" tip={OUT_TIP} />
        </>,
        <Seg
          small
          label="ชนิดไฟล์"
          value={opts.out}
          onChange={(v) => set("out", v)}
          options={[
            { value: "sup", label: "PGS .sup" },
            { value: "idx", label: "VobSub .idx" },
            { value: "xml", label: "BDN XML" },
          ]}
        />,
        "out",
      )}
    </>
  );
}
