# GraphQuery AI

**“Your Database. Your Language. Powered by AI.”**

Enterprise AI-powered natural language to graph database query platform built around the research paper:

> **Fine-Tuning Small Language Models for Domain-Specific Query Language**  
> Vansh Karnwal, Shivam Pandey, Varun Prakash Srivastava, Dr. Ruchi Holker  
> *Department of CSE (AI / AIML), KIET Deemed to be University*

---

## Key Features

- **Multi-Tenant Company SaaS**: Isolated company workspaces, JWT authentication, PBKDF2-HMAC-SHA256 password hashing, role-based access control (`Company Admin`, `Database Administrator`, `Developer`, `Viewer`), and immutable tenant audit logs.
- **Database Management**:
  - Connect **Neo4j Aura** (`neo4j+s://...`) or **self-hosted Neo4j** (`bolt://...`, `neo4j://...`) using the official Neo4j Python driver.
  - Database credentials encrypted at rest using Fernet symmetric encryption and never returned by APIs or stored in browser `localStorage`.
  - Optional explicitly-labeled **Local Sandbox Graph Engine** (SQLite-backed) for testing schema extraction, CSV/JSON imports, Cypher execution, and visualizations without an external Neo4j server.
- **Multi-File CSV / JSON Import Wizard**: Upload multiple `.csv` / `.json` files, preview rows, map node labels & primary keys, map relationships, validate data, and execute batched `UNWIND MERGE` imports with progress and error tracking. Binary `.dump` / `.backup` files are routed to a safe `neo4j-admin database load` restoration workflow.
- **Automatic Dynamic Schema Detection**: Retrieves node labels, relationship types, directions, property types, and counts from the live selected database with interactive **Cytoscape.js** visualization and one-click refresh.
- **AI Playground & Research Model Integration**:
  - Exact inference pipeline from `flan_t5_base_text2cypher_lora-3.ipynb` (`google/flan-t5-base` + PEFT LoRA, question-first prompt format, 4-beam search, reversible placeholder encoding/decoding for the 7 missing T5 SentencePiece characters `< \ ^ ` { } ~`).
  - Honest model reporting: never claims the adapter is loaded when weights are absent and never silently substitutes a generic LLM. When adapter weights are not present, displays a transparent notice and offers a deterministic schema-aware template parser.
  - **Optional Qwen2.5-7B-Instruct QLoRA Module**: Separate experimental ToolRouter MCP tool calling & JSON Schema validation module (23 MCP tools: 18 seen, 5 held out).
- **Safe Query Execution & Results Dashboard**: Read-only by default, blocks destructive operations (`DELETE`, `DETACH DELETE`, `DROP`, `REMOVE`, stacked statements), enforces timeouts and result limits, and renders results in **Table**, **Interactive Graph (Cytoscape.js)**, and **JSON** views.
- **Research & Model Performance Dashboards**: Interactive Recharts visualizations faithfully preserving published paper results and notebook evaluation logs, plus a full Research Paper page with downloadable PDF.

---

## Project Structure

```text
researchpaperwebsite/
├── backend/                  # FastAPI REST API, security, Neo4j driver, ML loaders, tests
│   ├── app/
│   │   ├── core/             # Config, DB, JWT/Fernet security, RBAC deps, rate limiter
│   │   ├── models/           # SQLAlchemy multi-tenant entities
│   │   ├── routers/          # auth, databases, ai, history, research
│   │   ├── schemas/          # Pydantic request/response schemas
│   │   └── services/         # cypher_tokenizer, cypher_validator, flan_t5_service,
│   │                         # qwen_tool_service, neo4j_service, sandbox_graph, import_service
│   ├── tests/test_api.py     # Pytest test suite
│   ├── requirements.txt      # Core API dependencies
│   ├── requirements-ml.txt   # Optional PyTorch / Transformers / PEFT dependencies
│   └── Dockerfile
├── frontend/                 # React + Vite + Tailwind CSS + Recharts + Cytoscape.js
│   ├── src/
│   │   ├── components/       # Layout, GraphVisualizer, SchemaVisualizer, CypherCodeBlock
│   │   ├── context/          # Auth & active workspace context
│   │   ├── lib/              # API client, utils
│   │   └── pages/            # Landing, Auth, Overview, Playground, Databases, Upload,
│   │                         # Schema, Models, Performance, ToolCalling, History, Audit, Research, Admin
│   └── Dockerfile
├── research_assets/          # Preserved research paper PDF and 4 reference notebooks
├── docker-compose.yml        # Backend + frontend + optional Neo4j 5.26 service
├── .env.example
└── README.md
```

---

## 1. Install Dependencies

### Backend (Python 3.11+)
```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
```

### Frontend (Node 18+)
```bash
cd frontend
npm install
```

### Environment Variables
```bash
cp .env.example .env
```
Edit `.env` and set strong values for `SECRET_KEY` and `CREDENTIAL_ENCRYPTION_KEY`:
```bash
python3 -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"
```

---

## 2. Start the Backend

```bash
cd backend
source .venv/bin/activate
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```
API docs: `http://localhost:8000/docs`  
Health check: `http://localhost:8000/api/health`

---

## 3. Start the Frontend

```bash
cd frontend
npm run dev
```
Open: `http://localhost:5173`

Vite automatically proxies `/api` requests to `http://127.0.0.1:8000`.

---

## 4. Connect Neo4j

1. Register a company workspace in the UI (`/register`).
2. Navigate to **Database → Connect Database**.
3. Choose **Neo4j Aura** (`neo4j+s://<id>.databases.neo4j.io`) or **Self-Hosted Neo4j** (`bolt://localhost:7687`).
4. Enter your Connection Name, URI, Username, Password, and Database Name (`neo4j`).
5. Click **Test Connection** to verify connectivity, then **Connect Database**.
6. GraphQuery AI encrypts your credentials on the backend and automatically extracts your live database schema.

*(Optional)* Don't have a Neo4j server yet? Click **Launch Sample Sandbox** in Overview or Connect Database to test an isolated local property graph immediately.

---

## 5. Import Data (CSV / JSON)

1. Go to **Database → Upload Database**.
2. Select your target database (live Neo4j or Empty Sandbox).
3. Upload one or more `.csv` or `.json` files.
4. Preview rows and configure:
   - **Node Mappings**: Label, unique ID column (`MERGE` key), properties.
   - **Relationship Mappings**: Relationship type, source/target labels, ID columns, key properties.
5. Click **Validate & Import Data**. View progress, succeeded/failed counts, and refreshed schema.

For binary Neo4j backups (`.dump` / `.backup`), switch to the **Neo4j Backup Restoration Workflow** tab for safe `neo4j-admin database load` instructions.

---

## 6. Configure the Fine-Tuned FLAN-T5-Base LoRA Model

> **Note:** Trained model weights (`.safetensors`) are not included in the uploaded notebooks. Until you supply your adapter directory or private Hugging Face repo, the platform honestly reports `Adapter Not Loaded` and does **not** substitute a generic LLM.

1. Export your trained adapter folder from Google Drive (e.g., `flan-t5-base-text2cypher-r32/adapter` or `r64/adapter`) containing:
   - `adapter_config.json`
   - `adapter_model.safetensors`
   - Tokenizer files (`spiece.model`, `tokenizer.json`, `tokenizer_config.json`)
   - `placeholders.json`
2. Install optional ML dependencies:
   ```bash
   pip install -r backend/requirements-ml.txt
   ```
3. Configure `.env`:
   ```env
   FLAN_T5_ADAPTER_PATH=/absolute/path/to/adapter
   # OR use a private Hugging Face repository:
   FLAN_T5_HF_REPO=your-org/flan-t5-base-text2cypher-r32
   HF_TOKEN=hf_your_read_token
   AUTO_LOAD_MODELS=true
   ```
4. Restart the backend (or click **Attempt Load FLAN-T5 Adapter** on the **Model Information** page).

---

## 7. Run with Docker Compose

```bash
cp .env.example .env
# Launch backend + frontend
docker compose up --build

# Or also start an optional local Neo4j 5.26 community database
docker compose --profile neo4j up --build
```

- Frontend: `http://localhost:3000`
- Backend API: `http://localhost:8000`
- Optional Neo4j Browser: `http://localhost:7474`

---

## 8. Run Automated Tests

```bash
backend/.venv/bin/pytest backend/tests/test_api.py -v
```

---

## Research Results Summary

> All metrics below are offline **research experiment results** from the paper and notebooks — not live platform accuracy.

### FLAN-T5-Base LoRA (Text-to-Cypher, `neo4j/text2cypher-2024v1`)
| LoRA Rank | Trainable Params | Val Loss @750 | Test Exact Match (n=600) |
|---|---|---|---|
| Rank 16 | 6,782,976 (2.67%) | **0.241** | — |
| Rank 32 | 13,565,952 (5.19%) | **0.196** | **33.3%** (paper, 200/600, 95% CI: 29.7%–37.2%) |
| Rank 64 | 27,131,904 (9.88%) | **0.162** | 44.3% (logged in uploaded `r=64, α=128` notebook) |

### Qwen2.5-7B-Instruct QLoRA (Separate MCP Tool Calling Experiment)
| Split (n) | Valid JSON | Correct Tool | Exact Args |
|---|---|---|---|
| Seen (283) — Base → Tuned | 94.7% → **99.6%** | 82.7% → **95.4%** | 56.2% → **65.7%** |
| Unseen (300) — Base → Tuned | 91.7% → **99.7%** | 82.7% → **97.7%** | 58.3% → **67.3%** |
