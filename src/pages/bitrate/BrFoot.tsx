/* ใต้กราฟบิตเรต ขยายแนวตั้ง คำอธิบายสี และแถบจุดที่ปัก
   แยกจาก BrPlot.tsx ตอนแบ่งไฟล์ (BUGS ข้อ 844) เนื้อโค้ดเดิม */
import { Seg } from "../../components/ui";
import type { BrOpenCtx } from "./brCtx";
import { BV, alpha, clockMs, rate } from "./common";
import { vzTxt } from "./zoom";

/** สีของคำอธิบายตามชุดสีที่เลือก · สีตามโทนใช้คลาสเดิม ชุดอื่นเขียนสีตรง ติด data-keepcolor ตัวแปลงโทนไม่แตะ (ข้อ 37) */
function Legend({ pg }: { pg: BrOpenCtx }) {
  const { bstyle, custom, pal } = pg;
  const lg =
    pal === "bv"
      ? {
          lo: `linear-gradient(${BV.lo1}, ${BV.lo0})`,
          hi: `linear-gradient(${BV.hi1}, ${BV.hi0})`,
          line: BV.line,
          over: BV.over,
          cum: BV.cum,
        }
      : pal === "custom"
        ? { lo: alpha(custom, 0.35), hi: alpha(custom, 0.85), line: custom, over: "", cum: "" }
        : null;
  const st2 = (k: "lo" | "hi" | "line" | "over" | "cum") => (lg && lg[k] ? { background: lg[k] } : undefined);
  const barLike = bstyle === "bar" || bstyle === "led";
  return (
    <>
      {barLike ? (
        <>
          <span className="brn-leg" data-keepcolor>
            <i className="lo" style={st2("lo")} />
            ต่ำกว่าค่าเฉลี่ยสะสม
          </span>
          <span className="brn-leg" data-keepcolor>
            <i className="hi" style={st2("hi")} />
            สูงกว่าค่าเฉลี่ยสะสม
          </span>
        </>
      ) : (
        <span className="brn-leg" data-keepcolor>
          <i
            className={"ln" + (bstyle === "dot" ? " dt" : "")}
            style={st2("line") ?? { background: "var(--accent-d)" }}
          />
          บิตเรต
        </span>
      )}
      <span className="brn-leg" data-keepcolor>
        <i className="over" style={st2("over")} />
        เกินเพดาน
      </span>
      <span className="brn-leg" data-keepcolor>
        <i className="cum" style={st2("cum")} />
        ค่าเฉลี่ยสะสม
      </span>
    </>
  );
}

/** คำอธิบายสีใต้กราฟ กับปุ่มขยายแนวตั้ง */
export function BrFoot({ pg }: { pg: BrOpenCtx }) {
  const { audio, setVz, vz } = pg;
  return (
    <div className="brn-foot">
      <span className="brn-vz">
        <span className="lbl">ขยายแนวตั้ง</span>
        <Seg
          small
          label="ขยายแนวตั้ง"
          value={vz === 1 || vz === 2 || vz === 4 ? String(vz) : "x"}
          onChange={(v) => setVz(Number(v))}
          options={[
            { value: "1", label: "1×" },
            { value: "2", label: "2×" },
            { value: "4", label: "4×" },
          ]}
        />
        <span className="brn-vzval" data-brnvz>
          {vzTxt(vz)}
        </span>
      </span>
      <Legend pg={pg} />
      {!audio && (
        <span className="brn-leg">
          <i className="key" />
          คีย์เฟรม
        </span>
      )}
    </div>
  );
}

/** แถบปักจุดจองที่ไว้ตลอด ยังไม่ปักขึ้นคำแนะนำจาง ๆ กราฟไม่ถูกดัน */
export function BrPinBar({ pg }: { pg: BrOpenCtx }) {
  const { S, jumpI, mode, pct, pi, pin, pv, setPin, typeName } = pg;
  if (pin == null || pi < 0)
    return (
      <div className="brn-pin empty" data-brnpinslot>
        ลากในกราฟเพื่อซูม หมุนล้อเมาส์เพื่อซูมเข้าออก ดับเบิลคลิกเพื่อดูทั้งไฟล์ และคลิกในกราฟเพื่อปักจุดดูค่าตรงนั้น
      </div>
    );
  return (
    <div className="brn-pin" data-brnpin>
      <span className="brn-pinmark" />
      <span>
        ปักไว้ที่ <b>{clockMs(pin)}</b>
      </span>
      <b>{rate(pv)}</b>
      <span className="small">
        {pct(pv) > 0 ? "สูงกว่า" : "ต่ำกว่า"}ค่าเฉลี่ย {Math.abs(pct(pv))}%
      </span>
      {mode === "frm" && (
        <span className="brn-tipft">
          <span className={"brn-ft t" + S.typ[pi]}>{S.typ[pi]}</span>
          {typeName[S.typ[pi]] ?? ""}
        </span>
      )}
      <span style={{ flex: 1 }} />
      {mode === "frm" && (
        <>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => jumpI(true)} data-brnprevi>
            ‹ I เฟรมก่อน
          </button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => jumpI(false)} data-brnnexti>
            I เฟรมถัดไป ›
          </button>
        </>
      )}
      <button type="button" className="btn btn-ghost btn-sm" onClick={() => setPin(null)} title="เอาจุดที่ปักออก (Esc)">
        เอาออก
      </button>
    </div>
  );
}
