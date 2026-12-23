/* หน้าฉากตอนยังไม่มีเรื่องให้แสดง (BUGS ข้อ 1112) · ยังไม่เคยจำฉาก กับอ่านรายการไม่ได้ เป็นคนละหน้ากัน */
import { IcFile, IcPlus, IcWatch } from "../../components/icons";
import { IcScene } from "../../components/icons/encode";
import { IcMarkIn, IcMarkOut } from "../../components/icons/watch";
import { keyLabel } from "../../lib/keymap";
import { pickMovie } from "./MovieMenu";
import { Trouble } from "./ScenePanel";
import type { ScenePg } from "./useScenePage";

export default function SceneEmpty({ pg, onWatch }: { pg: ScenePg; onWatch: () => void }) {
  if (pg.broken || pg.failed)
    return (
      <div className="sp-empty">
        <Trouble broken={pg.broken} failed={pg.failed} onAgain={() => void pg.again()} />
      </div>
    );
  const steps = [
    { icon: <IcWatch size={18} />, head: "เปิดหนัง", text: "จากปุ่มข้างล่าง หรือจากหน้าดูหนัง" },
    {
      icon: <IcMarkIn size={18} />,
      head: "กดเริ่มฉาก",
      text: `ที่เฟรมแรกของช่วงที่ชอบ ใช้ปุ่ม ${keyLabel("watch.mark-in")} บนแป้นพิมพ์ก็ได้`,
    },
    { icon: <IcMarkOut size={18} />, head: "กดจบฉาก", text: `ที่เฟรมสุดท้าย หรือปุ่ม ${keyLabel("watch.mark-out")}` },
    { icon: <IcPlus size={18} />, head: "กดจำฉาก", text: "ฉากมาอยู่ในหน้านี้ ตั้งชื่อและติดแท็กทีหลังได้" },
  ];
  return (
    <div className="sp-empty" data-sp-empty>
      <span className="sp-badge">
        <IcScene size={34} />
      </span>
      <h2>ยังไม่มีฉากที่จำไว้</h2>
      <p>ฉากคือช่วงเวลาที่จำไว้ในหนัง ไฟล์หนังไม่ถูกแก้และไม่กินที่ในไดรฟ์</p>
      <ol>
        {steps.map((x) => (
          <li key={x.head}>
            <i>{x.icon}</i>
            <b>{x.head}</b>
            <span>{x.text}</span>
          </li>
        ))}
      </ol>
      <div className="sp-grp">
        <button type="button" className="btn btn-main" onClick={() => void pickMovie()} data-sp-open>
          <IcFile size={16} />
          เปิดหนัง
        </button>
        <button type="button" className="btn btn-ghost" onClick={onWatch}>
          <IcWatch size={16} />
          ไปหน้าดูหนัง
        </button>
      </div>
    </div>
  );
}
