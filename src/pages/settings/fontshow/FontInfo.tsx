/* หน้าโชว์ฟอนต์ รายละเอียดแบบหน้า MediaInfo ทุกค่าอ่านจากไฟล์ฟอนต์ (BUGS ข้อ 1036) · ค่าที่ไฟล์ไม่ได้บอกไม่แสดงแถวนั้น */
import { useMemo, useRef } from "react";
import { copyText } from "../../../components/ctxMenuParts";
import { IcCopy } from "../../../components/icons";
import InfoTip from "../../../components/InfoTip";
import { useToast } from "../../../components/Toasts";
import { GROUPS, groupOf, totalSize, unpackCodes, weightName, type FontFacts } from "../../../lib/fontShow/facts";
import { useColStart } from "../../../lib/colStart";
import { featureName } from "../../../lib/fontShow/features";
import type { FontItem } from "../../../lib/fontShow/list";
import { tip } from "../../../lib/tips";
import { sectionTip } from "./infoTips";

type Rows = [string, string | undefined][];
const EN: Record<string, string> = {
  thai: "Thai",
  hira: "Hiragana",
  kata: "Katakana",
  kanji: "Kanji",
  wide: "Full width forms",
  latin: "Latin",
  num: "Digits",
  greek: "Greek",
  cyr: "Cyrillic",
  armn: "Armenian",
  geor: "Georgian",
  hebr: "Hebrew",
  arab: "Arabic",
  thaa: "Thaana",
  deva: "Devanagari",
  beng: "Bengali",
  guru: "Gurmukhi",
  gujr: "Gujarati",
  orya: "Odia",
  taml: "Tamil",
  telu: "Telugu",
  knda: "Kannada",
  mlym: "Malayalam",
  laoo: "Lao",
  mymr: "Myanmar",
  khmr: "Khmer",
  talu: "New Tai Lue",
  lisu: "Lisu",
  tibt: "Tibetan",
  mong: "Mongolian",
  bopo: "Bopomofo",
  hang: "Hangul",
  nkoo: "NKo",
  vaii: "Vai",
  brai: "Braille",
  sym: "Punctuation and symbols",
};
const size = (n: number) => (n < 1048576 ? `${(n / 1024).toFixed(1)} KiB` : `${(n / 1048576).toFixed(2)} MiB`),
  num = (n: number) => n.toLocaleString("en-US"),
  yes = (v: boolean) => (v ? "Yes" : "No");
/** สิทธิ์ฝังฟอนต์ในเอกสารตามตาราง OS/2 */
const embed = (n: number) => (n & 2 ? "Restricted" : n & 4 ? "Preview & print" : n & 8 ? "Editable" : "Installable");
const feats = (l: string[]) => l.map((t) => (featureName(t) ? `${t} (${featureName(t)})` : t)).join(", ");

function sections(item: FontItem, f: FontFacts): { title: string; rows: Rows }[] {
  const by = new Map<string, number>();
  for (const c of unpackCodes(f.codes)) by.set(groupOf(c).id, (by.get(groupOf(c).id) ?? 0) + 1);
  const n = f.name;
  return [
    {
      title: "General",
      rows: [
        ["Complete name", f.file],
        ["Font family", n.family],
        ["Full name", n.full],
        ["PostScript name", n.ps],
        ["Version", n.version],
        ["Unique ID", n.unique],
        ["Vendor ID", f.vendor.replace(/\0/g, "")],
        ["Designer", item.by],
        ["Manufacturer", n.maker],
        ["Created date", f.created],
        ["Modified date", f.modified],
        ["Source", f.pkg ? `${f.pkg} ${f.pkgVersion}` : "Windows"],
      ],
    },
    {
      title: "Format",
      rows: [
        ["Container", f.container],
        ["Outlines", f.outline],
        ["Hinting", yes(f.hinted)],
        ["Variable font", yes(!!f.axes.length)],
        ...f.axes.map((a): [string, string] => [`Axis ${a.tag}`, `${a.min} to ${a.max}, default ${a.def}`]),
        ["File count", String(f.styles.reduce((a, s) => a + s.files.length, 0))],
        ["File size", size(totalSize(f))],
      ],
    },
    {
      title: "Characters",
      rows: [
        ["Count", num(f.count)],
        ["Glyphs in main file", num(f.glyphs)],
        ...GROUPS.filter((g) => by.has(g.id)).map((g): [string, string] => [
          EN[g.id] ?? g.label,
          num(by.get(g.id) ?? 0),
        ]),
      ],
    },
    {
      title: "Metrics",
      rows: [
        ["Units per em", num(f.upm)],
        ["Ascender", num(f.ascent)],
        ["Descender", num(f.descent)],
        ["Line gap", num(f.gap)],
        ["Cap height", num(f.cap)],
        ["x-height", num(f.x)],
        ["Average width", num(f.avg)],
        ["Italic angle", `${f.angle}°`],
        ["Fixed pitch", yes(f.mono)],
        ["Vertical writing", yes(f.vertical)],
        ["PANOSE", f.panose],
      ],
    },
    {
      title: "OpenType layout",
      rows: [
        ["Substitution (GSUB)", feats(f.gsub) || "None"],
        ["Positioning (GPOS)", feats(f.gpos) || "None"],
      ],
    },
    {
      title: "Styles",
      rows: f.styles.map((s): [string, string] => [
        (s.w ? `${weightName(s.w)} ${s.w}` : "Variable") + (s.italic ? " Italic" : ""),
        `${s.files.length} ${s.files.length === 1 ? "file" : "files"}, ${size(s.files.reduce((a, x) => a + x.size, 0))}`,
      ]),
    },
    {
      title: "License",
      rows: [
        ["Copyright", n.copyright],
        ["Trademark", n.trademark],
        ["License", n.license],
        ["License URL", n.licenseUrl],
        ["Embedding", embed(f.fsType)],
      ],
    },
  ];
}

export default function FontInfo({ item, f }: { item: FontItem; f: FontFacts }) {
  const toast = useToast(),
    all = useMemo(
      () => sections(item, f).map((s) => ({ ...s, rows: s.rows.filter((r): r is [string, string] => !!r[1]) })),
      [item, f],
    );
  const tags = useMemo(() => [...f.gsub, ...f.gpos], [f.gsub, f.gpos]);
  const box = useRef<HTMLDivElement>(null);
  useColStart(box, all);
  const copy = () => {
    const text = all
      .map((s) => [s.title, ...s.rows.map(([k, v]) => `${k.padEnd(41)}: ${v}`)].join("\r\n"))
      .join("\r\n\r\n");
    copyText(text).then(
      () => toast({ kind: "ok", title: "คัดลอกรายละเอียดแล้ว", detail: item.label }),
      (e: unknown) => toast({ kind: "bad", title: "คัดลอกไม่ได้", detail: String(e) }),
    );
  };
  return (
    <section className="fs-part" data-fs-part="info">
      <h4 className="imghead">
        รายละเอียด <InfoTip title="อ่านรายละเอียดฟอนต์" tip={tip("fontshow.INFO")} />
        <button type="button" className="btn btn-ghost btn-sm fs-copyall" data-fs-copyall onClick={copy}>
          <IcCopy size={14} />
          คัดลอกทั้งหมด
        </button>
      </h4>
      {!f.pkg && <div className="small">ค่าชุดนี้อ่านจากไฟล์ใน Windows 11 เครื่องที่ใช้สร้างโปรแกรม Windows รุ่นอื่นอาจต่างเล็กน้อย</div>}
      <div className="micol">
        <div ref={box} className="mi" data-fs-info>
          {all.map((s) => (
            <div key={s.title}>
              <div className="mih">
                <span>{s.title}</span>
                <InfoTip title={s.title} tip={sectionTip(s.title, s.rows, tags)} noAbbr wide />
              </div>
              {s.rows.map(([k, v]) => (
                <div key={k} className="mir">
                  <span>{k}</span>
                  <span>:</span>
                  <span>{v}</span>
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
