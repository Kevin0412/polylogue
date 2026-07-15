你将在 Auto Mode 下独立完成一个完整项目。我不会在中途进行人工确认，也不会逐阶段回复你。

你的任务不是只输出 plan，也不是尽快堆出所有功能，而是持续执行以下循环：

设计 → 实现 → 测试 → 结构审查 → 重构 → 再测试

直到交付一个可以在 Linux 本地运行、经过完整测试和实际冒烟验证的多模型专家会诊工作区。

不要在完成计划后停止。不要因为缺少 API Key、缺少某个 CLI、没有付费额度或无法访问真实模型而停止。真实服务不可用时，使用 fake adapter、mock server 和 manual 渠道完成开发与测试。

---

# 一、项目目标

实现一个本地优先、以网页 GUI 为主要界面的多模型专家会诊系统。

它不是普通聊天软件，也不是简单的“批量群发提示词”。

它需要模拟并优化用户原本的工作方式：

1. 将同一份有价值的问题或材料复制到多个 AI App。
2. 阅读 Claude、GPT、Gemini、DeepSeek、Qwen、Kimi、GLM、MiniMax、Doubao、Grok、Mistral 等十几个模型的不同回复。
3. 对不同模型分别进行多轮追问。
4. 比较模型的关注点、推理方式、审美、立场和信息增量。
5. 对当前阶段进行收束。
6. 生成可以继续交给其他 AI Agent 使用的上下文。

典型任务包括：

* 几万字文章或小说赏析；
* 创意和文学分析；
* 技术方案评估；
* 项目架构讨论；
* 复杂选择与决策；
* 代码和设计审查；
* 其他值得调用多个模型的问题。

它不是高频日常聊天工具，但单次会诊可能材料很长、专家很多、持续多轮。

---

# 二、两个必须分开的维度

实现中必须明确区分“交互模式”和“调用渠道”。

## 2.1 交互模式

### 手动会诊模式

由人类用户控制本轮操作：

* 选择调用哪些专家；
* 选择发送同一提示词还是不同提示词；
* 对某个专家单独追问；
* 对若干专家广播追问；
* 从上一位专家复用同一条追问；
* 查看各专家原始回答；
* 决定何时生成分析产物和阶段收束。

这里的“手动”表示由人决定会诊路径，不表示模型一定通过人工网页调用。

### 代理会诊模式

用户只和一个调度模型对话，体验接近普通 AI App。

调度模型负责：

* 理解用户本轮意图；
* 决定是否需要调用专家；
* 决定调用哪些专家；
* 决定使用完全相同的提示词还是专家化提示词；
* 并发执行专家调用；
* 阅读专家回复；
* 向用户给出综合回答；
* 更新会诊状态；
* 在需要时建议或生成阶段收束。

代理模式中仍然必须保留并展示：

* 每个专家实际收到的完整提示词；
* 每个专家的完整原始回复；
* 调度模型的综合回答；
* 本轮调用计划；
* 提示词是否被调度模型改写。

### 外部 Agent 模式

Claude Code、Codex 或其他支持 MCP 的 Agent 可以成为外部调度者。

外部 Agent 通过 MCP：

* 创建会诊；
* 查询专家；
* 调用专家；
* 分别追问；
* 提交人工网页回复；
* 获取比较结果；
* 生成阶段收束；
* 获取 handoff；
* 将结论继续用于当前任务。

网页 GUI 和 MCP 必须操作同一份数据。

## 2.2 调用渠道

调用渠道是专家实际被访问的路径：

* 本地 CLI；
* 官方 API；
* OpenRouter；
* OpenAI-compatible API；
* 手动网页补录。

“手动会诊模式”和“manual 调用渠道”不是同一概念。代码、数据库、接口命名中不要混淆。

---

# 三、核心领域模型

不要把整个会诊存成一个巨大 JSON。

至少明确建模以下概念。

## 3.1 ModelFamily

模型家族或产品家族，例如：

* Claude
* OpenAI / GPT / Codex
* Gemini
* DeepSeek
* Qwen
* Kimi
* GLM
* MiniMax
* Doubao
* Grok
* Mistral

它主要用于 GUI 分组和统计，不直接决定调用方式。

## 3.2 ModelProfile

具体模型配置，例如：

* Claude Sonnet 某版本
* Claude Fable 某版本
* 某个 GPT/Codex 模型
* Gemini Pro
* Gemini Flash
* DeepSeek Pro
* DeepSeek Flash
* Qwen Max
* Kimi K2

字段至少包括：

* id
* label
* familyId
* provider model ID
* capabilities
* context limit
* output limit
* vision support
* streaming support
* reasoning support
* cost tier
* input/output price
* enabled

不要把“当前最新模型”写死在代码中。模型应通过配置页添加、修改、禁用和复制。

## 3.3 ChannelInstance

一个已配置的调用入口，例如：

* 本机 Claude CLI
* 本机 Codex CLI
* OpenRouter 账户
* Anthropic 官方 API
* OpenAI 官方 API
* Google Gemini API
* DeepSeek 官方 API
* 某个 OpenAI-compatible 服务
* Manual Web Import

字段至少包括：

* id
* label
* adapter type
* base URL
* secret reference
* CLI binary
* CLI arguments
* enabled
* readiness
* priority
* capabilities
* vendor metadata

API Key 不得出现在日志和普通配置导出中。

配置中保存 secret reference。真实密钥可以来自：

* 环境变量；
* 本地 secrets 文件。

本地 secrets 文件必须：

* 被 `.gitignore` 忽略；
* 在 Linux 下尽量设置为仅当前用户可读；
* 在前端中只显示掩码；
* 永远不写入调用日志。

## 3.4 ExpertProfile

专家席位表示“这位专家”在会诊中的身份。

它不是厂商，也不等于渠道。

例如可以同时存在：

```text
Claude Sonnet
Claude Fable
Gemini Pro
Gemini Flash
GPT/Codex
DeepSeek Pro
DeepSeek Flash
Qwen
Kimi
GLM
MiniMax
Doubao
Grok
Mistral
```

字段至少包括：

* id
* label
* familyId
* description
* avatar or initials
* enabled
* tags
* optional expert system prompt
* route chain
* default participation
* premium policy

每个 route 绑定：

* 一个 ChannelInstance；
* 一个 ModelProfile；
* 优先级；
* cost tier；
* 是否允许自动回退。

一个家族可以创建多个 ExpertProfile。

默认情况下不要给专家添加角色扮演提示词，因为用户经常希望比较模型本身的差异。专家角色提示词是可选配置，并且必须在 GUI 中明确显示是否启用。

## 3.5 Consultation

一次完整会诊。

至少包含：

* id
* title
* interaction mode
* origin prompt
* shared material
* attachments
* selected experts
* coordinator settings
* createdAt
* updatedAt
* archivedAt

## 3.6 Branch

每个专家在一次会诊中的独立对话分支。

不同专家永远保留独立历史。

即使两个模型回答非常相似，也不得在数据层合并会话状态。可以在分析产物中将它们标记为重复或相似，但原始分支必须保持独立。

## 3.7 Round

用于组织用户观察到的会诊轮次。

一次 Round 可以包含：

* 一条人类原始消息；
* 一份调度计划；
* 零个或多个专家 Dispatch；
* 专家回复；
* 一份代理模式综合回复。

手动模式中，不同专家可能在某轮收到不同提示词。

## 3.8 Message

逻辑会话消息：

* user
* assistant
* coordinator
* system-generated

完整本地 Message 历史是会话的唯一事实来源。

CLI session ID 或 API conversation ID 只能作为调用优化，不能成为会话唯一状态。

## 3.9 Dispatch

某一轮准备向某个专家发送的请求。

至少记录：

* consultation
* round
* branch
* expert
* original user message
* final expert prompt
* dispatch strategy
* generatedBy
* prompt template version
* status

`generatedBy` 可能是：

* human
* internal coordinator
* external agent
* copied from another dispatch

## 3.10 Invocation

为了完成一个 Dispatch 而进行的一次实际渠道调用。

一个 Dispatch 可以产生多个 Invocation：

```text
Claude CLI 明确额度耗尽
→ OpenRouter 调用成功
```

每个 Invocation 必须独立记录：

* expert
* model
* channel
* actual prompt
* request payload metadata
* provider session ID
* status
* raw response
* parsed response
* partial output
* usage
* estimated cost
* cost type
* startedAt
* completedAt
* raw error
* error classification

不得在 Branch 上存放一个会被后续请求覆盖的 `channelUsed` 字段。

## 3.11 AnalysisArtifact

所有“总结、比较、综合、风险检查”都统一建模为 AnalysisArtifact。

至少支持：

* branch digest
* round comparison
* consensus map
* disagreement map
* unique insight report
* redundancy report
* stance evolution
* evidence ledger
* overreach review
* open questions
* next-round suggestions
* final synthesis
* checkpoint
* handoff context

每个 Artifact 必须记录：

* artifact type
* source branch positions
* source message IDs
* source response IDs
* generator model
* generator channel
* prompt template version
* structured result
* raw result
* createdAt

分析产物不能代替原始回复。

---

# 四、渠道路由和回退

每个 ExpertProfile 配置一条 route chain。

例如：

```text
Claude Sonnet
1. Claude CLI + 某模型
2. OpenRouter + 某 Claude 模型
3. Anthropic API + 某 Claude 模型
4. Manual Web Import
```

```text
Gemini Pro
1. Google Gemini API
2. OpenRouter
3. Manual Web Import
```

```text
Qwen
1. 官方或兼容 API
2. OpenRouter
3. Manual Web Import
```

Manual Web Import 可以作为所有专家的最终兜底，但允许在配置页关闭。

## 4.1 Readiness Check

启动和配置保存后检测：

* CLI 是否存在；
* CLI 是否可执行；
* CLI 是否已认证；
* API Key 是否存在；
* base URL 是否可访问；
* 模型是否可用；
* 渠道支持哪些能力。

不要假设产品文档中的 CLI 命令永久正确。

实现时必须读取本机：

```bash
claude --help
codex --help
```

根据当前安装版本确认：

* 非交互调用方式；
* JSON 输出方式；
* 会话恢复方式；
* 模型指定方式。

若本机不存在 CLI，仍然完成 adapter、contract test 和 manual fallback。

## 4.2 Invocation 状态机

至少支持：

```text
queued
running
streaming
completed
waiting_manual
failed_retryable
failed_uncertain
cancelled
interrupted
```

允许自动尝试下一渠道：

* CLI 不存在；
* 缺少 API Key；
* 明确未认证；
* 明确额度耗尽；
* 明确模型不可用；
* 请求尚未发出前的配置错误；
* 明确的安全可重试错误。

禁止静默自动回退：

* timeout；
* connection reset；
* 进程被终止；
* 已获得部分输出；
* 无法确认是否已经产生响应或扣费；
* 其他不确定错误。

这些情况记录为 `failed_uncertain`，由用户选择：

* 原渠道重试；
* 切换下一渠道；
* 转为网页补录；
* 标记忽略。

## 4.3 Provider Session

Claude/Codex CLI 的 session ID 单独存入 channel session state。

切换渠道后不得假设新渠道认识旧渠道 session。

当 provider session ID 丢失或失效时，系统必须能够使用本地完整历史重新构造上下文。

---

# 五、适配器体系

定义统一的 ChannelAdapter 接口。

至少实现：

* FakeChannelAdapter
* ManualChannelAdapter
* ClaudeCliAdapter
* CodexCliAdapter
* OpenAICompatibleAdapter
* AnthropicAdapter
* GeminiAdapter

OpenAICompatibleAdapter 用于：

* OpenAI-compatible 服务；
* DeepSeek；
* OpenRouter；
* 其他兼容厂商。

不要假定所有兼容服务能力完全一致。

为每个 ChannelInstance 或 vendor 配置 capability：

* text
* images
* streaming
* usage
* reasoning
* system role
* tool calling

如果某模型不支持图片：

* 不得静默丢弃图片；
* GUI 和 Dispatch 中显示能力不匹配；
* 允许用户跳过该专家；
* 或生成纯文本替代说明；
* 或进入 manual 状态。

所有 adapter 必须通过统一的 contract tests。

真实付费 API 不得出现在自动测试中。

---

# 六、配置页

必须提供完整配置页，而不是只依赖 JSON 文件。

配置页至少包含以下区域。

## 6.1 渠道

用户可以：

* 新增渠道；
* 选择 adapter 类型；
* 设置 base URL；
* 绑定 secret reference；
* 设置 CLI binary；
* 调整渠道优先级；
* 启用或禁用；
* 运行连接测试；
* 查看 readiness；
* 查看最后一次错误；
* 查看支持能力。

## 6.2 模型

用户可以：

* 新增任意模型；
* 编辑 provider model ID；
* 选择模型家族；
* 配置上下文长度；
* 配置输出上限；
* 配置能力；
* 配置价格；
* 配置 cost tier；
* 启用或禁用；
* 克隆现有模型。

不要只硬编码四五个模型。

项目可以提供少量示例配置，但系统必须能够承载十几个乃至更多模型。

## 6.3 专家

用户可以：

* 创建专家席位；
* 绑定家族；
* 配置 route chain；
* 为每条 route 选择模型和渠道；
* 拖动渠道优先级；
* 设置专家标签；
* 设置是否默认参与；
* 设置是否为 premium；
* 设置可选专家提示词；
* 测试实际调用。

支持专家集合或预设，例如：

* 全部专家
* 海外模型
* 国内模型
* 文学会诊
* 编程会诊
* 低成本
* 订阅优先
* 自定义集合

## 6.4 调度模型

配置：

* 使用哪个 ExpertProfile 或 ModelProfile 作为 coordinator；
* 调度渠道路由；
* 首轮是否默认调用全部选中专家；
* 后续最少/最多专家数；
* 并发限制；
* 单轮预算；
* premium 模型是否允许自动调用；
* 是否允许调度器不调用专家直接回答；
* 是否允许专家化改写；
* 是否要求保留用户原话；
* 是否在执行前展示计划；
* 自动执行或人工确认计划。

## 6.5 分析与总结

配置：

* branch digest 生成模型；
* cross-analysis 生成模型；
* checkpoint 生成模型；
* handoff 生成模型；
* 是否复用 coordinator；
* 每种产物的上下文预算；
* 是否允许读取完整原始回答；
* 是否启用闲置候选 checkpoint；
* 默认生成哪些分析产物；
* 提示词模板版本。

## 6.6 提示词模板

所有系统内部提示词必须：

* 独立文件或独立数据库记录；
* 有稳定 ID；
* 有版本号；
* 可以在高级配置页查看和编辑；
* 可以恢复默认版本；
* 每次调用记录实际版本；
* 不得散落硬编码在 application service 中。

至少包含：

```text
coordinator_plan
expert_prompt_wrapper
coordinator_synthesis
branch_digest
cross_expert_analysis
checkpoint
handoff
structured_output_repair
```

## 6.7 通用设置

包括：

* 数据目录；
* 最大并发数；
* 默认超时；
* 自动保存；
* 闲置 checkpoint 时间；
* 默认专家集合；
* 成本显示货币；
* 是否允许自动 premium；
* 配置导入导出。

配置导出不得包含明文密钥。

---

# 七、会诊页面

由于专家数量可能达到十几个，不要把所有专家永久横向排成十几列。

页面建议采用：

```text
左侧：会诊列表
中间：主要对话或轮次内容
右侧：专家状态、筛选、调用计划
顶部：模式切换、比较视图、阶段收束、设置
```

保证小屏幕也可用，但桌面 Linux 浏览器是主要目标。

---

# 八、手动会诊模式

手动会诊模式按 Round 组织。

## 8.1 创建会诊

用户输入：

* 标题；
* 原始问题；
* 长文本材料；
* 附件；
* 图片；
* 专家集合；
* premium 开关；
* 是否需要统一搜索材料。

首次发送时，可以选择：

* 发给全部已选专家；
* 只发给部分专家；
* 仅创建会诊，不立即调用。

## 8.2 轮次展示

每轮显示：

* 人类原始消息；
* 目标专家；
* 本轮提示词策略；
* 每个专家的运行状态；
* 每个专家的回复卡片。

十几个回复采用：

* 卡片列表；
* 可按家族分组；
* 可筛选；
* 可折叠；
* 可只看有新信息的回复；
* 可只看失败或等待人工补录的专家。

不要默认同时渲染十几个完整长回复。

## 8.3 单专家追问

用户可以打开某个专家分支，像普通 AI App 一样继续多轮对话。

只将该专家自己的历史发送给它。

## 8.4 广播追问

用户可以将相同提示词发给：

* 全部专家；
* 当前筛选专家；
* 某个专家集合；
* 手动勾选的专家。

每个专家仍然保留独立历史。

## 8.5 复用提示词

提供：

* 复用上一轮广播提示词；
* 复用发给某个专家的提示词；
* 将某专家本轮提示词复制到其他专家；
* 在复用后修改再发送。

不要把它做成复杂独立工作流。

## 8.6 Manual Web Import

当专家落到 ManualChannelAdapter：

内联显示：

* 目标专家；
* 目标 App 提示；
* 完整待复制提示词；
* 一键复制；
* 粘贴回复输入区；
* 保存为普通 assistant message。

人工补录完成后，该专家可以继续下一轮。

不要使用 modal 完成主要补录流程。

---

# 九、代理会诊模式

代理模式的主界面应当像普通 AI App。

用户只和 coordinator 对话。

每个 coordinator 回合显示：

* 用户消息；
* 调度计划摘要；
* 专家执行状态；
* coordinator 综合回复；
* 可展开的专家回答包；
* 每位专家实际收到的提示词；
* 模型、渠道、token、成本徽章。

## 9.1 三种调度策略

### Verbatim Broadcast

所有选中专家收到完全相同的用户提示词。

不得由 coordinator 私自改写。

适合比较模型本身差异。

### Wrapped Broadcast

所有专家保留完全相同的用户原话，但 coordinator 可以添加一段统一说明。

例如：

```text
共享任务说明
用户原始消息，逐字保留
```

### Specialized Dispatch

coordinator 为不同专家生成不同任务。

必须展示每个专家实际提示词。

适合真正分工解决复杂问题。

## 9.2 Coordinator 每轮流程

每轮必须明确执行：

```text
读取用户消息
→ 读取 consultation memory
→ 生成结构化 dispatch plan
→ 执行专家调用
→ 收集专家回复
→ 生成用户可见综合回答
→ 更新 consultation memory
```

不要把 plan、synthesis 和 memory update 混成一次不可检查的大调用。

## 9.3 Dispatch Plan

调度模型必须输出结构化计划，至少包含：

```json
{
  "strategy": "verbatim_broadcast | wrapped_broadcast | specialized | no_call",
  "directAnswerAllowed": false,
  "reason": "...",
  "dispatches": [
    {
      "expertId": "...",
      "prompt": "...",
      "purpose": "...",
      "expectsNovelPerspective": true
    }
  ],
  "manualExpertsExpected": [],
  "estimatedValue": "...",
  "stopAfterThisRound": false
}
```

经过 schema 校验后才能执行。

解析失败时：

1. 进行一次结构修复；
2. 仍失败则保存原文并显示错误；
3. 不得盲目调用全部专家。

## 9.4 Consultation Memory

代理模式需要单独维护结构化状态，不得只依赖完整聊天记录。

至少包括：

```json
{
  "userGoal": "...",
  "currentFocus": "...",
  "confirmedFindings": [],
  "disagreements": [],
  "openQuestions": [],
  "expertStates": {
    "expert-id": {
      "currentStance": "...",
      "notableContributions": [],
      "reliabilityConcerns": [],
      "lastUsefulRound": 0
    }
  },
  "recentDecisions": [],
  "nextPossibleDirections": []
}
```

Memory 只是调度辅助，不代替原始消息。

每次更新都应保留版本。

## 9.5 调用十几个专家时的控制

支持：

* 首轮调用全部专家；
* 后续由 coordinator 选择子集；
* 用户强制全部调用；
* 固定核心专家；
* 最少/最多专家数量；
* 家族多样性约束；
* 国内/海外模型比例；
* premium 预算；
* 并发队列；
* 中途取消尚未开始的调用。

coordinator 不得仅因为某些模型过去回答相似，就永久排除它们。相似度和信息增量只作为本轮规划参考。

## 9.6 Manual 专家在代理模式中的处理

如果本轮有专家只能手动网页调用：

* coordinator 先执行所有自动专家；
* 页面显示 pending manual tasks；
* 用户补录回复；
* 补录完成后继续 synthesis；
* 用户也可以选择跳过该专家并继续。

不要让整个会诊因为一个 manual 专家永久阻塞。

---

# 十、分析产物系统

不要只实现一个“总结”按钮。

原始回答是一级产物，任何分析都不能覆盖原始内容。

## 10.1 Branch Digest

每个专家分支的摘要至少包含：

* 初始判断；
* 后续展开；
* 被用户质疑后的修正；
* 最终仍坚持的观点；
* 已撤回或弱化的观点；
* 独有观察；
* 引用的材料证据；
* 不确定性；
* 可能的问题。

必须引用具体 message ID 或 response ID。

## 10.2 Round Comparison

比较同一轮专家回答：

* 共识；
* 主要分歧；
* 独有观点；
* 高度重复观点；
* 信息增量；
* 风格差异；
* 哪些模型真正回应了问题；
* 哪些模型只给了通用回答；
* 分歧是否可能由提示词差异造成。

## 10.3 Evidence Ledger

将重要判断整理为：

```text
Claim
支持专家
反对专家
引用材料
引用回复
可信度
待验证项
```

对文学分析，证据可能是原文段落和细节。

对技术方案，证据可能是代码、文档和测试结果。

## 10.4 Overreach Review

单独识别：

* 无材料依据的断言；
* 可能的幻觉；
* 过度心理化；
* 过度文学化；
* 过度肯定；
* 忽略反例；
* 模型互相重复造成的虚假共识；
* 调度提示词造成的观点偏移。

## 10.5 Unique Insight Report

专门保留只有少数专家提出、但可能有价值的观点。

不要因为不属于多数共识而将其过滤掉。

## 10.6 Redundancy Report

识别：

* 哪些模型大体重复；
* 重复部分是什么；
* 哪个模型提供了额外信息；
* 哪些回复几乎没有新增价值。

这只是分析产物，不得在数据层合并专家分支。

## 10.7 Open Questions 与下一轮建议

生成：

* 尚未解决的问题；
* 应该继续问哪些专家；
* 哪些问题适合原样广播；
* 哪些问题适合专家化分工；
* 哪些判断需要外部事实验证；
* 哪些材料需要用户补充。

## 10.8 Final Synthesis

最终综合不是多数投票。

必须：

* 保留重要分歧；
* 标明不确定性；
* 区分共识和少数观点；
* 给出基于材料的综合判断；
* 说明哪些观点仍然需要验证；
* 避免把所有模型压缩成一份无差异的平均回答。

## 10.9 Handoff Context

为外部 Agent 生成紧凑上下文：

* 原始目标；
* 必要材料摘要；
* 已确认结论；
* 重要分歧；
* 独有洞察；
* 风险与不确定性；
* 当前阶段位置；
* 推荐下一步；
* 重要原始消息引用。

Handoff 必须可直接被 Claude Code、Codex 或其他 Agent 使用。

---

# 十一、阶段收束

不使用“结束会话”作为主要操作。

使用：

```text
阶段收束
```

阶段收束生成一个 checkpoint，并锁定当时各专家分支位置。

至少包含：

```json
{
  "consensus": "...",
  "disagreements": "...",
  "perExpertStance": {},
  "uniqueInsights": [],
  "redundantClusters": [],
  "possibleOverreach": [],
  "evidenceLedger": [],
  "openQuestions": [],
  "suggestedNextDirections": [],
  "branchPositions": {},
  "handoffContext": "..."
}
```

阶段收束后会诊仍然开放。

用户继续发送消息时，进入下一阶段。

可选实现闲置候选 checkpoint：

* 闲置一定时间后后台生成；
* 只显示不打断的小提示；
* 不改变会诊状态；
* 不自动归档；
* 用户可以查看、接受、重新生成或忽略。

---

# 十二、内部提示词机制

在项目中创建可版本化提示词模板。

不要把这些提示词散落在代码字符串中。

## 12.1 coordinator_plan

目标：

* 理解用户真正意图；
* 判断是否需要专家调用；
* 决定调度策略；
* 选择专家；
* 保持模型家族多样性；
* 控制预算；
* 输出严格 DispatchPlan JSON；
* 不直接伪造专家观点；
* Verbatim Broadcast 时逐字保留用户提示词。

## 12.2 expert_prompt_wrapper

目标：

* 包装共享材料、该专家分支历史和本轮任务；
* 明确区分用户原话和调度补充；
* 不向专家泄露其他专家回答，除非本轮明确要求互评；
* 不把 branch digest 当作原始证据；
* 控制长上下文大小；
* 保留材料引用标识。

## 12.3 coordinator_synthesis

目标：

* 根据真实专家回复回答用户；
* 不虚构未调用专家的意见；
* 不将少数观点伪装成共识；
* 保留重要分歧；
* 指出哪些内容来自哪些专家；
* 同时生成用户可读回复和结构化引用；
* 不替代原始专家回复。

## 12.4 branch_digest

目标：

* 总结专家立场演化；
* 区分坚持、修正和撤回；
* 保留独有观点；
* 引用具体消息；
* 不自动判断多数意见正确。

## 12.5 cross_expert_analysis

目标：

* 生成共识、分歧、独有观点、重复观点、信息增量和风险；
* 区分模型差异与提示词差异；
* 追溯到具体 Dispatch 和 Response；
* 不删除少数但有价值的观察。

## 12.6 checkpoint

目标：

* 收束当前阶段而非终止会话；
* 生成后续恢复所需的最小上下文；
* 锁定 branch positions；
* 记录未解决问题和下一步。

## 12.7 handoff

目标：

* 面向另一个 Agent；
* 紧凑但不失真；
* 包含足够的证据引用；
* 明确哪些结论已确认、哪些仍有争议；
* 给出可执行下一步。

## 12.8 structured_output_repair

只负责修复格式，不得偷偷改变实质内容。

所有结构化结果必须通过 Zod 或同等 schema 校验。

---

# 十三、长材料与上下文控制

用户可能上传几万字文章。

必须：

* 原始材料完整保存；
* 不在每个数据库字段重复复制；
* 附件和文本具有稳定引用 ID；
* 每次 Dispatch 记录实际发送了哪些材料；
* 支持上下文长度预估；
* 在调用前显示可能超限；
* 支持按模型上下文能力处理。

API 无状态渠道需要重发历史时，不得无限增长。

实现可配置的 context builder：

* 共享材料；
* 当前专家最近消息；
* branch digest；
* 必要历史片段；
* 用户本轮消息。

但在纯模型横向比较的首轮，所有模型应尽量看到完全相同的原始材料，不要先给某些模型摘要后材料。

---

# 十四、可选统一联网检索

联网不是 v1 核心，但架构允许后续增加统一检索步骤。

不要让每个专家默认各自联网，因为这会污染模型横向比较。

未来统一流程：

```text
搜索 Agent 收集事实和来源
→ 生成统一 evidence pack
→ 所有专家读取同一 evidence pack
```

本次项目可以只保留扩展接口，不要实现复杂搜索平台。

---

# 十五、成本、额度与运行状态

每条回复和每个 Invocation 使用小徽章显示：

* 专家；
* 具体模型；
* 调用渠道；
* token；
* 估算费用；
* cost type；
* 状态。

cost type 至少包括：

* subscription
* api
* free
* manual
* unknown

不要建立默认常驻的大型财务仪表盘。

配置页可以查看更详细 usage 日志。

支持：

* premium route 默认关闭；
* 本次会诊临时启用；
* 单轮预算；
* 单会诊预算；
* 超预算时停止尚未开始的 premium 调用；
* 订阅渠道费用显示为额度消耗而非虚假现金零成本。

---

# 十六、前端体验原则

使用：

* Vue 3
* TypeScript
* Vite
* Pinia 或同等轻量状态管理

不要使用 Alpine.js 承担整个应用状态。

不要引入大型 UI 框架，除非确实必要。

视觉原则：

* 克制；
* 信息密度高但不混乱；
* 不做默认 SaaS 仪表盘风格；
* 不滥用圆角、渐变和大卡片；
* 状态和颜色只服务于信息；
* 主要针对桌面 Linux 浏览器；
* 保持合理响应式。

反模式：

* 十几个专家永久横排；
* 所有原始回复默认全部展开；
* 会话、比较、成本、配置同时塞在一个页面；
* 每个次要功能都有一个常驻面板；
* 主要流程依赖 modal；
* 配置页直接暴露无结构巨大 JSON；
* 前端成为业务状态唯一来源。

---

# 十七、技术架构

使用 pnpm workspace 或同等 monorepo 结构。

建议：

```text
apps/
  server/
  web/
  mcp/

packages/
  domain/
  application/
  infrastructure/
  shared/

prompts/
  coordinator_plan/
  expert_prompt_wrapper/
  coordinator_synthesis/
  branch_digest/
  cross_expert_analysis/
  checkpoint/
  handoff/
  structured_output_repair/

config/
docs/
tests/
```

后端：

* Node.js
* TypeScript
* Express
* SQLite
* Zod
* SSE 或等效方式传递调用状态和流式输出

前端：

* Vue 3
* TypeScript
* Vite

MCP：

* 官方 MCP TypeScript SDK 或稳定等效实现

测试：

* Vitest
* Supertest
* 前端组件或状态测试
* 至少一个 Playwright 或等效端到端流程

## 分层规则

严格要求：

* HTTP route 只能调用 application service。
* MCP tool 只能调用同一套 application service。
* application 层不得依赖 Express、Vue 或具体 provider SDK。
* adapter 不得访问 HTTP request 或前端状态。
* repository 不得包含 provider 逻辑。
* 前端不得实现渠道回退规则。
* prompt template 由独立服务管理。
* HTTP 和 MCP 不得复制业务逻辑。
* fake adapter 必须能够覆盖绝大部分业务测试。

---

# 十八、SQLite 持久化

不要将完整 Consultation 存成单列 JSON。

至少包含：

```text
model_families
model_profiles
channel_instances
expert_profiles
expert_routes
expert_sets

consultations
consultation_experts
rounds
branches
messages
dispatches
invocations
invocation_chunks
channel_session_states
attachments

prompt_templates
prompt_template_versions
consultation_memories
analysis_artifacts
artifact_sources
checkpoints

usage_records
app_settings
```

允许部分结构化字段使用 JSON，但不得把整个业务对象塞入一个 JSON 字段逃避建模。

数据库 migration 必须可重复运行。

运行中状态必须持久化。

后端异常退出后：

* 已完成回复仍然存在；
* queued/running invocation 被标记为 interrupted 或 failed_uncertain；
* 不得自动重复发送可能已经产生费用的请求。

---

# 十九、REST API

至少提供：

```text
GET    /api/config
PUT    /api/config/...

GET    /api/experts
POST   /api/experts
PUT    /api/experts/:id
POST   /api/experts/:id/test

GET    /api/consultations
POST   /api/consultations
GET    /api/consultations/:id

POST   /api/consultations/:id/rounds/manual
POST   /api/consultations/:id/rounds/agent
POST   /api/consultations/:id/experts/:expertId/ask
POST   /api/consultations/:id/broadcast

POST   /api/dispatches/:id/manual-reply
POST   /api/invocations/:id/retry
POST   /api/invocations/:id/fallback
POST   /api/invocations/:id/cancel

GET    /api/consultations/:id/comparison
POST   /api/consultations/:id/artifacts
POST   /api/consultations/:id/checkpoints
GET    /api/consultations/:id/handoff

GET    /api/events
```

具体路径可以在保持清晰的情况下调整，但能力必须完整。

---

# 二十、MCP 工具

MCP 是 application service 的薄封装。

至少提供：

```text
list_experts
list_expert_sets
create_consultation
get_consultation
run_manual_round
run_agent_round
ask_expert
broadcast
get_pending_manual_tasks
submit_manual_reply
get_expert_responses
generate_analysis_artifacts
create_checkpoint
get_comparison
get_handoff_context
```

另外提供一个高层工具：

```text
consult_experts
```

它允许外部 Agent 提交：

* taskId 或新任务；
* prompt；
* selected experts；
* verbatim prompt；
* per-expert overrides；
* budget；
* whether to wait for manual replies。

外部 Agent 可以完全绕过内部 coordinator，自行承担调度。

MCP 创建和修改的数据必须实时出现在网页中。

---

# 二十一、Agent Skill

除 MCP server 外，创建一份可直接供 Claude Code 或其他 Agent 使用的 Skill 文档。

Skill 必须说明：

* 什么时候值得发起多模型会诊；
* 什么时候只调用少数专家；
* 什么时候应当原样广播；
* 什么时候应当专家化分工；
* 如何避免无意义调用十几个高度重复模型；
* 如何处理 manual pending；
* 如何读取原始专家回复；
* 如何生成 checkpoint；
* 如何把 handoff 接回当前任务；
* 不得将分析产物误当成原始证据；
* 不得隐藏不同专家之间的重要分歧。

提供至少三个示例：

1. 长文章赏析；
2. 软件架构评估；
3. 创意方案会诊。

---

# 二十二、一次 Auto Mode 内部里程碑

你必须在本次运行中自行完成全部阶段，不要等待人工确认。

## Milestone A：领域模型与骨架

完成：

* monorepo；
* 领域实体；
* SQLite schema；
* migrations；
* repository；
* application service；
* prompt template service；
* FakeChannelAdapter；
* ManualChannelAdapter；
* 核心测试。

然后进行结构审查和重构。

## Milestone B：配置页

完成：

* 渠道配置；
* 模型配置；
* 专家配置；
* route chain；
* expert set；
* coordinator 配置；
* prompt template 高级配置；
* secret reference；
* readiness test；
* 配置导入导出。

然后进行结构审查和重构。

## Milestone C：手动会诊模式

完成：

* 创建 Consultation；
* 十几个专家可选择；
* 首轮广播；
* 单专家追问；
* 部分专家广播；
* 复用上一条提示词；
* manual 补录；
* Round 展示；
* 筛选和折叠；
* 页面刷新恢复；
* fake/manual 端到端测试。

然后进行结构审查和重构。

## Milestone D：真实渠道

完成：

* Claude CLI；
* Codex CLI；
* Anthropic API；
* Gemini API；
* OpenAI-compatible；
* OpenRouter；
* readiness；
* error classifier；
* fallback；
* streaming；
* usage；
* contract tests。

没有真实凭据时用 mock server 验证。

然后进行结构审查和重构。

## Milestone E：代理会诊模式

完成：

* coordinator plan；
* dispatch execution；
* coordinator synthesis；
* consultation memory；
* 三种调度策略；
* 计划展示；
* 专家回答包；
* manual pending continuation；
* schema validation；
* prompt version tracking。

然后进行结构审查和重构。

## Milestone F：分析产物与阶段收束

完成：

* branch digest；
* round comparison；
* consensus；
* disagreement；
* unique insight；
* redundancy；
* evidence ledger；
* overreach；
* open questions；
* next-round suggestions；
* final synthesis；
* checkpoint；
* handoff。

实现两阶段或多阶段分析流程：

```text
各分支 digest 并行生成
→ 跨专家比较
→ checkpoint / synthesis / handoff
```

不要让最终模型只读取摘要而完全失去原始证据。应通过 message references 和必要原文片段保留可追溯性。

然后进行结构审查和重构。

## Milestone G：MCP 与 Skill

完成：

* MCP server；
* 高层 consult_experts；
* Skill 文档；
* MCP 创建会诊后网页可见；
* 网页会诊可被 MCP 继续；
* MCP 集成测试。

然后进行结构审查和重构。

## Milestone H：最终整合

完成：

* 完整 README；
* 示例配置；
* 开发和生产启动脚本；
* 所有测试；
* production build；
* 后端启动；
* 前端实际访问；
* fake/manual 完整会诊冒烟；
* agent mode 冒烟；
* MCP 冒烟；
* 最终代码审查；
* 清理临时代码；
* 修复技术债；
* 重新运行全部验证。

---

# 二十三、每个里程碑的强制重构门

进入下一阶段前必须主动检查：

* 是否出现巨大文件；
* 是否出现巨大 Vue 组件；
* 是否出现一个 store 管理全部状态；
* route 是否直接调用 adapter；
* MCP 是否复制 HTTP 业务逻辑；
* application 是否依赖接口层；
* provider 特例是否泄漏到领域层；
* prompt 拼接是否散落；
* 数据库是否为某个 provider 特化；
* 前端是否成为权威状态来源；
* 是否通过复制粘贴实现相似功能；
* 是否存在没有实际调用方的抽象；
* 是否为了未来 DAG 提前造通用工作流引擎；
* 是否存在只为了通过当前测试的临时分支；
* 是否有无法通过 fake adapter 测试的业务逻辑；
* 是否将十几个模型的 UI 强行做成永久横向列；
* 是否把分析产物当成原始事实。

发现问题后直接重构并补测试，不要只在最终报告中承认。

参考目标：

* 普通源文件尽量不超过约 300 行；
* 普通函数尽量不超过约 50 行；
* 页面拆成明确组件；
* use case 一次只表达一个业务动作；
* provider adapter 不承担业务编排；
* coordinator prompt 和业务状态分开。

这些不是机械硬限制，但超过时必须检查是否职责混杂。

---

# 二十四、最低测试要求

至少覆盖：

1. 一个 Consultation 可以包含十几个专家。
2. 每个专家拥有独立 Branch。
3. 同一首轮提示词产生独立 Dispatch。
4. 单专家追问不会修改其他专家历史。
5. 广播提示词完整记录在每个 Dispatch 中。
6. Specialized Dispatch 能记录每个专家不同提示词。
7. ManualChannel 可以生成待复制提示词。
8. 人工补录后成为正常 assistant Message。
9. 明确额度不足会安全尝试下一渠道。
10. timeout 不会自动切换渠道。
11. provider session 丢失后可以根据本地历史继续。
12. 同一专家不同轮次可以使用不同渠道。
13. 十几个并发调用受 concurrency limit 控制。
14. 单个专家失败不影响其他专家完成。
15. premium route 在未启用时不会自动调用。
16. coordinator verbatim 模式不会改写用户提示词。
17. coordinator specialized 模式展示实际提示词。
18. coordinator plan schema 校验失败不会盲目执行。
19. manual pending 可以在补录后继续 synthesis。
20. branch digest 引用正确消息。
21. comparison 能区分提示词不同和模型不同。
22. checkpoint 锁定正确 branch positions。
23. checkpoint 后仍可继续新阶段。
24. handoff 可以从保存的数据重新生成。
25. 页面刷新后恢复会诊。
26. 后端重启后恢复会诊。
27. 运行中异常退出不会自动重复不确定调用。
28. HTTP 与 MCP 操作同一数据库。
29. 缺少全部真实密钥时，fake/manual 路径仍能完整使用。
30. 前后端类型检查通过。
31. production build 通过。
32. 端到端冒烟通过。

运行：

* unit tests；
* repository integration tests；
* HTTP integration tests；
* adapter contract tests；
* coordinator tests；
* prompt schema tests；
* frontend tests；
* Playwright 或等效 E2E；
* TypeScript typecheck；
* production build；
* server smoke test；
* MCP smoke test。

---

# 二十五、Git 纪律

如果当前目录不是 Git 仓库，初始化 Git。

按里程碑提交多个语义清晰的 commit。

不要将所有代码压成一个提交。

不得提交：

* API Key；
* secrets；
* 运行数据库；
* 调用日志；
* 构建产物；
* 临时文件；
* 真实长文本测试材料。

每个里程碑完成、测试通过、重构结束后再提交。

---

# 二十六、明确不做

本次不要实现：

* 拖拽式 DAG 编辑器；
* 任意节点连线；
* 浏览器自动操纵第三方 AI 网页；
* 云端多用户；
* 登录注册；
* 权限系统；
* 团队协作；
* 向量数据库；
* 插件市场；
* 自动爬取模型价格；
* 复杂财务系统；
* 完整联网搜索平台；
* 基于 embedding 的复杂相似度基础设施；
* 通用工作流引擎。

相似回复可以由分析模型生成 redundancy report，不要为此增加向量数据库。

---

# 二十七、最终交付要求

只有完成实现、测试、构建、冒烟验证和最终重构后，才输出最终报告。

最终报告必须包含：

* 已实现功能；
* 未实现功能；
* 项目目录；
* 核心领域模型；
* 关键架构决策；
* 数据库结构；
* 配置方式；
* 如何添加新的模型、专家和渠道；
* 如何运行网页；
* 如何运行 MCP；
* 如何安装 Agent Skill；
* 当前检测到的 CLI；
* 实际执行的测试命令；
* 每项测试结果；
* production build 结果；
* 冒烟测试结果；
* Git commit 列表；
* 已知问题；
* 仍存在的技术债。

不要因为缺少真实付费 API Key 将项目标记为未完成。

不要只声称“测试通过”，必须给出具体命令和结果。

不要输出大段自我表扬。

现在开始检查当前目录和本机环境，制定内部计划，然后持续执行直到完成全部交付。不要等待我确认，不要在 plan 阶段停止。
