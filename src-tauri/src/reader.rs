use crate::{links, storage::Reply, Access};
use std::sync::{
    atomic::{AtomicBool, Ordering},
    Arc, Mutex,
};
use tauri::{
    webview::{NewWindowResponse, WebviewBuilder},
    window::WindowBuilder,
    AppHandle, LogicalPosition, LogicalSize, Manager, Rect, State, Webview, WebviewUrl, Window,
    WindowEvent,
};

struct Layout(AtomicBool);

fn layout(window: &Window, collapsed: bool) -> tauri::Result<()> {
    let size = window
        .inner_size()?
        .to_logical::<f64>(window.scale_factor()?);
    let sidebar = if collapsed { 46.0 } else { 348.0 };
    let split = (size.width - sidebar).max(1.0);
    for view in window.webviews() {
        let (left, width) = if view.label().starts_with("tools-") {
            (split, sidebar)
        } else {
            (0.0, split)
        };
        view.set_bounds(Rect {
            position: LogicalPosition::new(left, 0.).into(),
            size: LogicalSize::new(width, size.height.max(1.)).into(),
        })?;
    }
    Ok(())
}

fn reader_id(view: &Webview) -> Reply<&str> {
    let id = view
        .label()
        .strip_prefix("tools-")
        .ok_or("仅阅读侧栏可用")?;
    if view.window().label() != format!("reader-{id}") {
        return Err("无效的阅读窗口".into());
    }
    Ok(id)
}

#[tauri::command]
pub async fn reader_layout(webview: Webview, collapsed: bool) -> Reply<()> {
    let id = reader_id(&webview)?;
    let layouts = webview.state::<Layouts>();
    let state = layouts
        .0
        .lock()
        .unwrap()
        .get(id)
        .cloned()
        .ok_or("窗口已关闭")?;
    state.0.store(collapsed, Ordering::Relaxed);
    layout(&webview.window(), collapsed).map_err(|e| e.to_string())
}

#[derive(Default)]
pub struct Layouts(Mutex<std::collections::HashMap<String, Arc<Layout>>>);

#[tauri::command]
pub async fn reader_action(webview: Webview, action: String) -> Reply<String> {
    let id = reader_id(&webview)?;
    let page = webview
        .app_handle()
        .get_webview(&format!("page-{id}"))
        .ok_or("页面已关闭")?;
    if !matches!(
        action.as_str(),
        "context" | "highlight" | "underline" | "undo" | "selection" | "back"
    ) {
        return Err("不支持的阅读操作".into());
    }
    let (tx, rx) = tokio::sync::oneshot::channel();
    let sender = Mutex::new(Some(tx));
    page.eval_with_callback(format!("window.__otRead?.('{action}')"), move |raw| {
        if let Some(tx) = sender.lock().unwrap().take() {
            let _ = tx.send(serde_json::from_str::<String>(&raw).ok());
        }
    })
    .map_err(|e| e.to_string())?;
    let text = tokio::time::timeout(std::time::Duration::from_secs(4), rx)
        .await
        .ok()
        .and_then(Result::ok)
        .flatten()
        .ok_or("页面尚未就绪，或不支持此类文档")?;
    Ok(text.chars().take(12000).collect())
}

#[tauri::command]
pub async fn open_reader(
    app: AppHandle,
    access: State<'_, Access>,
    key: String,
    url: String,
    id: String,
    course: String,
    unit: usize,
) -> Reply<()> {
    access.verify(&key)?;
    uuid::Uuid::parse_str(&id).map_err(|_| "无效的阅读窗口")?;
    let url = match links::checked(&url) {
        Ok(url) => url,
        Err(_) => {
            let lesson = app
                .state::<crate::Library>()
                .get(crate::storage::valid_id(&course)?)?;
            let saved = &lesson.units.get(unit).ok_or("找不到章节")?.recommendations;
            links::saved_url(&url, saved)?
        }
    };
    let origin = url.origin();
    let host = url.host_str().unwrap().to_owned();
    let page_id = format!("page-{id}");
    let handle = app.clone();
    let page = WebviewBuilder::new(page_id.clone(), WebviewUrl::External(url))
        .initialization_script(include_str!("reader.js"))
        .on_navigation(move |next| {
            next.host_str() == Some(&host) && crate::search::destination(next.as_str()).is_some()
        })
        .on_new_window(move |next, _| {
            if let Some(page) = handle.get_webview(&page_id) {
                if next.origin() == origin && crate::search::destination(next.as_str()).is_some() {
                    let _ = page.navigate(next);
                }
            }
            NewWindowResponse::Deny
        });
    let tools = WebviewBuilder::new(format!("tools-{id}"), WebviewUrl::App("index.html".into()))
        .initialization_script(format!("if(self===top) window.__OT_READER__='{id}';"))
        .on_navigation(|url| {
            matches!(
                url.host_str(),
                Some("tauri.localhost" | "localhost" | "127.0.0.1")
            )
        })
        .on_new_window(|_, _| NewWindowResponse::Deny);
    let window = WindowBuilder::new(&app, format!("reader-{id}"))
        .parent(&app.get_window("main").ok_or("课堂窗口已关闭")?)
        .map_err(|e| e.to_string())?
        .title("OwnTeacher · 阅读资料")
        .inner_size(1260., 810.)
        .min_inner_size(760., 480.)
        .center()
        .visible(false)
        .build()
        .map_err(|e| e.to_string())?;
    let setup = || -> tauri::Result<()> {
        window.add_child(
            page,
            LogicalPosition::new(0., 0.),
            LogicalSize::new(912., 810.),
        )?;
        window.add_child(
            tools,
            LogicalPosition::new(912., 0.),
            LogicalSize::new(348., 810.),
        )?;
        layout(&window, false)?;
        window.show()?;
        window.set_focus()
    };
    if let Err(e) = setup() {
        let _ = window.destroy();
        return Err(e.to_string());
    }
    let state = Arc::new(Layout(AtomicBool::new(false)));
    app.state::<Layouts>()
        .0
        .lock()
        .unwrap()
        .insert(id.clone(), state.clone());
    let (tx, rx) = tokio::sync::oneshot::channel();
    let sender = Mutex::new(Some(tx));
    let label = window.label().to_owned();
    window.on_window_event(move |event| match event {
        WindowEvent::Resized(_) | WindowEvent::ScaleFactorChanged { .. } => {
            if let Some(window) = app.get_window(&label) {
                let _ = layout(&window, state.0.load(Ordering::Relaxed));
            }
        }
        WindowEvent::Destroyed => {
            app.state::<Layouts>().0.lock().unwrap().remove(&id);
            if let Some(tx) = sender.lock().unwrap().take() {
                let _ = tx.send(());
            }
        }
        _ => {}
    });
    // Keep the classroom's scoped note/chat subscription alive only while this window exists.
    let _ = rx.await;
    Ok(())
}
