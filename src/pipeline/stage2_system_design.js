/**
 * Stage 2: System Design (token-optimised)
 */

import { callClaude } from '../utils/claude_client.js';
import { parseJSON } from './stage1_intent.js';

export async function designSystem(intent) {
  const response = await callClaude({
    system: `You are a software architect. Output ONLY valid JSON, no markdown, no explanation.`,
    user: `Design the system architecture for a ${intent.appType} app called "${intent.appName}".
Features: ${(intent.features || []).slice(0, 8).join(', ')}.
Roles: ${(intent.roles || ['user','admin']).join(', ')}.
Entities: ${(intent.entities || ['User']).join(', ')}.

Return ONLY this JSON:
{
  "pages": [
    {"id":"login","name":"Login","route":"/login","accessRoles":["public"],"components":["LoginForm"],"dataRequirements":[],"layout":"auth"},
    {"id":"dashboard","name":"Dashboard","route":"/dashboard","accessRoles":["user","admin"],"components":["StatsCards","RecentActivity"],"dataRequirements":["User"],"layout":"sidebar"}
  ],
  "entities": [
    {
      "name": "User",
      "tableName": "users",
      "fields": [
        {"name":"id","type":"uuid","required":true,"unique":true},
        {"name":"email","type":"string","required":true,"unique":true},
        {"name":"passwordHash","type":"string","required":true},
        {"name":"role","type":"enum","required":true,"enumValues":["user","admin"],"default":"user"},
        {"name":"createdAt","type":"datetime","required":true}
      ],
      "relations": []
    }
  ],
  "roles": [
    {"name":"admin","inherits":null,"permissions":["*:*"]},
    {"name":"user","inherits":null,"permissions":["profile:read","profile:update"]}
  ],
  "flows": [
    {"name":"User Registration","trigger":"POST /auth/register","steps":["validate input","hash password","create user","send welcome email"],"outcome":"User created"}
  ],
  "integrations": []
}

Add all relevant pages and entities for the app type. Keep it focused.`,
    maxTokens: 1200,
  });

  const architecture = parseJSON(response, 'System Design');
  architecture.entities = ensureBaseEntities(architecture.entities || [], intent);
  architecture.roles    = architecture.roles    || [];
  architecture.pages    = architecture.pages    || [];
  return architecture;
}

function ensureBaseEntities(entities, intent) {
  const names = entities.map(e => e.name);
  if (!names.includes('User')) {
    entities.unshift({
      name: 'User', tableName: 'users',
      fields: [
        {name:'id',type:'uuid',required:true,unique:true},
        {name:'email',type:'string',required:true,unique:true},
        {name:'passwordHash',type:'string',required:true},
        {name:'role',type:'enum',required:true,enumValues:intent.roles||['user','admin'],default:'user'},
        {name:'createdAt',type:'datetime',required:true},
      ],
      relations: []
    });
  }
  return entities.map(e => {
    const fnames = e.fields?.map(f => f.name) || [];
    if (!fnames.includes('id'))        e.fields = [{name:'id',type:'uuid',required:true,unique:true}, ...(e.fields||[])];
    if (!fnames.includes('createdAt')) e.fields = [...(e.fields||[]), {name:'createdAt',type:'datetime',required:true}];
    return e;
  });
}
