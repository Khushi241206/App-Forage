/**
 * Evaluation Framework
 * Tracks success rate, retries, failure types, latency across runs
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const METRICS_FILE = path.join(__dirname, '../../data/metrics.json');

// Ensure data dir exists
fs.mkdirSync(path.dirname(METRICS_FILE), { recursive: true });

function loadMetrics() {
  try {
    return JSON.parse(fs.readFileSync(METRICS_FILE, 'utf8'));
  } catch {
    return { runs: [], summary: { total: 0, success: 0, failed: 0, totalLatencyMs: 0, totalRepairs: 0, failureTypes: {} } };
  }
}

function saveMetrics(metrics) {
  fs.writeFileSync(METRICS_FILE, JSON.stringify(metrics, null, 2));
}

class EvaluationTracker {
  constructor() {
    this.activeRuns = new Map();
  }

  startRun(runId, prompt) {
    const run = {
      runId,
      prompt: prompt.slice(0, 200),
      startTime: Date.now(),
      stages: {},
      repairs: 0,
    };
    this.activeRuns.set(runId, run);
    return this._makeRunTracker(runId);
  }

  _makeRunTracker(runId) {
    return {
      stageStart: (stage) => {
        const run = this.activeRuns.get(runId);
        if (run) run.stages[stage] = { start: Date.now() };
      },
      stageEnd: (stage, output) => {
        const run = this.activeRuns.get(runId);
        if (run && run.stages[stage]) {
          run.stages[stage].end = Date.now();
          run.stages[stage].latencyMs = run.stages[stage].end - run.stages[stage].start;
          run.stages[stage].outputSize = JSON.stringify(output).length;
        }
      },
      repairAttempt: (n) => {
        const run = this.activeRuns.get(runId);
        if (run) run.repairs = n;
      },
      finalize: (result) => {
        return this._finalize(runId, result);
      },
    };
  }

  _finalize(runId, result) {
    const run = this.activeRuns.get(runId);
    if (!run) return {};

    const metrics = loadMetrics();

    const stageLatencies = {};
    for (const [stage, data] of Object.entries(run.stages)) {
      stageLatencies[stage] = data.latencyMs || 0;
    }

    const runRecord = {
      runId,
      prompt: run.prompt,
      timestamp: new Date().toISOString(),
      success: result.success,
      latencyMs: result.latency,
      repairAttempts: result.repairAttempts || 0,
      stagesCompleted: result.stagesCompleted || 0,
      stageLatencies,
      error: result.error || null,
    };

    metrics.runs.push(runRecord);
    metrics.summary.total++;
    metrics.summary.totalLatencyMs += result.latency || 0;

    if (result.success) {
      metrics.summary.success++;
    } else {
      metrics.summary.failed++;
      const failType = result.error?.split(':')[0] || 'unknown';
      metrics.summary.failureTypes[failType] = (metrics.summary.failureTypes[failType] || 0) + 1;
    }

    metrics.summary.totalRepairs += result.repairAttempts || 0;
    metrics.summary.successRate = ((metrics.summary.success / metrics.summary.total) * 100).toFixed(1) + '%';
    metrics.summary.avgLatencyMs = Math.round(metrics.summary.totalLatencyMs / metrics.summary.total);

    saveMetrics(metrics);
    this.activeRuns.delete(runId);

    return {
      runId,
      latencyMs: result.latency,
      repairAttempts: result.repairAttempts || 0,
      stageLatencies,
      cumulativeStats: {
        successRate: metrics.summary.successRate,
        totalRuns: metrics.summary.total,
        avgLatencyMs: metrics.summary.avgLatencyMs,
      },
    };
  }

  recordFailure(runId, error) {
    const run = this.activeRuns.get(runId);
    if (run) {
      run.error = error.message;
    }
  }

  getFullReport() {
    return loadMetrics();
  }

  getSummary() {
    const m = loadMetrics();
    return m.summary;
  }
}

export const evaluationTracker = new EvaluationTracker();
