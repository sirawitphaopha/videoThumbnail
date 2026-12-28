/* หน้าโชว์ฟอนต์ แท็บที่สองของหัวข้อฟอนต์ในหน้าตั้งค่า (BUGS ข้อ 1036)
   พี่กันสั่ง "คิดซะว่ามันคือหน้าโชวอวดฟอนตืตัวนั้นน่ะ ที่เว้บทั่วไปใช้กัน" · เลือกฟอนต์แล้วเห็นตัวใหญ่ ช่องลองพิมพ์ ทุกน้ำหนัก ตารางอักษร และรายละเอียด */
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { IbFont, IbTable, IcInfo, IcKeyboard } from "../../../components/icons";
import { Skel } from "../../../components/ui";
import { addFaces, showFamily } from "../../../lib/fontShow/faces";
import { loadFacts, type FontFacts } from "../../../lib/fontShow/facts";
import { FONT_LIST, fontOf, type FontId } from "../../../lib/fontShow/list";
import FontGlyphs from "./FontGlyphs";
import FontHero from "./FontHero";
import FontInfo from "./FontInfo";
import FontStyles from "./FontStyles";
import FontTry from "./FontTry";
import { usePartSpy } from "./usePartSpy";

const PARTS = [
  { id: "try", label: "ลองพิมพ์", Icon: IcKeyboard },
  { id: "styles", label: "รูปแบบ", Icon: IbFont },
  { id: "glyphs", label: "อักษรทุกตัว", Icon: IbTable },
  { id: "info", label: "รายละเอียด", Icon: IcInfo },
] as const;

/** แถวของฟอนต์ ตามภาษาหลัก แล้วตามด้วยฟอนต์ของหน้าผังไฟล์ (BUGS ข้อ 1036.3 1305 1309) */
const ROWS = [
  { id: "th", label: "ไทย" },
  { id: "en", label: "อังกฤษ" },
  { id: "ja", label: "ญี่ปุ่น" },
  { id: "tree", label: "ผังไฟล์" },
] as const;

export default function FontShow({
  id,
  onPick,
  onLink,
}: {
  id: FontId;
  onPick: (id: FontId) => void;
  onLink: (url: string) => void;
}) {
  const [facts, setFacts] = useState<FontFacts | null>(null),
    [err, setErr] = useState(""),
    root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let live = true;
    loadFacts(id).then(
      (f) => {
        if (!live) return;
        addFaces(f);
        setErr("");
        setFacts(f);
      },
      (e: unknown) => live && setErr(String(e)),
    );
    return () => {
      live = false;
    };
  }, [id]);
  // แถบไปที่ส่วนตรึงใต้หัวหัวข้อพอดี
  useLayoutEffect(() => {
    const el = root.current,
      h3 = el?.closest(".setcard")?.querySelector<HTMLElement>("h3");
    if (el && h3) el.style.setProperty("--fs-h3", `${h3.offsetHeight - 1}px`);
  });
  const item = fontOf(id),
    // ระหว่างอ่านข้อมูลของฟอนต์ใหม่ ยังแสดงฟอนต์เดิมไว้ หน้าไม่กะพริบ
    ready = facts?.id === id ? facts : null;
  const { at, go } = usePartSpy(root, !!ready);
  return (
    <div ref={root} className="fs" data-fontshow={ready ? id : "wait"}>
      <div className="fs-pick" role="radiogroup" aria-label="ฟอนต์ที่จะดู">
        {ROWS.map((g) => (
          <div key={g.id} className="fs-lang" role="group" aria-label={`ฟอนต์${g.label}`} data-fs-lang={g.id}>
            <b>{g.label}</b>
            {FONT_LIST.filter((f) => (f.tree ? "tree" : f.lang) === g.id).map((f) => (
              <button
                key={f.id}
                type="button"
                role="radio"
                aria-checked={f.id === id}
                className={"fs-chip" + (f.id === id ? " on" : "")}
                data-fs-pick={f.id}
                onClick={() => onPick(f.id)}
              >
                {f.label}
              </button>
            ))}
          </div>
        ))}
      </div>
      <nav className="fs-jump" aria-label="ไปที่ส่วน">
        <b>{item.label}</b>
        {PARTS.map((p) => (
          <button
            key={p.id}
            type="button"
            className={"btn btn-ghost btn-sm" + (at === p.id ? " on" : "")}
            aria-current={at === p.id || undefined}
            data-fs-go={p.id}
            onClick={() => go(p.id)}
          >
            <p.Icon size={15} />
            {p.label}
          </button>
        ))}
      </nav>
      {err ? (
        <div className="small" role="alert">
          อ่านข้อมูลของฟอนต์นี้ไม่ได้ {err}
        </div>
      ) : ready ? (
        <div key={id} className="fs-body" style={{ "--fs": `"${showFamily(id)}"` } as React.CSSProperties}>
          <FontHero item={item} f={ready} onLink={onLink} />
          <FontTry item={item} f={ready} />
          <FontStyles item={item} f={ready} />
          <FontGlyphs f={ready} />
          <FontInfo item={item} f={ready} />
        </div>
      ) : (
        <div className="fs-body">
          <Skel w="100%" h={230} r={12} />
          <Skel w="100%" h={260} r={12} />
          <Skel w="100%" h={320} r={12} />
        </div>
      )}
    </div>
  );
}
