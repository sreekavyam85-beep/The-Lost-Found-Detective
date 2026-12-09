# Deployment & Operations Guide — Lost & Found Detective

## 1. Environment Variables (`backend/.env`)

Copy `backend/.env.example` to `backend/.env` and configure:
- `NODE_ENV=production`
- `PORT=5000`
- `FRONTEND_URL=https://your-frontend-domain.com`
- `JWT_SECRET=<64-char random secret>`
- `DB_PATH=./data/lost_and_found.sqlite`
- `UPLOAD_DIR=./uploads`
- **AI Provider (Paid/Quota API Service):**
  - Gemini: `AI_PROVIDER=gemini`, `GEMINI_API_KEY=<key>`, `GEMINI_TEXT_MODEL=gemini-2.5-flash`, `GEMINI_VISION_MODEL=gemini-2.5-flash`, `GEMINI_EMBEDDING_MODEL=gemini-embedding-001`
  - Or OpenAI-compatible: `AI_PROVIDER=openai`, `OPENAI_API_KEY=<key>`, `OPENAI_BASE_URL=https://api.openai.com/v1`
- **Matching Weights & Limits:** `MATCH_WEIGHT_IMAGE`, `MATCH_WEIGHT_DESC`, `MATCH_WEIGHT_ATTR`, `MATCH_WEIGHT_LOCATION`, `MATCH_WEIGHT_TIME`, `MAX_VERIFICATION_ATTEMPTS=3`

> **Never** put AI API keys or `JWT_SECRET` in `frontend/.env`. Frontend only uses `VITE_API_URL`.

## 2. Database Initialization & Image Storage

- Requires **Node.js v24+** (uses built-in `node:sqlite`).
- Initialize SQLite schema and default safe hubs:
  ```bash
  cd backend
  npm run migrate
  ```
- Persist `backend/data/` and `backend/uploads/` on a durable volume in production. Only `uploads/public/` (EXIF-stripped `.webp` derivatives) is served statically; `uploads/originals/` remains private on disk.

## 3. Production Build & Start

```bash
# Build frontend static bundle
cd frontend
npm install
npm run build   # Outputs frontend/dist/

# Start backend API
cd ../backend
npm install --omit=dev
npm start
```

Serve `frontend/dist/` via Nginx, Vercel, Netlify, or static hosting pointing `VITE_API_URL` to the Express backend URL.
