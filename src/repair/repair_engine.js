/**
 * Repair Engine
 * Intelligently repairs specific schema issues without full regeneration
 */

import { callClaude } from '../utils/claude_client.js';
import { parseJSON } from '../pipeline/stage1_intent.js';

export async function repairSchema(schemas, validationReport, intent) {
  const repairLog = [];
  let repairedSchemas = JSON.parse(JSON.stringify(schemas)); // deep clone

  // Group issues by layer and repair category
  const issuesByLayer = groupBy(validationReport.issues, 'layer');

  for (const [layer, issues] of Object.entries(issuesByLayer)) {
    console.log(`    Repairing ${issues.length} issue(s) in layer: ${layer}`);
    
    // Determine repair strategy per issue type
    for (const issue of issues) {
      try {
        const repaired = await repairIssue(repairedSchemas, issue, intent);
        if (repaired) {
          repairedSchemas = repaired;
          repairLog.push({ issue: issue.message, status: 'repaired', strategy: issue.type });
        } else {
          repairLog.push({ issue: issue.message, status: 'skipped', reason: 'not auto-repairable' });
        }
      } catch (e) {
        repairLog.push({ issue: issue.message, status: 'failed', error: e.message });
      }
    }
  }

  return { repairedSchema: repairedSchemas, repairReport: repairLog };
}

async function repairIssue(schemas, issue, intent) {
  // Route to specific repair strategies
  switch (issue.type) {
    case 'missing_primary_key':
      return repairMissingPK(schemas, issue);
    
    case 'missing_table':
      return repairMissingTable(schemas, issue, intent);

    case 'missing_required_field':
      return repairMissingField(schemas, issue);

    case 'missing_layer':
      return repairMissingLayer(schemas, issue, intent);

    case 'missing_id':
      return repairMissingEndpointId(schemas, issue);

    case 'missing_method':
      return repairMissingMethod(schemas, issue);

    case 'missing_role_definition':
      return repairMissingRole(schemas, issue);

    case 'invalid_reference':
      return repairInvalidReference(schemas, issue);

    case 'incomplete_rule':
      return repairIncompleteRule(schemas, issue);

    default:
      // For complex issues, use AI-powered targeted repair
      if (issue.autoRepairable !== false) {
        return aiTargetedRepair(schemas, issue, intent);
      }
      return null;
  }
}

// ─── Deterministic Repairs ────────────────────────────────────────────────────

function repairMissingPK(schemas, issue) {
  const tableName = issue.fix?.table;
  if (!tableName || !schemas.database?.tables) return null;

  schemas.database.tables = schemas.database.tables.map(table => {
    if (table.name === tableName) {
      const hasId = table.columns?.some(c => c.name === 'id');
      if (!hasId) {
        table.columns = [
          { name: 'id', type: 'UUID', nullable: false, unique: true, primaryKey: true, default: 'uuid_generate_v4()' },
          ...(table.columns || [])
        ];
      } else {
        // Mark existing id as PK
        table.columns = table.columns.map(c => c.name === 'id' ? { ...c, primaryKey: true } : c);
      }
    }
    return table;
  });

  return schemas;
}

function repairMissingTable(schemas, issue, intent) {
  // Extract entity name from issue message
  const match = issue.message.match(/Entity "(\w+)" has no corresponding table "(\w+)"/);
  if (!match) return null;

  const [, entityName, tableName] = match;

  if (!schemas.database.tables) schemas.database.tables = [];

  // Add a minimal table
  schemas.database.tables.push({
    name: tableName,
    columns: [
      { name: 'id', type: 'UUID', nullable: false, unique: true, primaryKey: true, default: 'uuid_generate_v4()' },
      { name: 'created_at', type: 'TIMESTAMP', nullable: false, default: 'NOW()' },
      { name: 'updated_at', type: 'TIMESTAMP', nullable: false, default: 'NOW()' },
    ],
    indexes: []
  });

  return schemas;
}

function repairMissingField(schemas, issue) {
  const { layer, field } = issue;
  
  const defaults = {
    database: { type: 'postgresql', tables: [] },
    api: { baseUrl: '/api/v1', endpoints: [] },
    ui: { pages: [] },
    auth: { strategy: 'jwt', roles: [] },
    businessLogic: { rules: [], hooks: [], scheduledJobs: [] },
  };

  if (schemas[layer] && field && defaults[layer]?.[field] !== undefined) {
    schemas[layer][field] = defaults[layer][field];
    return schemas;
  }

  return null;
}

function repairMissingLayer(schemas, issue, intent) {
  const layerDefaults = {
    database: { type: 'postgresql', tables: [], migrations: [] },
    api: { baseUrl: '/api/v1', endpoints: [] },
    ui: { framework: 'react', pages: [], forms: [] },
    auth: { strategy: 'jwt', tokenExpiry: '7d', roles: intent.roles?.map(r => ({ name: r, permissions: {} })) || [] },
    businessLogic: { rules: [], hooks: [], scheduledJobs: [], computedFields: [] },
  };

  const layer = issue.layer;
  if (layerDefaults[layer]) {
    schemas[layer] = layerDefaults[layer];
    return schemas;
  }

  return null;
}

function repairMissingEndpointId(schemas, issue) {
  if (!schemas.api?.endpoints) return null;
  
  schemas.api.endpoints = schemas.api.endpoints.map((ep, idx) => {
    if (!ep.id) {
      const resource = ep.path?.split('/')[2] || 'resource';
      ep.id = `${ep.method?.toLowerCase() || 'get'}_${resource}_${idx}`;
    }
    return ep;
  });
  return schemas;
}

function repairMissingMethod(schemas, issue) {
  if (!schemas.api?.endpoints) return null;
  
  schemas.api.endpoints = schemas.api.endpoints.map(ep => {
    if (!ep.method) {
      // Infer from path and context
      ep.method = ep.path?.includes(':id') ? 'GET' : 'POST';
    }
    return ep;
  });
  return schemas;
}

function repairMissingRole(schemas, issue) {
  const match = issue.message.match(/Role "(\w+)"/);
  if (!match) return null;
  
  const roleName = match[1];
  if (!schemas.auth.roles) schemas.auth.roles = [];
  
  schemas.auth.roles.push({
    name: roleName,
    level: roleName === 'admin' ? 100 : 10,
    permissions: roleName === 'admin' ? { '*': ['create', 'read', 'update', 'delete'] } : { profile: ['read', 'update'] }
  });
  
  return schemas;
}

function repairInvalidReference(schemas, issue) {
  // Remove invalid references rather than guess the right table
  const match = issue.message.match(/Column "(\w+)\.(\w+)" references non-existent table "(\w+)"/);
  if (!match) return null;

  const [, tableName, colName, badRef] = match;
  
  if (!schemas.database?.tables) return null;
  
  schemas.database.tables = schemas.database.tables.map(table => {
    if (table.name === tableName) {
      table.columns = table.columns.map(col => {
        if (col.name === colName && col.references?.table === badRef) {
          col.references = null; // Remove invalid ref
        }
        return col;
      });
    }
    return table;
  });
  
  return schemas;
}

function repairIncompleteRule(schemas, issue) {
  if (!schemas.businessLogic?.rules) return null;
  
  schemas.businessLogic.rules = schemas.businessLogic.rules.map((rule, idx) => ({
    id: rule.id || `rule_${idx + 1}`,
    name: rule.name || `Business Rule ${idx + 1}`,
    trigger: rule.trigger || 'api_call',
    condition: rule.condition || 'always',
    action: rule.action || 'no-op',
    priority: rule.priority || idx + 1,
    ...rule
  }));
  
  return schemas;
}

// ─── AI-Powered Targeted Repair ───────────────────────────────────────────────

async function aiTargetedRepair(schemas, issue, intent) {
  const layerSchema = schemas[issue.layer];
  if (!layerSchema) return null;

  const response = await callClaude({
    system: `You are a schema repair engine. Fix ONLY the specific issue described. Output the repaired layer schema as valid JSON only.`,
    user: `Fix this specific issue in the ${issue.layer} schema:

Issue: ${issue.message}
Type: ${issue.type}

Current ${issue.layer} schema:
${JSON.stringify(layerSchema, null, 2)}

Return ONLY the corrected ${issue.layer} schema JSON with the issue fixed. Do not change anything else.`,
    temperature: 0.05,
    maxTokens: 3000,
  });

  try {
    const repairedLayer = parseJSON(response, `AI Repair (${issue.layer})`);
    schemas[issue.layer] = repairedLayer;
    return schemas;
  } catch {
    return null;
  }
}

// ─── Utils ────────────────────────────────────────────────────────────────────
function groupBy(arr, key) {
  return arr.reduce((acc, item) => {
    (acc[item[key]] = acc[item[key]] || []).push(item);
    return acc;
  }, {});
}
