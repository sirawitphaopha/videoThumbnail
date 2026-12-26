/* เนื้อของกล่องรายละเอียดไฟล์ ข้อมูลอยู่ฝั่งซ้ายตลอด หัวข้อที่เลือกอยู่ฝั่งขวา (BUGS ข้อ 1225.7) */
import type { Card, Cards, Only } from "./cardData";
import type { Tab } from "./CardHead";
import CodeView from "./code/CodeView";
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

function Home({ c, all, go, onDict }: Props) {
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
        <Notes c={c} />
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

export default function CardBody(p: Props) {
  const { c, all, go, tab } = p,
    kin = { c, all, go };
  return (
    <div className={"fc-two" + (p.full ? " full" : "")}>
      <Left {...p} />
      <div className="fc-right">
        {/* เปลี่ยนไฟล์แล้วเริ่มอ่านจากบน ยกเว้นช่องโค้ดที่จำคำค้นกับการพับไว้ */}
        <div
          className={"fc-tab" + (tab === "code" ? " code" : "")}
          data-fc-tab={tab}
          key={tab + (tab === "code" ? "" : c.p)}
        >
          {tab === "home" && <Home {...p} />}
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
          {tab === "code" && (
            <CodeView {...kin} full={p.full} onFull={p.onFull} only={p.only} onOnly={p.onOnly} slot={p.slot} />
          )}
        </div>
      </div>
    </div>
  );
}
