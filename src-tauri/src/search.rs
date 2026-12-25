use crate::storage::Reply;
use regex::Regex;
use std::time::Duration;
use tauri::Url;

#[derive(serde::Serialize, Debug)]
pub struct Hit {
    title: String,
    url: String,
    kind: &'static str,
}

// Only public HTTPS destinations. Search never fetches the returned pages.
pub fn destination(value: &str) -> Option<Url> {
    let u = Url::parse(value).ok()?;
    let host = u.domain()?;
    if value.len() > 1800
        || u.scheme() != "https"
        || !host.contains('.')
        || !u.username().is_empty()
        || u.password().is_some()
        || u.port().is_some()
        || host.ends_with('.')
        || [
            ".local",
            ".localhost",
            ".internal",
            ".lan",
            ".home",
            ".invalid",
        ]
        .iter()
        .any(|suffix| host.ends_with(suffix))
        || host == "so.com"
        || host.ends_with(".so.com")
    {
        return None;
    }
    Some(u)
}
fn decode(s: &str) -> String {
    s.replace("&quot;", "\"")
        .replace("&#39;", "'")
        .replace("&nbsp;", " ")
        .replace("&lt;", "<")
        .replace("&gt;", ">")
        .replace("&amp;", "&")
}
fn parse(html: &str, video: bool) -> Vec<Hit> {
    // Only extract a direct destination and its own result heading, never scripts or redirects.
    let pattern = if video {
        r#"(?s)<a\s+[^>]*?href="(?:https:)?//www\.bilibili\.com/video/(BV[a-zA-Z0-9]{10})/?"[^>]*>\s*<h3\b[^>]*>(.*?)</h3>"#
    } else {
        r#"(?s)<h3\b[^>]*class="res-title[^"]*"[^>]*>\s*<a\s+[^>]*?data-mdurl="(https://[^"]+)"[^>]*>(.*?)</a>"#
    };
    let tags = Regex::new("<[^>]*>").unwrap();
    Regex::new(pattern)
        .unwrap()
        .captures_iter(html)
        .take(40)
        .filter_map(|c| {
            let url = if video {
                format!("https://www.bilibili.com/video/{}/", &c[1])
            } else {
                destination(&decode(&c[1]))?.to_string()
            };
            let title: String = decode(&tags.replace_all(&c[2], ""))
                .split_whitespace()
                .collect::<Vec<_>>()
                .join(" ")
                .chars()
                .take(150)
                .collect();
            if title.is_empty() {
                return None;
            }
            Some(Hit {
                title,
                url,
                kind: if video { "哔哩哔哩" } else { "网页" },
            })
        })
        .collect()
}

pub async fn search(term: &str, video: bool) -> Reply<Vec<Hit>> {
    if term.trim().is_empty() || term.chars().count() > 80 || term.chars().any(char::is_control) {
        return Err("关键词无效".into());
    }
    let (endpoint, param) = if video {
        ("https://search.bilibili.com/all", "keyword")
    } else {
        ("https://www.so.com/s", "q")
    };
    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(8))
        .redirect(reqwest::redirect::Policy::none())
        .user_agent(concat!("OwnTeacher/", env!("CARGO_PKG_VERSION")))
        .build()
        .map_err(|_| "无法初始化检索")?;
    let mut response = client
        .get(endpoint)
        .query(&[(param, term)])
        .send()
        .await
        .map_err(|_| "连接超时或不可用")?;
    if response.status() != reqwest::StatusCode::OK {
        return Err(format!("检索服务返回 {}", response.status()));
    }
    let mut bytes = Vec::new();
    while let Some(chunk) = response.chunk().await.map_err(|_| "读取失败")? {
        if bytes.len() + chunk.len() > 3_000_000 {
            return Err("检索响应过大".into());
        }
        bytes.extend_from_slice(&chunk);
    }
    let page = String::from_utf8_lossy(&bytes);
    let results = parse(&page, video);
    if results.is_empty()
        && !["没有找到", "未找到", "没有相关", "无相关", "暂无数据"]
            .iter()
            .any(|s| page.contains(s))
    {
        return Err("未取得可用的公开结果".into());
    }
    Ok(results)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn only_direct_result_metadata() {
        let rows = parse(
            r#"<h3 class="res-title "><a href="https://www.so.com/link" data-mdurl="https://docs.example.com/a?a=1&amp;b=2"><em>案例</em> &amp; 教程</a></h3>"#,
            false,
        );
        assert_eq!(rows[0].title, "案例 & 教程");
        assert_eq!(rows[0].url, "https://docs.example.com/a?a=1&b=2");
        let rows = parse(
            r#"<a href="//www.bilibili.com/video/BV1ou411a75C/" target="_blank"><h3>隔离</h3></a>"#,
            true,
        );
        assert_eq!(rows[0].url, "https://www.bilibili.com/video/BV1ou411a75C/");
        for bad in [
            "https://127.0.0.1/",
            "https://localhost",
            "https://foo.local/",
            "https://[::1]",
            "https://www.so.com/link",
            "http://example.org",
            "https://a@example.org",
            "file:///a",
        ] {
            assert!(destination(bad).is_none());
        }
    }
    #[tokio::test(flavor = "current_thread")]
    #[ignore = "uses public search services"]
    async fn live_lookup() {
        for (term, video) in [("微服务 服务雪崩", false), ("Sentinel熔断降级", true)] {
            let hits = search(term, video).await.unwrap();
            println!("{}: {} results", term, hits.len());
            for hit in hits.iter().take(3) {
                println!("{} {}", hit.title, hit.url);
            }
            assert!(hits
                .iter()
                .any(|h| h.title.contains(if video { "熔断" } else { "雪崩" })));
        }
    }
}
