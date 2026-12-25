/* แถบเลือกมุมมอง ชุดสี และตัวเลือกของกราฟเสียง (แยกจาก graphHead.tsx BUGS ข้อ 1194) */
import type { H3 } from "./zoomTools";
import { CUSTOM, themeOf, THEME_ORDER, THEMES, VIEW_ICON, VIEWS } from "../common";
import { PadCustom } from "../../../components/ColorPick";
import { PREF_KEY } from "../graphPrefs";
import { GraphOptions } from "../parts";
import { IcExpand } from "../../../components/icons";
import FullBtn from "../../../components/FullBtn";

/** ปุ่มชุดสีกับสีกำหนดเอง */
function ThemeSws({ pg }: { pg: H3 }) {
  const { prefs, setPref, swSnap, setSwSnap, setPrefs, th } = pg;
  return (
    <div className="sws" style={{ marginLeft: "auto" }} role="group" aria-label="ชุดสี">
      {THEME_ORDER.map((n) => (
        <button
          key={n}
          type="button"
          className={"sw" + (prefs.theme === n ? " on" : "")}
          aria-label={"ชุดสี" + n}
          title={"ชุดสี" + n}
          onClick={() => setPref("theme", n)}
          data-theme={n}
          style={{
            background: `linear-gradient(135deg,${THEMES[n].ramp[2]},${THEMES[n].ramp[5]} 60%,${THEMES[n].ramp[7]})`,
          }}
        />
      ))}
      {/* เปิดแผงจำชุดสีตอนนั้นไว้ · สีเดิมคือสีที่กราฟใช้อยู่ตอนเปิด · ตกลงใช้สีกำหนดเองแม้ยังไม่ได้แตะสี · ยกเลิกคืนชุดสีเดิมทั้งชุด */}
      <PadCustom
        pad={prefs.customColor}
        what="สีกราฟ"
        custom={prefs.theme === CUSTOM}
        panelStyle={{ left: "auto", right: 0, zIndex: 30 }}
        oldColor={swSnap?.old}
        onOpen={() =>
          setSwSnap({
            theme: prefs.theme,
            color: prefs.customColor,
            old: prefs.theme === CUSTOM ? prefs.customColor : THEMES[prefs.theme].rms,
          })
        }
        onOk={() =>
          setPrefs((p) => {
            const n = { ...p, theme: CUSTOM };
            try {
              localStorage.setItem(PREF_KEY, JSON.stringify(n));
            } catch {
              /* เก็บไม่ได้ ใช้ค่าในหน้าไปก่อน */
            }
            return n;
          })
        }
        onCancel={() => {
          const sn = swSnap;
          if (sn)
            setPrefs((p) => {
              const n = { ...p, theme: sn.theme, customColor: sn.color };
              try {
                localStorage.setItem(PREF_KEY, JSON.stringify(n));
              } catch {
                /* เก็บไม่ได้ */
              }
              return n;
            });
        }}
        onPad={(c) =>
          setPrefs((p) => {
            const n = { ...p, customColor: c, theme: CUSTOM };
            try {
              localStorage.setItem(PREF_KEY, JSON.stringify(n));
            } catch {
              /* เก็บไม่ได้ ใช้ค่าในหน้าไปก่อน */
            }
            return n;
          })
        }
        trigger={(open, toggle) => (
          <button
            type="button"
            className={"sw sw-custom" + (prefs.theme === CUSTOM ? " on" : "")}
            aria-expanded={open}
            aria-label="ชุดสีกำหนดเอง"
            title="ชุดสีกำหนดเอง เลือกสีหลักสีเดียว โปรแกรมไล่ชุดสีให้"
            onClick={toggle}
            data-sw-custom
            // สีที่เลือกเล็กลง มีขอบขาวคั่นกับขอบรุ้ง (BUGS ข้อ 79 · พี่กันสั่ง 13 พ.ย. 2569 "สีที่เลือกเล็กลงกว่านี้ เเละใส่ขอบขาว")
            style={{
              padding: 2,
              background: `${prefs.theme === CUSTOM ? `linear-gradient(135deg,${th.ramp[2]},${th.ramp[5]} 60%,${th.ramp[7]})` : `linear-gradient(135deg,${themeOf(prefs.customColor).ramp[2]},${themeOf(prefs.customColor).ramp[5]} 60%,${themeOf(prefs.customColor).ramp[7]})`} content-box, linear-gradient(white, white) padding-box, conic-gradient(#e0457b,#f0a23b,#e8d23a,#4cc38a,#3b8fe0,#8a5ae0,#e0457b) border-box`,
            }}
          />
        )}
      />
    </div>
  );
}

/** แถบเลือกมุมมอง ชุดสี และตัวเลือก */
export function ctlBits(pg: H3) {
  const { view, switchView, names, prefs, setPref, zoomAll, updateSettings } = pg;
  const ctl = (
    <div className="agctl">
      <div className="seg agviews">
        {VIEWS.map(([k, l]) => (
          <button
            key={k}
            type="button"
            className={view === k ? "on" : ""}
            onClick={() => switchView(k)}
            data-view={k}
            disabled={k === "cmp" && !names.includes("FL")}
            title={k === "cmp" && !names.includes("FL") ? "ซ้อนเทียบใช้กับแทร็กที่มีช่องซ้ายขวา" : undefined}
          >
            {VIEW_ICON[k]}
            {l}
          </button>
        ))}
      </div>
      {/* ปุ่มแบบรูปคลื่นย้ายลงหัวการ์ดรูปคลื่น (BUGS ข้อ 12 · พี่กัน "พอเราปรับโโยเอา audacity มาเป็นตัวหลัก เจ้ากราฟแท่งมันจะเหลือ 1 อัน เอามันย้ายลงมาในการ์ดเลย") */}
      <ThemeSws pg={pg} />
      <GraphOptions on={zoomAll} onChange={(v) => updateSettings({ graphZoomAll: v })} />
      {/* ขยายกราฟเต็มจอ พับแผงลำโพงซ้าย กดอีกครั้งกางคืน จำไว้ (พี่กันสั่ง 8 พ.ย. 2569) */}
      <button
        type="button"
        className={"btn btn-ghost btn-sm" + (prefs.wide ? " pressed" : "")}
        style={{ width: 32, padding: 0, flex: "none" }}
        aria-pressed={prefs.wide}
        title={prefs.wide ? "แสดงแผงลำโพง" : "ซ่อนแผงลำโพง กราฟกว้างขึ้น"}
        aria-label={prefs.wide ? "แสดงแผงลำโพง" : "ซ่อนแผงลำโพง"}
        onClick={() => setPref("wide", !prefs.wide)}
        data-graphwide
      >
        <IcExpand size={14} />
      </button>
      <FullBtn />
      {/* ชื่อชุดสีที่เคยเขียนต่อท้ายเอาออก ปุ่ม แบบ Audacity เพิ่มเข้ามาแล้วชื่อตกบรรทัดสองตัวเดียว · ชุดที่เลือกมีวงกรอบ ชี้แล้วขึ้นชื่อ */}
    </div>
  );
  return { ctl };
}
