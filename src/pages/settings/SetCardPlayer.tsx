/* การ์ดโปรแกรมเล่นหนัง · แยกจาก SetCardsShelf.tsx (BUGS ข้อ 1053) เนื้อโค้ดยกมาทั้งก้อน */
import { IbTick, IcClose, IcPlus } from "../../components/icons";
import { Phr, Skel } from "../../components/ui";
import { IcPlayBox } from "./data";
import SecCard from "./SecCard";
import type { SetOpen } from "./setCtx";

/** เปิดเล่นหนัง พี่กันสั่ง 9 พ.ย. 2569 ค่าตั้งต้นคือ MPC-HC · ดูในเครื่องว่ามีโปรแกรมเล่นตัวไหน · มีปุ่มเปลี่ยนค่าตั้งต้น · มีปุ่มเพิ่มโปรแกรม */
export default function SetCardPlayer({ pg }: { pg: SetOpen }) {
  const { addPlayer, players, removePlayer, sec, set } = pg;
  return (
    <SecCard id="player" sec={sec}>
      <h3>เปิดเล่นหนัง</h3>
      <div className="hint" style={{ margin: "0 0 10px" }}>
        <Phr>
          กดปุ่มเปิดเล่นแล้วโปรแกรมจะส่งไฟล์ไปโปรแกรมที่เป็นค่าตั้งต้น ถ้ายังไม่ได้เลือกจะใช้ MPC-HC ถ้าเครื่องไม่มีจะใช้ตัวอื่นที่หาเจอ
          แล้วจึงใช้โปรแกรมหลักของ Windows
        </Phr>
      </div>
      {players == null ? (
        [0, 1, 2].map((i) => (
          <div key={i} className="folder plrow" aria-busy="true">
            <Skel w={18} h={18} r={4} />
            <div className="grow">
              <Skel w="30%" h={13} />
              <div style={{ height: 6 }} />
              <Skel w="70%" h={11} />
            </div>
            <Skel w={150} h={32} r={9} />
          </div>
        ))
      ) : (
        <>
          {players.players.map((p) => (
            <div
              key={p.path}
              className="folder plrow"
              data-player={p.path}
              data-player-default={p.isDefault || undefined}
            >
              {p.icon ? <img className="plicon" src={p.icon} alt="" /> : <IcPlayBox />}
              <div className="grow">
                <b>{p.name}</b>
                <div className="small">{p.path}</div>
                {!p.exists && (
                  <div className="plmiss" data-player-missing>
                    หาไฟล์ไม่เจอ อาจถูกย้ายหรือถอนไปแล้ว
                  </div>
                )}
              </div>
              {p.isDefault ? (
                <span className="pldef">
                  <IbTick size={14} />
                  ค่าตั้งต้น
                </span>
              ) : (
                <button
                  type="button"
                  className={"btn btn-sm plset " + (p.exists ? "btn-ghost" : "btn-wait")}
                  aria-disabled={!p.exists || undefined}
                  title={p.exists ? undefined : "หาไฟล์ไม่เจอ"}
                  data-player-set
                  onClick={() => {
                    if (p.exists) void set({ playerPath: p.path });
                  }}
                >
                  ตั้งเป็นค่าตั้งต้น
                </button>
              )}
              {p.added ? (
                <button
                  type="button"
                  className="icon-btn"
                  aria-label={"เอา " + p.name + " ออกจากรายการ"}
                  title="เอาออกจากรายการ ไฟล์โปรแกรมไม่ถูกลบ"
                  data-player-remove
                  onClick={() => void removePlayer(p.path, p.isDefault)}
                >
                  <IcClose size={14} />
                </button>
              ) : (
                <span className="plgap" />
              )}
            </div>
          ))}
          <div className="folder plrow" data-player="system" data-player-default={players.systemDefault || undefined}>
            {players.systemIcon ? <img className="plicon" src={players.systemIcon} alt="" /> : <IcPlayBox />}
            <div className="grow">
              <b>โปรแกรมหลักของ Windows</b>
              <div className="small">
                <Phr>โปรแกรมที่ Windows ตั้งไว้เปิดไฟล์ชนิดนั้น แต่เปิดตรงนาทีไม่ได้ และส่งเสียงกับซับที่จับคู่ไม่ได้</Phr>
              </div>
            </div>
            {players.systemDefault ? (
              <span className="pldef">
                <IbTick size={14} />
                ค่าตั้งต้น
              </span>
            ) : (
              <button
                type="button"
                className="btn btn-ghost btn-sm plset"
                data-player-set
                onClick={() => void set({ playerPath: "system" })}
              >
                ตั้งเป็นค่าตั้งต้น
              </button>
            )}
            <span className="plgap" />
          </div>
        </>
      )}
      <div className="minirow" style={{ marginTop: 12 }}>
        <button type="button" className="btn btn-ghost" data-player-add onClick={() => void addPlayer()}>
          <IcPlus size={15} />
          เพิ่มโปรแกรม
        </button>
      </div>
    </SecCard>
  );
}
