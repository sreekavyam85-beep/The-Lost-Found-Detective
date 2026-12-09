# Lost & Found Detective — System Architecture Summary

> **Tagline:** *Lost Something? Let AI Find It!*

## 1. Repository Layout

- `frontend/` — Independent React.js + Vite + Tailwind CSS + Lucide React + Axios + Leaflet SPA.
- `backend/` — Independent Node.js + Express.js + SQLite (`node:sqlite`) REST & SSE API with modular multi-agent orchestration.
- `docs/` — Project architecture & operational documentation.

## 2. Core Architectural Layers

1. **Presentation Layer (`frontend/src/`):**
   - Public Marketing & Discovery: Landing Page, Privacy-Safe Explore Feed, Auth (Login / Register).
   - Authenticated SaaS Workspace (`DashboardLayout`): Overview Dashboard, AI Detective Investigation Console, Dedicated Lost & Found Intake Forms, My Lost/Found Items, Potential Matches, Notifications, Ownership Verification, Recovery Tracking, and User Profile.
2. **API & Security Layer (`backend/src/routes/`, `controllers/`, `middleware/`):**
   - JWT authentication, `bcrypt` password hashing, Multer image upload validation, rate limiting, PII redaction, and strict separation of public vs. private vault fields.
3. **Multi-Agent Orchestration Layer (`backend/src/agents/`, `backend/src/services/`):**
   - `orchestratorAgent.js`, `itemAnalysisAgent.js`, `visualFingerprintAgent.js`, `duplicateDetectionAgent.js`, `locationAgent.js`, `semanticMatchingAgent.js`, `ownershipAgent.js`, `notificationAgent.js`, and `recoveryAgent.js`.
   - Every AI ownership assessment is strictly advisory and requires human confirmation + 6-digit OTP verification prior to recovery closure.
