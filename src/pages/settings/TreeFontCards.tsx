/* ฟอนต์ของหน้าผังไฟล์ในหน้าเลือกฟอนต์ โชว์ให้ดูว่าธีมไหนใช้ตัวไหน เปลี่ยนที่ธีมของผังไฟล์ ไม่ได้เลือกตรงนี้ (BUGS ข้อ 1309) */
import { Phr } from "../../components/ui";
import { FONT_LIST, type FontId } from "../../lib/fontShow/list";
import FontMark from "./FontMark";
import { LookBtn } from "./LookPicks";
import "./lines/tree/treeFonts";

export default function TreeFontCards({ onShow }: { onShow: (id: FontId) => void }) {
  return (
    <div data-treefont>
      <h4 className="imghead">ฟอนต์หน้าผังไฟล์</h4>
      <div className="small" style={{ marginBottom: 8 }}>
        <Phr>ใช้กับชื่อไฟล์ในกล่องรายละเอียดและธีมของผังไฟล์ แต่ละธีมใช้ฟอนต์ตามโปรแกรมต้นแบบ เปลี่ยนธีมแล้วฟอนต์เปลี่ยนตาม</Phr>
      </div>
      <div className="nfcards">
        {FONT_LIST.map((f) => {
          if (!f.tree) return null;
          const family = `"${f.tree}", var(--font)`;
          return (
            <div key={f.id} className="nfbox" data-treefont-card={f.id}>
              <div className="nfcard nfshow">
                {/* ฟอนต์จุดภาพไม่มีตัวหนา ห้ามเบราว์เซอร์ปั้นให้ จะเบลอ */}
                <span className="jfsample" style={{ fontFamily: family, fontSynthesis: "none" }}>
                  <span className="jfname">Tree.tsx</span>
                  <span className="jfkana">AaBbCcDdEeFfGg 0123456789</span>
                  <span className="jftitle">src/pages/settings</span>
                </span>
                <span className="nflabel">
                  <FontMark ch="A" family={family} />
                  <b>{f.label}</b>
                </span>
                <span className="small">
                  {f.use[0]}
                  {f.use.length > 1 && ` และอีก ${f.use.length - 1} ที่`}
                </span>
              </div>
              <LookBtn label={f.label} onClick={() => onShow(f.id)} />
            </div>
          );
        })}
      </div>
    </div>
  );
}
