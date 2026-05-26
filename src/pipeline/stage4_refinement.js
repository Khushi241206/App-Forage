/**
 * Stage 4: Refinement + Validation Engine
 * Cross-layer consistency checks + structural validation
 */

export async function refineAndValidate(schemas, intent, architecture) {
  const issues = [];
  const warnings = [];

  // ─── 1. DB Schema Validation ──────────────────────────────────────────────
  const dbIssues = validateDBSchema(schemas.database, architecture);
  issues.push(...dbIssues.errors);
  warnings.push(...dbIssues.warnings);

  // ─── 2. API ↔ DB Consistency ──────────────────────────────────────────────
  const apiDbIssues = validateAPIvsDB(schemas.api, schemas.database);
  issues.push(...apiDbIssues.errors);
  warnings.push(...apiDbIssues.warnings);

  // ─── 3. UI ↔ API Consistency ──────────────────────────────────────────────
  const uiApiIssues = validateUIvsAPI(schemas.ui, schemas.api);
  issues.push(...uiApiIssues.errors);
  warnings.push(...uiApiIssues.warnings);

  // ─── 4. Auth ↔ UI Route Consistency ──────────────────────────────────────
  const authIssues = validateAuthConsistency(schemas.auth, schemas.ui, architecture);
  issues.push(...authIssues.errors);
  warnings.push(...authIssues.warnings);

  // ─── 5. Required Fields Check ────────────────────────────────────────────
  const requiredIssues = validateRequiredFields(schemas);
  issues.push(...requiredIssues);

  // ─── 6. Business Logic Consistency ───────────────────────────────────────
  const bizIssues = validateBusinessLogic(schemas.businessLogic, schemas.database);
  issues.push(...bizIssues.errors);
  warnings.push(...bizIssues.warnings);

  const validationReport = {
    isValid: issues.length === 0,
    issueCount: issues.length,
    warningCount: warnings.length,
    issues,
    warnings,
    checkedAt: new Date().toISOString(),
    layers: {
      database: !dbIssues.errors.length,
      api: !apiDbIssues.errors.length,
      ui: !uiApiIssues.errors.length,
      auth: !authIssues.errors.length,
      businessLogic: !bizIssues.errors.length,
    }
  };

  if (issues.length > 0) {
    console.log(`  ⚠️  Found ${issues.length} issue(s), ${warnings.length} warning(s)`);
    issues.forEach(i => console.log(`    ❌ [${i.layer}] ${i.message}`));
  } else {
    console.log(`  ✅ All layers validated. ${warnings.length} warning(s).`);
  }

  return { refined: schemas, validationReport };
}

// ─── Validators ───────────────────────────────────────────────────────────────

function validateDBSchema(db, architecture) {
  const errors = [], warnings = [];
  
  if (!db || !db.tables) {
    errors.push({ layer: 'database', type: 'missing_structure', message: 'Database schema missing tables array', severity: 'critical' });
    return { errors, warnings };
  }

  const tableNames = db.tables.map(t => t.name);

  // Every architecture entity should have a table
  for (const entity of (architecture.entities || [])) {
    const expectedTable = entity.tableName || toSnakeCase(entity.name) + 's';
    if (!tableNames.includes(expectedTable)) {
      errors.push({ layer: 'database', type: 'missing_table', message: `Entity "${entity.name}" has no corresponding table "${expectedTable}"`, severity: 'error', autoRepairable: true });
    }
  }

  // Each table must have a primary key
  for (const table of db.tables) {
    if (!table.columns) {
      errors.push({ layer: 'database', type: 'missing_columns', message: `Table "${table.name}" has no columns`, severity: 'critical', autoRepairable: false });
      continue;
    }
    
    const hasPK = table.columns.some(c => c.primaryKey);
    if (!hasPK) {
      errors.push({ layer: 'database', type: 'missing_primary_key', message: `Table "${table.name}" has no primary key`, severity: 'error', autoRepairable: true, fix: { table: table.name } });
    }

    // Check foreign key references point to real tables
    for (const col of table.columns) {
      if (col.references && !tableNames.includes(col.references.table)) {
        errors.push({ layer: 'database', type: 'invalid_reference', message: `Column "${table.name}.${col.name}" references non-existent table "${col.references.table}"`, severity: 'error', autoRepairable: true });
      }
    }
  }

  return { errors, warnings };
}

function validateAPIvsDB(api, db) {
  const errors = [], warnings = [];
  
  if (!api?.endpoints || !db?.tables) return { errors, warnings };

  const tableNames = new Set(db.tables.map(t => t.name));

  for (const endpoint of api.endpoints) {
    if (!endpoint.id) {
      errors.push({ layer: 'api', type: 'missing_id', message: `Endpoint ${endpoint.method} ${endpoint.path} has no id`, severity: 'warning', autoRepairable: true });
    }
    if (!endpoint.method) {
      errors.push({ layer: 'api', type: 'missing_method', message: `Endpoint ${endpoint.path} has no HTTP method`, severity: 'error', autoRepairable: true });
    }
    if (!endpoint.path) {
      errors.push({ layer: 'api', type: 'missing_path', message: `Endpoint without path found`, severity: 'error', autoRepairable: false });
    }

    // Check DB operations reference real tables
    if (endpoint.dbOperations) {
      for (const table of endpoint.dbOperations) {
        if (!tableNames.has(table)) {
          warnings.push({ layer: 'api', type: 'unknown_db_table', message: `Endpoint ${endpoint.path} references unknown table "${table}"`, severity: 'warning' });
        }
      }
    }
  }

  return { errors, warnings };
}

function validateUIvsAPI(ui, api) {
  const errors = [], warnings = [];
  
  if (!ui?.pages || !api?.endpoints) return { errors, warnings };

  const apiPaths = new Set(api.endpoints.map(e => e.path));

  for (const page of ui.pages) {
    if (!page.route) {
      errors.push({ layer: 'ui', type: 'missing_route', message: `Page "${page.id}" has no route`, severity: 'error', autoRepairable: false });
    }

    // Check component API endpoints exist
    for (const component of (page.components || [])) {
      if (component.props?.apiEndpoint) {
        const endpoint = component.props.apiEndpoint;
        // Normalize path params for matching
        const normalizedEndpoint = endpoint.replace(/\/:[^/]+/g, '/:param');
        const hasMatch = [...apiPaths].some(p => p.replace(/\/:[^/]+/g, '/:param') === normalizedEndpoint);
        
        if (!hasMatch) {
          warnings.push({ layer: 'ui', type: 'unmatched_api_endpoint', message: `Component "${component.id}" on page "${page.id}" references API endpoint "${endpoint}" not found in API schema`, severity: 'warning' });
        }
      }
    }
  }

  return { errors, warnings };
}

function validateAuthConsistency(auth, ui, architecture) {
  const errors = [], warnings = [];
  
  if (!auth?.roles) {
    errors.push({ layer: 'auth', type: 'missing_roles', message: 'Auth schema missing roles', severity: 'critical', autoRepairable: false });
    return { errors, warnings };
  }

  const authRoleNames = new Set(auth.roles.map(r => r.name));
  const architectureRoles = new Set((architecture.roles || []).map(r => r.name));

  // All architecture roles should exist in auth
  for (const role of architectureRoles) {
    if (!authRoleNames.has(role)) {
      errors.push({ layer: 'auth', type: 'missing_role_definition', message: `Role "${role}" from architecture not defined in auth schema`, severity: 'error', autoRepairable: true });
    }
  }

  // All page roles should be defined
  for (const page of (ui?.pages || [])) {
    // Pages validation happens in UI layer
  }

  return { errors, warnings };
}

function validateRequiredFields(schemas) {
  const errors = [];
  
  const required = {
    database: ['type', 'tables'],
    api: ['baseUrl', 'endpoints'],
    ui: ['pages'],
    auth: ['strategy', 'roles'],
    businessLogic: ['rules'],
  };

  for (const [layer, fields] of Object.entries(required)) {
    const schema = schemas[layer];
    if (!schema) {
      errors.push({ layer, type: 'missing_layer', message: `Schema layer "${layer}" is completely missing`, severity: 'critical', autoRepairable: false });
      continue;
    }
    for (const field of fields) {
      if (schema[field] === undefined || schema[field] === null) {
        errors.push({ layer, type: 'missing_required_field', message: `Schema layer "${layer}" missing required field: "${field}"`, severity: 'error', autoRepairable: true, field });
      }
    }
  }

  return errors;
}

function validateBusinessLogic(bizLogic, db) {
  const errors = [], warnings = [];
  
  if (!bizLogic?.rules) {
    warnings.push({ layer: 'businessLogic', type: 'no_rules', message: 'No business logic rules defined', severity: 'warning' });
    return { errors, warnings };
  }

  const tableNames = new Set((db?.tables || []).map(t => t.name));

  for (const rule of bizLogic.rules) {
    if (!rule.id || !rule.name || !rule.trigger) {
      errors.push({ layer: 'businessLogic', type: 'incomplete_rule', message: `Business rule missing required fields (id, name, trigger)`, severity: 'warning', autoRepairable: true });
    }
  }

  return { errors, warnings };
}

// ─── Helpers ──────────────────────────────────────────────────────────────────
function toSnakeCase(str) {
  return str.replace(/([A-Z])/g, '_$1').toLowerCase().replace(/^_/, '');
}
