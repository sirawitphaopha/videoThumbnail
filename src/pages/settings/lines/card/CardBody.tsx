/* เนื้อของกล่องรายละเอียดไฟล์ ข้อมูลอยู่ฝั่งซ้ายตลอด หัวข้อที่เลือกอยู่ฝั่งขวา (BUGS ข้อ 1225.7) */
import { startTransition, useEffect, useState } from "react";
import { whenHandsOff } from "../../../../lib/handsOff";
import { useOnChange } from "../../../../lib/useOnChange";
import type { Card, Cards, Only } from "./cardData";
import type { Tab } from "./CardHead";
import CodeView from "./code/CodeView";
import { useCode, type Got } from "./code/useCode";
import Notes from "./code/Notes";
import Facts, { Trivia } from "./Facts";
import Growth from "./Growth";
import Inside from "./Inside";
import { Kin, Uses } from "./Kin";
import { About, Names } from "./Names";
import { Sec } from "./Sec";
import Steps from "./Steps";

/** ในหน้าภาพรวมขึ้นไฟล์ที่เกี่ยวข้องแค่นี้ ที่เหลืออยู่หน้าครอบครัว */
const TASTE = 6;

type Props = {
  c: Card;
  all: Cards;
  go: (i: number) => void;
  onDict: (word: string) => void;
  tab: Tab;
  onTab: (t: Tab) => void;
  /** ช่องโค้ดเต็มหน้าต่าง */ full: boolean;
  onFull: () => void;
  only: Only;
  onOnly: (k: Only) => void;
  slot: HTMLElement | null;
};

function Left({ c, all, onTab, onOnly }: Props) {
  return (
    <aside className="fc-left">
      <Facts c={c} onLog={() => onTab("log")} />
      <Sec icon="inside" title="ข้างในมีอะไร">
        <Inside
          c={c}
          onPick={(k) => {
            onOnly(k);
            onTab("code");
          }}
        />
      </Sec>
      <Sec icon="grow" title="ความยาวตั้งแต่เกิด">
        <Growth key={c.p} c={c} />
      </Sec>
      <Trivia c={c} of={all.codeCount} />
    </aside>
  );
}

function Home({ c, all, go, onDict, got }: Props & { got: Got | null }) {
  const near = { c, all, go, take: TASTE };
  return (
    <>
      <Sec icon="what" title="ไฟล์นี้ทำอะไร">
        <About c={c} />
      </Sec>
      <Sec icon="name" title="ความหมายของชื่อ">
        <Names c={c} onDict={onDict} />
      </Sec>
      <Sec icon="notes" title="บันทึกในหัวไฟล์">
        <Notes c={c} got={got} />
      </Sec>
      <div className="fc-cols fc-wide">
        <div>
          <Kin {...near} />
        </div>
        <div>
          <Uses {...near} />
        </div>
      </div>
    </>
  );
}

/** ไฟล์ที่วาดโค้ดค้างไว้หลังแท็บอื่น สลับกลับมาโค้ดจึงขึ้นทันที · เปิดกล่องแล้วดึงโค้ดมารอตอนมือว่าง ไล่ดูทีละไฟล์จึงไม่สะดุด (BUGS ข้อ 1300) */
function useCodeReady(c: Card, open: boolean): Card | null {
  const [ready, setReady] = useState<Card | null>(null);
  useOnChange([c, open], () => {
    if (open) setReady(c);
  });
  useEffect(() => {
    if (open || ready === c) return;
    return whenHandsOff(0, () => startTransition(() => setReady(c)));
  }, [c, open, ready]);
  return open ? c : ready;
}

export default function CardBody(p: Props) {
  const { c, all, go, tab } = p,
    kin = { c, all, go },
    coding = tab === "code",
    got = useCode(c),
    ready = useCodeReady(c, coding);
  return (
    <div className={"fc-two" + (p.full ? " full" : "")}>
      <Left {...p} />
      <div className="fc-right">
        {/* ช่องโค้ดอยู่ค้าง จำที่เลื่อน คำค้น กับการพับไว้ */}
        {ready && (
          <div className={coding ? "fc-tab code" : ""} data-fc-tab={coding ? tab : undefined} hidden={!coding}>
            <CodeView
              c={ready}
              got={ready === c ? got : null}
              all={all}
              go={go}
              shown={coding}
              full={p.full}
              onFull={p.onFull}
              only={p.only}
              onOnly={p.onOnly}
              slot={p.slot}
            />
          </div>
        )}
        {/* เปลี่ยนไฟล์แล้วเริ่มอ่านจากบน */}
        {!coding && (
          <div className="fc-tab" data-fc-tab={tab} key={tab + c.p}>
            {tab === "home" && <Home {...p} got={got} />}
            {tab === "log" && <Steps {...kin} />}
            {tab === "kin" && (
              <div className="fc-cols">
                <div>
                  <Kin {...kin} />
                </div>
                <div>
                  <Uses {...kin} />
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
