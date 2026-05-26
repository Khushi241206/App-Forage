/**
 * Stage 1: Intent Extraction + shared JSON parser (truncation-resilient)
 */

import { callClaude } from '../utils/claude_client.js';

export async function extractIntent(userPrompt) {
  const response = await callClaude({
    system: `You are a software architect. Output ONLY valid compact JSON. No markdown. No trailing commas.`,
    user: `Parse this app request:
"${userPrompt.slice(0, 400)}"

Return ONLY this JSON (be concise):
{"appName":"CrmApp","description":"A CRM with contacts and analytics","appType":"crm","features":["login","contacts","dashboard","analytics"],"entities":["User","Contact","Deal"],"roles":["user","admin"],"hasAuth":true,"hasPremium":false,"hasPayments":false,"hasAnalytics":true,"hasNotifications":false,"needsClarification":false,"clarificationQuestions":[],"assumptions":[],"complexity":"medium"}

Adjust all fields for the actual request. Keep features and entities lists SHORT (max 6 each).`,
    maxTokens: 400,
  });

  const intent = parseJSON(response, 'Intent Extraction');
  intent.appName  = intent.appName  || 'GeneratedApp';
  intent.roles    = intent.roles?.length    ? intent.roles    : ['user', 'admin'];
  intent.entities = intent.entities?.length ? intent.entities : ['User'];
  return intent;
}

export function parseJSON(text, stage = 'Unknown') {
  // Strip markdown
  let cleaned = text.replace(/```json\s*/gi, '').replace(/```\s*/gi, '').trim();

  // Find outermost JSON object
  const first = cleaned.indexOf('{');
  const last  = cleaned.lastIndexOf('}');
  if (first === -1) throw new Error(`[${stage}] No JSON object found in response`);

  // If truncated (no closing brace), try to close it
  let jsonStr = last !== -1 ? cleaned.slice(first, last + 1) : cleaned.slice(first);

  // Attempt 1: parse as-is
  try { return JSON.parse(jsonStr); } catch {}

  // Attempt 2: fix trailing commas
  let fixed = jsonStr.replace(/,\s*([}\]])/g, '$1');
  try { return JSON.parse(fixed); } catch {}

  // Attempt 3: truncated JSON — try closing open structures
  fixed = autoClose(fixed);
  try { return JSON.parse(fixed); } catch {}

  // Attempt 4: strip everything after last complete key-value pair
  const lastComma = jsonStr.lastIndexOf(',');
  if (lastComma > 0) {
    const trimmed = autoClose(jsonStr.slice(0, lastComma));
    try { return JSON.parse(trimmed); } catch {}
  }

  throw new Error(`[${stage}] JSON parse failed after all repair attempts. Raw snippet: ${jsonStr.slice(0, 120)}`);
}

function autoClose(str) {
  // Count unclosed braces/brackets and close them
  let opens = 0, arrOpens = 0, inStr = false, escape = false;
  for (const ch of str) {
    if (escape)      { escape = false; continue; }
    if (ch === '\\') { escape = true;  continue; }
    if (ch === '"')  { inStr = !inStr; continue; }
    if (inStr)       continue;
    if (ch === '{')  opens++;
    if (ch === '}')  opens--;
    if (ch === '[')  arrOpens++;
    if (ch === ']')  arrOpens--;
  }
  // Remove trailing comma if present before closing
  let result = str.trimEnd().replace(/,\s*$/, '');
  for (let i = 0; i < arrOpens; i++) result += ']';
  for (let i = 0; i < opens;    i++) result += '}';
  return result;
}
