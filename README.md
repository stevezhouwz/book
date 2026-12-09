# 流光记账（Lumen Ledger）

基于 **React + TypeScript + Vite + Tauri 2** 构建的跨平台本地记账 App，支持打包 **Android** 与 **iOS**。

## 核心功能

- **极速记账**：底部弹窗 + 分类网格 + 内置 `+ / -` 计算器键盘 +「再记」连记 + 备注/账户/时间选择
- **统计图表**：月/年趋势柱状图（点击柱子看明细）、分类占比环形图 + 排行、环比变化
- **预算管理**：月度总预算 + 分类预算，记账达 80% / 超支自动提醒
- **多账户与资产**：现金/储蓄卡/信用卡/支付宝/微信/投资，净资产与负债统计、余额脱敏、账户间转账、账户流水详情
- **周期记账**：房租、订阅、工资等按天/周/月/年到期自动补记
- **数据备份与恢复**：JSON 完整备份/恢复、CSV 账单导出/导入（自动识别并创建缺失分类与账户）
- **隐私与外观**：浅色 / 深色 / 跟随系统、多币种符号、3×3 手势密码、后台自动锁定、原生指纹/面容解锁（Android / iOS）

## 云端一键打包 Android APK + iOS IPA（无需 Mac / 无需装环境）

项目已内置 GitHub Actions 工作流（`.github/workflows/build-mobile.yml`）：

1. 在 GitHub 新建一个仓库，把 `ledger-app` 推送到 `main` 分支：
   ```bash
   git init
   git add .
   git commit -m "init lumen ledger"
   git branch -M main
   git remote add origin https://github.com/<你的用户名>/<仓库名>.git
   git push -u origin main
   ```
2. 打开仓库的 **Actions** 页面，等待约 6~10 分钟编译完成（也可以手动点 **Run workflow** 触发）。
3. 在编译结果的 **Artifacts** 中下载：
   - **`LumenLedger-Android-APK`**：已签名，直接传到安卓手机点击安装即可。
   - **`LumenLedger-iOS-IPA`**：未签名真机包，用 **Sideloadly / AltStore / 爱思助手**（免费 Apple ID 自签）或 **TrollStore** 安装到 iPhone 测试。

## 本地预览（Web）

浏览器中会自动降级为 `localStorage` 存储，可直接体验全部界面与功能：

```bash
npm install
npm run dev
```

## 打包 Android（Windows / macOS / Linux）

### 1. 安装环境
1. 安装 [Rust](https://rustup.rs/)，并添加 Android 编译目标：
   ```bash
   rustup target add aarch64-linux-android armv7-linux-androideabi i686-linux-android x86_64-linux-android
   ```
2. 安装 **Android Studio**，在 SDK Manager 中安装：
   - Android SDK Platform（API 34+）
   - Android SDK Platform-Tools
   - NDK (Side by side)
3. 配置环境变量：
   - `JAVA_HOME`（JDK 17，可使用 Android Studio 自带的 `jbr`）
   - `ANDROID_HOME`（例如 `C:\Users\<你>\AppData\Local\Android\Sdk`）
   - `NDK_HOME`（例如 `%ANDROID_HOME%\ndk\<版本号>`）

### 2. 生成应用图标（可选）
准备一张 `1024×1024` 的 `app-icon.png` 放到项目根目录（可用 `public/favicon.svg` 导出），执行：
```bash
npm run icon
```

### 3. 初始化并构建 APK
```bash
npm run android:init   # 首次初始化 src-tauri/gen/android
npm run android:dev    # 真机 / 模拟器调试
npm run android:build  # 打出 Release APK（位于 src-tauri/gen/android/app/build/outputs/apk/）
```

## 打包 iOS（需 macOS + Xcode）

1. 在 macOS 上安装 Xcode、CocoaPods 与 Rust iOS 目标：
   ```bash
   rustup target add aarch64-apple-ios x86_64-apple-ios aarch64-apple-ios-sim
   ```
2. 在 `src-tauri/tauri.conf.json` 的 `bundle.iOS` 中配置你的 `developmentTeam`（Apple Developer Team ID）。
3. 初始化并运行 / 打包：
   ```bash
   npm run ios:init   # 首次初始化 Xcode 工程
   npm run ios:dev    # 模拟器或真机运行
   npm run ios:build  # 构建 IPA
   ```
   > 如需在 iOS 上启用 Face ID，请在 `src-tauri/gen/apple/<项目>/Info.plist` 中添加 `NSFaceIDUsageDescription` 说明文字。
