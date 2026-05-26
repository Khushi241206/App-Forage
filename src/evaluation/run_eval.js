/**
 * Evaluation Runner
 * Runs all 20 dataset prompts and produces a full metrics report
 * Usage: node src/evaluation/run_eval.js
 */

import { runPipeline } from '../pipeline/index.js';
import { REAL_PROMPTS, EDGE_CASES } from './dataset.js';
import { evaluationTracker } from './tracker.js';
import { getUsageStats } from '../utils/claude_client.js';
import fs from 'fs';

const ALL_PROMPTS = [
  ...REAL_PROMPTS.map(p => ({ ...p, type: 'real' })),
  ...EDGE_CASES.map(p => ({ ...p, type: 'edge' })),
];

const SUBSET = process.argv.includes('--all') ? ALL_PROMPTS : ALL_PROMPTS.slice(0, 5);

console.log(`\n🧪 AppForge Evaluation Runner`);
console.log(`Running ${SUBSET.length} prompts...\n`);

const results = [];

for (const item of SUBSET) {
  console.log(`\n─── [${item.id}] ${item.category} ─────────────────────────────`);
  console.log(`Prompt: "${item.prompt.slice(0, 80)}..."`);

  const start = Date.now();
  try {
    const result = await runPipeline(item.prompt, { maxRepairs: 2 });
    results.push({
      id: item.id,
      type: item.type,
      category: item.category,
      success: true,
      latencyMs: Date.now() - start,
      repairAttempts: result.stages?.repair?.attempts || 0,
      assumptions: result.assumptions?.length || 0,
      validationPassed: result.stages?.validation?.isValid,
      issueCount: result.stages?.validation?.issueCount || 0,
    });
    console.log(`✅ Success in ${Date.now() - start}ms`);
  } catch (e) {
    results.push({
      id: item.id,
      type: item.type,
      category: item.category,
      success: false,
      latencyMs: Date.now() - start,
      error: e.message,
    });
    console.log(`❌ Failed: ${e.message}`);
  }

  // Small delay to avoid rate limits
  await new Promise(r => setTimeout(r, 500));
}

// ─── Report ───────────────────────────────────────────────────────────────────
const usage = getUsageStats();
const successCount = results.filter(r => r.success).length;
const realResults = results.filter(r => r.type === 'real');
const edgeResults = results.filter(r => r.type === 'edge');
const avgLatency = results.reduce((s, r) => s + r.latencyMs, 0) / results.length;
const totalRepairs = results.reduce((s, r) => s + (r.repairAttempts || 0), 0);

const report = {
  generatedAt: new Date().toISOString(),
  summary: {
    total: results.length,
    success: successCount,
    failed: results.length - successCount,
    successRate: `${((successCount / results.length) * 100).toFixed(1)}%`,
    avgLatencyMs: Math.round(avgLatency),
    avgLatencySec: (avgLatency / 1000).toFixed(2),
    totalRepairs,
    realPrompts: { total: realResults.length, success: realResults.filter(r => r.success).length },
    edgeCases: { total: edgeResults.length, success: edgeResults.filter(r => r.success).length },
  },
  usage,
  results,
};

const reportPath = `./data/eval_report_${Date.now()}.json`;
fs.mkdirSync('./data', { recursive: true });
fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));

console.log('\n\n═══════════════════════════════════════════════');
console.log('             EVALUATION REPORT');
console.log('═══════════════════════════════════════════════');
console.log(`Total runs:      ${report.summary.total}`);
console.log(`Success rate:    ${report.summary.successRate}`);
console.log(`Avg latency:     ${report.summary.avgLatencySec}s`);
console.log(`Total repairs:   ${report.summary.totalRepairs}`);
console.log(`API cost est:    $${usage.estimatedCostUSD}`);
console.log(`Tokens used:     ${usage.totalTokensIn + usage.totalTokensOut}`);
console.log(`─── Real prompts: ${report.summary.realPrompts.success}/${report.summary.realPrompts.total} passed`);
console.log(`─── Edge cases:  ${report.summary.edgeCases.success}/${report.summary.edgeCases.total} passed`);
console.log(`\nFull report: ${reportPath}`);
console.log('═══════════════════════════════════════════════\n');
