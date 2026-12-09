# Lost & Found Detective

> **Tagline:** *Lost Something? Let AI Find It!*

An autonomous, multi-agent AI-powered Lost & Found platform that investigates reports, fingerprints images, traces movement & custody geographies, clusters duplicate sightings, scores explainable matches, runs privacy-preserving ownership verification quizzes, and coordinates human-confirmed safe-hub handovers.

---

## Tech Stack

- **Frontend:** React.js, Vite, JavaScript, Tailwind CSS, Lucide React, Axios, Leaflet (OpenStreetMap)
- **Backend:** Node.js (v24+, built-in `node:sqlite`), Express.js, JavaScript
- **Auth & Media:** JWT, `bcrypt`, Multer, `sharp` (EXIF stripping, `dHash` perceptual hashing, RGB color signatures)
- **AI Gateway:** Configurable Google Gemini API or OpenAI-compatible REST endpoints via `backend/.env`

---

## Multi-Agent Capabilities

1. **AI Investigation Orchestrator** (`backend/src/agents/orchestratorAgent.js`) — Asynchronous DAG execution, retries, failure isolation, `agent_logs` audit trail, and live SSE progress streaming.
2. **Item Analysis Agent** (`backend/src/agents/itemAnalysisAgent.js`) — Normalizes descriptions, flags missing information gaps, redacts accidental PII, extracts hidden vault clues, and generates semantic embeddings.
3. **Visual Fingerprint Analysis** (`backend/src/agents/visualFingerprintAgent.js`) — Combines deterministic `sharp` `dHash` + RGB octant signatures with multimodal Vision LLM forensic inspection.
4. **Duplicate Detection Agent** (`backend/src/agents/duplicateDetectionAgent.js`) — Clusters duplicate reports using perceptual hash Hamming distance, vector cosine similarity, proximity, and LLM adjudication.
5. **Location Investigation Agent** (`backend/src/agents/locationAgent.js`) — Extracts route/landmark movement clues and separates `incident_location` from `custody_location`.
6. **Semantic Matching Agent** (`backend/src/agents/semanticMatchingAgent.js`) — Produces 4-signal explainable scores (`visual_score`, `semantic_score`, `location_score`, `temporal_score`) with supporting traits and caveats.
7. **Ownership Verification Agent** (`backend/src/agents/ownershipAgent.js`) — Generates dynamic non-leading challenges from the blind Private Vault and grades responses **advisory-only** (mandatory human confirmation required).
8. **Notification Agent** (`backend/src/agents/notificationAgent.js`) — Threshold-gated, deduplicated in-app SSE notifications + optional SMTP email alerts.
9. **Recovery Management Agent** (`backend/src/agents/recoveryAgent.js`) — Recommends verified safe handover hubs, enforces PII-scrubbed relay messaging, and verifies 6-digit handover OTPs.

---

## Setup & Running Locally

### 1. Backend Setup

```bash
cd backend
cp .env.example .env
# Edit backend/.env and set JWT_SECRET and GEMINI_API_KEY (or OPENAI_API_KEY)
npm install
npm run migrate
npm run seed    # Optional: creates demo accounts (password: Detective@123) and safe hubs
npm run dev
```

Backend runs on `http://localhost:5000`.

### 2. Frontend Setup

```bash
cd frontend
npm install
npm run dev
```

Frontend runs on `http://localhost:5173` (proxying `/api` and `/uploads` to `http://localhost:5000`).

---

## Running Tests

```bash
cd backend
npm test
```

To test live AI connectivity once your API key is configured in `backend/.env`:

```bash
cd backend
npm run test:ai-smoke
```
