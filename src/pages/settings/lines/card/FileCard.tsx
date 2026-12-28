/* กล่องรายละเอียดไฟล์ในผังไฟล์ บอกว่าไฟล์ทำอะไร เกิดเมื่อไหร่ เกี่ยวกับใคร และเปิดอ่านโค้ดได้ (BUGS ข้อ 1225.7 · docs/wiki/กล่องรายละเอียดไฟล์.md)
   บาร์บน CardHead เนื้อ CardBody ข้อมูล cardData ช่องโค้ด code/CodeView · หัวข้อที่เปิดค้างจำไว้ตอนไปไฟล์อื่นในกล่อง เปิดกล่องใหม่เริ่มที่ภาพรวมเสมอ (BUGS ข้อ 1302) */
import { useState, useSyncExternalStore } from "react";
import "../../../../styles/file-card.css";
import Dialog from "../../../../components/Dialog";
import { Skel } from "../../../../components/ui";
import { useOnChange } from "../../../../lib/useOnChange";
import CardBody from "./CardBody";
import type { Cards, Only } from "./cardData";
import CardHead, { type Tab } from "./CardHead";
import DictBox from "./DictBox";

/** บาร์บนกว้างพอวางช่องค้นกับธีมต่อจากปุ่มหัวข้อ จอ 1920 วางแล้วปุ่มปิดล้นออกนอกกล่อง */
const WIDE = matchMedia("(min-width: 2400px)");
const onWide = (fn: () => void) => {
  WIDE.addEventListener("change", fn);
  return () => WIDE.removeEventListener("change", fn);
};

type Props = {
  all: Cards;
  /** ที่อยู่ไฟล์ที่กดในผัง null คือปิดอยู่ */ path: string | null;
  /** last ไฟล์สุดท้ายที่ดู ผังเลื่อนไปหาให้ */ onClose: (last: string) => void;
};
export default function FileCard({ all, path, onClose }: Props) {
  const [i, setI] = useState(0),
    [back, setBack] = useState<number[]>([]),
    [tab, setTab] = useState<Tab>("home"),
    [full, setFull] = useState(false),
    [only, setOnly] = useState<Only>(""),
    [dict, setDict] = useState<string | null>(null),
    [slot, setSlot] = useState<HTMLElement | null>(null);
  const wide = useSyncExternalStore(onWide, () => WIDE.matches);
  useOnChange([path, all], () => {
    if (path == null) return;
    setI(all.at.get(path) ?? 0);
    setBack([]);
  });
  // แยกจากข้างบน ข้อมูลผังนับใหม่ระหว่างอ่านอยู่ ห้ามเด้งออกจากแท็บที่อ่าน
  useOnChange([path], () => {
    if (path != null) setTab("home");
  });
  const c = all.cards[i];
  if (!c) return null;
  /** เต็มหน้าต่างมีไว้อ่านโค้ด สลับไปหัวข้ออื่นกลับขนาดเดิม */
  const goTab = (to: Tab) => {
    if (to !== "code") setFull(false);
    setTab(to);
  };
  const go = (to: number) => {
    if (to === i) return;
    setBack([...back, i]);
    setI(to);
  };
  const side = (d: number) => {
    const n = all.order.length;
    setI(all.order[(all.order.indexOf(i) + d + n) % n] ?? i);
    setBack([]);
  };
  const close = () => {
    setFull(false);
    onClose(c.p);
  };
  return (
    <>
      <Dialog
        open={path != null}
        kind="menu"
        width={4000}
        onClose={() => (full ? setFull(false) : close())}
        title={
          <CardHead
            c={c}
            all={all}
            go={go}
            was={all.cards[back.at(-1) ?? -1] ?? null}
            onBack={() => {
              setI(back.at(-1) ?? i);
              setBack(back.slice(0, -1));
            }}
            tab={tab}
            onTab={goTab}
            slotRef={setSlot}
            onDict={() => setDict("")}
            onSide={side}
            onClose={close}
          />
        }
      >
        <div className={"fcard" + (full ? " full" : "")} data-fcard={c.p} data-keepcolor>
          <CardBody
            c={c}
            all={all}
            go={go}
            onDict={setDict}
            tab={tab}
            onTab={goTab}
            full={full}
            onFull={() => setFull(!full)}
            only={only}
            onOnly={setOnly}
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
            go(to);
          }}
        />
      )}
    </>
  );
}

/** กดไฟล์ก่อนข้อมูลของกล่องโหลดเสร็จ โครงจางขนาดเท่ากล่องจริง */
export function CardWait({ onClose, none }: { onClose: () => void; none: boolean }) {
  return (
    <Dialog open kind="menu" width={4000} onClose={onClose} title="รายละเอียดไฟล์">
      <div className="fcard" data-fcard="">
        {none ? (
          <p className="fc-none">ยังไม่มีข้อมูลของกล่องนี้ เปิดโหมดพัฒนาหรือสั่ง npm run stats:lines แล้วตัวนับจะเก็บให้</p>
        ) : (
          <div className="fc-two" aria-label="กำลังเปิดรายละเอียดไฟล์">
            {["fc-left", "fc-right"].map((side) => (
              <div key={side} className={`${side} fc-waiting`}>
                {Array.from({ length: 9 }, (_, i) => (
                  <Skel key={i} w={`${40 + ((i * 29) % 55)}%`} h={15} />
                ))}
              </div>
            ))}
          </div>
        )}
      </div>
    </Dialog>
  );
}
