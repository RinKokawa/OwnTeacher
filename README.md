# OwnTeacher 0.7.2

**English** · [简体中文](README_zh.md)

OwnTeacher is a Windows desktop app that turns a learning goal into a course using an AI assistant you already have installed. Start with a short assessment, adjust the plan, and work through one concept at a time. Course progress, notes, and review schedules stay on your computer.

[Download for Windows x64](https://github.com/RinKokawa/OwnTeacher/releases/latest) · [Windows CI](https://github.com/RinKokawa/OwnTeacher/actions/workflows/ci.yml) · [Learning resource library](https://github.com/RinKokawa/OwnTeacher-Library)

![Learning dashboard with sample courses from the UI tests](docs/overview.png)

## Get started

The current interface is in **Simplified Chinese**. OwnTeacher uses Tauri 2, Vue 3, TypeScript, Rust, and the system WebView2 runtime.

The desktop app checks the public [GitHub](https://github.com/RinKokawa/OwnTeacher/releases) and [Gitee](https://gitee.com/rinkokawa/own-teacher/releases) release feeds in parallel on startup. Use **设置 → 检查更新** to retry. Only stable releases count, not Git tags or commits. Checks disclose the app version and normal network metadata, not course content. Updates open the selected repository in your browser; nothing is installed automatically.

1. Download the **setup.exe** asset from [Releases](https://github.com/RinKokawa/OwnTeacher/releases/latest) to install for the current user, or run **portable.exe** directly. Close the old version before upgrading. Both editions use the same data directory by default. Do not run them side by side.
2. Install and sign in to **pi, Codex, Claude Code, Qwen Code, or agy**. Make sure the CLI is on your `PATH`, then restart OwnTeacher. Choose an assistant under **选择助教**. Qwen Code and agy are under **更多 Harness**. Search for a model, enter an ID, or keep the CLI default.
3. Enter a goal under **学习目标**. Select **先聊聊需求** for two to four optional questions about your needs, or go straight to **开始小测**. Changing the goal clears the interview.
4. Answer five to eight multiple-choice and short-answer questions. You can go back or choose **还不知道**. Missed or skipped concepts can trigger up to three follow-ups. The last answer starts planning. If generation fails, retry without losing your answers.
5. Review the timeline, objectives, and estimated time. **调整计划** lets you request changes in plain language. A revision uses the interview, assessment, previous lesson titles and schedule, and your request. The existing plan stays in place until a new one succeeds. The assessment and unstarted plan live only in the current window.
6. Select **开始学习**. Day 1 means the day you start. Suggested dates do not lock later lessons.

![Lesson guide with video and reading resources](docs/guide.png)

## Study and review

**Lesson guides.** Start with the objective and recommended resources. Desktop video recommendations open in a dedicated window with local resume positions. Sign in there if prompted; its session is separate from your browser. Reading links open in a built-in document window with a collapsible notes and assistant panel. Select text to highlight, underline, or quote it in your course notes. Search shortcuts still use the default browser. Choose Bilibili or YouTube, replace or extend the list, or restore its original recommendations. When asking in the reader, the selected text or a bounded article excerpt is attached by default. Uncheck the attachment option to send only the question.

**Short lessons.** New lessons contain two to five segments, each with an example and a short exercise. LaTeX formula lessons ask you to type source, preview the result, and correct it before continuing. Other lessons use single-choice checks. Read the explanation, ask for a different example, request a similar question, or explain the concept in your own words for feedback. These coaching exchanges are saved as chat, not scored as scheduled reviews. You can also split an older lesson into segments while retaining the original text.

**Learner profile.** Open **学习档案** to see your starting point, interview answers, preferences, and practice history. One or two consecutive correct answers mark a concept for consolidation; three mark it as mastered. A mistake returns it to the weak list. These labels describe practice results, not certified ability. After two or more mistakes and a recent miss, you can append a ten-minute remedial lesson or keep the original plan. Neither action reorders existing lessons.

**Daily review.** The dashboard shows first attempts over the last seven local calendar days, course progress, and upcoming reviews. A reminder appears when reviews are due. Dismissing it silences the prompt for the rest of the local day, but you can still start manually. Reviews prioritize shorter correct streaks across courses and rotate the answer order.

- Incorrect answers return after 10 minutes. Consecutive correct answers schedule reviews after 1, 3, 7, 14, 30, then 60 days.
- A backlog or recent errors can reduce the suggested daily load from three new segments to one or two. You can still continue.
- The dashboard, saved exercises, and review scheduling work without a model. After review, resume your previous course.

**Appearance.** Use the moon/sun button in the title bar to toggle dark and light mode. Settings → Appearance (设置 → 外观) also lets you follow the system theme (default). Choose sky blue (default), green, purple, orange or rose, or customize the accent using the color picker or a six-digit HEX value. Both preferences are saved locally.

**Course test.** Daily goals do not interrupt a chapter. Once all chapters are complete, open the last one to request a new paper from the selected tutor. It receives chapter objectives, per-skill performance, prior exercises and recent test outcomes to generate new applications, targeted practice and integrated tasks. Saved papers support offline grading and resume. Generating a replacement keeps past question prompts and formula targets for duplicate checks, not past grades. It does not change review intervals.

**Quick practice.** Answer a question directly below a tutor reply. Click 出一道题 on an older explanation to generate a card. Formula and multiple-choice answers are checked locally and saved with the conversation, without changing scheduled reviews.

**LaTeX practice.** Compare your input to the target using offline KaTeX structure matching, not algebraic equivalence. Optional math delimiters are accepted. Checking a wrong answer or revealing the source schedules a review ten minutes after correction. Eligible completed lessons offer catch-up drills without resetting progress.

**Markdown and math.** Bundled KaTeX fonts support offline rendering of `$...$`, `\(...\)`, `$$...$$`, `\[...\]`, and fenced `math` blocks. In lessons, explanations, chat, and note previews, complete inline formula examples in backticks show both source and output. In quiz prompts and options, backticks keep the source literal. Unsupported expressions fall back to text. This is not a full LaTeX document compiler.

**Course management.** Expand a course with its arrow without interrupting the current lesson. Select a chapter to jump to it. Use the title bar to hide either sidebar. Right-click a course or open its **⋯** menu to move it to **回收站**. Trashed courses disappear from search, favorites, statistics, and reviews but retain their notes and history. Restore them from the recycle bin. Wait for pending saves or stop active generation first.

Shortcuts: `Ctrl+N` new course · `Ctrl+K` search · `Enter` send · `Shift+Enter` new line.

## Assistants and models

| CLI | Model selection | Session handling |
| --- | --- | --- |
| pi | Offline model list or `provider/model` | `--no-session` |
| Codex | Visible IDs from the local model cache | `exec --ephemeral` |
| Claude Code | `sonnet`, `opus`, `haiku`, or a custom ID | `--print --no-session-persistence` |
| Qwen Code | Reads `model.name` and the active provider's IDs from `~/.qwen/settings.json` | `--chat-recording=false`, safe mode, zero tool calls |
| agy | `agy models` or a custom ID | Per-course home, `GEMINI_HOME`, and `ANTIGRAVITY_APP_DATA_DIR`; one-shot stream-json process |

Selecting a model passes `--model` to the CLI. The default leaves it unset. A listed model does not guarantee account access. Requests may consume your provider quota. Failures are not silently forwarded to another provider. Codex runs read-only and skips the user configuration file, which may affect custom providers.

## Privacy and local storage

**Local storage does not mean offline AI.** Each course has a UUID and a separate working directory. OwnTeacher does not resume CLI history. Each CLI manages its own credentials, logs, caches, and provider-side retention. Avoid entering sensitive information.

- The interview uses your goal. Assessment and planning include completed interview answers. Planning also sends the assessment questions and answers. OwnTeacher saves the interview, diagnosis, and course plan, not the individual assessment responses in its course database. CLI logs may still contain them.
- Teaching requests can include preferences, interview answers, and up to eight practice summaries, prioritizing weak points. The profile context is capped at 3,600 characters. Lesson generation uses the goal, starting point, outline, current lesson, weak concepts, and optional excerpt (up to 1,800 characters). Splitting an older lesson adds up to 24,000 characters of the original.
- Chat and experiments include up to 8,000 characters of lesson text and the latest 16 messages in that lesson, capped at 16,000 message characters. Notes, experiment source files, and other lessons' conversations are not automatically attached.
- Desktop resource discovery runs only on request. Check the public keyword under 检索设置 first. The desktop app queries 360 Search and, for Bilibili, its public search page, refining the query over up to three rounds. Wikipedia is a fallback. YouTube keeps curated videos and a search shortcut, not live video retrieval. Results depend on provider availability and page layout. No sign-in data, chat, notes or lesson body is sent by the app to search engines.
- The bundled OwnTeacher-Library index works offline. Refresh it from a trusted checkout with `node tools/sync-library.mjs ../OwnTeacher-Library` before building. The index is metadata, not a cache of third-party pages. With tutor filtering enabled (default when connected), the selected assistant receives course title, level, chapter title and objective plus candidate titles, hosts and source types. It ranks by ID, not by generating URLs. Disable it in 检索设置 for local ranking. New external results require confirmation; search titles are not verified content.
- Interactive experiments use self-contained HTML, CSS, and JavaScript. Inspect the code before running it. The restricted iframe has no separate CPU or memory quota. Only run code you trust.

On Windows, the default directory is `%LOCALAPPDATA%\app.ownteacher.desktop`. **Data is not encrypted.** Close the app and copy the entire directory to back it up. An absolute `OWNTEACHER_DATA_DIR` overrides the location without migrating existing files. Avoid editing notes externally while the app is running. To keep your courses when uninstalling, do not select the option to delete application data.

| Path | Contents |
| --- | --- |
| `ownteacher.sqlite3` | Courses, lessons, progress, favorites, conversations, and HTML experiments |
| `notes/<course UUID>.md` | Per-course Markdown notes, created on first write |
| `sessions/<course UUID>/` | Working directory for the course's CLI requests |

The WebView remembers the video platform, assistant, model, and recent course separately for each data directory.

## Development

Use Node.js 24, npm, Rust 1.95 MSVC, Visual Studio C++ Build Tools, and WebView2 on Windows.

```powershell
npm ci
npm run tauri -- dev
```

`npm run dev` previews the browser UI. Generating assessments, plans, lessons, and experiments requires the desktop app and an authenticated CLI.

```powershell
npm test
npm run build
cargo test --locked --manifest-path src-tauri/Cargo.toml
npm run tauri -- build --no-bundle --ci
npm run installer
```

The executable is built at `src-tauri/target/release/ownteacher.exe`. NSIS installers are written to `src-tauri/target/release/bundle/nsis/`. If all five CLIs are installed, run `cargo test --manifest-path src-tauri/Cargo.toml installed_cli_entrypoints -- --ignored --nocapture` to check their entry points.

[Windows CI](.github/workflows/ci.yml) runs on pushes to `main`, `v*` tags, pull requests targeting `main`, and manual dispatch. It tests the frontend and Rust backend, builds the desktop app, and uploads the installer, portable executable, and SHA-256 checksums as workflow artifacts. Publishing a release is a separate step.

### Code map

- [App.vue](src/App.vue) coordinates the [title bar](src/components/TitleBar.vue), [setup](src/components/Setup.vue), [planner](src/components/Planner.vue), and [classroom](src/components/Study.vue).
- [Dashboard.vue](src/components/Dashboard.vue) and [overview.ts](src/overview.ts) summarize activity and reviews.
- [adaptive.ts](src/adaptive.ts) and [LearnerProfile.vue](src/components/LearnerProfile.vue) manage interview data, practice status, and remedial suggestions.
- [Learning.vue](src/components/Learning.vue) handles lessons and exercises. [schedule.ts](src/schedule.ts) manages review intervals. When adding sites to [resources.ts](src/resources.ts) or [discovery.ts](src/discovery.ts), update the HTTPS allowlist in [links.rs](src-tauri/src/links.rs).
- [workspace.ts](src/workspace.ts) manages state, save queues, and tasks. [model.ts](src/model.ts) defines course data and parses model output.
- [main.rs](src-tauri/src/main.rs) handles windows and IPC, [storage.rs](src-tauri/src/storage.rs) manages SQLite and Markdown, and [harness.rs](src-tauri/src/harness.rs) handles CLI discovery, context, cancellation, and timeouts.
