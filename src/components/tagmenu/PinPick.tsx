/* เลือกว่าใครเสร็จที่ไหน ชิ้นกลางของทุกหน้าที่ปักฉากเสร็จได้ (BUGS ข้อ 1230 1473) */
import type { PinHow, PinWho } from "../../lib/api";
import { PIN_HOW, PIN_WHO, pinName } from "../../lib/tagging/pins";
import "../../styles/tagmenu.css";

type PinProps = {
  /** ชื่อแบบ pinName ที่ปักไว้แล้ว */
  have: readonly string[];
  onPick: (who: PinWho, how: PinHow | null) => void;
};
const [MALE, ...REST] = PIN_WHO;

export default function PinPick({ have, onPick }: PinProps) {
  const word = (who: PinWho, how: PinHow | null, text: string, title: string) => {
    const on = have.includes(pinName({ who, how }));
    return (
      <button
        key={how ?? who}
        type="button"
        role="option"
        aria-selected={on}
        className={"sp-word" + (on ? " hi" : "")}
        title={on ? `เอา${pinName({ who, how })}ออก` : title}
        onClick={() => onPick(who, how)}
        data-tg-pinhow={how ?? who}
      >
        {text}
      </button>
    );
  };
  return (
    <div className="tg-pins">
      <p className="tg-pinwho">{MALE!.name}</p>
      <div className="sp-mwords">
        {PIN_HOW.map((h) => word("male", h.value, h.name, pinName({ who: "male", how: h.value })))}
      </div>
      <div className="sp-mwords tg-pinrest">{REST.map((w) => word(w.value, null, w.name, w.means))}</div>
    </div>
  );
}
