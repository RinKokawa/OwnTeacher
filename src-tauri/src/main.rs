#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod harness;
mod links;
mod reader;
mod search;
mod storage;
mod updates;
mod video;
use harness::{Engine, Jobs};
use storage::{Lesson, Library, Reply};
use tauri::{Manager, State};

struct Access(String);
impl Access {
    fn verify(&self, key: &str) -> Reply<()> {
        if self.0 == key {
            Ok(())
        } else {
            Err("仅主窗口可访问课堂".into())
        }
    }
}

#[derive(serde::Serialize)]
struct Workspace {
    root: String,
    lessons: Vec<Lesson>,
    engines: Vec<Engine>,
}

#[tauri::command]
fn load_workspace(
    access: State<'_, Access>,
    key: String,
    db: State<'_, Library>,
) -> Reply<Workspace> {
    access.verify(&key)?;
    Ok(Workspace {
        root: db.0.to_string_lossy().into_owned(),
        lessons: db.list()?,
        engines: harness::engines(),
    })
}

#[tauri::command]
fn save_lesson(
    access: State<'_, Access>,
    key: String,
    db: State<'_, Library>,
    lesson: Lesson,
) -> Reply<()> {
    access.verify(&key)?;
    db.put(&lesson)
}

#[tauri::command]
fn set_trashed(
    access: State<'_, Access>,
    key: String,
    db: State<'_, Library>,
    id: String,
    deleted_at: Option<i64>,
) -> Reply<()> {
    access.verify(&key)?;
    db.set_trashed(&id, deleted_at)
}

#[tauri::command]
fn read_note(
    access: State<'_, Access>,
    key: String,
    db: State<'_, Library>,
    id: String,
) -> Reply<String> {
    access.verify(&key)?;
    db.note(&id)
}

#[tauri::command]
fn save_note(
    access: State<'_, Access>,
    key: String,
    db: State<'_, Library>,
    id: String,
    body: String,
) -> Reply<()> {
    access.verify(&key)?;
    db.save_note(&id, &body)
}

#[tauri::command]
async fn ask(
    access: State<'_, Access>,
    key: String,
    db: State<'_, Library>,
    jobs: State<'_, Jobs>,
    request: harness::Request,
) -> Reply<String> {
    access.verify(&key)?;
    jobs.run(&db, request).await
}

#[tauri::command]
async fn list_models(
    access: State<'_, Access>,
    key: String,
    provider: String,
    db: State<'_, Library>,
) -> Reply<Vec<String>> {
    access.verify(&key)?;
    harness::models(&provider, &db).await
}

#[tauri::command]
async fn check_updates(access: State<'_, Access>, key: String) -> Reply<Vec<updates::Report>> {
    access.verify(&key)?;
    updates::check().await
}

#[tauri::command]
fn open_release(
    access: State<'_, Access>,
    key: String,
    source: updates::Source,
    tag: String,
) -> Reply<()> {
    access.verify(&key)?;
    links::launch(source.page(&tag)?)
}

#[tauri::command]
async fn search_materials(
    access: State<'_, Access>,
    key: String,
    term: String,
    video: bool,
) -> Reply<Vec<search::Hit>> {
    access.verify(&key)?;
    search::search(&term, video).await
}

#[tauri::command]
fn open_material(
    access: State<'_, Access>,
    key: String,
    db: State<'_, Library>,
    id: String,
    unit: usize,
    url: String,
) -> Reply<()> {
    access.verify(&key)?;
    let lesson = db.get(storage::valid_id(&id)?)?;
    let saved = &lesson.units.get(unit).ok_or("找不到章节")?.recommendations;
    links::launch(links::saved_url(&url, saved)?)
}

#[tauri::command]
async fn play_video(
    app: tauri::AppHandle,
    access: State<'_, Access>,
    key: String,
    url: String,
    progress: tauri::ipc::Channel<video::Sample>,
) -> Reply<()> {
    access.verify(&key)?;
    let url = links::checked(&url)?;
    if !video::is_video(&url) {
        return Err("暂不支持此视频地址".into());
    }
    video::open(&app, url, Some(progress))
}

#[tauri::command]
async fn open_resource(
    app: tauri::AppHandle,
    access: State<'_, Access>,
    key: String,
    url: String,
) -> Reply<()> {
    access.verify(&key)?;
    links::open(&app, &url)
}

#[tauri::command]
fn window_action(
    access: State<'_, Access>,
    key: String,
    window: tauri::WebviewWindow,
    action: String,
) -> Reply<bool> {
    access.verify(&key)?;
    let maximized = window.is_maximized().map_err(|e| e.to_string())?;
    match action.as_str() {
        "drag" => window.start_dragging(),
        "minimize" => window.minimize(),
        "toggle" if maximized => window.unmaximize(),
        "toggle" => window.maximize(),
        "close" => window.close(),
        "state" => return Ok(maximized),
        _ => return Err("未知窗口操作".into()),
    }
    .map_err(|e| e.to_string())?;
    Ok(if action == "toggle" {
        !maximized
    } else {
        maximized
    })
}

#[tauri::command]
fn cancel(access: State<'_, Access>, key: String, jobs: State<'_, Jobs>, id: String) -> Reply<()> {
    access.verify(&key)?;
    jobs.cancel(&id);
    Ok(())
}

fn main() {
    // The key is delivered to the top frame only. An experiment never gets app privileges.
    let key = uuid::Uuid::new_v4().to_string();
    let init = format!(
        ";if (window.top === window.self) Object.defineProperty(window,'__OWNTEACHER_KEY__',{{value:'{key}'}});"
    );
    let context = tauri::generate_context!();
    #[cfg(debug_assertions)]
    let context = {
        let mut context = context;
        context.set_default_window_icon(Some(tauri::include_image!("../src/assets/book-dev.png")));
        context
    };
    tauri::Builder::default()
        .manage(Access(key))
        .manage(reader::Layouts::default())
        .manage(Jobs::default())
        .setup(move |app| {
            let data = std::env::var_os("OWNTEACHER_DATA_DIR")
                .map(std::path::PathBuf::from)
                .filter(|p| p.is_absolute())
                .unwrap_or(app.path().app_local_data_dir()?);
            app.manage(Library::open(data).map_err(std::io::Error::other)?);
            // Keep the classroom key out of every remote player window.
            tauri::WebviewWindowBuilder::from_config(app, &app.config().app.windows[0])?
                .initialization_script(init)
                .build()?;
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            load_workspace,
            save_lesson,
            set_trashed,
            read_note,
            save_note,
            ask,
            list_models,
            reader::open_reader,
            reader::reader_layout,
            reader::reader_action,
            play_video,
            open_resource,
            open_material,
            search_materials,
            check_updates,
            open_release,
            window_action,
            cancel
        ])
        .run(context)
        .expect("OwnTeacher 启动失败");
}
