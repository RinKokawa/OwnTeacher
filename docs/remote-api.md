# 远程助教服务协议（网页版 / 移动端）

桌面版通过 Tauri IPC 调用本机的 `harness.rs`；网页版和以后的移动端通过 HTTP 调用部署好的后端。
前端在 `src/bridge/` 里：`TauriBridge`（IPC）、`HttpBridge`（本文档的协议）、`LocalBridge`（浏览器本地预览）。

## 如何启用 HTTP 模式

```ts
// 构建时
VITE_OWNTEACHER_API=https://api.example.com npm run build   // 或同源的 /api
```

或在部署的 `index.html` 里注入：`<script>window.__OWNTEACHER_API__ = "/api"</script>`。
两者都没有配置时，网页仍走原来的浏览器本地预览（localStorage，不提供助教）。

如果用户登录后有令牌（`localStorage["ot.token"]`），每个请求都会带上 `Authorization: Bearer <token>`。

## 约定

- 请求和响应都是 JSON（`Content-Type: application/json`）。
- 失败时返回非 2xx 状态码和 `{ "error": "给用户看的中文原因" }`；前端直接把它当错误信息显示。
- 路径里的 `{id}` 是 URL 编码过的课程/笔记 id（`crypto.randomUUID()` 产生的 36 字符，也接受带短横线的安全 id）。
- `Lesson`、`Link`、`UpdateReport` 的结构与 `src/model.ts`、`src/resources.ts`、`src/bridge/types.ts` 一致。

## 接口

| 方法与路径 | 请求体 | 响应 | 对应桌面命令 |
| --- | --- | --- | --- |
| `GET /workspace` | – | `{ root: string, lessons: Lesson[], engines: { name, available }[] }` | `load_workspace` |
| `PUT /lessons/{id}` | `Lesson` | `{}` | `save_lesson` |
| `POST /lessons/{id}/trash` | `{ deletedAt: number \| null }` | `{}` | `set_trashed` |
| `GET /notes/{id}` | – | `{ body: string }` | `read_note` |
| `PUT /notes/{id}` | `{ body: string }` | `{}` | `save_note` |
| `POST /ask` | `AskRequest`（见下） | `{ text: string }` | `ask` |
| `POST /cancel` | `{ id: string }` | `{}` | `cancel` |
| `POST /models` | `{ provider: Engine }` | `{ models: string[] }` | `list_models` |
| `GET /updates` | – | `UpdateReport[]` | `check_updates` |
| `POST /materials/search` | `{ term: string, video: boolean }` | `Link[]` | `search_materials` |

`AskRequest` 与桌面版 `ask` 的 `request` 参数完全相同：

```ts
{
  id: string            // 课程 id（onboarding 时是草稿 id）
  provider: "pi" | "codex" | "claude" | "qwen" | "agy"   // 云端可以是别的助教名，engines 由 /workspace 决定
  model: string         // 空字符串表示默认模型
  task: "interview" | "assess" | "plan" | "teach" | "chat" | "lab" | "exam" | "materials"
  goal?: string
  context?: string      // 学习档案 / 试卷计划 / 资料候选等
  revision?: string
  handwriting?: boolean
  drill?: number
  unit?: number
  responses?: { question: string, answer: string | null, expected?: string }[]
}
```

前端自己处理、不需要后端的部分：`window_action`（窗口按钮）、`open_resource` / `open_material`（浏览器新标签页打开）、`open_release`（按版本号拼出 GitHub/Gitee 发布页后新标签页打开）。

`engines` 里 `available: true` 的项决定设置页里哪些助教可选；`root` 是显示在设置里的数据位置说明。

## 第三方平台登录（当前仅桌面版）

`Bridge` 接口里还有 `connectProvider(provider, apiKey)` / `disconnectProvider(provider)`，目前只有 `TauriBridge` 实现（Tauri 命令 `connect_provider` / `disconnect_provider`，暂时只接受 `minimax`）：先用 Key 请求 `GET https://api.minimax.cn/v1/models` 确认可用，再保存到本机 `credentials.json`（0600），并返回最新的 `engines` 列表；`disconnect` 删除该密钥。`HttpBridge` 和 `LocalBridge` 调用会直接报错。网页版要支持登录时，需要后端提供对应的登录/凭据接口。

## 之后要加的（当前还没有客户端依赖）

- 流式输出（SSE `POST /ask` 或 WebSocket）与断线恢复。
- 登录 / 注册、账号删除、配额。
- 服务端持久化（SQLite + Markdown，与桌面 `storage.rs` 同样的目录结构）与多设备同步。

## 参考实现要点

后端可以基本照搬 `src-tauri/src/harness.rs` 的提示词与参数构造（`onboarding_prompt`、`lesson_prompt`、`exam_prompt`、`prompt`……），把 `resolve()` 换成服务器上的 CLI 或各家官方 API。桌面版 15 个 Tauri 命令中，`load_workspace` 到 `cancel` 这 9 个需要服务端实现，其余由前端直接处理。
