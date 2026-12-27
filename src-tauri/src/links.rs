use crate::storage::Reply;
use tauri::Url;
fn checked(value: &str) -> Reply<Url> {
    let url = Url::parse(value).map_err(|_| "无效的资料地址")?;
    if value.len() > 1800
        || url.scheme() != "https"
        || !url.username().is_empty()
        || url.password().is_some()
        || url.port().is_some()
        || !matches!(
            url.host_str(),
            Some(
                "www.bilibili.com"
                    | "search.bilibili.com"
                    | "www.youtube.com"
                    | "wordrabbit.jp"
                    | "www.samr.gov.cn"
                    | "www.court.gov.cn"
                    | "www.spp.gov.cn"
                    | "developer.mozilla.org"
                    | "docs.python.org"
                    | "www.bing.com"
                    | "www.cac.gov.cn"
                    | "www.irodori.jpf.go.jp"
                    | "zh.wikipedia.org"
                    | "en.wikipedia.org"
            )
        )
    {
        return Err("仅支持课堂资料站点".into());
    }
    Ok(url)
}
pub fn open(value: &str) -> Reply<()> {
    launch(checked(value)?)
}

pub fn open_saved(value: &str, saved: &serde_json::Value) -> Reply<()> {
    let exists = ["bili", "youtube"].iter().any(|channel| {
        saved[*channel]["links"]
            .as_array()
            .is_some_and(|rows| rows.iter().any(|row| row["url"].as_str() == Some(value)))
    });
    if !exists {
        return Err("请先保存本节资料".into());
    }
    launch(crate::search::destination(value).ok_or("不支持该资料地址")?)
}

pub(crate) fn launch(url: Url) -> Reply<()> {
    #[cfg(windows)]
    {
        use std::ptr::null;
        use windows_sys::Win32::UI::{Shell::ShellExecuteW, WindowsAndMessaging::SW_SHOWNORMAL};
        let wide: Vec<u16> = url.as_str().encode_utf16().chain([0]).collect();
        // SAFETY: a normalized HTTPS URL, terminated before the call. No shell or parameters.
        let result = unsafe {
            ShellExecuteW(
                std::ptr::null_mut(),
                windows_sys::core::w!("open"),
                wide.as_ptr(),
                null(),
                null(),
                SW_SHOWNORMAL,
            )
        };
        if (result as isize) <= 32 {
            return Err("无法打开默认浏览器".into());
        }
    }
    #[cfg(any(target_os = "ios", target_os = "android"))]
    {
        // Mobile cannot spawn a browser process; ask the system to open the link.
        tauri_plugin_opener::open_url(url.as_str(), None::<&str>).map_err(|e| e.to_string())?;
    }
    #[cfg(all(not(windows), not(any(target_os = "ios", target_os = "android"))))]
    {
        let app = if cfg!(target_os = "macos") {
            "open"
        } else {
            "xdg-open"
        };
        std::process::Command::new(app)
            .arg(url.as_str())
            .spawn()
            .map_err(|err| err.to_string())?;
    }
    Ok(())
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn only_catalog_sites() {
        assert!(open_saved("https://example.org/", &serde_json::json!({})).is_err());
        assert!(checked("https://wordrabbit.jp/grammar/").is_ok());
        assert!(checked("https://www.cac.gov.cn/2021-03/22/c_1617990997054277.htm").is_ok());
        assert!(checked("https://zh.wikipedia.org/?curid=12345").is_ok());
        assert!(checked("https://zh.wikipedia.org.example.org/").is_err());
        for value in [
            "http://wordrabbit.jp",
            "https://example.org/",
            "https://www.bilibili.com.example.org/",
        ] {
            assert!(checked(value).is_err())
        }
    }
}
