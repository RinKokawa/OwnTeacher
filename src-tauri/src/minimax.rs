use crate::credentials;
use crate::harness::valid_model;
use crate::storage::{Library, Reply};
use std::time::Duration;

// MiniMax 开放平台（国内站）。接口兼容 OpenAI Chat Completions，见
// https://platform.minimaxi.com/docs/api-reference/text-chat-openai
pub const PROVIDER: &str = "minimax";
const BASE: &str = "https://api.minimax.cn";
const MAX_BODY: usize = 2_000_000;

pub fn connected(db: &Library) -> bool {
    credentials::get(db, PROVIDER).is_some()
}

pub fn disconnect(db: &Library) -> Reply<()> {
    credentials::remove(db, PROVIDER)
}

fn clean_key(raw: &str) -> Reply<String> {
    let key = raw.trim();
    if key.is_empty()
        || key.len() > 512
        || key.chars().any(|c| c.is_control() || c.is_whitespace())
    {
        return Err("请填写有效的 MiniMax API Key".into());
    }
    Ok(key.to_owned())
}

fn client(seconds: u64) -> Reply<reqwest::Client> {
    reqwest::Client::builder()
        .timeout(Duration::from_secs(seconds))
        .user_agent(concat!("OwnTeacher/", env!("CARGO_PKG_VERSION")))
        .build()
        .map_err(|_| "无法初始化网络请求".to_owned())
}

fn net_error(error: reqwest::Error) -> String {
    if error.is_timeout() {
        "连接 MiniMax 超时，请稍后重试".into()
    } else if error.is_connect() {
        "无法连接 MiniMax，请检查网络连接".into()
    } else {
        "MiniMax 网络请求失败，请稍后重试".into()
    }
}

async fn read_body(mut response: reqwest::Response) -> Reply<(u16, String)> {
    let status = response.status().as_u16();
    let mut data = Vec::new();
    while let Some(chunk) = response
        .chunk()
        .await
        .map_err(|_| "读取 MiniMax 响应失败".to_owned())?
    {
        if data.len() + chunk.len() > MAX_BODY {
            return Err("MiniMax 响应过大".into());
        }
        data.extend_from_slice(&chunk);
    }
    Ok((status, String::from_utf8_lossy(&data).into_owned()))
}

fn describe(status: u16, message: &str, code: Option<i64>) -> String {
    let lower = message.to_ascii_lowercase();
    if status == 401
        || code == Some(1004)
        || lower.contains("login fail")
        || lower.contains("authorized")
        || lower.contains("api secret key")
    {
        return "MiniMax 登录失败：API Key 无效或已过期，请重新填写".into();
    }
    if status == 429 || code == Some(1002) {
        return "MiniMax 请求太频繁或已达限额，请稍后重试".into();
    }
    if code == Some(1008) || lower.contains("insufficient") || lower.contains("balance") {
        return "MiniMax 账户余额不足或套餐已用完，请到开放平台充值或续订".into();
    }
    let message = message.trim();
    if message.is_empty() {
        format!("MiniMax 请求失败（HTTP {status}）")
    } else {
        format!(
            "MiniMax 请求失败（HTTP {status}）：{}",
            message.chars().take(160).collect::<String>()
        )
    }
}

// MiniMax reports errors either as {"error":{"message","http_code"}} or with HTTP 200 and a
// non-zero base_resp.status_code.
fn failure(status: u16, body: &str) -> Option<String> {
    let data: serde_json::Value = serde_json::from_str(body).ok()?;
    if let Some(message) = data["error"]["message"].as_str() {
        return Some(describe(status, message, data["error"]["http_code"].as_i64()));
    }
    let code = data
        .pointer("/base_resp/status_code")
        .and_then(|v| v.as_i64())
        .unwrap_or(0);
    if code != 0 {
        let message = data
            .pointer("/base_resp/status_msg")
            .and_then(|v| v.as_str())
            .unwrap_or("");
        return Some(describe(status, message, Some(code)));
    }
    None
}

fn ensure_ok(status: u16, body: &str) -> Reply<serde_json::Value> {
    if let Some(message) = failure(status, body) {
        return Err(message);
    }
    if !(200..300).contains(&status) {
        return Err(format!("MiniMax 请求失败（HTTP {status}）"));
    }
    serde_json::from_str(body).map_err(|_| "MiniMax 返回内容格式无效".into())
}

fn answer(body: &str) -> Reply<String> {
    let data: serde_json::Value =
        serde_json::from_str(body).map_err(|_| "MiniMax 返回内容格式无效".to_owned())?;
    let text = data
        .pointer("/choices/0/message/content")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .trim();
    if text.is_empty() {
        return Err("MiniMax 未返回内容，请检查所选模型或稍后重试".into());
    }
    Ok(text.to_owned())
}

async fn fetch_models(key: &str) -> Reply<Vec<String>> {
    let client = client(20)?;
    let response = client
        .get(format!("{BASE}/v1/models"))
        .bearer_auth(key)
        .header("Accept", "application/json")
        .send()
        .await
        .map_err(net_error)?;
    let (status, body) = read_body(response).await?;
    let data = ensure_ok(status, &body)?;
    let models: Vec<String> = data["data"]
        .as_array()
        .into_iter()
        .flatten()
        .filter_map(|row| row["id"].as_str())
        .filter(|id| valid_model(id))
        .map(str::to_owned)
        .collect();
    if models.is_empty() {
        return Err("MiniMax 没有返回可用模型".into());
    }
    Ok(models)
}

pub async fn models(db: &Library) -> Reply<Vec<String>> {
    let key = credentials::get(db, PROVIDER).ok_or("请先登录 MiniMax")?;
    fetch_models(&key).await
}

// Validates the key against the platform before storing it.
pub async fn connect(db: &Library, api_key: &str) -> Reply<()> {
    let key = clean_key(api_key)?;
    fetch_models(&key).await?;
    credentials::set(db, PROVIDER, &key)
}

pub async fn ask(db: &Library, model: &str, input: &str) -> Reply<String> {
    let key = credentials::get(db, PROVIDER).ok_or("请先登录 MiniMax：在设置中填写 API Key")?;
    let model = if model.trim().is_empty() {
        fetch_models(&key)
            .await?
            .into_iter()
            .next()
            .ok_or("MiniMax 没有可用模型")?
    } else {
        model.to_owned()
    };
    let client = client(170)?;
    let payload = serde_json::json!({
        "model": model,
        "messages": [{"role": "user", "content": input}],
        "stream": false
    });
    let response = client
        .post(format!("{BASE}/v1/chat/completions"))
        .bearer_auth(&key)
        .header("Content-Type", "application/json")
        .body(payload.to_string())
        .send()
        .await
        .map_err(net_error)?;
    let (status, body) = read_body(response).await?;
    ensure_ok(status, &body)?;
    answer(&body)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rejects_bad_keys_before_any_request() {
        assert!(clean_key("").is_err());
        assert!(clean_key("   ").is_err());
        assert!(clean_key("key with space").is_err());
        assert!(clean_key("bad\nkey").is_err());
        assert!(clean_key(&"k".repeat(513)).is_err());
        assert_eq!(clean_key("  sk-abc  ").unwrap(), "sk-abc");
    }

    #[test]
    fn explains_platform_errors() {
        let unauthorized = r#"{"type":"error","error":{"type":"authorized_error","message":"login fail: Please carry the API secret key in the 'Authorization' field of the request header (1004)","http_code":"401"}}"#;
        assert!(failure(401, unauthorized).unwrap().contains("登录失败"));
        let limited = r#"{"error":{"message":"rate limit","http_code":"429"}}"#;
        assert!(failure(429, limited).unwrap().contains("频繁"));
        let billing = r#"{"base_resp":{"status_code":1008,"status_msg":"insufficient balance"}}"#;
        assert!(failure(200, billing).unwrap().contains("余额不足"));
        assert!(failure(200, r#"{"base_resp":{"status_code":0}}"#).is_none());
        assert!(failure(200, "not json").is_none());
        assert!(ensure_ok(500, "oops").unwrap_err().contains("HTTP 500"));
        assert!(ensure_ok(200, "not json").is_err());
    }

    #[test]
    fn reads_answer_content_and_ignores_reasoning() {
        let body = r#"{"choices":[{"finish_reason":"stop","message":{"content":"  答案  ","reasoning_content":"思考"}}],"base_resp":{"status_code":0}}"#;
        assert_eq!(answer(body).unwrap(), "答案");
        assert!(answer(r#"{"choices":[{"message":{"content":"  ","reasoning_content":"只思考"}}]}"#).is_err());
        assert!(answer(r#"{"choices":[]}"#).is_err());
        assert!(answer("oops").is_err());
    }

    #[test]
    fn connection_state_follows_saved_credentials() {
        let dir = tempfile::tempdir().unwrap();
        let db = Library::open(dir.path().into()).unwrap();
        assert!(!connected(&db));
        credentials::set(&db, PROVIDER, "sk-test").unwrap();
        assert!(connected(&db));
        disconnect(&db).unwrap();
        assert!(!connected(&db));
    }
}
