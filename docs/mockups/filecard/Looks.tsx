/* กล่องรายละเอียดไฟล์ 4 แบบให้เลือก ข้อมูลชุดเดียวกัน ต่างกันที่อะไรเด่น (มอค BUGS ข้อ 1214.2)
   1 ข้อมูลอยู่ซ้าย แท็บอยู่ขวา · 2 โค้ดเด่น ข้อมูลเป็นแถบข้าง · 3 กระดานการ์ด เห็นครบในหน้าเดียว · 4 กราฟเส้นเวลาเด่น */
import { useState, type ReactNode } from "react";
import { Seg } from "../../../src/components/ui";
import { IbBack, IbNext } from "../../../src/components/icons";
import CodeView, { CodeNotes, CodePeek } from "./CodeView";
import { ic } from "./icons";
import { Why } from "./tips";
import Growth, { GrowthChart } from "./Growth";
import {
  About,
  Facts,
  FileGroup,
  Head,
  Inside,
  Kin,
  LogList,
  LogView,
  Names,
  Sec,
  StepRow,
  Trivia,
  Uses,
  type LookProps,
  type Tab,
} from "./CardBits";

export const TABS: { value: Tab; label: ReactNode }[] = [
  { value: "home", label: <Head icon="home" title="ภาพรวม" /> },
  { value: "log", label: <Head icon="log" title="เส้นทาง" /> },
  { value: "kin", label: <Head icon="kin" title="ครอบครัว" /> },
  { value: "code", label: <Head icon="code" title="โค้ด" /> },
];

/** ปุ่มหัวข้ออยู่บาร์บนของกล่อง (main.tsx) */
export function LookTabs(p: LookProps) {
  const { c } = p;
  return (
    <div className={"fc-two" + (p.full ? " full" : "")}>
      <aside className="fc-left">
        <Facts c={c} onLog={() => p.onTab("log")} />
        <Sec icon="inside" title="ข้างในมีอะไร">
          <Inside c={c} onPick={(x) => (p.onOnly(x), p.onTab("code"))} />
        </Sec>
        <Sec icon="grow" title="ความยาวตั้งแต่เกิด">
          <Growth c={c} />
        </Sec>
        <Trivia c={c} />
      </aside>
      <div className="fc-right">
        <div
          className={"fc-tab" + (p.tab === "code" ? " code" : "")}
          data-fc-tab={p.tab}
          key={p.tab + (p.tab === "code" ? "" : c.p)}
        >
          {p.tab === "home" && (
            <>
              <Sec icon="what" title="ไฟล์นี้ทำอะไร">
                <About c={c} />
              </Sec>
              <Sec icon="name" title="ความหมายของชื่อ">
                <Names c={c} onDict={p.onDict} />
              </Sec>
              <Sec icon="notes" title="บันทึกในหัวไฟล์">
                <CodeNotes c={c} />
              </Sec>
              <div className="fc-cols fc-wide">
                <div>
                  <Kin {...p} take={6} />
                </div>
                <div>
                  <Uses {...p} take={6} />
                </div>
              </div>
            </>
          )}
          {p.tab === "log" && <LogView c={c} all={p.all} go={p.go} />}
          {p.tab === "kin" && (
            <div className="fc-cols">
              <div>
                <Kin {...p} />
              </div>
              <div>
                <Uses {...p} />
              </div>
            </div>
          )}
          {p.tab === "code" && (
            <CodeView
              slot={p.slot}
              c={c}
              all={p.all}
              go={p.go}
              full={p.full}
              onFull={p.onFull}
              only={p.only}
              onOnly={p.onOnly}
            />
          )}
        </div>
      </div>
    </div>
  );
}

export function LookCode(p: LookProps) {
  const { c } = p;
  return (
    <div className={"fc-codefirst" + (p.full ? " full" : "")}>
      <CodeView c={c} all={p.all} go={p.go} full={p.full} onFull={p.onFull} only={p.only} onOnly={p.onOnly} />
      <aside className="fc-strip" key={c.p}>
        <div className="fc-part">
          <Sec icon="what" title="ไฟล์นี้ทำอะไร">
            <About c={c} />
          </Sec>
          <Sec icon="name" title="ความหมายของชื่อ">
            <Names c={c} onDict={p.onDict} />
          </Sec>
        </div>
        <div className="fc-part">
          <Sec icon="fact" title="ประวัติ">
            <Facts
              c={c}
              onLog={() => document.querySelector("[data-fc-log]")?.scrollIntoView({ behavior: "smooth" })}
            />
            <Growth c={c} />
          </Sec>
          <Sec icon="inside" title="ข้างในมีอะไร">
            <Inside c={c} onPick={p.onOnly} />
          </Sec>
          <Trivia c={c} />
        </div>
        <div className="fc-part">
          <Kin {...p} take={6} />
        </div>
        <div className="fc-part">
          <Uses {...p} take={6} />
        </div>
        <div className="fc-part" data-fc-log>
          <Sec icon="log" title="เส้นทาง">
            <LogList c={c} />
          </Sec>
        </div>
        <div className="fc-part">
          <Sec icon="notes" title="บันทึกในหัวไฟล์">
            <CodeNotes c={c} />
          </Sec>
        </div>
      </aside>
    </div>
  );
}

type Big = "log" | "kin" | "uses" | "code" | "notes" | null;
function Tile(p: {
  area: string;
  icon: keyof typeof ic;
  title: string;
  more?: () => void;
  moreText?: string;
  children: ReactNode;
}) {
  return (
    <section className="fc-tile" style={{ gridArea: p.area }}>
      <h5>
        <Head icon={p.icon} title={p.title} />
        {/* ครอบครัวกับใครใช้ใคร หัวข้อย่อยข้างในมีปุ่มอยู่แล้ว */}
        {p.icon !== "usedBy" && <Why of={p.icon} />}
        {p.more && (
          <button type="button" className="fc-more" onClick={p.more} data-fc-more={p.area}>
            {p.moreText ?? "ดูทั้งหมด"}
            <IbNext size={13} />
          </button>
        )}
      </h5>
      <div className="fc-tilebody">{p.children}</div>
    </section>
  );
}

export function LookBoard(p: LookProps) {
  const { c } = p;
  const [big, setBig] = useState<Big>(null);
  if (big)
    return (
      <div className="fc-bigtile">
        <button
          type="button"
          className="fc-more back"
          onClick={() => (p.full && p.onFull(), setBig(null))}
          data-fc-board
        >
          <IbBack size={13} />
          กลับไปที่กระดาน
        </button>
        <div className={"fc-tab" + (big === "code" ? " code" : "")} key={big === "code" ? "code" : c.p}>
          {big === "log" && <LogList c={c} />}
          {big === "kin" && <Kin {...p} />}
          {big === "uses" && (
            <div className="fc-cols">
              <Uses {...p} />
            </div>
          )}
          {big === "notes" && <CodeNotes c={c} />}
          {big === "code" && (
            <CodeView c={c} all={p.all} go={p.go} full={p.full} onFull={p.onFull} only={p.only} onOnly={p.onOnly} />
          )}
        </div>
      </div>
    );
  return (
    <div className="fc-board" key={c.p}>
      <Tile area="what" icon="what" title="ไฟล์นี้ทำอะไร" more={() => setBig("notes")} moreText="บันทึกในหัวไฟล์">
        <About c={c} />
      </Tile>
      <Tile area="name" icon="name" title="ความหมายของชื่อ">
        <Names c={c} onDict={p.onDict} />
      </Tile>
      <Tile area="fact" icon="fact" title="ประวัติ">
        <Facts c={c} onLog={() => setBig("log")} />
        <Inside c={c} onPick={(x) => (p.onOnly(x), setBig("code"))} />
      </Tile>
      <Tile area="grow" icon="grow" title="ความยาวตั้งแต่เกิด" more={() => setBig("log")} moreText="เส้นทางทั้งหมด">
        <Growth c={c} />
      </Tile>
      <Tile area="code" icon="code" title="โค้ด" more={() => setBig("code")} moreText="เปิดอ่าน">
        <div className="fc-peek">
          <CodePeek c={c} take={36} />
        </div>
      </Tile>
      <Tile area="kin" icon="kin" title="ครอบครัว" more={() => setBig("kin")}>
        <FileGroup
          icon="from"
          title="แยกมาจาก"
          list={c.parent >= 0 ? [c.parent] : []}
          all={p.all}
          go={p.go}
          none="เกิดเอง"
        />
        <FileGroup
          icon="kids"
          title="แยกออกไปกับไฟล์เทส"
          list={[...c.kids, ...c.tests]}
          all={p.all}
          go={p.go}
          take={2}
          none="ยังไม่มี"
        />
      </Tile>
      <Tile area="uses" icon="usedBy" title="ใครใช้ไฟล์นี้" more={() => setBig("uses")}>
        <FileGroup
          icon="usedBy"
          title="ถูกใช้โดย"
          list={c.usedBy}
          all={p.all}
          go={p.go}
          take={12}
          none="ไม่มีไฟล์ไหนเรียกใช้โดยตรง"
        />
      </Tile>
      <div className="fc-tile plain" style={{ gridArea: "fun" }}>
        <Trivia c={c} />
      </div>
    </div>
  );
}

export function LookTime(p: LookProps) {
  const { c } = p;
  const [sel, setSel] = useState<{ p: string; i: number }>({ p: "", i: 0 });
  const [code, setCode] = useState(false);
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  const last = c.log.length - 1,
    at = sel.p === c.p ? sel.i : last;
  const to = (i: number) => setSel({ p: c.p, i: Math.min(last, Math.max(0, i)) });
  return (
    <div className={"fc-time" + (p.full ? " full" : "")}>
      <div className="fc-hero">
        <GrowthChart c={c} tall={code ? 0.098 : 0.245} sel={at} onSel={to} />
        <div className="fc-heroline">
          {c.log[at] ? <StepRow s={c.log[at]} /> : <span className="fc-none">ยังไม่มี commit</span>}
          <Why of="grow" />
        </div>
      </div>
      <div className="fc-lowbar">
        <Seg
          small
          label="ครึ่งล่างดูอะไร"
          options={[
            { value: "info", label: <Head icon="fact" title="ข้อมูล" /> },
            { value: "code", label: <Head icon="code" title="โค้ด" /> },
          ]}
          value={code ? "code" : "info"}
          onChange={(v) => setCode(v === "code")}
        />
        {code ? <span className="fc-tabslot" ref={setSlot} /> : <Trivia c={c} />}
      </div>
      {code ? (
        <CodeView
          slot={p.full ? null : slot}
          c={c}
          all={p.all}
          go={p.go}
          full={p.full}
          onFull={p.onFull}
          only={p.only}
          onOnly={p.onOnly}
        />
      ) : (
        <div className="fc-three" key={c.p}>
          <div>
            <Sec icon="what" title="ไฟล์นี้ทำอะไร">
              <About c={c} />
            </Sec>
            <Sec icon="name" title="ความหมายของชื่อ">
              <Names c={c} onDict={p.onDict} />
            </Sec>
            <Sec icon="notes" title="บันทึกในหัวไฟล์">
              <CodeNotes c={c} />
            </Sec>
          </div>
          <div>
            <Facts c={c} />
            <Inside c={c} onPick={(x) => (p.onOnly(x), setCode(true))} />
            <Kin {...p} />
          </div>
          <div>
            <Uses {...p} />
          </div>
        </div>
      )}
    </div>
  );
}

export const LOOKS = [LookTabs, LookCode, LookBoard, LookTime];
