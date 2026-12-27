# OwnTeacher 开发规则

## 桌面测试必须使用红色图标的测试版

- 开发调试、界面验收和自动化桌面测试，一律启动红色图标的 Debug 版。优先使用 `npm run tauri -- dev`；若需直接启动可执行文件，先启动本项目的 Vite 开发服务，再运行 `src-tauri/target/debug/ownteacher.exe`。
- 启动后确认标题栏及窗口图标为红色（`src/assets/book-dev.png`、`src-tauri/icons/dev.ico`）。如果显示正式版黑色图标，停止该测试实例并检查启动方式，不要继续测试。
- 禁止直接启动 `src-tauri/target/release/ownteacher.exe`、便携版或已安装的正式版代替测试版。只有用户明确要求安装或验证正式版时才操作正式版。
- 测试使用独立的 `OWNTEACHER_DATA_DIR` 和隔离的 WebView2 用户数据。需要真实课程时只读复制到测试目录，不修改用户的学习记录。只关闭本次启动的测试进程，不按进程名批量关闭，不打断用户正在使用的正式版。
