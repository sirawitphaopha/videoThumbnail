/* ซับบังคับกับค่าเฉพาะ VobSub
   แยกจาก IcvLeft.tsx ตอนต่อการจัดเส้นฐาน (BUGS ข้อ 983.1) เนื้อโค้ดยกมาทั้งก้อน */
import { LANG_ALL } from "../../lib/langs";
import Dropdown from "../Dropdown";
import InfoTip from "../InfoTip";
import { Range, Seg } from "../ui";
import { NumBox } from "../subedit/StyleDialogs";
import { FORCED_TIP, FORCEALL_TIP, LANG_TIP, ALPHA_TIP, LUM_TIP } from "./icvData";
import { row } from "./icvRow";
import type { IcvCtx } from "./icvCtx";

/** ภาพที่แปลงกับป้ายซับบังคับ */
export function IcvForced({ pg }: { pg: IcvCtx }) {
  const { opts, req, se, set } = pg;
  return (
    <>
      {se && <div className="icv-head">ซับบังคับ</div>}
      {row(
        <>
          ภาพที่แปลง
          <InfoTip title="ซับบังคับ" tip={FORCED_TIP} />
        </>,
        <Seg
          small
          label="ภาพที่แปลง"
          value={req.forced}
          onChange={(v) => set("forced", v)}
          options={
            se
              ? [
                  { value: "all", label: "ทุกภาพ" },
                  { value: "only", label: "เฉพาะซับบังคับ" },
                ]
              : [
                  { value: "all", label: "ทุกภาพ" },
                  { value: "only", label: "เฉพาะซับบังคับ" },
                  { value: "exclude", label: "ยกเว้นซับบังคับ" },
                ]
          }
        />,
        "forced",
      )}
      {!se &&
        row(
          <>
            ป้ายซับบังคับ
            <InfoTip title="ป้ายซับบังคับ" tip={FORCEALL_TIP} />
          </>,
          <Seg
            small
            label="ป้ายซับบังคับ"
            value={opts.forceAll}
            onChange={(v) => set("forceAll", v)}
            options={[
              { value: "", label: "คงเดิม" },
              { value: "set", label: "ติดทุกภาพ" },
              { value: "clear", label: "เอาออกทุกภาพ" },
            ]}
          />,
          "force-all",
        )}
    </>
  );
}

/** ภาษา เกณฑ์ความทึบ เกณฑ์ความสว่าง */
export function IcvVob({ pg }: { pg: IcvCtx }) {
  const { lang, opts, se, set, setLang } = pg;
  const langOpts = LANG_ALL.filter((l) => l[3]).map((l) => ({ value: l[3], label: `${l[0] || l[1]} ${l[3]}` }));
  return (
    <>
      <div className="icv-head">เฉพาะ VobSub</div>
      {row(
        <>
          ภาษา
          <InfoTip title="ภาษาของ VobSub" tip={LANG_TIP} />
        </>,
        <Dropdown
          label="ภาษา"
          value={lang}
          search
          hint="พิมพ์ค้น เช่น tha หรือ ไทย"
          options={langOpts}
          onChange={setLang}
        />,
        "lang",
      )}
      {!se &&
        row(
          <>
            เกณฑ์ความทึบ
            <InfoTip title="เกณฑ์ความทึบ" tip={ALPHA_TIP} />
          </>,
          <>
            <div className="icv-range" data-icv-alpha>
              <Range
                value={opts.alphaThr}
                min={0}
                max={255}
                step={1}
                onChange={(v) => set("alphaThr", v)}
                label="เกณฑ์ความทึบ"
              />
            </div>
            <span className="icv-val">{opts.alphaThr}</span>
          </>,
          "alpha",
        )}
      {!se &&
        row(
          <>
            เกณฑ์ความสว่าง
            <InfoTip title="เกณฑ์ความสว่าง" tip={LUM_TIP} />
          </>,
          <>
            <label className="icv-f">
              ระหว่างเข้มกับกลาง
              <NumBox
                value={opts.lumLow}
                onChange={(x) => set("lumLow", Math.round(Math.max(0, Math.min(255, x))))}
                width={56}
                data="icv-lum-low"
              />
            </label>
            <label className="icv-f">
              ระหว่างกลางกับสว่าง
              <NumBox
                value={opts.lumHi}
                onChange={(x) => set("lumHi", Math.round(Math.max(0, Math.min(255, x))))}
                width={56}
                data="icv-lum-hi"
              />
            </label>
          </>,
          "lum",
        )}
    </>
  );
}
