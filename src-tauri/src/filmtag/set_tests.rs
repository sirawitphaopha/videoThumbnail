use super::*;
use crate::app::store::{Settings, SettingsStore};

#[test]
fn an_old_settings_file_opens_with_the_defaults() {
    let mut json = serde_json::to_value(Settings::default()).unwrap();
    assert_eq!(json["filmTag"]["cell"], 20, "หน้าจออ่านช่องนี้");
    json.as_object_mut().unwrap().remove("filmTag");
    let old: Settings = serde_json::from_value(json).unwrap();
    assert_eq!(old.film_tag, TagSet::default());
}

#[test]
fn a_broken_value_goes_back_to_the_default_and_a_good_one_stays() {
    let set = |cell, size: &str, art: &str| TagSet {
        cell,
        size: size.into(),
        art: art.into(),
    };
    assert_eq!(set(0, "x", "x").sanitized(), TagSet::default());
    assert_eq!(set(7, "l", "video").sanitized(), set(20, "l", "video"));
    for good in [set(5, "s", "drawing"), set(60, "l", "video")] {
        assert_eq!(good.clone().sanitized(), good);
    }
}

#[test]
fn saving_the_settings_checks_this_part_too() {
    let home = std::env::temp_dir().join(format!("แท็กฉาก-ค่าตั้ง-{}", std::process::id()));
    std::fs::create_dir_all(&home).unwrap();
    let store = SettingsStore::load(home.join("settings.json"));
    let mut all = Settings::default();
    all.film_tag.cell = 0;
    all.film_tag.size = "l".into();
    store.save(&all).unwrap();
    let back = SettingsStore::load(home.join("settings.json"));
    let got = back.current.lock().unwrap().film_tag.clone();
    std::fs::remove_dir_all(&home).unwrap();
    assert_eq!((got.cell, got.size.as_str()), (20, "l"));
}
