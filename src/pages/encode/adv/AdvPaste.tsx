/* วางคำสั่งของคนอื่น หรือดึงค่าที่ฝังในหนังเรื่องอื่น (venc_parse · venc_embedded · BUGS ข้อ 1075 · รายงานข้อ 4.7 8.1.7)
   เห็นก่อนว่าจะเติมอะไรบ้าง และอะไรใช้ไม่ได้เพราะอะไร กดเติมแล้วค่าลงในหน้าต่างตั้งค่าละเอียด ยังไม่ถึงคิว */
import { useEffect, useState } from "react";
import Dialog from "../../../components/Dialog";
import { IbCross, IbTick, IcFile, IcPaste } from "../../../components/icons";
import { IcNothing } from "../../../components/icons/encode";
import { CardIcon, Phr } from "../../../components/ui";
import { vencodeApi, type EmbeddedCommand, type ParsedCommand } from "../../../lib/api";
import { codecIn } from "../../../lib/encode/describe";
import { titled } from "../marks";
import type { Adv } from "./useAdv";

const WAIT_MS = 300;
type Parsed = ParsedCommand & Partial<EmbeddedCommand>;
type Got = { parsed: Parsed | null; error: string | null };
const NOTHING: Got = { parsed: null, error: null };

/** คำตอบของข้อความเก่ามาทีหลังไม่ทับของใหม่ · ระหว่างรอยังแสดงผลเดิม รายการไม่กระพริบหาย */
function useParsed(text: string, path: string | null, spec: Adv["spec"]): Got & { busy: boolean } {
  const [got, setGot] = useState({ ...NOTHING, asked: "" });
  const asked = path ?? text.trim();
  useEffect(() => {
    if (!asked) return;
    let live = true;
    const wait = window.setTimeout(
      () => {
        const ask: Promise<Parsed> = path ? vencodeApi.embedded(path, spec) : vencodeApi.parse(asked, spec);
        ask.then(
          (parsed) => live && setGot({ parsed, error: null, asked }),
          (e: unknown) => live && setGot({ parsed: null, error: String(e), asked }),
        );
      },
      path ? 0 : WAIT_MS,
    );
    return () => {
      live = false;
      window.clearTimeout(wait);
    };
    // spec คือค่าตอนเปิดหน้าต่างนี้ ไม่เปลี่ยนระหว่างเปิดอยู่
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [asked]);
  return asked ? { ...got, busy: got.asked !== asked } : { ...NOTHING, busy: false };
}

export default function AdvPaste({ adv, path }: { adv: Adv; path: string | null }) {
  const [text, setText] = useState(""),
    { parsed, error, busy } = useParsed(text, path, adv.spec),
    close = () => adv.setOver(null),
    taken = parsed?.taken ?? [];
  const why = busy ? "กำลังอ่าน" : error ? "อ่านไฟล์นี้ไม่ได้" : !parsed ? "วางคำสั่งก่อน" : taken.length ? null : "ไม่มีค่าไหนที่ใช้ได้";
  const file = path?.split(/[\\/]/).pop();
  return (
    <Dialog
      open
      onClose={close}
      width={760}
      height="min(620px, calc(100vh - 48px))"
      title={path ? titled(<IcFile size={17} />, "ดึงค่าจากไฟล์") : titled(<IcPaste size={17} />, "วางคำสั่ง")}
      actions={
        <>
          <button type="button" className="btn btn-ghost" onClick={close}>
            <IbCross size={14} />
            ยกเลิก
          </button>
          <button
            type="button"
            className={"btn " + (why ? "btn-wait" : "btn-main")}
            aria-disabled={!!why || undefined}
            title={why ?? undefined}
            onClick={() => {
              if (why || !parsed) return;
              adv.take(parsed.spec.video);
              adv.find.search("");
              close();
            }}
            data-adv-paste-ok
          >
            <IbTick size={15} />
            {taken.length ? `เติม ${taken.length} ค่า` : "เติมค่า"}
          </button>
        </>
      }
    >
      <div className="enc-dlg adv-paste" data-enc-dlg="adv-paste">
        {path ? (
          <p>
            อ่านจาก <b className="brk">{file}</b>
            {parsed?.version && ` ทำด้วย ${parsed.encoder} ${parsed.version}`}
          </p>
        ) : (
          <>
            <p>
              <Phr>
                วางได้ทั้งคำสั่ง ffmpeg คำสั่งของ x264 หรือ x265 ค่าล้วนที่คั่นด้วยเครื่องหมาย : และบรรทัด Encoding settings จาก MediaInfo
              </Phr>
            </p>
            <textarea
              className="inp adv-area"
              value={text}
              spellCheck={false}
              autoFocus
              aria-label="คำสั่งที่จะอ่าน"
              placeholder="--preset slow --crf 18 --aq-mode 3"
              onChange={(e) => setText(e.target.value)}
              data-adv-text
            />
          </>
        )}
        {error && (
          <div className="stat bad" role="alert" data-adv-paste-bad>
            <CardIcon kind="bad" />
            <div>
              <Phr>{error}</Phr>
            </div>
          </div>
        )}
        {parsed && <Result adv={adv} parsed={parsed} />}
      </div>
    </Dialog>
  );
}

function Result({ adv, parsed: { taken, left, encoder } }: { adv: Adv; parsed: ParsedCommand }) {
  const { codec, pg } = adv,
    moved = encoder !== codec.id,
    label = codecIn(pg.table, encoder)?.label ?? encoder;
  return (
    <div className="adv-result">
      {moved && (
        <p className="adv-moved" data-adv-moved>
          <Phr>{`เติมลง ${label} แล้วสลับไปหน้านั้นให้ ค่าของ ${codec.label} ที่ตั้งไว้ยังอยู่ สลับกลับมาได้`}</Phr>
        </p>
      )}
      <h5>
        <IbTick size={14} />
        จะเติม {taken.length} ค่า
      </h5>
      <ul className="adv-taken">
        {taken.map((t) => {
          const old = moved ? "" : t.name === "encoder" ? codec.id : adv.valueOf(t.name);
          return (
            <li key={t.name} data-adv-taken={t.name}>
              <code>{t.name}</code>
              <b className="brk">{t.value}</b>
              {old && old !== t.value && <small>เดิม {old}</small>}
              {old === t.value && <small>เท่าเดิม</small>}
            </li>
          );
        })}
      </ul>
      {left.length > 0 && (
        <>
          <h5>
            <IcNothing size={14} />
            ใช้ไม่ได้ {left.length} อย่าง
          </h5>
          <ul className="adv-left">
            {left.map((l, i) => (
              <li key={i} data-adv-left>
                <code className="brk">{l.text}</code>
                <span>
                  <Phr>{l.why}</Phr>
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
