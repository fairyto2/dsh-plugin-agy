# Antigravity CLI for DeepSeek Harness

`dsh-plugin-agy` 为 DeepSeek Harness Desktop 和 Web 增加 **Antigravity CLI** 会话预设。新建会话时选定工作目录，即可在 DSH 中使用本机已登录的 AGY 处理任务、查看文件差异并审批工具操作。插件通过 Agent Client Protocol（ACP）连接 `agy acp`。[DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) · [Antigravity ACP 文档](https://antigravity.google/docs/ide/extensions/acp/)

## 运行环境

| 组件 | 要求或已验证版本 |
| --- | --- |
| Node.js | 22 或更高版本，使用 npm 安装依赖 |
| DeepSeek Harness | 已验证 macOS Desktop `0.2.2-rc.5`、Web `0.2.1-rc.5` |
| Antigravity CLI | 已验证 `1.5.15`，可执行文件名为 `agy`，需支持 `agy acp` |

## 安装

将仓库克隆到准备长期保留的目录。DSH 会把插件链接到这份源码。

```sh
git clone https://github.com/fairyto2/dsh-plugin-agy.git
cd dsh-plugin-agy
npm ci --ignore-scripts
```

以运行 DSH 的系统账户执行 `agy --version` 检查 CLI。首次使用该账户时，执行 `agy acp --login` 完成登录。已有 AGY 登录状态的账户可直接安装插件。

### macOS 桌面版

首次安装时，先打开一次 DeepSeek Harness，使应用创建 `desktop` 配置，随后退出应用。在插件目录运行桌面版自带的安装器，再打开应用。

```sh
"/Applications/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh" plugin --profile desktop add "$PWD"
```

在侧栏的 **插件 → 已安装** 中确认 AGY 已启用。

### Web 版

在插件目录中，将插件安装到 `web` 配置并启动服务。已有 Web 实例时，重新启动该实例以加载插件。

```sh
dsh plugin --profile web add "$PWD"
dsh web
```

### 代理设置

在 macOS 上，插件启动 AGY 时会读取系统的 HTTP、HTTPS、SOCKS 代理和例外列表。若系统仅配置 PAC 自动代理，请为启动 DSH 的进程设置 `HTTPS_PROXY`。其他平台使用启动 DSH 时已有的代理环境变量。

## 使用

1. 点击 **新建会话** 并选择工作目录。打开工作区名称右侧的会话预设菜单，选择 **Antigravity CLI**。
2. 在输入框中发送任务。工具执行状态和文件差异显示在对话中。遇到权限请求时，选择 AGY 提供的审批选项。
3. 稍后从 DSH 侧栏重新打开该会话，即可继续原来的 AGY 对话。

| 操作 | 在 DSH 中的位置 |
| --- | --- |
| 切换执行模式 | 点击输入框底部「工作区内修改」右侧的当前模式 |
| 切换模型或思考级别 | 点击输入框右下角的 AGY 模型名称。可选项来自当前 AGY 会话 |
| 执行快捷命令 | 在输入框开头键入 `/`，在 **AGY CLI** 分组筛选命令，例如 `/compact`，选中后填写所需参数并按回车发送 |
| 发送图片 | 添加图片并输入问题。如果 DSH 的默认模型仅支持文本，可选用 `/agy-image` 发送首条图片消息 |
| 控制正在执行的任务 | 发送补充指令，或按 `Esc` 停止。`Ctrl+O` 展开或收起工具详情，`Shift+Enter` 在输入框中换行 |

## 开发与测试

`cordis.patch.yml` 注册宿主插件和会话预设。`index.mjs` 将 AGY 会话交给执行适配器。`host/` 负责 ACP 通信、代理及会话状态，`client/index.js` 将渲染组件和快捷操作接入 DSH 输入框和聊天记录。

安装依赖后，在仓库根目录运行测试。

| 命令 | 检查内容 | 所需环境 |
| --- | --- | --- |
| `npm test` | ACP 握手、进程清理，以及可执行文件缺失时的错误处理 | 本机 AGY CLI |
| `npm run test:live` | 向 AGY 发送消息，关闭子进程后恢复同一会话并验证回复 | 已登录的 AGY、可用网络 |
| `npm run test:web` | 在真实 Chrome 中验证模式、模型、斜线命令、刷新恢复和窄屏布局 | 已登录的 AGY、Chrome、独立 DSH Web 实例 |

运行浏览器测试时，在第一个终端启动独立实例。以下命令会在 `.work/` 中保存测试配置和包含本机登录链接的启动日志。

```sh
umask 077
mkdir -p .work/web-test
export DSH_HOME="$PWD/.work/web-test/dsh-home"
dsh plugin --profile web add "$PWD"
dsh web --no-open --port 38144 > .work/web-test/launch.log 2>&1
```

在第二个终端进入同一仓库，执行下列命令。测试会创建独立工作区。若 Chrome 安装在自定义路径，可设置 `CHROME_BIN`。测试完成后，在第一个终端按 `Ctrl+C` 停止服务。

```sh
DSH_TEST_LAUNCH_LOG="$PWD/.work/web-test/launch.log" npm run test:web
```

## 反馈与贡献

报告问题时，请提供操作系统、DSH 与 AGY 版本、使用的桌面版或 Web 版、复现步骤和实际结果。日志摘录请移除登录链接、令牌和会话内容。提交 Pull Request 时，请说明改动影响的界面或协议行为，以及实际运行过的测试。[提交 Issue](https://github.com/fairyto2/dsh-plugin-agy/issues)
