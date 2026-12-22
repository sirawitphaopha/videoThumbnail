/* หน้าโชว์ฟอนต์ ทุกน้ำหนักตั้งแต่บางถึงหนา ตั้งตรงคู่กับเอียง และขั้นขนาด (BUGS ข้อ 1036) */
import { weightName, weightsOf, type FontFacts } from "../../../lib/fontShow/facts";
import { SAMPLES, type FontItem } from "../../../lib/fontShow/list";

const SIZES = [12, 14, 16, 20, 24, 32, 48, 64];

export default function FontStyles({ item, f }: { item: FontItem; f: FontFacts }) {
  const up = weightsOf(f, false),
    slanted = weightsOf(f, true),
    text = SAMPLES[item.lang][0].text;
  return (
    <section className="fs-part" data-fs-part="styles">
      <h4 className="imghead">รูปแบบทั้งหมด</h4>
      {!slanted.length && <div className="small">ฟอนต์นี้ออกแบบมาไม่มีตัวเอียง จึงแสดงเฉพาะตัวตั้งตรง</div>}
      <div className={"fs-table" + (slanted.length ? " two" : "")} role="table" aria-label="ทุกน้ำหนักของฟอนต์">
        {up.map((w) => (
          <div key={w} role="row" className="fs-row" data-fs-row={w}>
            <span role="rowheader" className="fs-w">
              <b>{weightName(w)}</b> {w}
            </span>
            <span role="cell" className="fs-face fs-line" lang={item.lang} style={{ fontWeight: w }}>
              {text}
            </span>
            {!!slanted.length && (
              <span
                role="cell"
                className="fs-face fs-line"
                lang={item.lang}
                style={{ fontWeight: w, fontStyle: "italic" }}
                data-fs-italic
              >
                {slanted.includes(w) ? text : "–"}
              </span>
            )}
          </div>
        ))}
      </div>
      <h4 className="imghead">ขั้นขนาด</h4>
      <div className="fs-table">
        {SIZES.map((s) => (
          <div key={s} className="fs-row" data-fs-size={s}>
            <span className="fs-w">{s} px</span>
            <span className="fs-face fs-line" lang={item.lang} style={{ fontSize: s }}>
              {text}
            </span>
          </div>
        ))}
      </div>
    </section>
  );
}
