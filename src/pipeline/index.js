/**
 * AppForge Pipeline Orchestrator
 * Multi-stage compiler: NL → Intent → Architecture → Schemas → Validated Config
 */

import { extractIntent } from './stage1_intent.js';
import { designSystem } from './stage2_system_design.js';
import { generateSchemas } from './stage3_schema_generation.js';
import { refineAndValidate } from './stage4_refinement.js';
import { repairSchema } from '../repair/repair_engine.js';
import { evaluationTracker } from '../evaluation/tracker.js';

export async function runPipeline(userPrompt, options = {}) {
  const startTime = Date.now();
  const runId = `run_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const tracker = evaluationTracker.startRun(runId, userPrompt);

  console.log(`\n🚀 [${runId}] Starting AppForge pipeline...`);
  console.log(`📝 Input: "${userPrompt.slice(0, 100)}..."`);

  let result = {
    runId,
    input: userPrompt,
    stages: {},
    output: null,
    assumptions: [],
    clarifications: [],
    metrics: {},
    success: false,
  };

  try {
    // ─── STAGE 1: Intent Extraction ───────────────────────────────────────────
    console.log('\n[Stage 1] Extracting intent...');
    tracker.stageStart('intent_extraction');
    const intent = await extractIntent(userPrompt);
    tracker.stageEnd('intent_extraction', intent);
    result.stages.intent = intent;

    if (intent.needsClarification && intent.clarificationQuestions?.length > 0) {
      result.clarifications = intent.clarificationQuestions;
      result.assumptions = intent.assumptions || [];
      console.log(`ℹ️  Ambiguity detected. Making assumptions: ${intent.assumptions?.join(', ')}`);
    }

    // ─── STAGE 2: System Design ───────────────────────────────────────────────
    console.log('\n[Stage 2] Designing system architecture...');
    tracker.stageStart('system_design');
    const architecture = await designSystem(intent);
    tracker.stageEnd('system_design', architecture);
    result.stages.architecture = architecture;

    // ─── STAGE 3: Schema Generation ───────────────────────────────────────────
    console.log('\n[Stage 3] Generating schemas (UI + API + DB + Auth)...');
    tracker.stageStart('schema_generation');
    const schemas = await generateSchemas(intent, architecture);
    tracker.stageEnd('schema_generation', schemas);
    result.stages.schemas = schemas;

    // ─── STAGE 4: Refinement + Validation ─────────────────────────────────────
    console.log('\n[Stage 4] Refining and validating cross-layer consistency...');
    tracker.stageStart('refinement');
    const { refined, validationReport } = await refineAndValidate(schemas, intent, architecture);
    tracker.stageEnd('refinement', { refined, validationReport });
    result.stages.validation = validationReport;

    // ─── REPAIR ENGINE (if needed) ────────────────────────────────────────────
    let finalSchema = refined;
    let repairAttempts = 0;

    if (!validationReport.isValid) {
      console.log(`\n🔧 Validation failed. Issues found: ${validationReport.issues.length}. Initiating repair...`);
      
      const maxRepairs = options.maxRepairs || 3;
      let repairReport = null;

      while (repairAttempts < maxRepairs && !validationReport.isValid) {
        repairAttempts++;
        tracker.repairAttempt(repairAttempts);
        console.log(`  Repair attempt ${repairAttempts}/${maxRepairs}...`);
        
        const repairResult = await repairSchema(finalSchema, validationReport, intent);
        finalSchema = repairResult.repairedSchema;
        repairReport = repairResult.repairReport;

        // Re-validate after repair
        const revalidation = await refineAndValidate(finalSchema, intent, architecture);
        if (revalidation.validationReport.isValid) {
          console.log(`  ✅ Repair successful on attempt ${repairAttempts}`);
          result.stages.validation = revalidation.validationReport;
          break;
        }
      }

      result.stages.repair = { attempts: repairAttempts, report: repairReport };
    }

    // ─── FINAL OUTPUT ─────────────────────────────────────────────────────────
    const latency = Date.now() - startTime;
    result.output = buildFinalOutput(finalSchema, intent, architecture, result);
    result.metrics = tracker.finalize({
      latency,
      repairAttempts,
      success: true,
      stagesCompleted: 4,
    });
    result.success = true;

    console.log(`\n✅ Pipeline complete in ${latency}ms`);
    return result;

  } catch (error) {
    const latency = Date.now() - startTime;
    console.error(`\n❌ Pipeline failed: ${error.message}`);
    result.error = error.message;
    result.metrics = tracker.finalize({ latency, success: false, error: error.message });
    evaluationTracker.recordFailure(runId, error);
    throw error;
  }
}

function buildFinalOutput(schemas, intent, architecture, result) {
  return {
    meta: {
      appName: intent.appName || 'GeneratedApp',
      description: intent.description,
      generatedAt: new Date().toISOString(),
      version: '1.0.0',
      assumptions: result.assumptions,
    },
    database: schemas.database,
    api: schemas.api,
    ui: schemas.ui,
    auth: schemas.auth,
    businessLogic: schemas.businessLogic,
    deployment: {
      environment: 'node',
      runtime: 'express',
      database: schemas.database?.type || 'postgresql',
      auth: 'jwt',
    },
  };
}
