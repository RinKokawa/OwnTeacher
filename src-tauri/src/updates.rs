use crate::storage::Reply;
use semver::Version;
use serde::{Deserialize, Serialize};
use std::time::Duration;
use tauri::Url;

#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq)]
pub enum Source {
    GitHub,
    Gitee,
}

impl Source {
    fn api(self) -> &'static str {
        match self {
            Self::GitHub => {
                "https://api.github.com/repos/RinKokawa/OwnTeacher/releases?per_page=30"
            }
            Self::Gitee => {
                "https://gitee.com/api/v5/repos/rinkokawa/own-teacher/releases?per_page=30"
            }
        }
    }
    // Never open an API-supplied URL or launch an executable from a release response.
    pub fn page(self, tag: &str) -> Reply<Url> {
        stable(tag).ok_or("版本号无效")?;
        let base = match self {
            Self::GitHub => "https://github.com/RinKokawa/OwnTeacher/releases/tag/",
            Self::Gitee => "https://gitee.com/rinkokawa/own-teacher/releases/",
        };
        Url::parse(&format!("{base}{tag}")).map_err(|_| "版本地址无效".into())
    }
}

fn stable(tag: &str) -> Option<Version> {
    let version = Version::parse(tag.strip_prefix('v').unwrap_or(tag)).ok()?;
    (version.pre.is_empty() && version.build.is_empty()).then_some(version)
}

#[derive(Serialize, Debug)]
struct Release {
    tag: String,
    notes: String,
}

#[derive(Serialize, Debug)]
pub struct Report {
    source: Source,
    release: Option<Release>,
    error: Option<String>,
    newer: bool,
}

fn parse(bytes: &[u8]) -> Reply<Option<Release>> {
    let rows: Vec<serde_json::Value> = serde_json::from_slice(bytes).map_err(|_| "版本数据异常")?;
    if !rows.is_empty() && rows.iter().all(|r| !r["tag_name"].is_string()) {
        return Err("响应缺少版本信息".into());
    }
    Ok(rows
        .iter()
        .filter_map(|r| {
            if r["draft"] == true || r["prerelease"] == true || r["pre_release"] == true {
                return None;
            }
            let tag = r["tag_name"].as_str()?;
            Some((
                stable(tag)?,
                Release {
                    tag: tag.to_owned(),
                    notes: r["body"]
                        .as_str()
                        .unwrap_or_default()
                        .trim()
                        .chars()
                        .take(3000)
                        .collect(),
                },
            ))
        })
        .max_by(|a, b| a.0.cmp(&b.0))
        .map(|(_, release)| release))
}

async fn fetch(client: &reqwest::Client, source: Source) -> Reply<Option<Release>> {
    let mut response = client
        .get(source.api())
        .header("Accept", "application/json")
        .send()
        .await
        .map_err(|e| {
            if e.is_timeout() {
                "连接超时"
            } else {
                "连接失败"
            }
        })?;
    if !response.status().is_success() {
        return Err(format!("HTTP {}", response.status().as_u16()));
    }
    let mut data = Vec::new();
    while let Some(chunk) = response.chunk().await.map_err(|_| "读取失败")? {
        if data.len() + chunk.len() > 2_000_000 {
            return Err("版本响应过大".into());
        }
        data.extend_from_slice(&chunk);
    }
    parse(&data)
}

fn reports(
    current: &Version,
    github: Reply<Option<Release>>,
    gitee: Reply<Option<Release>>,
) -> Vec<Report> {
    let mut results: Vec<_> = [(Source::GitHub, github), (Source::Gitee, gitee)]
        .into_iter()
        .map(|(source, result)| {
            let (release, error) = match result {
                Ok(r) => (r, None),
                Err(e) => (None, Some(e)),
            };
            let newer = release
                .as_ref()
                .and_then(|r| stable(&r.tag))
                .is_some_and(|v| &v > current);
            Report {
                source,
                release,
                error,
                newer,
            }
        })
        .collect();
    results
        .sort_by_cached_key(|r| std::cmp::Reverse(r.release.as_ref().and_then(|v| stable(&v.tag))));
    results
}

pub async fn check() -> Reply<Vec<Report>> {
    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(8))
        .redirect(reqwest::redirect::Policy::none())
        .user_agent(concat!("OwnTeacher/", env!("CARGO_PKG_VERSION")))
        .build()
        .map_err(|_| "无法初始化更新检查")?;
    let (github, gitee) = tokio::join!(
        fetch(&client, Source::GitHub),
        fetch(&client, Source::Gitee)
    );
    let current = Version::parse(env!("CARGO_PKG_VERSION")).map_err(|_| "当前版本无效")?;
    Ok(reports(&current, github, gitee))
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn select_highest_stable_across_sources() {
        let a = parse(br#"[{"tag_name":"v0.7.9"},{"tag_name":"v1.0.0","draft":true},{"tag_name":"0.7.10"},{"tag_name":"v1.1.0","prerelease":true},{"tag_name":"v2.0.0-rc.1"}]"#);
        let b = parse(br#"[{"tag_name":"v0.8.0"}]"#);
        let r = reports(&Version::new(0, 7, 10), a, b);
        assert_eq!(r[0].source, Source::Gitee);
        assert!(r[0].newer && !r[1].newer);
        assert_eq!(r[1].release.as_ref().unwrap().tag, "0.7.10");
    }
    #[test]
    fn no_downgrade_and_independent_failure() {
        let r = reports(
            &Version::new(0, 7, 0),
            parse(b"[]"),
            parse(br#"[{"tag_name":"v0.6.99"}]"#),
        );
        assert!(r.iter().all(|x| !x.newer && x.error.is_none()));
        let r = reports(
            &Version::new(0, 7, 0),
            parse(b"not json"),
            parse(br#"[{"tag_name":"v0.7.1"}]"#),
        );
        assert!(r[0].newer && r[1].error.is_some());
        assert!(parse(br#"[{"message":"blocked"}]"#).is_err());
        for tag in ["../x", "v1.0.0?x", "v1.0.0#f", "v1.2", "v1.0.0-beta"] {
            assert!(Source::GitHub.page(tag).is_err());
        }
        assert_eq!(
            Source::Gitee.page("v0.7.0").unwrap().as_str(),
            "https://gitee.com/rinkokawa/own-teacher/releases/v0.7.0"
        );
    }
    #[tokio::test(flavor = "current_thread")]
    #[ignore = "contacts public release services"]
    async fn live_releases() {
        let results = check().await.unwrap();
        for r in results {
            println!(
                "{:?}: {:?}, newer={}, error={:?}",
                r.source,
                r.release.map(|v| v.tag),
                r.newer,
                r.error
            );
            assert!(r.error.is_none());
        }
    }
}
