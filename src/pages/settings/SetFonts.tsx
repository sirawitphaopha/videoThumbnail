/* หน้าตั้งค่า หัวข้อฟอนต์ สองหน้าย่อย เลือกฟอนต์ (BUGS ข้อ 1034) กับโชว์ฟอนต์ (BUGS ข้อ 1036)
   โชว์ฟอนต์โหลดโค้ดกับรายชื่อไฟล์ฟอนต์เมื่อเปิดครั้งแรก หน้าอื่นไม่ช้าลง */
import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState } from "react";
import { scrollQuiet } from "../../components/ovbar/ovCalc";
import { IbTick, IcShow } from "../../components/icons";
import { Phr, Seg, Skel } from "../../components/ui";
import { encodeApi } from "../../lib/api";
import type { FontId } from "../../lib/fontShow/list";
import { DEFAULT_JA_FONT, JA_FONTS, jaFamily, setJaFont, useJaFont } from "../../lib/jaFont";
import FontMark from "./FontMark";
import { LookBtn, NameFontPick } from "./LookPicks";
import SecCard from "./SecCard";
import type { SetOpen } from "./setCtx";
import TreeFontCards from "./TreeFontCards";

const loadShow = () => import("./fontshow/FontShow");
const FontShow = lazy(loadShow);
type Tab = "pick" | "show";
/** หน้าย่อยกับฟอนต์ที่ดูล่าสุด จำถึงปิดโปรแกรม */
const keep: { tab: Tab; id: FontId } = { tab: "pick", id: "sarabun" };

export default function SetFonts({ pg }: { pg: SetOpen }) {
  const [tab, setTab] = useState<Tab>(keep.tab),
    [id, setId] = useState<FontId>(keep.id),
    box = useRef<HTMLDivElement>(null);
  const show = (f: FontId) => {
    keep.id = f;
    setId(f);
    go("show");
  };
  const go = (t: Tab) => {
    keep.tab = t;
    setTab(t);
  };
  // สลับหน้าย่อยหรือเปลี่ยนฟอนต์แล้วอยู่บนสุดทุกครั้ง
  useLayoutEffect(() => {
    const sc = pg.sec === "fonts" && box.current?.closest<HTMLElement>("[data-settingsscroll]");
    if (sc) scrollQuiet(sc, 0);
  }, [tab, id, pg.sec]);
  // เปิดหัวข้อฟอนต์แล้วเตรียมหน้าโชว์ไว้ตอนเครื่องว่าง กดแล้วขึ้นทันที
  useEffect(() => {
    if (pg.sec !== "fonts") return;
    const t = requestIdleCallback(() => void loadShow(), { timeout: 1500 });
    return () => cancelIdleCallback(t);
  }, [pg.sec]);
  const openLink = (u: string) =>
    void encodeApi
      .thanksOpen(u)
      .catch((e: unknown) => pg.toast({ kind: "bad", title: "เปิดหน้าเว็บไม่ได้", detail: String(e) }));
  return (
    <SecCard id="fonts" sec={pg.sec}>
      <h3>
        ฟอนต์
        <span className="adult-tabs" data-font-tabs>
          <Seg
            small
            label="หน้าย่อยของฟอนต์"
            value={tab}
            onChange={go}
            options={[
              {
                value: "pick",
                label: (
                  <>
                    <IbTick size={14} />
                    เลือกฟอนต์
                  </>
                ),
              },
              {
                value: "show",
                label: (
                  <>
                    <IcShow size={14} />
                    โชว์ฟอนต์
                  </>
                ),
              },
            ]}
          />
        </span>
      </h3>
      <div ref={box}>
        {tab === "pick" ? (
          <>
            <MainFont onShow={show} />
            <JaFontPick onShow={show} />
            <NameFontPick onShow={show} />
            <TreeFontCards onShow={show} />
          </>
        ) : (
          <Suspense fallback={<Skel w="100%" h={420} r={12} />}>
            <FontShow id={id} onPick={show} onLink={openLink} />
          </Suspense>
        )}
      </div>
    </SecCard>
  );
}

/** ฟอนต์ตัวหนังสือของโปรแกรม โชว์ให้ดู ไม่มีให้เปลี่ยน (BUGS ข้อ 1034.3 1034.4) */
const MAIN: {
  id: FontId;
  label: string;
  family: string;
  note: string;
  mark: string;
  name: string;
  lines: string[];
  title: string;
}[] = [
  {
    id: "sarabun",
    label: "Sarabun",
    family: "Sarabun",
    note: "ไม่มีเชิง หัวกลมแบบไทย ใช้กับตัวหนังสือทั่วทั้งโปรแกรม",
    mark: "ก",
    name: "ห้องเก็บหนัง",
    lines: ["กขคงจฉชซ ๐๑๒๓๔๕๖๗๘๙", "AaBbCcDdEeFfGg 0123456789"],
    title: "คืนนี้ดูเรื่องที่ชอบซ้ำอีกรอบ",
  },
  {
    id: "roboto",
    label: "Roboto",
    family: "Roboto",
    note: "ไม่มีเชิง เรียบ ใช้กับรหัสหนัง ชื่อนักแสดง และป้ายชนิดเฟรม",
    mark: "R",
    name: "Sannomiya",
    lines: ["ABCDEFGHIJKLMNOPQRSTUVWXYZ", "AaBbCcDdEeFfGg 0123456789"],
    title: "ABC-123 XYZ-4567",
  },
];
function MainFont({ onShow }: { onShow: (id: FontId) => void }) {
  return (
    <div data-mainfont>
      <h4 className="imghead">ฟอนต์ตัวหนังสือทั้งโปรแกรม</h4>
      <div className="small" style={{ marginBottom: 8 }}>
        <Phr>ใช้กับอักษรไทย อังกฤษ และตัวเลข สองตัวนี้ใช้คู่กันทั้งโปรแกรม เปลี่ยนไม่ได้</Phr>
      </div>
      <div className="nfcards">
        {MAIN.map((f) => (
          <div key={f.id} className="nfbox" data-mainfont-card={f.id}>
            <div className="nfcard on nfshow">
              <span className="jfsample" style={{ fontFamily: f.family }}>
                <span className="jfname">{f.name}</span>
                {f.lines.map((t) => (
                  <span key={t} className="jfkana">
                    {t}
                  </span>
                ))}
                <span className="jftitle">{f.title}</span>
              </span>
              <span className="nflabel">
                <FontMark ch={f.mark} family={f.family} />
                <b>{f.label}</b>
                <span className="small">ใช้อยู่</span>
              </span>
              <span className="small">{f.note}</span>
            </div>
            <LookBtn label={f.label} onClick={() => onShow(f.id)} />
          </div>
        ))}
      </div>
    </div>
  );
}

/** ฟอนต์อักษรญี่ปุ่น กดแล้วเปลี่ยนทั้งโปรแกรมทันที */
function JaFontPick({ onShow }: { onShow: (id: FontId) => void }) {
  const cur = useJaFont();
  return (
    <div data-jafont>
      <h4 className="imghead">ฟอนต์อักษรญี่ปุ่น</h4>
      <div className="small" style={{ marginBottom: 8 }}>
        <Phr>ใช้กับอักษรญี่ปุ่นทุกจุดในโปรแกรม เช่น ชื่อนักแสดง ชื่อเรื่อง และค่าย อักษรไทยกับอังกฤษยังเป็นฟอนต์เดิม</Phr>
      </div>
      <div className="nfcards" role="radiogroup" aria-label="ฟอนต์อักษรญี่ปุ่น">
        {JA_FONTS.map((f) => (
          <div key={f.id} className="nfbox">
            <button
              type="button"
              role="radio"
              aria-checked={cur === f.id}
              className={"nfcard jfcard" + (cur === f.id ? " on" : "")}
              data-jafont-pick={f.id}
              onClick={() => setJaFont(f.id)}
            >
              <span className="jfsample" lang="ja" style={{ fontFamily: jaFamily(f.face) }}>
                <span className="jfname">三宮つばき</span>
                <span className="jfkana">あいうえお　アイウエオ</span>
                <span className="jftitle">優しい夜と桜の約束</span>
              </span>
              <span className="nflabel">
                <FontMark ch="の" family={jaFamily(f.face)} />
                <b>{f.label}</b>
                {f.id === DEFAULT_JA_FONT && <span className="small">ตั้งต้น</span>}
              </span>
              <span className="small">{f.note}</span>
            </button>
            <LookBtn label={f.label} onClick={() => onShow(f.id)} />
          </div>
        ))}
      </div>
    </div>
  );
}
