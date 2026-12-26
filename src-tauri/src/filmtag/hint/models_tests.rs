use super::*;
use crate::app::testkit::TempDir;

fn put(folder: &Path, id: ModelId) {
    let folder = folder.join(id.folder());
    std::fs::create_dir_all(&folder).unwrap();
    std::fs::write(folder.join(id.model().main), "x").unwrap();
}

fn state(models: &Models, id: ModelId) -> Has {
    let shown = models.shown().models;
    shown.iter().find(|m| m.id == id).unwrap().state
}

#[test]
fn every_model_is_pinned_and_checked() {
    for model in &MODELS {
        assert_eq!(model.id.model().id, model.id, "ลำดับในตารางตรงกับชื่อ");
        for part in model.parts {
            assert!(part.url.starts_with("https://") && !part.url.contains("/main/"));
            assert!(part.sha256.len() == 64 && part.size > 0);
        }
    }
    let ids = MODELS.iter().map(|m| serde_json::to_value(m.id).unwrap());
    let ids: Vec<_> = ids.map(|id| id.as_str().unwrap().to_string()).collect();
    assert_eq!(
        ids,
        [
            "joytag",
            "whisper",
            "whisper-cpu",
            "anime",
            "kotoba",
            "sounds"
        ]
    );
    assert!(
        MODELS
            .iter()
            .all(|m| ids.iter().any(|id| id == m.id.folder()))
    );
}

#[test]
fn attached_first_then_own_and_only_own_can_go() {
    let dir = TempDir::new("hint-models");
    let (tools, folder) = (dir.path().join("tools"), dir.path().join("own"));
    let models = Models::new(tools.clone(), folder.clone());
    assert_eq!(state(&models, ModelId::Joytag), Has::None);
    assert!(
        models
            .need(ModelId::Joytag)
            .is_err_and(|why| why.contains("JoyTag"))
    );
    put(&tools, ModelId::Joytag);
    put(&folder, ModelId::Anime);
    assert_eq!(state(&models, ModelId::Joytag), Has::Attached);
    assert_eq!(state(&models, ModelId::Anime), Has::Have);
    assert!(models.forget(ModelId::Joytag).is_err());
    models.forget(ModelId::Anime).unwrap();
    assert_eq!(state(&models, ModelId::Anime), Has::None);
    // ลบซ้ำไม่เป็นไร
    models.forget(ModelId::Anime).unwrap();
}

#[test]
fn any_engine_is_better_than_none() {
    let dir = TempDir::new("hint-models");
    let models = Models::new(dir.path().join("tools"), dir.path().into());
    assert!(models.engine().is_err());
    put(dir.path(), ModelId::WhisperCpu);
    assert_eq!(models.engine().unwrap().1, ModelId::WhisperCpu);
}

#[test]
fn lining_up_skips_what_is_here_and_what_is_coming() {
    let dir = TempDir::new("hint-models");
    let models = Models::new(dir.path().join("tools"), dir.path().into());
    put(dir.path(), ModelId::Kotoba);
    assert!(!models.line_up(&[ModelId::Kotoba]).unwrap());
    assert!(models.line_up(&[ModelId::Sounds, ModelId::Sounds]).unwrap());
    assert!(
        !models
            .line_up(&[ModelId::Sounds, ModelId::WhisperCpu])
            .unwrap()
    );
    assert_eq!(
        models.getting.lock().unwrap().ids,
        [ModelId::Sounds, ModelId::WhisperCpu]
    );
    assert_eq!(state(&models, ModelId::Sounds), Has::Getting);
    assert!(models.forget(ModelId::Sounds).is_err(), "กำลังโหลดลบไม่ได้");
    // กดหยุดแล้วรายการว่าง ไม่ใช่ความผิดพลาด
    models.stop();
    let moves = std::cell::Cell::new(0);
    models
        .run(&Net::default(), &|| false, &|| moves.set(moves.get() + 1))
        .unwrap();
    assert_eq!(state(&models, ModelId::Sounds), Has::None);
    assert!(moves.get() > 0);
}
