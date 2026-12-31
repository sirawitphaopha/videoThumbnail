/* ช่องรูปของแถวจับคู่ปก รูปที่เลือก รูปชื่อใกล้เคียง ข้อผิดพลาดของแถว · แยกจาก RowView.tsx ตอนแบ่งไฟล์ (BUGS ข้อ 840.1) เนื้อโค้ดเดิม */
import { pathNodes } from "./linkUtil";
import { BigOf, Thumb, ThumbImg, rowGuard, rowPicks, type RowProps } from "./rowShared";

export default function RowPick(p: RowProps) {
  const { r } = p;
  const { has, main, second, saved } = rowPicks(r);
  const { g, dis, ghost } = rowGuard(p);
  const candThumbs = (
    <div className={"lsugg" + (has ? " mini" : "")} data-link-cands>
      {r.candidates.map((c) => (
        <BigOf key={c.path} p={c}>
          <button
            type="button"
            className={"lcand" + (main?.path === c.path ? " sel" : "")}
            title={c.name}
            aria-label={"ใช้รูป " + c.name}
            aria-pressed={main?.path === c.path}
            data-link-cand={c.name}
            onClick={() => p.onChoose(c.path)}
          >
            <ThumbImg p={c} />
          </button>
        </BigOf>
      ))}
    </div>
  );
  return (
    <div>
      {has ? (
        <div className="lpick" data-link-chosen>
          <Thumb p={main} wide={!r.tall} />
          {second && <Thumb p={second} wide />}
          <div className="lname">
            <span className="fn" title={main!.path}>
              {main!.name}
            </span>
            <span className="small">
              {main!.folder ? (
                <span className="lfolder" title={main!.folder}>
                  {pathNodes(main!.folder)}
                </span>
              ) : null}
              <span className="nw">
                {main!.width} × {main!.height}
              </span>{" "}
              <span className="nw">เป็น{r.tall && !r.derivedTall ? "ปกตั้ง" : "ปกนอน"}</span>
              {second ? (
                <>
                  {" "}
                  <span className="nw">และมีปกนอนด้วย</span>
                </>
              ) : null}
            </span>
            {(r.tall?.geo || r.wide?.geo) && !r.derivedTall && (
              <span className="small" data-link-cropped>
                ครอปแล้ว
              </span>
            )}
            {r.candidates.length > 0 && !saved && candThumbs}
          </div>
        </div>
      ) : null}
      {!has && r.candidates.length > 0 && !saved && (
        <div className="lpick">
          {candThumbs}
          <div className="small" style={{ color: "var(--warn-ink)" }}>
            ชื่อใกล้เคียง {r.candidates.length} รูป กดรูปที่ใช่
          </div>
        </div>
      )}
      {!has && r.candidates.length === 0 && (
        <span className="small" style={{ color: "var(--bad-ink)" }}>
          ไม่มีรูปชื่อใกล้เคียง{" "}
          <button
            type="button"
            className="addbtn"
            style={{ color: "inherit" }}
            data-link-row-board
            onClick={g(p.onBoard)}
          >
            ไปจับคู่เองที่กระดาน
          </button>{" "}
          หรือลากรูปมาวางบนแถวนี้
        </span>
      )}
      {p.over && (
        <div className={"hint" + (p.over.bad ? " e" : "")} style={{ marginTop: 6 }} data-link-over>
          {p.over.bad ? "ไฟล์นี้ไม่ใช่รูป ไม่รับ" : `ปล่อยเมาส์ ใช้รูป ${p.over.names}`}
        </div>
      )}
      {r.error && (
        <div className="hint e" role="alert" style={{ marginTop: 6 }} data-link-error>
          {r.error}
          {r.conflict && (
            <span className="row8" style={{ marginTop: 6 }}>
              {!r.conflictWrongWay && (
                <button type="button" className={ghost} {...dis} data-link-use onClick={g(() => p.onResolve("use"))}>
                  ใช้ไฟล์ที่มีอยู่
                </button>
              )}
              <button type="button" className={ghost} {...dis} data-link-toapp onClick={g(() => p.onResolve("app"))}>
                เก็บในโปรแกรมแทน
              </button>
            </span>
          )}
        </div>
      )}
    </div>
  );
}
