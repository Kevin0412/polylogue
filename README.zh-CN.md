# Polylogue

本地优先的**多模型专家会诊**工作台（Web 图形界面）。把同一个有价值的问题同时发给多个模型（Claude、GPT、Gemini、DeepSeek、Qwen、Kimi、GLM、MiniMax、豆包、Grok、MiMo……），**每个模型的回答保存在独立分支**，可对比、可分别追问、可归并为检查点与交接文档——通过浏览器使用，也可以让其他 Agent 通过 MCP 使用。

它还原的是"把一个问题粘到十几个 AI 网页里、逐个读回答、分别追问、最后自己综合"这个真实工作流——但结构化、可持久、可编程。

## 功能

- **两种交互模式**——手动（你决定问谁、怎么问）和代理（协调者规划 → 分发 → 综合，计划可先审批再执行）；另有面向外部 Agent 的 MCP 模式。
- **独立分支**——两个模型答得再像也各归各，数据层永不合并。
- **路由链与安全回退**——每个专家走"渠道+模型"路由链，末端兜底是人工网页补录。明确错误（缺 key、超额）自动切换；不确定错误（超时、断连）绝不静默切换。
- **约 25 家厂商预置**——填上 key 就能用，几乎全部走 OpenAI 兼容适配器；支持流式、用量、成本标记。
- **长材料与附件**——共享材料只存一份；文本/图片附件有稳定 ID，图片在浏览器端自动压缩后上传。
- **分析产物**——分支摘要、跨专家比较、共识/分歧/独特见解、检查点、交接文档——永远可追溯到原始消息，绝不取代原文。
- **MCP 服务器 + Agent Skill**——HTTP 与 MCP 共用同一套应用服务和同一个 SQLite 库，Agent 做的操作在网页上实时可见。

## 环境要求

Node.js ≥ 20（建议 22），npm。

## 快速开始

```bash
./start.sh             # 安装依赖（如需）+ 构建 + 启动，浏览器打开 http://localhost:8787
./start.sh --dev       # 开发模式：API(:8787) + 前端热更新(:5173)，Ctrl+C 同时停止
```

开箱即用的是**假模型演示面板**（零配置）。配置真实厂商的 API key 后即可用真模型。

## 配置 API 密钥

三种方式，密钥都不进数据库、不进配置导出：

1. **配置页粘贴（最简单）**——在「配置」页对应渠道处直接粘贴 key，写入本地文件 `config/secrets.local.json`（自动 `chmod 600`）。只写不读：界面上只显示"已配置/缺失"，永远不回显密钥本身，立即生效。
2. **环境变量**——启动前设置，如 `DEEPSEEK_API_KEY=…`。
3. **手动编辑密钥文件**——`config/secrets.local.json`（已 gitignore），格式见 `config/secrets.local.example.json`；手动编辑后需重启后端。

只填你用的厂商即可——没有 key 的渠道会自动落到人工网页补录。

## 自定义厂商 / 模型（免改代码）

- 配置页有「+ 添加 API」表单，可一步创建 OpenAI 兼容的渠道+模型+专家。
- 或者放一个 `config/custom.json`（模板见 `config/custom.json.example`），每次启动时**只增不改**地合并进目录；路径可用环境变量 `POLYLOGUE_CUSTOM_CONFIG` 覆盖。
- 内置种子目录升级时同样只增不改，你的修改永远不会被覆盖。

## MCP（给 Agent 用）

```bash
npm run build && node apps/mcp/dist/main.js   # 与网页共用 data/polylogue.db
```

注册到 Claude Code（`.mcp.json`）：

```json
{
  "mcpServers": {
    "polylogue": {
      "command": "node",
      "args": ["apps/mcp/dist/main.js"],
      "cwd": "/absolute/path/to/polylogue"
    }
  }
}
```

18 个工具，常用一个就够：`consult_experts`（一次调用完成建会诊+群发+取回原始回答）。Agent Skill 见 `skills/polylogue-consult/`。

## 测试

```bash
npm test              # 后端 + 前端全部测试
npm run verify        # 测试 + 类型检查 + 构建 + 冒烟（含真实 Chromium，不产生付费调用）
```

## 说明

- 界面语言目前为简体中文。英文文档（含完整厂商密钥对照表、架构说明）见 [README.md](README.md)，架构细节见 `docs/ARCHITECTURE.md`。
- 服务默认只监听 `127.0.0.1`（可用 `HOST` 环境变量覆盖），HTTP API 无鉴权，请勿直接暴露到公网。

## 许可证

MIT，见 [LICENSE](LICENSE)。
