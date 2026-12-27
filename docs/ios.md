# iPhone（iOS）构建说明

手机版复用同一套 Vue 前端和 Rust 后端，用 Tauri 2 的 iOS 支持打包。手机上不调用本机 CLI（pi / Codex / Claude Code / Qwen Code / agy 在 iOS 上不能运行），只通过 **MiniMax 开放平台（国内站）的 API Key 登录**直接对话；设置页在手机上只显示 MiniMax 登录面板。

## 本机（这台 Mac）已配置好的环境

| 工具 | 位置 | 说明 |
| --- | --- | --- |
| Xcode | `/Applications/Xcode.app` | iOS SDK 和模拟器 |
| Node 24 | `~/.local/node/bin` | `npm`、`npx tauri` |
| Rust + iOS 目标 | `~/.cargo/bin` | 已装 `aarch64-apple-ios`、`aarch64-apple-ios-sim`、`x86_64-apple-ios` |
| xcodegen | `~/.local/bin/xcodegen` | Tauri 生成 Xcode 工程用 |
| CocoaPods 1.11.3 | `~/.gem/ruby/2.6.0/bin/pod` | 用系统 Ruby 2.6 安装的兼容版本 |
| brew 占位脚本 | `~/.local/bin/brew` | 本机没有 Homebrew；只是让 `tauri ios` 的依赖检查通过，不会真的安装东西 |
| Xcode 工程 | `src-tauri/gen/apple/`（已提交） | 由 `tauri ios init` 生成后作为源维护；改了 `project.yml` 就在该目录跑 `xcodegen generate`。`build/`、`Externals/` 由 `gen/apple/.gitignore` 忽略 |

每次开新终端先执行：

```bash
export PATH="$HOME/.local/node/bin:$HOME/.local/bin:$HOME/.gem/ruby/2.6.0/bin:$HOME/.cargo/bin:$PATH"
cd ~/code/OwnTeacher
```

## 应用图标

- 源文件：`src-tauri/icons/app-icon.svg`（桌面：圆角透明）和 `src-tauri/icons/app-icon-ios.svg`（iOS：整块不透明方底，圆角由系统裁）。图样是深色底 + 白色书本（书签）+ 天蓝色星点。
- 桌面图标：`npx tauri icon src-tauri/icons/app-icon.svg` 重写 `src-tauri/icons/` 下的 png/icns/ico（会顺带生成不用的 `Square*.png`、`StoreLogo.png`、`android/`，删掉即可）。
- iOS 图标：`npx tauri icon src-tauri/icons/app-icon-ios.svg` 生成 `src-tauri/gen/apple/Assets.xcassets/AppIcon.appiconset/` 全部尺寸，然后跑 `python3 tools/flatten-ios-icons.py` 去掉 alpha 通道（App Store 不接受带透明度的图标）。
- `src-tauri/gen/apple/project.yml` 已设置 `ASSETCATALOG_COMPILER_APPICON_NAME: AppIcon` 和 Info.plist 的 `CFBundleIconName: AppIcon`（缺这两项 Xcode 不会把图标编进 App）。

## 已经验证过的

- `npx tauri ios build --debug --target aarch64-sim --no-sign --ci`：模拟器包构建成功，并在 iPhone 17 模拟器上启动，设置页正常显示 MiniMax 登录面板，主屏幕显示 App 图标。
- `npx tauri ios build --debug --target aarch64 --no-sign --ci`：真机 arm64 的未签名 `.ipa` 构建成功（在 `src-tauri/gen/apple/build/arm64/OwnTeacher.ipa`）。
- 没有 Apple 开发者证书时只能构建到这一步；安装到真机需要在 Xcode 里用你的 Apple ID 签名。

## 手机连上后怎么装

### 方式 A：Xcode 直接运行（免费 Apple ID 也可以）

1. 数据线连上 iPhone，手机上信任这台电脑；iPhone「设置 → 隐私与安全性 → 开发者模式」打开并重启（第一次需要）。
2. 打开工程：
   ```bash
   open src-tauri/gen/apple/ownteacher.xcodeproj
   ```
3. Xcode 顶部选 scheme `ownteacher_iOS`，目标选你的 iPhone。
4. 左侧选 `ownteacher_iOS` → Signing & Capabilities → 勾选 Automatically manage signing → Team 选你的 Apple ID（没有就 Add an Account 登录）。如果提示 Bundle Identifier 冲突，把 `PRODUCT_BUNDLE_IDENTIFIER` 改成唯一值如 `app.ownteacher.rin`。
5. 点 Run（▶）。第一次会编译 Rust（几分钟），之后手机会出现 OwnTeacher 图标。
6. 免费账号的签名 7 天后过期，重新点一次 Run 即可；想长期使用需要 Apple Developer Program（$99/年）并配置 developmentTeam，可走 TestFlight。

说明：Bundle ID 和 Team 也可以写进 `src-tauri/tauri.conf.json` 的 `bundle.iOS.developmentTeam`，或运行时设环境变量 `APPLE_DEVELOPMENT_TEAM=你的TeamID`；`tauri ios dev --host <这台Mac的IP>` 还能无线调试。命令行走设备安装时 Tauri CLI 可能会调用 `ios-deploy` / `libimobiledevice`——本机没有这两个工具，直接走方式 A 的 Xcode 最简单。

### 方式 B：命令行开发模式（模拟器）

```bash
npx tauri ios dev "iPhone 17" --no-watch
```

## 手机上的行为差异

- 不再显示自绘标题栏的最小化 / 最大化 / 关闭按钮、检查更新、桌面数据目录里的笔记文件路径。
- 不显示本机 CLI 助教（pi / Codex / Claude Code / Qwen Code / agy），只显示 MiniMax（国内站）的 API Key 登录。
- 打开外部资料链接改用系统浏览器（`tauri-plugin-opener`），不再调用 `open` 命令。
- 数据（SQLite 课堂、Markdown 笔记、`credentials.json`）存在 iPhone 应用沙盒的数据目录里。
- 主界面在窄屏下已有基础适配（<825px 时侧栏和助教面板改为覆盖层），但还没针对 iPhone 做完整的单手/竖屏打磨，拿到真机后再按实际效果调整。

## 代码上为 iOS 做的改动

- `src-tauri` 拆出 `src/lib.rs`（`#[cfg_attr(mobile, tauri::mobile_entry_point)] pub fn run()`），`src/main.rs` 只调用 `ownteacher_lib::run()`；`Cargo.toml` 加 `[lib] crate-type = ["staticlib", "cdylib", "rlib"]`（Tauri 移动端要求）。
- `src/bridge/`：`Bridge` 加 `mobile`；`TauriBridge` 在 iPhone/iPad/Android 的 UA 下 `native=false, mobile=true`，不显示桌面窗口功能；`api.ts` 导出 `mobile`。
- `Setup.vue`：手机上隐藏本机 Harness 选择，只显示 MiniMax 登录面板；`workspace.ts` 默认首选助教在手机上为 `minimax`。
- `main.rs` 的 `window_action` 用 `#[cfg(desktop)]` 包住桌面窗口方法，iOS 能编译。
- `links.rs` 在 iOS/Android 上调用 `tauri-plugin-opener` 的 `open_url`。
