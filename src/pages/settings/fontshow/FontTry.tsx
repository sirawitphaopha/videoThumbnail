/* หน้าโชว์ฟอนต์ ช่องลองพิมพ์ ปรับขนาด น้ำหนัก เอียง ระยะ และแกนของฟอนต์ได้ (BUGS ข้อ 1036) */
import { useMemo, useState } from "react";
import InfoTip from "../../../components/InfoTip";
import { unpackCodes, weightsOf, type FontFacts } from "../../../lib/fontShow/facts";
import { SAMPLES, type FontItem } from "../../../lib/fontShow/list";
import { tip } from "../../../lib/tips";
import TryTools, { type TryLook } from "./TryTools";

const AXIS: Record<string, { label: string; step: number }> = {
  opsz: { label: "Optical Size", step: 1 },
  SOFT: { label: "Softness", step: 1 },
  WONK: { label: "Wonky", step: 1 },
};

function Slide(p: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  show: string;
  id: string;
  onChange: (v: number) => void;
}) {
  return (
    <label className="fs-slide">
      <span>{p.label}</span>
      <input
        type="range"
        min={p.min}
        max={p.max}
        step={p.step}
        value={p.value}
        aria-label={p.label}
        data-fs-slide={p.id}
        onChange={(e) => p.onChange(Number(e.target.value))}
      />
      <b>{p.show}</b>
    </label>
  );
}

export default function FontTry({ item, f }: { item: FontItem; f: FontFacts }) {
  const samples = SAMPLES[item.lang],
    up = weightsOf(f, false);
  const [text, setText] = useState(samples[0].text),
    [size, setSize] = useState(48),
    [look, setLook] = useState<TryLook>({
      w: up.includes(400) ? 400 : (up[0] ?? 400),
      italic: false,
      align: "left",
      down: false,
      tight: false,
    }),
    [gap, setGap] = useState(0),
    [line, setLine] = useState(1.5),
    [ax, setAx] = useState<Record<string, number>>(() =>
      Object.fromEntries(f.axes.filter((a) => AXIS[a.tag]).map((a) => [a.tag, a.tag === "opsz" ? 72 : a.min])),
    );
  const all = useMemo(() => new Set(unpackCodes(f.codes)), [f]);
  const miss = useMemo(
    () => [...new Set(text)].filter((c) => !/\s/.test(c) && !all.has(c.codePointAt(0)!)).join(" "),
    [text, all],
  );
  const vars = Object.entries(ax)
    .map(([k, v]) => `"${k}" ${v}`)
    .join(", ");
  return (
    <section className="fs-part" data-fs-part="try">
      <h4 className="imghead">
        ลองพิมพ์ {!!f.axes.length && <InfoTip title="แกนปรับค่าของฟอนต์" tip={tip("fontshow.AXES")} />}
      </h4>
      <TryTools f={f} look={look} set={(p) => setLook((o) => ({ ...o, ...p }))} />
      <div className="fs-slides">
        <Slide id="size" label="ขนาด" value={size} min={10} max={200} step={1} show={`${size} px`} onChange={setSize} />
        <Slide
          id="gap"
          label="ระยะตัวอักษร"
          value={gap}
          min={-0.1}
          max={0.5}
          step={0.01}
          show={`${gap.toFixed(2)} em`}
          onChange={setGap}
        />
        <Slide
          id="line"
          label="ระยะบรรทัด"
          value={line}
          min={0.8}
          max={3}
          step={0.05}
          show={line.toFixed(2)}
          onChange={setLine}
        />
        {f.axes.flatMap((a) => {
          const kind = AXIS[a.tag],
            v = ax[a.tag] ?? a.def;
          if (!kind) return [];
          return [
            <Slide
              key={a.tag}
              id={a.tag}
              label={kind.label}
              value={v}
              min={a.min}
              max={a.max}
              step={kind.step}
              show={String(v)}
              onChange={(n) => setAx((o) => ({ ...o, [a.tag]: n }))}
            />,
          ];
        })}
      </div>
      <div className="fs-samples">
        <span className="small">ข้อความตัวอย่าง</span>
        {samples.map((s) => (
          <button
            key={s.label}
            type="button"
            className="btn btn-ghost btn-sm"
            data-fs-sample
            onClick={() => setText(s.text)}
          >
            {s.label}
          </button>
        ))}
      </div>
      <textarea
        className={"fs-pad fs-face" + (look.down ? " down" : "")}
        aria-label={`ลองพิมพ์ด้วยฟอนต์ ${item.label}`}
        lang={item.lang}
        spellCheck={false}
        value={text}
        placeholder="พิมพ์ข้อความที่นี่"
        data-fs-pad
        onChange={(e) => setText(e.target.value)}
        style={{
          fontSize: size,
          fontWeight: look.w,
          fontStyle: look.italic ? "italic" : "normal",
          letterSpacing: `${gap}em`,
          lineHeight: line,
          textAlign: look.align,
          fontVariationSettings: vars || undefined,
          fontFeatureSettings: look.tight ? '"palt"' : undefined,
        }}
      />
      <div className="small fs-miss" role="status" data-fs-miss title={miss || undefined}>
        {miss ? `ฟอนต์นี้ไม่มีอักษร ${miss} ที่เห็นเป็นฟอนต์อื่น` : "ฟอนต์นี้มีอักษรครบทุกตัวที่พิมพ์"}
      </div>
    </section>
  );
}
