# AppForge — NL to App Config Compiler

> **Natural Language → Validated, Multi-Layer Application Configuration**

AppForge is a multi-stage pipeline that behaves like a compiler for software generation. It converts open-ended natural language prompts into strict, complete, cross-validated application configurations covering UI, API, Database, Auth, and Business Logic — ready to feed into a code generator or runtime.

---

## Architecture

```
User Prompt
     │
     ▼
┌─────────────────────────────────────────────────────────────────┐
│  STAGE 1: Intent Extraction                                     │
│  NL → Structured Intent (app type, features, entities, roles)  │
└───────────────────────────────┬─────────────────────────────────┘
                                │
                                ▼
┌─────────────────────────────────────────────────────────────────┐
│  STAGE 2: System Design Layer                                   │
│  Intent → Pages, Entities with fields, Roles, Business Flows   │
└───────────────────────────────┬─────────────────────────────────┘
                                │
                                ▼
┌─────────────────────────────────────────────────────────────────┐
│  STAGE 3: Schema Generation (Parallel)                          │
│  ├── DB Schema     (tables, columns, indexes, migrations SQL)  │
│  ├── API Schema    (endpoints, validation, auth rules)          │
│  ├── UI Schema     (pages, components, forms, theme)            │
│  ├── Auth Schema   (roles, permissions, guards, premium)        │
│  └── Business Logic (rules, hooks, scheduled jobs)              │
└───────────────────────────────┬─────────────────────────────────┘
                                │
                                ▼
┌─────────────────────────────────────────────────────────────────┐
│  STAGE 4: Validation + Refinement                               │
│  Cross-layer consistency checks:                                │
│  ├── API fields ↔ DB tables                                     │
│  ├── UI endpoints ↔ API endpoints                               │
│  ├── Auth roles ↔ Architecture roles                            │
│  └── Required fields present in all layers                      │
└───────────────────────────────┬─────────────────────────────────┘
                                │
                      Issues found?
                       YES ──────► REPAIR ENGINE
                                   ├── Deterministic repairs (PK, refs, fields)
                                   ├── Targeted AI repair (per-issue, per-layer)
                                   └── Re-validate → loop (max 3 attempts)
                                │
                                ▼
                     Final Validated Config
```

## Key Design Decisions

### Why multi-stage?
A single prompt cannot guarantee cross-layer consistency. Each stage builds on the previous with a constrained, typed contract. This mirrors how a compiler works: lexer → parser → semantic analysis → code gen.

### Validation Philosophy
- **Structural**: Are required fields present? Is JSON valid?
- **Cross-layer**: Do API endpoints reference real DB tables? Do UI components point to real API paths?
- **Role consistency**: Are all roles used in pages also defined in auth schema?

### Repair Strategy
- **Deterministic first**: Missing PKs, invalid refs, missing fields → fixed with known logic, zero LLM calls
- **Targeted AI repair**: Complex issues → LLM repairs only the affected layer, not the full schema
- **Never brute retry**: Surgical, not wasteful

### Cost vs Quality Tradeoffs
| Strategy | Latency | Cost | Quality |
|---|---|---|---|
| Parallel schema gen (current) | ~15-25s | ~$0.03-0.08/run | High |
| Sequential schema gen | ~45-60s | Same | Same |
| Smaller model for stages 1-2 | ~10-15s | ~50% less | Slightly lower |
| Caching intent extraction | ~10-15s (cached) | Minimal | Same |

---

## Setup

### Prerequisites
- Node.js 18+
- Anthropic API key

### Install
```bash
npm install
```

### Configure
```bash
export GROQ_API_KEY=gsk_your_key_here
```

### Run
```bash
npm start
# Server at http://localhost:3000
```

### Development (auto-reload)
```bash
npm run dev
```

---

## API Endpoints

### `POST /api/generate`
Run the full pipeline on a prompt.
```json
{ "prompt": "Build a CRM with login, contacts, and analytics." }
```

Response:
```json
{
  "success": true,
  "result": {
    "runId": "run_...",
    "output": {
      "meta": { ... },
      "database": { "type": "postgresql", "tables": [...], "migrations": [...] },
      "api": { "baseUrl": "/api/v1", "endpoints": [...] },
      "ui": { "framework": "react", "pages": [...], "forms": [...] },
      "auth": { "strategy": "jwt", "roles": [...], "routeGuards": [...] },
      "businessLogic": { "rules": [...], "hooks": [...] }
    },
    "stages": { "intent": {...}, "architecture": {...}, "validation": {...} },
    "metrics": { "latencyMs": 18400, "repairAttempts": 0 }
  }
}
```

### `GET /api/metrics`
Full evaluation report with all run history and usage stats.

### `GET /api/dataset`
Returns the 20-prompt evaluation dataset (10 real + 10 edge cases).

### `GET /api/health`
Server health + API key status.

---

## Evaluation

### Run evaluation suite
```bash
# Run first 5 prompts (default)
npm run eval

# Run all 20 prompts
node src/evaluation/run_eval.js --all
```

### Run unit tests (no API key needed for most)
```bash
npm test
```

### Evaluation Dataset
**10 Real Product Prompts:**
- CRM, E-commerce, Project Management SaaS, Blog Platform, Appointment Booking, Social Network, Analytics Dashboard, Freelancer Marketplace, HR Management, LMS

**10 Edge Cases:**
- Vague prompts, Conflicting requirements, Missing critical info, Overspecified systems, Ambiguous roles, Mixed language, Heavy technical jargon

### Tracked Metrics
| Metric | Description |
|---|---|
| `successRate` | % of runs that produced valid output |
| `avgLatencyMs` | Average pipeline completion time |
| `repairAttempts` | Number of repair cycles triggered |
| `failureTypes` | Breakdown of error categories |
| `estimatedCostUSD` | API cost per run |
| `stageLatencies` | Per-stage timing breakdown |

---

## Project Structure
```
appforge/
├── server.js                    # Express API server
├── package.json
├── public/
│   └── index.html               # Single-page UI
├── src/
│   ├── pipeline/
│   │   ├── index.js             # Pipeline orchestrator
│   │   ├── stage1_intent.js     # Intent extraction
│   │   ├── stage2_system_design.js
│   │   ├── stage3_schema_generation.js
│   │   └── stage4_refinement.js # Validation engine
│   ├── repair/
│   │   └── repair_engine.js     # Targeted repair system
│   ├── evaluation/
│   │   ├── tracker.js           # Metrics tracking
│   │   ├── dataset.js           # 20-prompt eval dataset
│   │   └── run_eval.js          # Evaluation runner
│   └── utils/
│       └── claude_client.js     # API client with retry + cost tracking
├── tests/
│   └── test_pipeline.js         # Unit tests
└── data/                        # Generated: metrics + eval reports
```

---

## Output Schema Contract

Every successful run guarantees:
- ✅ Valid JSON at every layer
- ✅ All required fields present
- ✅ API endpoints reference real DB tables
- ✅ UI components reference real API paths
- ✅ Auth roles consistent across all layers
- ✅ Every DB table has a primary key
- ✅ Foreign keys reference existing tables
- ✅ Business rules have id, name, trigger, action

---

## Failure Handling

| Input Type | Behavior |
|---|---|
| Vague ("make me an app") | Makes assumptions, documents them in output |
| Conflicting requirements | Flags conflict, picks safe default, notes in assumptions |
| Missing info | Infers from context, asks clarification questions in output |
| Invalid LLM JSON | Auto-repairs: strips fences, fixes trailing commas, quotes |
| Schema inconsistencies | Targeted deterministic or AI-powered repair |
| API failures | 3x retry with exponential backoff |
