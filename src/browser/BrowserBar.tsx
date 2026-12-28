/* แถบบนของหน้าต่างเว็บ แถวแท็บกับแถวปุ่ม ย้อนกลับ ไปข้างหน้า โหลดใหม่ ช่องใส่ลิงก์ (BUGS ข้อ 394.6 พี่กันสั่ง
   "เราขอที่ใส่ url มีปุ่มไปเเละย้อนกลับได้ เปิดเเทปใหม่ในนั้นได้ คือเอาพืเนฐานของเบราเซอร์มาเลย")
   ความสูงรวม 120 จุด (แถวแท็บ 34 แถวปุ่ม 43 แถวเครื่องมือของเรื่อง 42 เส้นล่าง 1 · แถวเครื่องมือ BUGS ข้อ 584.12 เดิม 78) ต้องตรงกับ BAR_H ใน src-tauri/src/app/javmeta/browser.rs (หน้าเว็บวางใต้แถบพอดี)
   คีย์ลัดแบบเบราว์เซอร์ใช้ได้ตอนแถบนี้ได้โฟกัส Ctrl+T แท็บใหม่ Ctrl+W ปิดแท็บ Ctrl+L ช่องลิงก์ F5 โหลดใหม่ Alt+ลูกศร ย้อนกลับหรือไปข้างหน้า */
import { useCallback, useEffect, useRef, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { IbBack, IbNext, IcClose, IcExternal, IcPlus, IcRefresh } from "../components/icons";
import { browserApi, type BrowserState, type BrowserTab } from "../lib/api";
// ช่องพิมพ์ไทยแบบวาดตัวหนังสือแยกชั้น สระบนสระล่างไม่โดนตัด (BUGS ข้อ 495.1)
import ThaiInput from "../components/ThaiInput";
import WebTools from "./WebTools";

export const BAR_H = 120;

const hostOf = (u: string) => {
  try {
    return new URL(u).host.replace(/^www\./, "");
  } catch {
    return u;
  }
};
export const tabName = (t: BrowserTab) => t.title.trim() || (t.loading ? "กำลังโหลด…" : hostOf(t.url)) || "แท็บใหม่";

export default function BrowserBar() {
  const [st, setSt] = useState<BrowserState>({ tabs: [], active: "" });
  const [url, setUrl] = useState("");
  const [err, setErr] = useState("");
  const editing = useRef(false);
  const input = useRef<HTMLInputElement>(null);
  const active = st.tabs.find((t) => t.label === st.active);

  const refresh = useCallback(async () => {
    try {
      setSt(await browserApi.state());
    } catch {
      /* หน้าต่างกำลังปิด */
    }
  }, []);
  useEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect -- ถามสถานะหน้าต่างครั้งแรก คำตอบมาทีหลัง
    void refresh();
    const un = listen<BrowserState>("jav-browser", (e) => setSt(e.payload));
    return () => {
      void un.then((f) => f());
    };
  }, [refresh]);
  // ช่องลิงก์ตามแท็บที่เลือก ยกเว้นตอนกำลังพิมพ์
  useEffect(() => {
    if (!editing.current) setUrl(active?.url === "about:blank" ? "" : (active?.url ?? ""));
  }, [active?.url, st.active]);

  const run = async (f: () => Promise<unknown>) => {
    setErr("");
    try {
      await f();
    } catch (e) {
      setErr(String(e));
    }
  };
  const go = () => {
    editing.current = false;
    input.current?.blur();
    void run(() => browserApi.go(url));
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (e.ctrlKey && k === "t") {
        e.preventDefault();
        void run(() => browserApi.newTab());
      } else if (e.ctrlKey && k === "w") {
        e.preventDefault();
        if (st.active) void run(() => browserApi.closeTab(st.active));
      } else if (e.ctrlKey && k === "l") {
        e.preventDefault();
        input.current?.focus();
        input.current?.select();
      } else if (k === "f5") {
        e.preventDefault();
        void run(() => browserApi.reload());
      } else if (e.altKey && k === "arrowleft") {
        e.preventDefault();
        void run(() => browserApi.back());
      } else if (e.altKey && k === "arrowright") {
        e.preventDefault();
        void run(() => browserApi.forward());
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [st.active]);

  return (
    <div className="bbar" data-browser-bar style={{ height: BAR_H }}>
      <div className="bbar-tabs">
        {/* แท็บหดได้ถึง 40 จุด เกินกว่านั้นเลื่อนแถวแท็บด้วยล้อเมาส์ ปุ่มแท็บใหม่อยู่นอกแถวที่เลื่อน เห็นเสมอ */}
        <div
          className="bbar-tlist"
          role="tablist"
          aria-label="แท็บของหน้าต่างเว็บ"
          onWheel={(e) => {
            e.currentTarget.scrollLeft += e.deltaY;
          }}
        >
          {st.tabs.map((t) => (
            <div
              key={t.label}
              role="tab"
              aria-selected={t.label === st.active}
              className={"bbar-tab" + (t.label === st.active ? " on" : "") + (t.loading ? " loading" : "")}
              title={`${tabName(t)}\n${t.url}`}
              data-tab={t.label}
              onClick={() => void run(() => browserApi.switchTo(t.label))}
              onAuxClick={(e) => {
                if (e.button === 1) void run(() => browserApi.closeTab(t.label));
              }}
            >
              <span className="bbar-tname">{tabName(t)}</span>
              <button
                type="button"
                className="bbar-tx"
                aria-label={`ปิดแท็บ ${tabName(t)}`}
                title="ปิดแท็บ (Ctrl+W)"
                onClick={(e) => {
                  e.stopPropagation();
                  void run(() => browserApi.closeTab(t.label));
                }}
              >
                <IcClose size={11} />
              </button>
            </div>
          ))}
        </div>
        <button
          type="button"
          className="bbar-new"
          aria-label="แท็บใหม่"
          title="แท็บใหม่ (Ctrl+T)"
          data-browser-new
          onClick={() => void run(() => browserApi.newTab())}
        >
          <IcPlus size={14} />
        </button>
      </div>
      <div className="bbar-nav">
        <button
          type="button"
          className="btn btn-ghost btn-sm bbar-ib"
          aria-label="ย้อนกลับ"
          title="ย้อนกลับ (Alt+ลูกศรซ้าย)"
          data-browser-back
          onClick={() => void run(() => browserApi.back())}
        >
          <IbBack size={16} />
        </button>
        <button
          type="button"
          className="btn btn-ghost btn-sm bbar-ib"
          aria-label="ไปข้างหน้า"
          title="ไปข้างหน้า (Alt+ลูกศรขวา)"
          data-browser-forward
          onClick={() => void run(() => browserApi.forward())}
        >
          <IbNext size={16} />
        </button>
        <button
          type="button"
          className="btn btn-ghost btn-sm bbar-ib"
          aria-label="โหลดหน้านี้ใหม่"
          title="โหลดหน้านี้ใหม่ (F5)"
          data-browser-reload
          onClick={() => void run(() => browserApi.reload())}
        >
          <IcRefresh size={15} />
        </button>
        <button
          type="button"
          className="btn btn-ghost btn-sm bbar-ib"
          aria-label="เปิดหน้านี้ในเบราว์เซอร์จริง"
          title="เปิดหน้านี้ในเบราว์เซอร์จริงของเครื่อง"
          data-browser-external
          onClick={() => void run(() => browserApi.openExternal(active?.url))}
        >
          <IcExternal size={15} />
        </button>
        <ThaiInput
          inputRef={input}
          className="bbar-url"
          value={url}
          placeholder="พิมพ์ลิงก์แล้วกด Enter"
          label="ลิงก์ของหน้าเว็บ"
          inputProps={{ "data-browser-url": "" }}
          selectOnFocus
          onFocus={() => {
            editing.current = true;
          }}
          onBlur={() => {
            editing.current = false;
          }}
          onChange={setUrl}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              go();
            } else if (e.key === "Escape") {
              editing.current = false;
              setUrl(active?.url ?? "");
              e.currentTarget.blur();
            }
          }}
        />
        <button
          type="button"
          className={"btn btn-sm " + (url.trim() ? "btn-main" : "btn-wait")}
          aria-disabled={!url.trim() || undefined}
          title={url.trim() ? "เปิดลิงก์นี้ในแท็บที่เลือก" : "พิมพ์ลิงก์ก่อน"}
          data-browser-go
          onClick={() => {
            if (url.trim()) go();
          }}
        >
          ไป
        </button>
      </div>
      {/* ปุ่มอ่านทั้งหน้ากับลากกรอบของเรื่องที่เปิดมา อยู่ในหน้าต่างเว็บเลย ไม่ต้องสลับไปหน้าต่างโปรแกรม (BUGS ข้อ 584.12) */}
      <WebTools url={active?.url ?? ""} />
      {/* ลิงก์ที่ล็อกโดเมนกัน บอกว่าเว็บไหน ให้อนุญาตหรือเปิดในเบราว์เซอร์จริง ไม่กันเงียบ (AUDIT-2026-12-12 ข้อ 76 · BUGS ข้อ 464.7) */}
      {st.blocked ? (
        <div className="bbar-block" role="status" data-browser-blocked title={st.blocked.url}>
          <span className="bbar-block-t">
            {st.blocked.popup ? "กันหน้าต่างใหม่ไป" : "กันลิงก์ไป"} {st.blocked.host}
          </span>
          <button
            type="button"
            className="bbar-block-b"
            data-browser-allow
            title={`อนุญาต ${st.blocked.host} แล้วเปิดลิงก์นี้ในหน้าต่างเว็บ`}
            onClick={() => void run(() => browserApi.allowBlocked())}
          >
            อนุญาตเว็บนี้
          </button>
          <button
            type="button"
            className="bbar-block-b"
            data-browser-blocked-ext
            title="เปิดลิงก์นี้ในเบราว์เซอร์จริงของเครื่อง"
            onClick={() => void run(() => browserApi.openExternal())}
          >
            เปิดในเบราว์เซอร์
          </button>
          <button
            type="button"
            className="bbar-tx"
            aria-label="ปิดป้าย"
            title="ปิดป้าย"
            data-browser-blocked-x
            onClick={() => void run(() => browserApi.dismissBlocked())}
          >
            <IcClose size={11} />
          </button>
        </div>
      ) : (
        err && (
          <div className="bbar-err" role="alert" title={err} data-browser-err>
            {err}
          </div>
        )
      )}
    </div>
  );
}
