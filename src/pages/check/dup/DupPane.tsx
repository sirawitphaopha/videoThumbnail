/* แท็บหาหนังซ้ำจากหน้าตาภาพ ขึ้นเป็นคู่ให้ดูเทียบ โปรแกรมไม่ลบไม่ย้ายอะไรเอง (แผน encode ชั้น 6.2 · BUGS ข้อ 1186) */
import { IbStop, IbTick, IcAdult, IcClock, IcRefresh, IcSearch, IcShelf } from "../../../components/icons";
import { IcWarn } from "../../../components/icons/encode";
import { IcTwins, IcTwoFilms } from "../../../components/icons/twin";
import InfoTip from "../../../components/InfoTip";
import { CardIcon, Phr, Seg, Skel } from "../../../components/ui";
import { tip } from "../../../lib/tips";
import "../../../styles/dup.css";
import DupPair from "./DupPair";
import { leftText } from "./dupCalc";
import { useDup, type DupDesk } from "./useDup";

const LIBS = [
  { value: "regular", label: <Mark icon={<IcShelf size={14} />} text="คลังหนังทั่วไป" /> },
  { value: "adult", label: <Mark icon={<IcAdult size={14} />} text="คลังหนังผู้ใหญ่" /> },
];
function Mark({ icon, text }: { icon: React.ReactNode; text: string }) {
  return (
    <span className="dup-mark">
      {icon}
      {text}
    </span>
  );
}

export default function DupPane() {
  const d = useDup(),
    { state } = d;
  return (
    <div className="wrapin dup" data-dup>
      <div className="ckbar">
        <div className="dup-mark">
          {d.hasAdult && (
            <Seg
              small
              label="คลังที่จะหา"
              options={LIBS}
              value={d.adult ? "adult" : "regular"}
              onChange={(v) => d.setAdult(v === "adult")}
            />
          )}
          <span className="ckcount" role="status" data-dup-count>
            <Progress d={d} />
          </span>
          <InfoTip title="หาหนังซ้ำ" tip={tip("check.dup")} />
        </div>
        <div className="ckacts">
          {(d.hidden > 0 || d.apart) && (
            <button
              type="button"
              className={"btn btn-ghost" + (d.apart ? " pressed" : "")}
              aria-pressed={d.apart}
              onClick={() => d.setApart(!d.apart)}
              data-dup-hidden
            >
              <IcTwoFilms size={15} />
              คู่ที่ไม่ใช่เรื่องเดียวกัน {d.hidden}
            </button>
          )}
          <Run d={d} />
        </div>
      </div>
      {state?.running && (
        <div className="bar" data-dup-bar>
          <i style={{ width: `${(state.done / Math.max(1, state.total)) * 100}%` }} />
        </div>
      )}
      {d.failed && <Failed d={d} />}
      <div className="dup-list">
        {!state && !d.failed && [0, 1].map((n) => <Skel key={n} w="100%" h={300} r={0} />)}
        {state && <List d={d} />}
        {state && state.failed.length > 0 && <Unread d={d} />}
      </div>
    </div>
  );
}

function Progress({ d: { state, failed } }: { d: DupDesk }) {
  if (!state) return failed ? "" : "กำลังอ่านรายการ";
  const { done, total, running, waiting, comparing, left } = state,
    count = `${done} จาก ${total} เรื่อง`;
  if (waiting) return <Mark icon={<IcClock size={14} />} text={`รอคิวแปลงวิดีโอเสร็จก่อน ดูไปแล้ว ${count}`} />;
  if (running) return <Mark icon={<IcSearch size={14} />} text={`กำลังดู ${count} ${leftText(left)}`} />;
  if (comparing) return <Mark icon={<IcTwins size={14} />} text={`กำลังเทียบ ${done} เรื่องที่ดูไว้แล้ว`} />;
  if (done && done === total) return <Mark icon={<IbTick size={14} />} text={`ดูครบ ${total} เรื่อง`} />;
  return done ? `ดูไปแล้ว ${count}` : `ยังไม่ได้หา มี ${total} เรื่อง`;
}

function Run({ d }: { d: DupDesk }) {
  const { state } = d;
  if (state?.running)
    return (
      <button type="button" className="btn btn-ghost" onClick={d.stop} data-dup-stop>
        <IbStop size={15} />
        หยุด
      </button>
    );
  // ดูครบแล้วสถานะบอกอยู่ มีหนังใหม่เข้ามาปุ่มกลับมาเอง · เรื่องที่ไดรฟ์หลุดตอนอ่านยังลองใหม่ได้
  const whole = !!state?.total && state.done === state.total,
    again = whole ? state.failed.filter((f) => f.again).length : 0;
  if (whole && !again) return null;
  const why = !state
    ? "รออ่านรายการก่อน"
    : state.other
      ? "กำลังหาในอีกคลังอยู่ รอให้จบหรือหยุดก่อน"
      : !state.total
        ? "ไม่มีหนังในคลังนี้"
        : null;
  return (
    <button
      type="button"
      className={"btn " + (why ? "btn-wait" : "btn-ok")}
      aria-disabled={!!why || undefined}
      title={why ?? undefined}
      onClick={() => !why && d.start()}
      data-dup-start
    >
      <IcSearch size={15} />
      {again ? `ลองอ่านอีกครั้ง ${again} เรื่อง` : state?.done ? "หาต่อ" : "เริ่มหา"}
    </button>
  );
}

function List({ d }: { d: DupDesk }) {
  const { shown, state, apart } = d;
  if (shown.length) return shown.map((c) => <DupPair key={c.key} c={c} onSay={(c, on) => void d.say(c, on)} />);
  const [head, more] = apart
    ? ["ไม่มีคู่ที่บอกว่าไม่ใช่เรื่องเดียวกัน", ""]
    : state?.comparing
      ? ["กำลังเทียบหนังที่ดูไว้แล้ว", "คู่ที่เจอจะขึ้นตรงนี้เอง"]
      : state?.done
        ? ["ยังไม่เจอหนังซ้ำ", "คู่ที่เจอจะขึ้นตรงนี้ทันทีระหว่างหา"]
        : ["หาหนังเรื่องเดียวกันที่มีหลายไฟล์", "ดูจากหน้าตาภาพ ชื่อไฟล์กับความละเอียดต่างกันก็เจอ โปรแกรมไม่ลบไฟล์ให้"];
  return (
    <div className="dup-none" data-dup-none>
      <IcTwins size={28} />
      <b>{head}</b>
      {more && (
        <p>
          <Phr>{more}</Phr>
        </p>
      )}
    </div>
  );
}

function Failed({ d }: { d: DupDesk }) {
  return (
    <div className="stat bad" role="alert" data-dup-fail>
      <CardIcon kind="bad" />
      <div>
        <b>อ่านรายการหนังซ้ำไม่ได้</b>
        <Phr>{d.failed}</Phr>
        <button type="button" className="btn btn-ghost btn-sm dup-again" onClick={d.load} data-dup-retry>
          <IcRefresh size={15} />
          ลองใหม่
        </button>
      </div>
    </div>
  );
}

/** เรื่องที่ถอดภาพไม่ได้ จึงไม่รู้ว่าซ้ำไหม */
function Unread({ d: { state, movies } }: { d: DupDesk }) {
  const names = new Map(movies.map((m) => [m.id, `${m.name}.${m.ext}`]));
  return (
    <details className="dup-unread" data-dup-unread>
      <summary>
        <IcWarn size={15} />
        ดูภาพไม่ได้ {state!.failed.length} เรื่อง จึงไม่รู้ว่าซ้ำหรือไม่
      </summary>
      <ul>
        {state!.failed.map(({ id, why }) => (
          <li key={id}>
            <b>{names.get(id) ?? id}</b> {why}
          </li>
        ))}
      </ul>
    </details>
  );
}
