use rusqlite::{params, Connection, OptionalExtension};
use serde::{Deserialize, Serialize};
use std::{
    fs,
    io::Write,
    path::{Path, PathBuf},
    time::Duration,
};
use tempfile::NamedTempFile;
use uuid::Uuid;

pub type Reply<T> = Result<T, String>;

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Lesson {
    pub id: String,
    pub title: String,
    pub subject: String,
    pub kind: String,
    pub updated: i64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub deleted_at: Option<i64>,
    pub favorite: bool,
    pub messages: Vec<Message>,
    #[serde(default)]
    pub progress: Vec<usize>,
    #[serde(default)]
    pub units: Vec<Unit>,
    #[serde(default)]
    pub current: usize,
    #[serde(default)]
    pub goal: String,
    #[serde(default)]
    pub level: String,
    #[serde(default, skip_serializing_if = "serde_json::Value::is_null")]
    pub profile: serde_json::Value,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub exam: Option<serde_json::Value>,
}

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
pub struct Unit {
    pub title: String,
    pub objective: String,
    pub minutes: u16,
    #[serde(default)]
    pub day: u16,
    #[serde(default)]
    pub body: String,
    #[serde(default)]
    pub keyword: String,
    #[serde(default)]
    pub focus: String,
    #[serde(default)]
    pub material: String,
    #[serde(default, skip_serializing_if = "serde_json::Value::is_null")]
    pub recommendations: serde_json::Value,
    #[serde(default)]
    pub learning: serde_json::Value,
}

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
pub struct Message {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub drill: Option<serde_json::Value>,
    pub role: String,
    pub text: String,
    pub html: Option<String>,
    pub provider: Option<String>,
    #[serde(default)]
    pub unit: usize,
    pub model: Option<String>,
}

pub struct Library(pub PathBuf);

fn err(e: impl std::fmt::Display) -> String {
    e.to_string()
}
pub fn valid_id(id: &str) -> Reply<&str> {
    if Uuid::try_parse(id).is_ok_and(|uuid| uuid.to_string() == id) {
        Ok(id)
    } else {
        Err("课堂 ID 无效".into())
    }
}

impl Library {
    pub fn open(root: PathBuf) -> Reply<Self> {
        fs::create_dir_all(root.join("notes")).map_err(err)?;
        fs::create_dir_all(root.join("sessions")).map_err(err)?;
        let library = Self(root);
        library.connect()?.execute_batch(
        "PRAGMA journal_mode=WAL;
         CREATE TABLE IF NOT EXISTS lessons (
             id TEXT PRIMARY KEY, updated INTEGER NOT NULL, body TEXT NOT NULL CHECK(json_valid(body))
         );
         PRAGMA user_version=1;"
        ).map_err(err)?;
        Ok(library)
    }
    fn connect(&self) -> Reply<Connection> {
        let db = Connection::open(self.0.join("ownteacher.sqlite3")).map_err(err)?;
        db.busy_timeout(Duration::from_secs(4)).map_err(err)?;
        Ok(db)
    }
    pub fn list(&self) -> Reply<Vec<Lesson>> {
        let db = self.connect()?;
        let mut stmt = db
            .prepare("SELECT body FROM lessons ORDER BY updated DESC, id")
            .map_err(err)?;
        let rows = stmt.query_map([], |r| r.get::<_, String>(0)).map_err(err)?;
        rows.map(|row| serde_json::from_str(&row.map_err(err)?).map_err(err))
            .collect()
    }
    pub fn get(&self, id: &str) -> Reply<Lesson> {
        let json: String = self
            .connect()?
            .query_row(
                "SELECT body FROM lessons WHERE id=?1",
                [valid_id(id)?],
                |r| r.get(0),
            )
            .optional()
            .map_err(err)?
            .ok_or("找不到这间课堂")?;
        serde_json::from_str(&json).map_err(err)
    }
    pub fn put(&self, lesson: &Lesson) -> Reply<()> {
        valid_id(&lesson.id)?;
        if lesson.title.trim().is_empty()
            || lesson.title.chars().count() > 120
            || lesson
                .messages
                .iter()
                .any(|m| !matches!(m.role.as_str(), "user" | "assistant"))
        {
            return Err("课堂内容无效".into());
        }
        let json = serde_json::to_string(lesson).map_err(err)?;
        self.connect()?
            .execute(
                "INSERT INTO lessons(id, updated, body) VALUES(?1,?2,?3)
            ON CONFLICT(id) DO UPDATE SET updated=excluded.updated,body=excluded.body",
                params![lesson.id, lesson.updated, json],
            )
            .map_err(err)?;
        Ok(())
    }
    pub fn set_trashed(&self, id: &str, deleted_at: Option<i64>) -> Reply<()> {
        // Change only the marker, without rewriting a course from a UI snapshot.
        let changed = self
            .connect()?
            .execute(
                "UPDATE lessons SET body = CASE WHEN ?2 IS NULL
             THEN json_remove(body,'$.deletedAt') ELSE json_set(body,'$.deletedAt',?2) END
             WHERE id=?1",
                params![valid_id(id)?, deleted_at],
            )
            .map_err(err)?;
        if changed != 1 {
            return Err("找不到这门课程".into());
        }
        Ok(())
    }
    pub fn note_path(&self, id: &str) -> Reply<PathBuf> {
        Ok(self.0.join("notes").join(format!("{}.md", valid_id(id)?)))
    }
    pub fn note(&self, id: &str) -> Reply<String> {
        match fs::read_to_string(self.note_path(id)?) {
            Ok(text) => Ok(text),
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(String::new()),
            Err(e) => Err(err(e)),
        }
    }
    pub fn save_note(&self, id: &str, body: &str) -> Reply<()> {
        replace_file(&self.note_path(id)?, body)
    }
}

fn replace_file(path: &Path, body: &str) -> Reply<()> {
    let mut file = NamedTempFile::new_in(path.parent().ok_or("缺少目录")?).map_err(err)?;
    file.write_all(body.as_bytes()).map_err(err)?;
    file.as_file().sync_all().map_err(err)?;
    file.persist(path).map_err(err)?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn rejects_paths() {
        for s in [
            "..",
            "../notes",
            "a/b",
            "C:\\tmp",
            "{00000000-0000-0000-0000-000000000000}",
        ] {
            assert!(valid_id(s).is_err());
        }
    }
    #[test]
    fn classrooms_survive_reopen_without_sharing_data() {
        let dir = tempfile::tempdir().unwrap();
        let db = Library::open(dir.path().into()).unwrap();
        let a = Lesson {
            id: Uuid::new_v4().to_string(),
            title: "物理".into(),
            kind: "custom".into(),
            subject: "实验".into(),
            favorite: false,
            deleted_at: None,
            updated: 1,
            progress: vec![],
            units: vec![],
            current: 0,
            goal: String::new(),
            level: String::new(),
            profile: serde_json::Value::Null,
            exam: Some(serde_json::json!({"cursor":1,"submitted":false})),
            messages: vec![Message {
                role: "assistant".into(),
                text: "独立课堂".into(),
                drill: Some(serde_json::json!({"question":"练习","answer":0})),
                html: Some("<h1>1</h1>".into()),
                provider: None,
                unit: 0,
                model: None,
            }],
        };
        let mut b = Lesson {
            id: Uuid::new_v4().to_string(),
            updated: 2,
            profile: serde_json::json!({"version":1,"preference":"举例","interview":[]}),
            ..a.clone()
        };
        b.messages.clear();
        db.put(&a).unwrap();
        db.put(&b).unwrap();
        db.save_note(&a.id, "草稿").unwrap();
        db.save_note(&a.id, "# 课堂 A").unwrap();
        assert!(db.set_trashed("bad-id", Some(123)).is_err());
        db.set_trashed(&a.id, Some(123)).unwrap();
        drop(db);
        let db = Library::open(dir.path().into()).unwrap();
        assert_eq!(db.get(&a.id).unwrap().deleted_at, Some(123));
        assert_eq!(db.get(&b.id).unwrap(), b);
        assert_eq!(db.note(&a.id).unwrap(), "# 课堂 A");
        db.set_trashed(&a.id, None).unwrap();
        assert_eq!(db.get(&a.id).unwrap(), a);
        assert_eq!(db.note(&a.id).unwrap(), "# 课堂 A");
        assert_eq!(db.note(&b.id).unwrap(), "");
        assert_eq!(db.list().unwrap(), vec![b, a]);
    }
}
