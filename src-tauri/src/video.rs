use crate::storage::Reply;
use tauri::{
    webview::NewWindowResponse, AppHandle, Manager, Url, WebviewUrl, WebviewWindowBuilder,
};

// The catalog URL has already passed links::checked. Search links are not videos.
pub fn is_video(url: &Url) -> bool {
    match url.host_str() {
        Some("www.bilibili.com") => url.path().starts_with("/video/"),
        Some("www.youtube.com") => url.path() == "/watch",
        _ => false,
    }
}

fn allowed(url: &Url, bili: bool) -> bool {
    url.scheme() == "https"
        && url.port().is_none()
        && url.username().is_empty()
        && url.password().is_none()
        && matches!(
            (bili, url.host_str()),
            (true, Some("www.bilibili.com" | "passport.bilibili.com"))
                | (
                    false,
                    Some("www.youtube.com" | "accounts.google.com" | "consent.youtube.com")
                )
        )
}

#[derive(serde::Deserialize, serde::Serialize)]
#[serde(rename_all = "lowercase")]
enum Rating {
    Helpful,
    Skip,
    Clear,
}

#[derive(serde::Deserialize, serde::Serialize)]
pub struct Sample {
    position: f64,
    duration: f64,
    rate: f64,
    playing: bool,
    part: u32,
    timestamp: f64,
    completed: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    rating: Option<Rating>,
    #[serde(skip_serializing)]
    leave: bool,
}

// Only send typed measurements and ratings to the invoking classroom. The remote page
// has neither the classroom key nor a command for writing course data.
fn track(app: AppHandle, label: String, progress: tauri::ipc::Channel<Sample>) {
    tauri::async_runtime::spawn(async move {
        while let Some(window) = app.get_webview_window(&label) {
            let channel = progress.clone();
            let owner = app.clone();
            let player = label.clone();
            let result = window.eval_with_callback("window.__otPlayback?.()", move |raw| {
                if let Ok(sample) = serde_json::from_str::<Sample>(&raw) {
                    let leave = sample.completed && sample.leave;
                    let _ = channel.send(sample);
                    if leave {
                        if let Some(view) = owner.get_webview_window(&player) {
                            let _ = view.close();
                        }
                        if let Some(main) = owner.get_webview_window("main") {
                            let _ = main.set_focus();
                        }
                    }
                }
            });
            if result.is_err() {
                break;
            }
            drop(window);
            tokio::time::sleep(std::time::Duration::from_secs(1)).await;
        }
    });
}

fn same_lesson(target: &Url, next: &Url) -> bool {
    let bili = target.host_str() == Some("www.bilibili.com");
    if !allowed(next, bili) {
        return false;
    }
    if next.host_str() != target.host_str() {
        return true; // platform sign-in
    }
    let parameter = if bili { "p" } else { "v" };
    let part = |url: &Url| {
        url.query_pairs()
            .find(|(name, _)| name == parameter)
            .map(|(_, value)| value.into_owned())
            .unwrap_or_else(|| if bili { "1".into() } else { String::new() })
    };
    next.path().trim_end_matches('/') == target.path().trim_end_matches('/')
        && part(target) == part(next)
}

pub fn open(
    app: &AppHandle,
    mut url: Url,
    progress: Option<tauri::ipc::Channel<Sample>>,
) -> Reply<()> {
    let bili = url.host_str() == Some("www.bilibili.com");
    url.query_pairs_mut().append_pair("autoplay", "0");
    let profile = app
        .path()
        .app_local_data_dir()
        .map_err(|e| e.to_string())?
        .join("video-profile");
    std::fs::create_dir_all(&profile).map_err(|e| e.to_string())?;
    let label = format!("video-{}", uuid::Uuid::new_v4());
    let target = url.clone();
    let handle = app.clone();
    let window = WebviewWindowBuilder::new(app, label.clone(), WebviewUrl::External(url))
        .title(if bili {
            "OwnTeacher · 哔哩哔哩"
        } else {
            "OwnTeacher · YouTube"
        })
        .on_document_title_changed(|window, title| {
            let _ = window.set_title(&format!("OwnTeacher 内置播放 · {title}"));
        })
        .inner_size(1056., 634.)
        .center()
        .data_directory(profile)
        .additional_browser_args("--autoplay-policy=no-user-gesture-required")
        .initialization_script(include_str!("video.js").replace(
            "\"__OT_SUCCESS_SVG__\"",
            &serde_json::to_string(include_str!("../../src/assets/success-check.svg")).unwrap(),
        ))
        .on_navigation(move |url| same_lesson(&target, url))
        .on_new_window(move |url, _| {
            // Keep sign-in redirects in the same restricted webview.
            if allowed(&url, bili) && !is_video(&url) {
                if let Some(player) = handle.get_webview_window(&label) {
                    let _ = player.navigate(url);
                }
            }
            NewWindowResponse::Deny
        })
        .build()
        .map_err(|e| format!("无法打开视频窗口：{e}"))?;
    if let Some(progress) = progress {
        track(app.clone(), window.label().to_owned(), progress);
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    fn url(s: &str) -> Url {
        Url::parse(s).unwrap()
    }

    #[test]
    fn keeps_original_part_and_allows_sign_in() {
        let target = url("https://www.bilibili.com/video/BV1yb41187WA/");
        assert!(same_lesson(&target, &target.join("?p=1").unwrap()));
        assert!(!same_lesson(&target, &target.join("?p=2").unwrap()));
        assert!(same_lesson(
            &target,
            &url("https://passport.bilibili.com/login")
        ));
        assert!(!same_lesson(&target, &url("https://www.bilibili.com/")));
        let yt = url("https://www.youtube.com/watch?v=one");
        assert!(!same_lesson(&yt, &yt.join("?v=two").unwrap()));
    }

    #[test]
    fn separate_playback_from_search() {
        assert!(is_video(&url(
            "https://www.bilibili.com/video/BV1yb41187WA/"
        )));
        assert!(is_video(&url(
            "https://www.youtube.com/watch?v=GUymRdqBglo"
        )));
        assert!(!is_video(&url(
            "https://www.youtube.com/results?search_query=x"
        )));
        assert!(!is_video(&url("https://search.bilibili.com/all?keyword=x")));
    }

    #[test]
    fn player_is_scoped_to_platform_and_sign_in() {
        assert!(allowed(&url("https://passport.bilibili.com/login"), true));
        assert!(allowed(&url("https://accounts.google.com/"), false));
        for s in [
            "http://www.bilibili.com/",
            "https://www.bilibili.com.example.org/",
            "https://accounts.google.com/",
            "https://tauri.localhost/",
            "file:///tmp/x",
        ] {
            assert!(!allowed(&url(s), true));
        }
    }
}
