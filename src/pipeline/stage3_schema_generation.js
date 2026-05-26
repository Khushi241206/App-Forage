/**
 * Stage 3: Schema Generation (token-safe for Groq free tier)
 */

import { callClaude } from '../utils/claude_client.js';
import { parseJSON } from './stage1_intent.js';

const DELAY = 4000;
const sleep = ms => new Promise(r => setTimeout(r, ms));

export async function generateSchemas(intent, architecture) {
  console.log('  Generating schemas sequentially (rate-limit safe)...');

  const dbSchema   = await generateDBSchema(intent, architecture);   await sleep(DELAY);
  const apiSchema  = await generateAPISchema(intent, architecture);  await sleep(DELAY);
  const uiSchema   = await generateUISchema(intent, architecture);   await sleep(DELAY);
  const authSchema = await generateAuthSchema(intent, architecture); await sleep(DELAY);
  const bizLogic   = await generateBusinessLogic(intent, architecture);

  return { database: dbSchema, api: apiSchema, ui: uiSchema, auth: authSchema, businessLogic: bizLogic };
}

// ─── DB Schema ────────────────────────────────────────────────────────────────
async function generateDBSchema(intent, architecture) {
  // Only send top 5 entities to keep response short
  const entities = (architecture.entities || []).slice(0, 5);
  const entityNames = entities.map(e => e.name).join(', ');

  const response = await callClaude({
    system: `You are a database architect. Output ONLY valid compact JSON. No explanation. No markdown. No trailing commas.`,
    user: `PostgreSQL schema for a ${intent.appType} app. Entities: ${entityNames}.

Return ONLY this JSON (keep column lists SHORT — max 5 columns per table):
{"type":"postgresql","tables":[{"name":"users","columns":[{"name":"id","type":"UUID","nullable":false,"primaryKey":true,"default":"uuid_generate_v4()"},{"name":"email","type":"VARCHAR(255)","nullable":false,"unique":true},{"name":"password_hash","type":"TEXT","nullable":false},{"name":"role","type":"VARCHAR(50)","nullable":false,"default":"'user'"},{"name":"created_at","type":"TIMESTAMP","nullable":false,"default":"NOW()"}],"indexes":[{"columns":["email"],"unique":true,"name":"idx_users_email"}]}],"migrations":["CREATE EXTENSION IF NOT EXISTS uuid-ossp;","CREATE TABLE users (id UUID PRIMARY KEY DEFAULT uuid_generate_v4(), email VARCHAR(255) UNIQUE NOT NULL, password_hash TEXT NOT NULL, role VARCHAR(50) NOT NULL DEFAULT 'user', created_at TIMESTAMP NOT NULL DEFAULT NOW());"]}

Add a table for EACH entity: ${entityNames}. Keep each table to 5 columns max.`,
    maxTokens: 900,
  });

  return parseJSON(response, 'DB Schema');
}

// ─── API Schema ───────────────────────────────────────────────────────────────
async function generateAPISchema(intent, architecture) {
  const entities = (architecture.entities || []).slice(0, 4).map(e => e.name);
  const roles = (intent.roles || ['user', 'admin']).join(', ');

  const response = await callClaude({
    system: `You are an API architect. Output ONLY valid compact JSON. No explanation. No markdown. No trailing commas.`,
    user: `REST API for a ${intent.appType} app. Entities: ${entities.join(', ')}. Roles: ${roles}.

Return ONLY this JSON with 6-8 endpoints total:
{"baseUrl":"/api/v1","endpoints":[{"id":"auth_login","method":"POST","path":"/auth/login","description":"Login user","auth":false,"roles":[],"requestBody":{"fields":[{"name":"email","type":"string","required":true},{"name":"password","type":"string","required":true}]},"queryParams":[],"responseSchema":{"success":"JWT token + user object","errors":["401"]},"dbOperations":["users"]},{"id":"auth_register","method":"POST","path":"/auth/register","description":"Register user","auth":false,"roles":[],"requestBody":{"fields":[{"name":"email","type":"string","required":true},{"name":"password","type":"string","required":true}]},"queryParams":[],"responseSchema":{"success":"Created user","errors":["400","409"]},"dbOperations":["users"]}]}

Add CRUD endpoints for: ${entities.join(', ')}. Max 8 endpoints total. Keep each endpoint object SHORT.`,
    maxTokens: 900,
  });

  return parseJSON(response, 'API Schema');
}

// ─── UI Schema ────────────────────────────────────────────────────────────────
async function generateUISchema(intent, architecture) {
  const pages = (architecture.pages || []).slice(0, 4).map(p => p.name).join(', ');
  const roles = (intent.roles || ['user', 'admin']).join(', ');

  const response = await callClaude({
    system: `You are a UI architect. Output ONLY valid compact JSON. No explanation. No markdown. No trailing commas.`,
    user: `React UI schema for a ${intent.appType} app. Pages: ${pages}. Roles: ${roles}.

Return ONLY this JSON (max 4 pages, max 2 components per page):
{"framework":"react","theme":{"primaryColor":"#6c63ff","mode":"light","fontFamily":"Inter","borderRadius":"8px"},"layout":{"type":"sidebar","sidebarItems":[{"label":"Dashboard","icon":"home","route":"/dashboard","roles":["user","admin"]},{"label":"Settings","icon":"settings","route":"/settings","roles":["user","admin"]}]},"pages":[{"id":"login","route":"/login","title":"Login","components":[{"id":"login-form","type":"form","props":{"title":"Sign In","apiEndpoint":"/api/v1/auth/login","fields":[{"name":"email","label":"Email","type":"email","required":true},{"name":"password","label":"Password","type":"password","required":true}]}}]},{"id":"dashboard","route":"/dashboard","title":"Dashboard","components":[{"id":"stats","type":"stats","props":{"title":"Overview","apiEndpoint":"/api/v1/stats"}}]}],"forms":[{"id":"login-form","title":"Login","submitEndpoint":"/api/v1/auth/login","method":"POST","fields":[{"name":"email","label":"Email","type":"email","required":true},{"name":"password","label":"Password","type":"password","required":true}]}]}

Keep it SHORT. Max 4 pages total.`,
    maxTokens: 900,
  });

  return parseJSON(response, 'UI Schema');
}

// ─── Auth Schema ──────────────────────────────────────────────────────────────
async function generateAuthSchema(intent, architecture) {
  const roles = (intent.roles || ['user', 'admin']).join(', ');

  const response = await callClaude({
    system: `You are a security architect. Output ONLY valid compact JSON. No explanation. No markdown. No trailing commas.`,
    user: `Auth schema for a ${intent.appType} app. Roles: ${roles}. Premium: ${!!intent.hasPremium}.

Return ONLY this JSON:
{"strategy":"jwt","tokenExpiry":"7d","refreshTokenExpiry":"30d","roles":[{"name":"admin","level":100,"permissions":{"users":["create","read","update","delete"],"analytics":["read"]}},{"name":"user","level":10,"permissions":{"profile":["read","update"]}}],"routeGuards":[{"pattern":"/dashboard*","allowedRoles":["user","admin"],"redirect":"/login"},{"pattern":"/admin*","allowedRoles":["admin"],"redirect":"/dashboard"}],"premiumGating":{"enabled":${!!intent.hasPremium},"features":["analytics","exports"],"redirectTo":"/upgrade"},"passwordPolicy":{"minLength":8,"requireUppercase":true,"requireNumber":true,"requireSpecial":false}}

Adjust roles and permissions for: ${roles}.`,
    maxTokens: 700,
  });

  return parseJSON(response, 'Auth Schema');
}

// ─── Business Logic ───────────────────────────────────────────────────────────
async function generateBusinessLogic(intent, architecture) {
  const response = await callClaude({
    system: `You are a backend architect. Output ONLY valid compact JSON. No explanation. No markdown. No trailing commas.`,
    user: `Business logic for a ${intent.appType} app. Payments: ${!!intent.hasPayments}. Notifications: ${!!intent.hasNotifications}.

Return ONLY this JSON with 3-4 rules max:
{"rules":[{"id":"r1","name":"Hash password on register","trigger":"on_create","entity":"User","condition":"always","action":"bcrypt hash password field","priority":1},{"id":"r2","name":"Set default role","trigger":"on_create","entity":"User","condition":"role not set","action":"set role = user","priority":2}],"hooks":[{"event":"before_insert","entity":"User","logic":"hash password before saving"}],"scheduledJobs":[],"computedFields":[]}

Add 1-2 more rules relevant to a ${intent.appType} app. Keep the JSON SHORT.`,
    maxTokens: 600,
  });

  return parseJSON(response, 'Business Logic');
}
