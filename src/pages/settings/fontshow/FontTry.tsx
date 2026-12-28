/* หน้าโชว์ฟอนต์ ช่องลองพิมพ์ ปรับขนาด น้ำหนัก เอียง ระยะ และแกนของฟอนต์ได้ (BUGS ข้อ 1036) */
import { useMemo, useState } from "react";
import InfoTip from "../../../components/InfoTip";
import { unpackCodes, weightsOf, type FontFacts } from "../../../lib/fontShow/facts";
import { SAMPLES, type FontItem } from "../../../lib/fontShow/list";
import { tip } from "../../../lib/tips";
import FontSlide from "./FontSlide";
import TryTools, { type TryLook } from "./TryTools";

const AXIS: Record<string, { label: string; ticks: number[] }> = {
  opsz: { label: "Optical Size", ticks: [9, 24, 48, 72, 96, 120, 144] },
  SOFT: { label: "Softness", ticks: [0, 25, 50, 75, 100] },
  WONK: { label: "Wonky", ticks: [0, 1] },
};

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
        <FontSlide
          id="size"
          label="ขนาด"
          value={size}
          min={10}
          max={200}
          step={1}
          ticks={[10, 24, 48, 72, 96, 120, 144, 200]}
          unit="px"
          onChange={setSize}
        />
        <FontSlide
          id="gap"
          label="ระยะตัวอักษร"
          value={gap}
          min={-0.1}
          max={0.5}
          step={0.01}
          ticks={[-0.1, 0, 0.1, 0.2, 0.3, 0.4, 0.5]}
          digits={2}
          unit="em"
          onChange={setGap}
        />
        <FontSlide
          id="line"
          label="ระยะบรรทัด"
          value={line}
          min={0.8}
          max={3}
          step={0.05}
          ticks={[0.8, 1, 1.5, 2, 2.5, 3]}
          digits={2}
          onChange={setLine}
        />
        {f.axes.flatMap((a) => {
          const kind = AXIS[a.tag],
            v = ax[a.tag] ?? a.def;
          if (!kind) return [];
          return [
            <FontSlide
              key={a.tag}
              id={a.tag}
              label={kind.label}
              value={v}
              min={a.min}
              max={a.max}
              step={1}
              ticks={kind.ticks}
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
