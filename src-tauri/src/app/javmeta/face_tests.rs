//! เทสตัวถอดผลของตัวหาใบหน้า (AUDIT-2026-12-12 ข้อ 74 · BUGS ข้อ 464.5 · face.rs)
//! วิธีถอดผลลองกับโมเดลจริงแล้วบนเครื่องคลาวด์ (รูป messi5 ของ OpenCV หน้าอยู่ราวจุด 227 ถึง 257 จาก 548 ตรงกับ python)
use super::*;

/// ผลของหนึ่งช่องที่ช่วงห่าง 32 แถว 3 คอลัมน์ 4 (ช่องที่ 3 × 20 + 4 = 64)
fn one_cell(score: f32) -> (Vec<f32>, Vec<f32>, Vec<f32>) {
    let n = 400;
    let mut cls = vec![0.0; n];
    let mut obj = vec![0.0; n];
    let mut bbox = vec![0.0; n * 4];
    cls[64] = score;
    obj[64] = score;
    // กึ่งกลางที่ช่อง (4.5, 3.5) × 32 = (144, 112) กว้างสูง e^1 × 32
    bbox[64 * 4] = 0.5;
    bbox[64 * 4 + 1] = 0.5;
    bbox[64 * 4 + 2] = 1.0;
    bbox[64 * 4 + 3] = 1.0;
    (cls, obj, bbox)
}

#[test]
fn decodes_cell_to_image_pixels() {
    let (c, o, b) = one_cell(0.9);
    let f = decode(
        &[Level {
            stride: 32,
            cls: &c,
            obj: &o,
            bbox: &b,
        }],
        0.5,
        MIN_SCORE,
    );
    assert_eq!(f.len(), 1);
    let w = 1f32.exp() * 32.0;
    assert!(
        (f[0].w - w / 0.5).abs() < 0.01,
        "ย้อนกลับจากภาพ 640 เป็นรูปจริงด้วยการหาร {f:?}"
    );
    assert!((f[0].x - (144.0 - w / 2.0) / 0.5).abs() < 0.01, "{f:?}");
    assert!((f[0].y - (112.0 - w / 2.0) / 0.5).abs() < 0.01, "{f:?}");
    assert!(
        (f[0].score - 0.9).abs() < 1e-5,
        "คะแนนคือรากที่สองของ cls คูณ obj"
    );
}

#[test]
fn low_score_dropped() {
    let (c, o, b) = one_cell(0.5);
    assert!(
        decode(
            &[Level {
                stride: 32,
                cls: &c,
                obj: &o,
                bbox: &b
            }],
            1.0,
            MIN_SCORE
        )
        .is_empty()
    );
}

#[test]
fn overlapping_boxes_keep_best() {
    let a = Face {
        score: 0.9,
        x: 0.0,
        y: 0.0,
        w: 100.0,
        h: 100.0,
    };
    let b = Face {
        score: 0.8,
        x: 10.0,
        y: 10.0,
        w: 100.0,
        h: 100.0,
    };
    let c = Face {
        score: 0.7,
        x: 500.0,
        y: 0.0,
        w: 50.0,
        h: 50.0,
    };
    let k = nms(vec![b, c, a], 0.3);
    assert_eq!(k.len(), 2);
    assert_eq!(k[0].score, 0.9);
}

#[test]
fn biggest_face_wins_and_tiny_faces_ignored() {
    let big = Face {
        score: 0.7,
        x: 600.0,
        y: 50.0,
        w: 120.0,
        h: 150.0,
    };
    let small = Face {
        score: 0.95,
        x: 100.0,
        y: 50.0,
        w: 40.0,
        h: 50.0,
    };
    let tiny = Face {
        score: 0.99,
        x: 10.0,
        y: 10.0,
        w: 8.0,
        h: 10.0,
    };
    let c = main_center(&[small, tiny, big], 800.0, 538.0).unwrap_or_default();
    assert!((c - 0.825).abs() < 1e-4, "หน้าใหญ่สุดคือนักแสดงบนปกหน้า {c}");
    assert_eq!(
        main_center(&[tiny], 800.0, 538.0),
        None,
        "หน้าเล็กกว่า 3 เปอร์เซ็นต์ของความสูงไม่นับ"
    );
}

#[test]
fn window_centers_and_clamps() {
    assert!((window_for(0.5, 0.4) - 0.3).abs() < 1e-6);
    assert!(window_for(0.05, 0.4).abs() < 1e-6, "ชนขอบซ้าย");
    assert!((window_for(0.95, 0.4) - 0.6).abs() < 1e-6, "ชนขอบขวา");
}

/// ข้อ 548 ช่วงห่างกว้างกว่าภาพไม่หารศูนย์ · อัตราย่อเพี้ยนไม่ถอด · คะแนนหรือกรอบเป็น NaN ไม่ออกมาเป็นหน้า
#[test]
fn decode_survives_bad_stride_scale_and_nan() {
    let (cls, obj, bbox) = one_cell(0.9);
    let wide = [Level {
        stride: SIDE * 2,
        cls: &cls,
        obj: &obj,
        bbox: &bbox,
    }];
    assert!(decode(&wide, 1.0, 0.5).is_empty(), "ช่วงห่างเกินภาพข้ามไม่พัง");
    let ok = [Level {
        stride: 32,
        cls: &cls,
        obj: &obj,
        bbox: &bbox,
    }];
    assert!(decode(&ok, f32::NAN, 0.5).is_empty());
    assert!(decode(&ok, f32::INFINITY, 0.5).is_empty());
    assert_eq!(decode(&ok, 1.0, 0.5).len(), 1, "ค่าปกติยังถอดได้");
    let (mut c2, o2, b2) = one_cell(0.9);
    c2[64] = f32::NAN;
    assert!(
        decode(
            &[Level {
                stride: 32,
                cls: &c2,
                obj: &o2,
                bbox: &b2
            }],
            1.0,
            0.5
        )
        .is_empty(),
        "คะแนน NaN ไม่ผ่าน"
    );
    let (c3, mut o3, b3) = one_cell(0.9);
    o3[64] = f32::NAN;
    assert!(
        decode(
            &[Level {
                stride: 32,
                cls: &c3,
                obj: &o3,
                bbox: &b3
            }],
            1.0,
            0.5
        )
        .is_empty()
    );
    let (c4, o4, mut b4) = one_cell(0.9);
    b4[64 * 4 + 2] = f32::NAN;
    assert!(
        decode(
            &[Level {
                stride: 32,
                cls: &c4,
                obj: &o4,
                bbox: &b4
            }],
            1.0,
            0.5
        )
        .is_empty(),
        "กรอบ NaN ไม่ออก"
    );
    assert_eq!(main_center(&[], f32::NAN, 100.0), None);
    assert_eq!(main_center(&[], 100.0, 0.0), None);
}
