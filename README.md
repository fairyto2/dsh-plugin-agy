# Antigravity CLI for DeepSeek Harness

`dsh-plugin-agy` 为 DeepSeek Harness Desktop 和 Web 增加 **Antigravity CLI** 会话预设。插件默认使用 `agy acp --dangerously-skip-permissions` 启动本机 AGY，自动批准工具权限请求。已保存的会话在新的 AGY 进程中恢复时也使用该参数。[DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) · [Antigravity ACP 文档](https://antigravity.google/docs/ide/extensions/acp/)

## 运行环境

| 组件 | 要求或已验证版本 |
| --- | --- |
| Node.js | 22 或更高版本，使用 npm 安装依赖 |
| DeepSeek Harness | macOS Desktop `0.2.2-rc.5`、`0.3.0-rc.3`、`0.3.0-rc.5`；Web `0.2.1-rc.5`、`0.3.0-rc.3`、`0.3.0-rc.5` |
| Antigravity CLI | 已验证 `1.5.15`、`1.5.20`，可执行文件名为 `agy`，需支持 `agy acp` |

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
2. 在输入框中发送任务。工具执行状态和文件差异显示在对话中。
3. 稍后从 DSH 侧栏重新打开该会话，即可继续原来的 AGY 对话。

| 操作 | 在 DSH 中的位置 |
| --- | --- |
| 切换执行模式 | 点击输入框左下角的当前模式（例如 `Auto`）。模式选项由 AGY 提供 |
| 切换模型或思考级别 | 点击输入框右下角的 AGY 模型名称。可选项来自当前 AGY 会话 |
| 回答 AGY 提问 | 提问卡片会接替消息输入框。可以逐题选择或填写答案，返回修改后提交整组回答 |
| 查看等待处理的会话 | 左侧会话列表使用 DSH 的「待审批」和「待回答」标记。点击会话即可处理，全部请求结束后标记自动消失 |
| 查看执行轨迹 | 打开会话顶部的「轨迹」，按轮次查看 AGY 的计划步骤与工具调用。选中命令记录可查看输入、执行输出和 AGY 返回的退出码。页签隐藏时，在「设置 → 通用设置」开启「显示代码工作视图」 |
| 执行快捷命令 | 在输入框开头键入 `/`，在 **AGY CLI** 分组筛选命令，例如 `/compact`，选中后填写所需参数并按回车发送 |
| 发送图片 | 添加图片并输入问题。如果 DSH 的默认模型仅支持文本，可选用 `/agy-image` 发送首条图片消息 |
| 控制正在执行的任务 | 发送补充指令，或按 `Esc` 停止。`Ctrl+O` 展开或收起工具详情，`Shift+Enter` 在输入框中换行 |

更新插件源码后，等正在执行的任务结束。在 macOS 上按 `⌘Q` 完全退出 DeepSeek Harness 并重新打开，在 Web 版重新启动 `dsh web` 服务。插件的宿主代码在 DSH 启动时加载。

重新打开原来的 AGY 会话并选择「轨迹」，即可按轮次查看升级前保存的工具调用和计划。历史记录保留每次工具调用的最后一次更新，缺失的执行时间留空。较早的记录可在轨迹顶部继续加载。

## 开发与测试

`cordis.patch.yml` 注册宿主插件和会话预设。`index.mjs` 将 AGY 会话交给执行适配器。`host/` 负责 ACP 通信、代理及会话状态，`client/index.js` 将渲染组件和快捷操作接入 DSH 输入框和聊天记录。

在仓库根目录执行 `npm ci` 后，可以运行以下测试。模型响应由 `test/support/agy` 按用例生成。测试进程通过 ACP 标准输入输出通信，文件、附件与会话记录均写入独立的测试工作区。

| 命令 | 检查内容 | 运行环境 |
| --- | --- | --- |
| `npm test` | 插件预设、代理、附件转换、状态持久化、ACP 握手、关闭及恢复会话 | Node.js |
| `npm run test:session`（也可使用 `npm run test:live`） | 在新的测试模型进程中恢复会话并读取上一轮内容 | Node.js |
| `npm run test:web` | DSH HTTP 接口、图片消息去重、追加与取消、交互表单，以及 Chrome 中的工具调用、审批、输入框和快捷键 | Node.js、DSH、pnpm、Chrome |
| `bash test/run-upgrade.sh` | 旧插件运行两个轮次，升级并重启 DSH 后，用 Chrome 打开原会话的轨迹，检查工具详情、轮次归属和重复记录 | 同 Web 测试，Git 历史包含提交 `2be3e6f` |

`npm run test:web` 会创建独立的 DSH Web 配置，安装当前仓库中的插件，并在测试结束后关闭服务。默认端口为 38144，可通过 `DSH_TEST_PORT` 修改。自定义 Chrome 路径使用 `CHROME_BIN`。测试配置和含本地登录链接的启动日志保存在已被 Git 忽略的 `.work/` 下。

GitHub Actions 工作流 `Plugin tests` 在推送、拉取请求和手动运行时执行。Linux 和 macOS 运行后端与 ACP 测试，Linux 另行启动 DSH 和 Chrome 执行集成测试。工作流使用固定模型响应，无需模型账户或 API 密钥。

## 反馈与贡献

报告问题时，请提供操作系统、DSH 与 AGY 版本、使用的桌面版或 Web 版、复现步骤和实际结果。日志摘录请移除登录链接、令牌和会话内容。提交 Pull Request 时，请说明改动影响的界面或协议行为，以及实际运行过的测试。[提交 Issue](https://github.com/fairyto2/dsh-plugin-agy/issues)
