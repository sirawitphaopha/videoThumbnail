/* คู่หนึ่งของแท็บหนังซ้ำ ภาพเดียวกันของสองไฟล์วางข้างกัน (แผน encode ชั้น 6.2 · BUGS ข้อ 1186) ไม่มีปุ่มลบ ผู้ใช้จัดการไฟล์เองในโฟลเดอร์ */
import { IbFilm, IcClock, IcCompare, IcFolder } from "../../../components/icons";
import { IcBox, IcWarn } from "../../../components/icons/encode";
import { IcSame, IcTwoFilms } from "../../../components/icons/twin";
import { useToast } from "../../../components/Toasts";
import { Skel } from "../../../components/ui";
import { api, type Movie } from "../../../lib/api";
import { sendCompare } from "../../../lib/encodeBus";
import { fmtDuration, fmtSize } from "../../../lib/format";
import { better, type Couple } from "./dupCalc";
import { useShot } from "./useShot";

export default function DupPair({ c, onSay }: { c: Couple; onSay: (c: Couple, apart: boolean) => void }) {
  const {
      films: [a, b],
      pair: { at, apart },
    } = c,
    compare = () => sendCompare({ files: [a, b].map((m) => ({ path: m.path, id: m.id })), at: at[0] });
  return (
    <article className="dup-pair" data-dup-pair={c.key}>
      <Side m={a} other={b} at={at[0]} />
      <Side m={b} other={a} at={at[1]} />
      <div className="dup-acts">
        <button type="button" className="btn btn-ghost btn-sm" onClick={compare} data-dup-compare>
          <IcCompare size={15} />
          เทียบทีละเฟรม
        </button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => onSay(c, !apart)} data-dup-not>
          {apart ? <IcSame size={15} /> : <IcTwoFilms size={15} />}
          {apart ? "เป็นเรื่องเดียวกัน" : "ไม่ใช่เรื่องเดียวกัน"}
        </button>
      </div>
    </article>
  );
}

function Side({ m, other, at }: { m: Movie; other: Movie; at: number }) {
  const toast = useToast(),
    { sharp, big } = better(m, other),
    { ref, shot } = useShot(m.path, at, m.mtime),
    folder = m.path.slice(0, m.path.lastIndexOf("\\")),
    reveal = () =>
      api.revealMovie(m.path).catch((e) => toast({ kind: "bad", title: "เปิดโฟลเดอร์ไม่ได้", detail: String(e) }));
  return (
    <section className="dup-side" data-dup-side={m.id}>
      <div className="dup-shot" ref={ref}>
        {shot?.url && <img src={shot.url} alt="" />}
        {shot?.why && (
          <span className="dup-noshot" title={shot.why}>
            <IcWarn size={16} />
            ถอดภาพไม่ได้
          </span>
        )}
        {!shot && <Skel w="100%" h={200} />}
      </div>
      <b className="dup-name" title={m.path}>
        {m.name}.{m.ext}
      </b>
      <span className="dup-dir" title={folder}>
        {folder}
      </span>
      <ul className="dup-facts">
        <li>
          <IbFilm size={14} />
          {m.video ?? "ไม่รู้ชนิดภาพ"}
          {sharp && <em data-dup-sharp>{sharp}</em>}
        </li>
        <li>
          <IcBox size={14} />
          {fmtSize(m.size)}
          {big && <em data-dup-big>{big}</em>}
        </li>
        <li>
          <IcClock size={14} />
          {fmtDuration(m.duration)}
        </li>
      </ul>
      <button type="button" className="btn btn-ghost btn-sm" onClick={() => void reveal()} data-dup-open={m.id}>
        <IcFolder size={15} />
        เปิดโฟลเดอร์
      </button>
    </section>
  );
}
