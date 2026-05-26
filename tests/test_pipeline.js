/**
 * Pipeline Tests
 * Tests schema validation, repair engine, and JSON parsing
 * Usage: node tests/test_pipeline.js
 */

import { refineAndValidate } from '../src/pipeline/stage4_refinement.js';
import { repairSchema } from '../src/repair/repair_engine.js';
import { parseJSON } from '../src/pipeline/stage1_intent.js';

let passed = 0;
let failed = 0;

function test(name, fn) {
  try {
    fn();
    console.log(`  ✅ ${name}`);
    passed++;
  } catch (e) {
    console.log(`  ❌ ${name}: ${e.message}`);
    failed++;
  }
}

function assert(condition, msg) {
  if (!condition) throw new Error(msg || 'Assertion failed');
}

// ─── JSON Parser Tests ────────────────────────────────────────────────────────
console.log('\n📋 JSON Parser Tests');

test('Parses clean JSON', () => {
  const result = parseJSON('{"key": "value", "num": 42}');
  assert(result.key === 'value', 'key mismatch');
  assert(result.num === 42, 'num mismatch');
});

test('Strips markdown fences', () => {
  const result = parseJSON('```json\n{"foo": "bar"}\n```');
  assert(result.foo === 'bar', 'should parse through fences');
});

test('Repairs trailing commas', () => {
  const result = parseJSON('{"a": 1, "b": 2,}');
  assert(result.a === 1, 'should parse with trailing comma');
});

test('Extracts JSON from surrounding text', () => {
  const result = parseJSON('Here is the JSON: {"x": 99} That is it.');
  assert(result.x === 99, 'should extract JSON from text');
});

test('Throws on no JSON', () => {
  let threw = false;
  try { parseJSON('no json here at all'); } catch { threw = true; }
  assert(threw, 'should throw for no JSON');
});

// ─── Validation Tests ─────────────────────────────────────────────────────────
console.log('\n🔍 Validation Tests');

const mockIntent = { roles: ['user', 'admin'], features: ['login', 'dashboard'] };
const mockArch = {
  entities: [{ name: 'User', tableName: 'users' }, { name: 'Contact', tableName: 'contacts' }],
  roles: [{ name: 'user' }, { name: 'admin' }],
  pages: [{ route: '/dashboard', accessRoles: ['user'] }],
};

test('Detects missing table for entity', async () => {
  const schemas = {
    database: { type: 'postgresql', tables: [{ name: 'users', columns: [{ name: 'id', primaryKey: true }], indexes: [] }] },
    api: { baseUrl: '/api/v1', endpoints: [] },
    ui: { pages: [] },
    auth: { strategy: 'jwt', roles: [{ name: 'user' }, { name: 'admin' }] },
    businessLogic: { rules: [] },
  };
  const { validationReport } = await refineAndValidate(schemas, mockIntent, mockArch);
  const hasMissingTable = validationReport.issues.some(i => i.type === 'missing_table');
  assert(hasMissingTable, 'Should detect missing contacts table');
});

test('Detects missing primary key', async () => {
  const schemas = {
    database: {
      type: 'postgresql',
      tables: [{ name: 'users', columns: [{ name: 'email', nullable: false }], indexes: [] }]
    },
    api: { baseUrl: '/api/v1', endpoints: [] },
    ui: { pages: [] },
    auth: { strategy: 'jwt', roles: [{ name: 'user' }, { name: 'admin' }] },
    businessLogic: { rules: [] },
  };
  const { validationReport } = await refineAndValidate(schemas, mockIntent, { ...mockArch, entities: [{ name: 'User', tableName: 'users' }] });
  const hasPKIssue = validationReport.issues.some(i => i.type === 'missing_primary_key');
  assert(hasPKIssue, 'Should detect missing primary key');
});

test('Passes valid schema', async () => {
  const schemas = {
    database: {
      type: 'postgresql',
      tables: [
        { name: 'users', columns: [{ name: 'id', primaryKey: true, nullable: false }], indexes: [] },
        { name: 'contacts', columns: [{ name: 'id', primaryKey: true, nullable: false }], indexes: [] },
      ]
    },
    api: { baseUrl: '/api/v1', endpoints: [{ id: 'get_users', method: 'GET', path: '/users', auth: true, roles: ['admin'] }] },
    ui: { pages: [{ id: 'dashboard', route: '/dashboard' }] },
    auth: { strategy: 'jwt', roles: [{ name: 'user' }, { name: 'admin' }] },
    businessLogic: { rules: [{ id: 'r1', name: 'Test', trigger: 'api_call', condition: 'always', action: 'log', priority: 1 }] },
  };
  const { validationReport } = await refineAndValidate(schemas, mockIntent, mockArch);
  assert(validationReport.issues.filter(i => i.severity === 'critical' || i.severity === 'error').length === 0,
    `Should pass with no errors. Got: ${validationReport.issues.map(i => i.message).join(', ')}`);
});

// ─── Repair Engine Tests ──────────────────────────────────────────────────────
console.log('\n🔧 Repair Engine Tests');

test('Repairs missing primary key', async () => {
  const schemas = {
    database: {
      type: 'postgresql',
      tables: [{ name: 'users', columns: [{ name: 'email' }], indexes: [] }]
    },
    api: { baseUrl: '/api/v1', endpoints: [] },
    ui: { pages: [] },
    auth: { strategy: 'jwt', roles: [] },
    businessLogic: { rules: [] },
  };

  const fakeReport = {
    isValid: false,
    issues: [{ layer: 'database', type: 'missing_primary_key', message: 'Table "users" has no primary key', autoRepairable: true, fix: { table: 'users' } }]
  };

  const { repairedSchema } = await repairSchema(schemas, fakeReport, mockIntent);
  const usersTable = repairedSchema.database.tables.find(t => t.name === 'users');
  const hasPK = usersTable.columns.some(c => c.primaryKey);
  assert(hasPK, 'Should add primary key column');
});

test('Repairs missing required field', async () => {
  const schemas = {
    database: { tables: [] },
    api: { endpoints: [] },
    ui: { pages: [] },
    auth: { strategy: 'jwt', roles: [] },
    businessLogic: { rules: [] },
  };

  const fakeReport = {
    isValid: false,
    issues: [{ layer: 'api', type: 'missing_required_field', field: 'baseUrl', message: 'missing baseUrl', autoRepairable: true }]
  };

  const { repairedSchema } = await repairSchema(schemas, fakeReport, mockIntent);
  assert(repairedSchema.api.baseUrl === '/api/v1', 'Should add default baseUrl');
});

test('Repairs incomplete business rule', async () => {
  const schemas = {
    database: { type: 'postgresql', tables: [] },
    api: { baseUrl: '/api/v1', endpoints: [] },
    ui: { pages: [] },
    auth: { strategy: 'jwt', roles: [] },
    businessLogic: { rules: [{ action: 'notify' }] },
  };

  const fakeReport = {
    isValid: false,
    issues: [{ layer: 'businessLogic', type: 'incomplete_rule', message: 'missing id/name/trigger', autoRepairable: true }]
  };

  const { repairedSchema } = await repairSchema(schemas, fakeReport, mockIntent);
  const rule = repairedSchema.businessLogic.rules[0];
  assert(rule.id && rule.name && rule.trigger, 'Should fill in missing rule fields');
});

// ─── Summary ──────────────────────────────────────────────────────────────────
console.log(`\n═══════════════════════════════`);
console.log(`  Tests: ${passed + failed} | Passed: ${passed} | Failed: ${failed}`);
console.log(`  ${failed === 0 ? '✅ All tests passed!' : `❌ ${failed} test(s) failed`}`);
console.log(`═══════════════════════════════\n`);

process.exit(failed > 0 ? 1 : 0);
