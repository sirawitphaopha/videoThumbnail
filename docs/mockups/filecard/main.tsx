/* หน้ามอคกล่องรายละเอียดไฟล์ โปรแกรมจริงทั้งตัว เปิดหน้าผังไฟล์แล้วกดไฟล์ไหนก็ได้ กล่องแบบใหม่ขึ้นแทนกล่องเดิม (BUGS ข้อ 1214.2)
   เปิดผ่าน docs/mockups/theme-live-app.html?filecard=1 ถึง 4 · 0 คือกล่องที่ใช้อยู่ตอนนี้ · รวมทุกแบบอยู่ docs/mockups/file-card-pick.html */
import { useEffect, useState, useSyncExternalStore } from "react";
import { createRoot } from "react-dom/client";
import Dialog from "../../../src/components/Dialog";
import { Seg } from "../../../src/components/ui";
import { IbBack, IbNext, IcClose } from "../../../src/components/icons";
import { IcGuide } from "../../../src/components/icons/guide";
import { loadCards, type Cards, type Only } from "./cardData";
import { Badge, Icon, type Tab } from "./CardBits";
import Crumbs from "./Crumbs";
import DictBox from "./DictBox";
import { LOOKS, TABS } from "./Looks";
import "./filecard.css";

const look = Number(new URLSearchParams(location.search).get("filecard"));
const START = "src-tauri/src/ocr/paddle_dl.rs";

/** บาร์บนกว้างพอวางช่องค้นกับธีมต่อจากปุ่มหัวข้อ */
const WIDE = matchMedia("(min-width: 1900px)");
const useWide = () =>
  useSyncExternalStore(
    (fn) => {
      WIDE.addEventListener("change", fn);
      return () => WIDE.removeEventListener("change", fn);
    },
    () => WIDE.matches,
  );

function Host({ all }: { all: Cards }) {
  const [i, setI] = useState(all.at.get(START) ?? 0);
  const [open, setOpen] = useState(true);
  const [back, setBack] = useState<number[]>([]);
  const [tab, setTab] = useState<Tab>("home");
  const [full, setFull] = useState(false);
  const [only, setOnly] = useState<Only>("");
  const [dict, setDict] = useState<string | null>(null);
  useEffect(() => {
    // แถวไฟล์ในผังเปิดกล่องแบบใหม่แทนกล่องเดิม โฟลเดอร์ยังพับกางตามปกติ
    const click = (e: MouseEvent) => {
      const row = (e.target as Element).closest?.<HTMLElement>("[data-tree-row]"),
        to = row && all.at.get(row.dataset.treeRow ?? "");
      if (to == null) return;
      e.stopPropagation();
      setI(to);
      setBack([]);
      setOpen(true);
    };
    document.addEventListener("click", click, true);
    // ช่องของตัวตรวจ docs/mockups/file-card-check.mjs เปิดกล่องไฟล์เดิมคืน
    (window as { __fcOpen?: () => void }).__fcOpen = () => setOpen(true);
    return () => document.removeEventListener("click", click, true);
  }, [all]);
  const [slot, setSlot] = useState<HTMLElement | null>(null),
    wide = useWide();
  /** เต็มหน้าต่างมีไว้อ่านโค้ด สลับไปแท็บอื่นกลับขนาดเดิม */
  const goTab = (to: Tab) => {
    if (to !== "code") setFull(false);
    setTab(to);
  };
  const c = all.cards[i],
    Look = LOOKS[look - 1],
    spot = all.order.indexOf(i);
  const go = (to: number) => {
    if (to === i) return;
    setBack([...back, i]);
    setI(to);
  };
  const side = (d: number) => {
    setI(all.order[(spot + d + all.order.length) % all.order.length]);
    setBack([]);
  };
  const was = back.length ? all.cards[back[back.length - 1]] : null;
  return (
    <>
      <Dialog
        open={open}
        kind="menu"
        width={4000}
        onClose={() => (full ? setFull(false) : setOpen(false))}
        title={
          <span className={"fc-head" + (look === 1 ? " fc-hastabs" : "")} data-fc-head={c.p}>
            <span className="fc-headleft">
              <button
                type="button"
                className="btn btn-ghost fc-back"
                disabled={!was}
                title={was ? `กลับไป ${was.name}` : "ยังไม่ได้กดมาจากไฟล์อื่น"}
                onClick={() => {
                  setI(back[back.length - 1]);
                  setBack(back.slice(0, -1));
                }}
                data-fc-back
              >
                <IbBack size={15} />
                กลับ
              </button>
              <Icon c={c} />
              <span className="fc-title">
                <span className="fc-nameline">
                  <b title={c.name}>{c.name}</b>
                  <Badge c={c} />
                </span>
                <Crumbs c={c} all={all} go={go} />
              </span>
            </span>
            {look === 1 && (
              <>
                <span className="fc-headtabs">
                  <Seg small label="ดูอะไร" options={TABS} value={tab} onChange={goTab} />
                </span>
                <span className="fc-tabslot" ref={setSlot} />
                <span className="fc-gap" />
              </>
            )}
            <button type="button" className="btn btn-main" onClick={() => setDict("")} data-fc-opendict>
              <IcGuide size={15} />
              พจนานุกรม
            </button>
            <button
              type="button"
              className="icon-btn"
              aria-label="ไฟล์ก่อนหน้าในผัง"
              title="ไฟล์ก่อนหน้าในผัง"
              onClick={() => side(-1)}
              data-fc-prev
            >
              <IbBack size={15} />
              <span className="fc-toolname">ก่อนหน้า</span>
            </button>
            <button
              type="button"
              className="icon-btn"
              aria-label="ไฟล์ถัดไปในผัง"
              title="ไฟล์ถัดไปในผัง"
              onClick={() => side(1)}
              data-fc-next
            >
              <span className="fc-toolname">ถัดไป</span>
              <IbNext size={15} />
            </button>
            <button type="button" className="btn btn-main" onClick={() => setOpen(false)} data-fc-close>
              <IcClose size={15} />
              ปิด
            </button>
          </span>
        }
      >
        <div className={"fcard" + (full ? " full" : "")} data-fcard={look} data-keepcolor>
          <Look
            c={c}
            all={all}
            go={go}
            onDict={(w) => setDict(w ?? "")}
            full={full}
            onFull={() => setFull(!full)}
            only={only}
            onOnly={setOnly}
            tab={tab}
            onTab={goTab}
            slot={wide ? slot : null}
          />
        </div>
      </Dialog>
      {dict != null && (
        <DictBox
          all={all}
          start={dict}
          onClose={() => setDict(null)}
          onGo={(to) => {
            setDict(null);
            setOpen(true);
            go(to);
          }}
        />
      )}
    </>
  );
}

const until = async <T,>(get: () => T | null | undefined | false): Promise<T> => {
  for (;;) {
    const x = get();
    if (x) return x;
    await new Promise((r) => setTimeout(r, 120));
  }
};
const $ = (s: string) => document.querySelector<HTMLElement>(s);

async function start() {
  localStorage.setItem("lines-side", "tree");
  const cards = look ? loadCards() : null;
  await import("../../../src/main");
  const nav = await until(() =>
    [...document.querySelectorAll<HTMLElement>("[data-navbar] button")].find(
      (x) => x.querySelector(".navtxt")?.textContent?.trim() === "ตั้งค่า",
    ),
  );
  nav.click();
  (await until(() => $("[data-setnav=lines]"))).click();
  await until(() => $("[data-tree-pane=a] .ft-row"));
  if (cards) {
    const box = document.body.appendChild(document.createElement("div"));
    createRoot(box).render(<Host all={await cards} />);
    return;
  }
  // กล่องที่ใช้อยู่ตอนนี้ ค้นชื่อแล้วกดแถวให้เหมือนคนกด
  const input = await until(() => document.querySelector<HTMLInputElement>("[data-tree-view] .search input"));
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, "paddle_dl.rs");
  input.dispatchEvent(new Event("input", { bubbles: true }));
  (await until(() => $(`[data-tree-row="${START}"]`))).click();
}
void start();
