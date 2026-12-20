//! เทสคิวชุดแสดงซับกับการแก้ชุดที่ถอดไม่ทัน (BUGS ข้อ 168) · ไม่ต้องใช้ ffmpeg สร้างภาพเองแล้วอ่านไฟล์ที่เขียนกลับ
use super::*;

const W: u16 = 1920;
const H: u16 = 1080;
const S: u32 = 90_000;

/// ภาพซับหนึ่งแถบ กว้างเต็มจอ ที่ตำแหน่ง y
fn img(y: u16) -> Image {
    Image {
        palette: vec![[0, 0, 0, 0], [255, 255, 255, 255]],
        objs: vec![Obj {
            x: 0,
            y,
            w: W,
            h: 100,
            px: vec![1; W as usize * 100],
        }],
        colors: 2,
        merged: false,
        spread: vec![0, 0],
    }
}
fn win(y: u16) -> Vec<(u16, u16, u16, u16)> {
    vec![(0, y, W, 100)]
}
fn show(pts: u32, state: u8, epoch: u32, y: u16) -> Pend {
    Pend::new(
        pts,
        state,
        epoch,
        win(y),
        Body::Show {
            img: img(y),
            pal_ver: 0,
            obj_ver: 0,
        },
    )
}
fn clear(pts: u32, epoch: u32, y: u16) -> Pend {
    Pend::new(pts, NORMAL, epoch, win(y), Body::Clear)
}
fn pal(pts: u32, epoch: u32, y: u16, a: u8) -> Pend {
    Pend::new(
        pts,
        NORMAL,
        epoch,
        win(y),
        Body::Pal {
            img: outline(&img(y)),
            pal: vec![[0, 0, 0, 0], [255, 255, 255, a]],
            pal_ver: a,
        },
    )
}

/// ชุดแสดงที่อ่านจากไฟล์ (PTS, DTS, สถานะ, ธงเปลี่ยนจานสี, กรอบใน WDS)
#[derive(Debug)]
struct Set {
    pts: u32,
    dts: u32,
    state: u8,
    pal: bool,
    wins: Vec<(u16, u16, u16, u16)>,
}
fn read(b: &[u8]) -> Vec<Set> {
    let mut out: Vec<Set> = vec![];
    let mut i = 0;
    while i + 13 <= b.len() {
        assert_eq!(&b[i..i + 2], b"PG");
        let be32 = |o: usize| u32::from_be_bytes(b[o..o + 4].try_into().unwrap());
        let (pts, dts, kind) = (be32(i + 2), be32(i + 6), b[i + 10]);
        let n = u16::from_be_bytes([b[i + 11], b[i + 12]]) as usize;
        let d = &b[i + 13..i + 13 + n];
        match kind {
            0x16 => out.push(Set {
                pts,
                dts,
                state: d[7],
                pal: d[8] & 0x80 != 0,
                wins: vec![],
            }),
            0x17 => {
                let s = out.last_mut().unwrap();
                for k in 0..d[0] as usize {
                    let o = 1 + k * 9;
                    let g = |p: usize| u16::from_be_bytes([d[o + p], d[o + p + 1]]);
                    s.wins.push((g(1), g(3), g(5), g(7)));
                }
            }
            _ => {}
        }
        i += 13 + n;
    }
    out
}
fn run(sets: Vec<Pend>) -> (Vec<Set>, PlanStats) {
    let mut p = Planner::new(W, H, 0x10, true, 255);
    let mut out = vec![];
    for s in sets {
        p.push(s, &mut out).unwrap();
    }
    p.finish(&mut out).unwrap();
    (read(&out), p.st.clone())
}
/// ทุกชุดเริ่มถอดก่อนเวลาแสดง เวลาเริ่มถอดเพิ่มขึ้นเสมอ และไม่ห่างเวลาแสดงเกินหนึ่งวินาที
fn timeline_ok(v: &[Set]) {
    for (i, s) in v.iter().enumerate() {
        assert!(
            s.dts < s.pts && s.pts - s.dts < S,
            "ชุดที่ {i} DTS {} PTS {}",
            s.dts,
            s.pts
        );
        if i > 0 {
            assert!(
                s.dts > v[i - 1].dts,
                "DTS ต้องเพิ่มขึ้น ชุดที่ {i} {} ก่อนหน้า {}",
                s.dts,
                v[i - 1].dts
            );
        }
    }
}

/// สูตรเวลาถอดแบบจำลองตัวถอด (doc/codec.md ของ SUPer) ตัวถอดภาพกับตัววาดทำงานคู่ขนาน
#[test]
fn decode_ticks_follow_hdmv_model() {
    // ภาพ 1920 × 100 ถอด 192,000 ไบต์ที่ 16 ล้านไบต์ต่อวินาที = 1,080 หน่วย วาดกรอบเท่ากันที่ 32 ล้าน = 540 หน่วย
    assert_eq!(
        decode_ticks(ACQUISITION, W, H, &[(W, 100, 0)], &win(900)),
        1080 + 540
    );
    // เริ่ม epoch ล้างทั้งจอ 5,832 หน่วย ถอดภาพไปพร้อมกัน แล้ววาด · ไม่ใช่ผลบวกทั้งหมด
    assert_eq!(
        decode_ticks(EPOCH_START, W, H, &[(W, 100, 0)], &win(900)),
        5832 + 540
    );
    // สองภาพสองกรอบ f = max(Wd, D0) + C0 แล้ว max(f, D0 + D1) + C1
    let two = vec![(0, 100, W, 100), (0, 900, W, 100)];
    assert_eq!(
        decode_ticks(ACQUISITION, W, H, &[(W, 100, 0), (W, 100, 1)], &two),
        2160 + 540
    );
    // ชุดล้างจอ ล้างเฉพาะกรอบที่ไม่มีภาพ
    assert_eq!(decode_ticks(NORMAL, W, H, &[], &two), 1080);
    assert_eq!(decode_ticks(EPOCH_START, W, H, &[], &[]), 5832);
    assert_eq!(decode_ticks(ACQUISITION, W, H, &[], &[]), 0);
}

/// บรรทัดที่ขึ้นจอสั้นกว่าเวลาถอดของบรรทัดถัดไป ถูกทิ้ง บรรทัดถัดไปถอดทัน (เดิมเขียนทั้งสองชุดแล้วนับว่าถอดไม่ทัน)
#[test]
fn short_set_blocking_next_is_dropped() {
    let (v, st) = run(vec![
        show(S, EPOCH_START, 1, 900),
        show(S + 900, EPOCH_START, 2, 100),
        clear(3 * S, 2, 100),
    ]);
    assert_eq!(st.dropped, 1, "{st:?}");
    assert_eq!(st.late, 0, "{st:?}");
    assert_eq!(v.len(), 2, "{v:?}");
    assert_eq!((v[0].pts, v[0].state), (S + 900, EPOCH_START));
    timeline_ok(&v);
}

/// บรรทัดที่ห่างกันพอ ไม่ทิ้งอะไร
#[test]
fn spaced_sets_are_kept() {
    let (v, st) = run(vec![
        show(S, EPOCH_START, 1, 900),
        clear(2 * S, 1, 900),
        show(3 * S, EPOCH_START, 2, 100),
        clear(4 * S, 2, 100),
    ]);
    assert_eq!(
        (st.dropped, st.late, st.promoted, v.len()),
        (0, 0, 0, 4),
        "{st:?}"
    );
    timeline_ok(&v);
}

/// ทิ้งชุดเริ่ม epoch ไปแล้ว ชุดจุดเริ่มอ่านถัดไปใน epoch นั้นเลื่อนขึ้นเป็นชุดเริ่ม epoch (Epoch Start squeeze)
#[test]
fn acquisition_after_dropped_epoch_start_is_promoted() {
    let (v, st) = run(vec![
        show(S, EPOCH_START, 1, 900),
        clear(2 * S, 1, 900),
        show(3 * S, EPOCH_START, 2, 100),
        show(3 * S + 450, ACQUISITION, 2, 100),
    ]);
    assert_eq!((st.dropped, st.promoted, st.late), (1, 1, 0), "{st:?}");
    let last = v.last().unwrap();
    assert_eq!((last.pts, last.state), (3 * S + 450, EPOCH_START), "{v:?}");
    timeline_ok(&v);
}

/// ชุดล้างจอที่ epoch ของตัวเองถูกทิ้ง ล้างกรอบของบรรทัดที่ยังขึ้นอยู่แทน
#[test]
fn clear_uses_windows_of_line_still_shown() {
    let (v, st) = run(vec![
        show(S, EPOCH_START, 1, 900),
        show(3 * S, EPOCH_START, 2, 100),
        clear(3 * S + 300, 2, 100),
    ]);
    assert_eq!(st.dropped, 1, "{st:?}");
    assert_eq!(v.len(), 2, "{v:?}");
    assert_eq!(v[1].wins, win(900), "ล้างกรอบของบรรทัดล่างที่ยังขึ้นอยู่ {v:?}");
    timeline_ok(&v);
}

/// ทิ้งบรรทัดแล้วไม่มีอะไรขึ้นจอ ชุดล้างจอที่ตามมาไม่ต้องเขียน
#[test]
fn clear_with_nothing_shown_is_skipped() {
    let (v, st) = run(vec![
        show(S / 2, EPOCH_START, 1, 900),
        clear(S, 1, 900),
        show(2 * S, EPOCH_START, 2, 100),
        clear(2 * S + 300, 2, 100),
    ]);
    assert_eq!(st.dropped, 1, "{st:?}");
    assert_eq!(v.len(), 2, "{v:?}");
    timeline_ok(&v);
}

/// ภาพเฟดที่เปลี่ยนแค่จานสีระหว่างบรรทัดถัดไปถอด เก็บไว้ ขยับเวลาเริ่มถอดให้ก่อนบรรทัดถัดไป · พักได้ไม่เกิน 8 ชุด
#[test]
fn palette_updates_in_decode_window_are_kept_and_retimed() {
    let f = 1501; // ราว 60 ภาพต่อวินาที
    let mut sets = vec![show(S, EPOCH_START, 1, 900)];
    for k in 1..=40u32 {
        sets.push(pal(S + k * f, 1, 900, 255 - k as u8));
    }
    let next = S + 40 * f + 600;
    sets.push(show(next, ACQUISITION, 1, 900));
    let (v, st) = run(sets);
    assert_eq!(st.late, 0, "{st:?}");
    assert_eq!(st.promoted, 0);
    let pals = v.iter().filter(|s| s.pal).count();
    assert!(
        (33..=40).contains(&pals),
        "เก็บชุดเปลี่ยนจานสีเกือบครบ ได้ {pals} {st:?}"
    );
    let k = v.iter().position(|s| s.pts == next).unwrap();
    let waiting = v[..k].iter().filter(|s| s.pts > v[k].dts).count();
    assert!(waiting < 8, "ชุดที่รอแสดงตอนบรรทัดถัดไปเริ่มถอด {waiting} ชุด");
    timeline_ok(&v);
}

/// ซับที่เปลี่ยนภาพทุกเฟรม (ตัวอักษรวิ่ง) ที่ 24 ภาพต่อวินาที ภาพละ 1920 × 100 ถอดทันทุกภาพ ไม่ทิ้ง
#[test]
fn moving_text_at_film_rate_keeps_every_frame() {
    let f = 3754;
    let mut sets = vec![show(S, EPOCH_START, 1, 900)];
    for k in 1..48u32 {
        sets.push(show(S + k * f, ACQUISITION, 1, 900));
    }
    let (v, st) = run(sets);
    assert_eq!((st.dropped, st.late, v.len()), (0, 0, 48), "{st:?}");
    timeline_ok(&v);
}

/// ซับเริ่มก่อนเวลาที่ต้องใช้ถอด (ต้นเรื่อง) ถอดไม่ทันจริง นับไว้บอกผู้ใช้
#[test]
fn set_at_start_of_file_counts_as_late() {
    let (v, st) = run(vec![show(1000, EPOCH_START, 1, 900)]);
    assert_eq!((st.late, v.len()), (1, 1), "{st:?}");
}

/// ยอดสรุปที่บอกผู้ใช้ตอนส่งออก นับจากชุดที่เขียนลงไฟล์จริงทุกช่อง · เลขชุดในไฟล์เดินทีละหนึ่ง (BUGS ข้อ 840.6)
#[test]
fn stats_count_what_was_written() {
    let fancy = |pts: u32, state: u8, colors: usize, merged: bool| {
        let img = Image {
            colors,
            merged,
            ..img(900)
        };
        Pend::new(
            pts,
            state,
            1,
            win(900),
            Body::Show {
                img,
                pal_ver: 0,
                obj_ver: 0,
            },
        )
    };
    let mut p = Planner::new(W, H, 0x10, true, 255);
    let mut out = vec![];
    let sets = [
        fancy(S, EPOCH_START, 300, true),
        fancy(2 * S, ACQUISITION, 255, false),
        pal(3 * S, 1, 900, 200),
        pal(4 * S, 1, 900, 100),
        fancy(5 * S, ACQUISITION, 400, true),
        clear(6 * S, 1, 900),
    ];
    for s in sets {
        p.push(s, &mut out).unwrap();
    }
    p.finish(&mut out).unwrap();
    let want = PlanStats {
        images: 5,
        pal_updates: 2,
        reused: 2,
        reduced: 2,
        merged: 2,
        max_colors: 400,
        ..Default::default()
    };
    assert_eq!(p.st, want);
    // เลขชุดอยู่ไบต์ที่ 5 ถึง 6 ของส่วน PCS
    let mut comps = vec![];
    let mut i = 0;
    while i + 13 <= out.len() {
        if out[i + 10] == 0x16 {
            comps.push(u16::from_be_bytes([out[i + 18], out[i + 19]]));
        }
        i += 13 + u16::from_be_bytes([out[i + 11], out[i + 12]]) as usize;
    }
    assert_eq!(comps, [0, 1, 2, 3, 4, 5]);
}

/// ภาพฐานของชุดเปลี่ยนจานสีเก็บตำแหน่งกับขนาดครบ ทิ้งแค่จุดภาพ
#[test]
fn outline_keeps_place_and_size() {
    let o = outline(&img(900));
    assert_eq!(o.objs.len(), 1);
    assert_eq!(
        (
            o.objs[0].x,
            o.objs[0].y,
            o.objs[0].w,
            o.objs[0].h,
            o.objs[0].px.len()
        ),
        (0, 900, W, 100, 0)
    );
}

/// ชุดเปลี่ยนจานสีเริ่มถอดก่อนเวลาแสดงเท่าเวลาวาดกรอบ ต่อจากชุดก่อนหน้า · แสดงพร้อมหรือก่อนชุดก่อนหน้าเริ่มถอดไม่ทัน ทิ้งทีละชุด
#[test]
fn palette_update_timing_is_exact() {
    let (v, st) = run(vec![
        show(S, EPOCH_START, 1, 900),
        pal(2 * S, 1, 900, 200),
        pal(2 * S + 100, 1, 900, 150),
        pal(2 * S + 101, 1, 900, 100),
    ]);
    let d = 2 * S - 540;
    assert_eq!(
        v.iter().map(|s| (s.pts, s.dts)).collect::<Vec<_>>(),
        [
            (S, S - 5832 - 540),
            (2 * S, d),
            (2 * S + 100, d + 100),
            (2 * S + 101, d + 101)
        ]
    );
    assert_eq!((st.dropped, st.late), (0, 0), "{st:?}");
    // แสดงห่างจากตอนที่ชุดก่อนเริ่มถอดแค่หนึ่งจังหวะ ไม่มีที่ให้ถอด
    let (v, st) = run(vec![
        show(S, EPOCH_START, 1, 900),
        pal(S - 6371, 1, 900, 200),
        pal(S - 6370, 1, 900, 150),
        pal(S - 6371, 1, 900, 99),
    ]);
    assert_eq!((v.len(), st.dropped), (2, 2), "{v:?} {st:?}");
    assert_eq!(v[1].dts, S - 6371);
}

/// ขอบพอดีของการขวาง · ชุดก่อนขึ้นจอตรงจังหวะที่ชุดถัดไปเริ่มถอดยังทัน ช้าไปหนึ่งจังหวะถูกทิ้ง
#[test]
fn blocking_edge_is_exact() {
    let need = 5832 + 540;
    let (v, st) = run(vec![
        show(S, EPOCH_START, 1, 900),
        show(S + need, EPOCH_START, 2, 100),
    ]);
    assert_eq!((v.len(), st.dropped, st.late), (2, 0, 0), "{st:?}");
    let (v, st) = run(vec![
        show(S, EPOCH_START, 1, 900),
        show(S + need - 1, EPOCH_START, 2, 100),
    ]);
    assert_eq!((v.len(), st.dropped, st.late), (1, 1, 0), "{st:?}");
    // ชุดแรกของเรื่องมีเวลาถอดพอดีไม่นับว่าช้า ขาดไปหนึ่งจังหวะนับ
    assert_eq!(run(vec![show(need, EPOCH_START, 1, 900)]).1.late, 0);
    assert_eq!(run(vec![show(need - 1, EPOCH_START, 1, 900)]).1.late, 1);
}

/// ชุดเปลี่ยนจานสีที่อัดอยู่ในช่วงที่บรรทัดถัดไปถอด เวลาเริ่มถอดใหม่เรียงติดกันทีละจังหวะ ที่เกินแปดชุดทิ้งจากท้าย
#[test]
fn squeezed_palettes_are_packed_before_next_line() {
    let mut sets = vec![show(S, EPOCH_START, 1, 900)];
    let next = 2 * S;
    let want = next - (1080 + 540);
    // ชุดเปลี่ยนจานสีสิบชุดขึ้นจอหลังบรรทัดถัดไปเริ่มถอดแล้วทั้งหมด
    for k in 1..=10u32 {
        sets.push(pal(want + k * 100, 1, 900, 255 - k as u8));
    }
    sets.push(show(next, ACQUISITION, 1, 900));
    let (v, st) = run(sets);
    let first = S - 5832 - 540;
    let mut expect: Vec<(u32, u32)> = vec![(S, first)];
    expect.extend((1..=7u32).map(|k| (want + k * 100, first + k)));
    expect.push((next, want));
    assert_eq!(v.iter().map(|s| (s.pts, s.dts)).collect::<Vec<_>>(), expect);
    assert_eq!((st.dropped, st.late), (3, 0), "{st:?}");
}

/// ทิ้งเฉพาะตัวที่ขวาง บรรทัดก่อนหน้าที่ยังรอเขียนอยู่ในคิวไม่โดนนับด้วย
#[test]
fn drop_count_ignores_earlier_lines_in_queue() {
    let (v, st) = run(vec![
        show(S, EPOCH_START, 1, 900),
        show(S + 7000, EPOCH_START, 2, 100),
        show(S + 7900, EPOCH_START, 3, 500),
    ]);
    assert_eq!(
        (v.iter().map(|s| s.pts).collect::<Vec<_>>(), st.dropped),
        (vec![S, S + 7900], 1),
        "{st:?}"
    );
}

/// ชุดเปลี่ยนจานสีที่ขึ้นจอตรงจังหวะที่บรรทัดถัดไปเริ่มถอดพอดี ไม่ถูกขยับเวลา
#[test]
fn palette_shown_exactly_at_decode_start_is_not_moved() {
    let next = 2 * S;
    let want = next - (1080 + 540);
    let (v, _) = run(vec![
        show(S, EPOCH_START, 1, 900),
        pal(want, 1, 900, 200),
        show(next, ACQUISITION, 1, 900),
    ]);
    assert_eq!((v[1].pts, v[1].dts), (want, want - 540), "{v:?}");
}
