use crate::storage::{Library, Reply};
use std::fs;
use std::io::Write;
use std::path::PathBuf;
use tempfile::NamedTempFile;

// Third-party platform credentials live next to the classroom data in credentials.json.
// The file is readable only by the current OS user and is never sent anywhere except to the
// platform it belongs to.
fn file(db: &Library) -> PathBuf {
    db.0.join("credentials.json")
}

fn read(db: &Library) -> Reply<serde_json::Map<String, serde_json::Value>> {
    let data = match fs::read(file(db)) {
        Ok(data) => data,
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => {
            return Ok(serde_json::Map::new())
        }
        Err(error) => return Err(format!("无法读取登录凭据：{error}")),
    };
    let value: serde_json::Value =
        serde_json::from_slice(&data).map_err(|_| "登录凭据文件格式无效".to_owned())?;
    value
        .as_object()
        .cloned()
        .ok_or_else(|| "登录凭据文件格式无效".to_owned())
}

pub fn get(db: &Library, provider: &str) -> Option<String> {
    read(db)
        .ok()?
        .get(provider)?
        .as_str()
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .map(str::to_owned)
}

pub fn set(db: &Library, provider: &str, secret: &str) -> Reply<()> {
    let mut data = read(db)?;
    data.insert(
        provider.to_owned(),
        serde_json::Value::String(secret.to_owned()),
    );
    write(db, &data)
}

pub fn remove(db: &Library, provider: &str) -> Reply<()> {
    let mut data = read(db)?;
    if data.remove(provider).is_none() {
        return Ok(());
    }
    write(db, &data)
}

fn write(db: &Library, data: &serde_json::Map<String, serde_json::Value>) -> Reply<()> {
    let body = serde_json::to_vec(data).map_err(|e| e.to_string())?;
    let mut temp = NamedTempFile::new_in(&db.0).map_err(|e| format!("无法保存登录凭据：{e}"))?;
    temp.write_all(&body)
        .map_err(|e| format!("无法保存登录凭据：{e}"))?;
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        temp.as_file()
            .set_permissions(fs::Permissions::from_mode(0o600))
            .map_err(|e| format!("无法保存登录凭据：{e}"))?;
    }
    temp.as_file().sync_all().ok();
    temp.persist(file(db))
        .map_err(|e| format!("无法保存登录凭据：{}", e.error))?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn stores_and_removes_provider_secrets() {
        let dir = tempfile::tempdir().unwrap();
        let db = Library::open(dir.path().into()).unwrap();
        assert_eq!(get(&db, "minimax"), None);
        set(&db, "minimax", "key-1").unwrap();
        assert_eq!(get(&db, "minimax").as_deref(), Some("key-1"));
        set(&db, "minimax", "key-2").unwrap();
        assert_eq!(get(&db, "minimax").as_deref(), Some("key-2"));
        assert_eq!(get(&db, "other"), None);
        remove(&db, "minimax").unwrap();
        assert_eq!(get(&db, "minimax"), None);
        remove(&db, "minimax").unwrap();
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            set(&db, "minimax", "key-3").unwrap();
            let mode = fs::metadata(file(&db)).unwrap().permissions().mode() & 0o777;
            assert_eq!(mode, 0o600);
        }
    }

    #[test]
    fn rejects_corrupt_credentials_file() {
        let dir = tempfile::tempdir().unwrap();
        let db = Library::open(dir.path().into()).unwrap();
        fs::write(file(&db), b"not json").unwrap();
        assert_eq!(get(&db, "minimax"), None);
        assert!(set(&db, "minimax", "key").is_err());
    }
}
