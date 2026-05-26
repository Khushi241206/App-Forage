import express from 'express';
import cors from 'cors';
import path from 'path';
import { fileURLToPath } from 'url';
import { runPipeline } from './src/pipeline/index.js';
import { evaluationTracker } from './src/evaluation/tracker.js';
import { getUsageStats } from './src/utils/claude_client.js';
import { REAL_PROMPTS, EDGE_CASES } from './src/evaluation/dataset.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// ─── Main Generation Endpoint ─────────────────────────────────────────────────
app.post('/api/generate', async (req, res) => {
  const { prompt } = req.body;

  if (!prompt || typeof prompt !== 'string' || prompt.trim().length < 3) {
    return res.status(400).json({ error: 'Prompt must be a non-empty string (min 3 chars)' });
  }

  if (!process.env.GROQ_API_KEY) {
    return res.status(500).json({ error: 'GROQ_API_KEY not configured. Get your free key at https://console.groq.com' });
  }

  try {
    console.log(`\n📥 /api/generate  prompt="${prompt.slice(0, 80)}..."`);
    const result = await runPipeline(prompt.trim(), { maxRepairs: 3 });
    res.json({ success: true, result });
  } catch (err) {
    console.error('Pipeline error:', err.message);
    res.status(500).json({ success: false, error: err.message });
  }
});

// ─── Metrics / Evaluation ─────────────────────────────────────────────────────
app.get('/api/metrics', (req, res) => {
  const report = evaluationTracker.getFullReport();
  const usage = getUsageStats();
  res.json({ ...report, usage });
});

app.get('/api/metrics/summary', (req, res) => {
  res.json({ summary: evaluationTracker.getSummary(), usage: getUsageStats() });
});

// ─── Dataset ──────────────────────────────────────────────────────────────────
app.get('/api/dataset', (req, res) => {
  res.json({ realPrompts: REAL_PROMPTS, edgeCases: EDGE_CASES });
});

// ─── Health ───────────────────────────────────────────────────────────────────
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    model: 'llama-3.3-70b-versatile (Groq)',
    hasApiKey: !!process.env.GROQ_API_KEY,
    timestamp: new Date().toISOString(),
  });
});

// ─── Catch-all for SPA ───────────────────────────────────────────────────────
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, () => {
  console.log(`\n🚀 AppForge server running at http://localhost:${PORT}`);
  console.log(`   API Key: ${process.env.GROQ_API_KEY ? '✅ configured' : '❌ missing (set ANTHROPIC_API_KEY)'}`);
});
