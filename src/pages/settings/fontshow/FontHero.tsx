/* หน้าโชว์ฟอนต์ ส่วนหัว ตัวอักษรใหญ่ ชื่อ และตัวเลขเด่น (BUGS ข้อ 1036) */
import { IcExternal } from "../../../components/icons";
import { totalSize, weightName, weightsOf, type FontFacts } from "../../../lib/fontShow/facts";
import type { FontItem } from "../../../lib/fontShow/list";

export default function FontHero({ item, f, onLink }: { item: FontItem; f: FontFacts; onLink: (u: string) => void }) {
  const up = weightsOf(f, false),
    it = weightsOf(f, true),
    thin = up[0] ?? 400,
    bold = up.at(-1) ?? thin,
    n = up.length + it.length;
  const stats: [string, string][] = [
    ["อักษร", `${f.count.toLocaleString("en-US")} ตัว`],
    ["รูปแบบ", n === 1 ? "1 แบบ" : `${n} แบบ`],
    ["น้ำหนัก", thin === bold ? weightName(thin) : `${weightName(thin)} ถึง ${weightName(bold)}`],
    ["ตัวเอียง", it.length ? "มี" : "ไม่มี"],
    ["ขนาดไฟล์รวม", `${(totalSize(f) / 1048576).toFixed(2)} MiB`],
  ];
  return (
    <section className="fs-hero" data-fs-hero>
      <div className="fs-big fs-face" lang={item.lang} aria-hidden="true">
        {item.big}
      </div>
      <div className="fs-who">
        <h4 className="fs-name fs-face">{item.label}</h4>
        <div>
          ออกแบบโดย {item.by} {item.kind}
        </div>
        <dl className="fs-stats">
          {stats.map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
        <button type="button" className="btn btn-ghost btn-sm fs-link" onClick={() => onLink(item.link)}>
          <IcExternal size={14} />
          เปิดหน้าเว็บของฟอนต์
        </button>
      </div>
      <div className="fs-use" data-fs-use>
        <b>ใช้กับ</b>
        <ul>
          {item.use.map((u) => (
            <li key={u}>{u}</li>
          ))}
        </ul>
      </div>
    </section>
  );
}
