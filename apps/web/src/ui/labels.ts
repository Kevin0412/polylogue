/** Chinese display labels for backend enums. Enum values themselves never change. */

const STATUS: Record<string, string> = {
  queued: '排队中',
  running: '运行中',
  streaming: '输出中',
  completed: '已完成',
  waiting_manual: '待人工补录',
  manual_pending: '待人工补录',
  failed_retryable: '失败·可重试',
  failed_uncertain: '失败·不确定',
  cancelled: '已取消',
  interrupted: '已中断',
  dispatched: '已派发',
  idle: '待命',
};

export function statusLabel(status: string): string {
  return STATUS[status] ?? status;
}

export function statusTone(status: string): '' | 'ok' | 'warn' | 'err' | 'info' {
  if (status === 'completed') return 'ok';
  if (status.startsWith('failed') || status === 'interrupted') return 'err';
  if (status === 'waiting_manual' || status === 'manual_pending') return 'warn';
  if (status === 'idle' || status === '') return '';
  return 'info';
}

export function modeLabel(mode: string): string {
  return mode === 'agent' ? '代理' : mode === 'manual' ? '手动' : mode;
}

const STRATEGY: Record<string, string> = {
  verbatim_broadcast: '原样广播',
  wrapped_broadcast: '附加说明广播',
  specialized: '分工出题',
  single: '单独提问',
  no_call: '未调用专家',
};

export function strategyLabel(strategy: string): string {
  return STRATEGY[strategy] ?? strategy;
}

const COST_TYPE: Record<string, string> = {
  subscription: '订阅',
  api: 'API',
  free: '免费',
  manual: '人工',
  unknown: '未知',
};

export function costTypeLabel(costType: string): string {
  return COST_TYPE[costType] ?? costType;
}

const ARTIFACT: Record<string, string> = {
  branch_digest: '分支摘要',
  round_comparison: '轮次比较',
  consensus_map: '共识图',
  disagreement_map: '分歧图',
  unique_insight_report: '独有洞察',
  redundancy_report: '冗余报告',
  stance_evolution: '立场演化',
  evidence_ledger: '证据台账',
  overreach_review: '过度断言审查',
  open_questions: '未决问题',
  next_round_suggestions: '下一轮建议',
  final_synthesis: '最终综合',
  coordinator_synthesis: '协调者综合',
  checkpoint: '阶段收束',
  handoff: '移交上下文',
  handoff_context: '移交上下文',
};

export function artifactLabel(type: string): string {
  return ARTIFACT[type] ?? type;
}

const READINESS: Record<string, string> = {
  ready: '就绪',
  degraded: '降级',
  unavailable: '不可用',
  unknown: '未知',
};

export function readinessLabel(status: string): string {
  return READINESS[status] ?? status;
}

/** Probe explanations produced by the adapters (English at the source, shown in Chinese). */
const READINESS_DETAIL: Record<string, string> = {
  'API key present (not verified without a call)': '已配置密钥（未实际调用验证）',
  'API key present (not verified without a paid call)': '已配置密钥（验证需付费调用，未执行）',
  'authentication rejected': '密钥被拒绝（无效或已过期）',
  'claude CLI not found on PATH': '未找到 claude 命令',
  'claude --version returned non-zero': 'claude 命令无法运行',
  'codex CLI not found on PATH': '未找到 codex 命令',
  'codex --version returned non-zero': 'codex 命令无法运行',
  'fake adapter': '演示适配器，无需配置',
  'manual web import (human relays the prompt)': '手动模式，人工转发提示词',
  'models endpoint reachable': '接口可达，密钥有效',
  'no API key configured': '未配置密钥',
  'no base URL configured': '未配置 Base URL',
  'unreachable': '无法连接（网络或地址问题）',
};

export function readinessDetailLabel(detail: string | null): string | null {
  if (!detail) return null;
  if (READINESS_DETAIL[detail]) return READINESS_DETAIL[detail];
  const http = detail.match(/^models endpoint returned (\d+)$/);
  if (http) return `模型列表接口返回 HTTP ${http[1]}`;
  const adapter = detail.match(/^no adapter: (.+)$/);
  if (adapter) return `没有对应适配器：${adapter[1]}`;
  return detail;
}

/** Field names inside structured analysis artifacts (plan §10 vocabulary). */
const ANALYSIS_FIELD: Record<string, string> = {
  consensus: '共识',
  disagreements: '主要分歧',
  uniqueInsights: '独有观点',
  redundancies: '高度重复',
  informationGain: '信息增量',
  styleDifferences: '风格差异',
  answeredTheQuestion: '真正回应了问题',
  genericAnswers: '仅给出通用回答',
  promptInducedDivergence: '提示词导致的差异（非模型差异）',
  possibleOverreach: '可能的过度解读',
  openQuestions: '未决问题',
  suggestedNextDirections: '建议下一步',
  nextRoundSuggestions: '下一轮建议',
  perExpertStance: '各模型当前立场',
  branchPositions: '各线程停留位置',
  handoffContext: '移交上下文',
  evidenceLedger: '证据台账',
  claims: '证据台账',
  items: '条目',
  claim: '论断',
  supportingExperts: '支持',
  opposingExperts: '反对',
  material: '引用材料',
  responseRefs: '引用回复',
  confidence: '可信度',
  toVerify: '待验证',
  initialJudgement: '初始判断',
  developments: '后续展开',
  revisions: '被质疑后的修正',
  maintained: '仍坚持的观点',
  retracted: '已撤回或弱化',
  uncertainties: '不确定性',
};

export function analysisFieldLabel(key: string): string {
  return ANALYSIS_FIELD[key] ?? key;
}
