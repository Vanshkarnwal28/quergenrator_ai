import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  ChevronDown,
  Cpu,
  Database,
  FileUp,
  GitBranch,
  Lock,
  Network,
  Play,
  Shield,
  Sparkles,
  Table2,
  Terminal,
  Zap,
} from 'lucide-react';
import { CypherCodeBlock } from '../components/CypherCodeBlock';
import { StatusBadge } from '../components/StatusBadge';
import { BrandMark, HeroGraphCanvas } from '../components/HeroGraphCanvas';

const FAQS = [
  {
    q: 'How is GraphQuery AI different from a generic LLM wrapper?',
    a: 'GraphQuery AI is built around our research on fine-tuning FLAN-T5-Base (~250M parameters) with LoRA on neo4j/text2cypher-2024v1, including reversible placeholder encoding for the seven Cypher characters missing from T5’s SentencePiece vocabulary (<, \\, ^, `, {, }, ~). It runs locally or on private infrastructure without sending your schema to third-party APIs.',
  },
  {
    q: 'Does GraphQuery AI connect to my existing Neo4j database?',
    a: 'Yes. Connect Neo4j Aura (neo4j+s://) or self-hosted Neo4j (bolt:// / neo4j://) directly using the official Neo4j Python driver. Credentials are encrypted with Fernet symmetric encryption on the backend and never exposed to frontend code or browser localStorage.',
  },
  {
    q: 'What if I want to import CSV or JSON data instead of connecting an existing DB?',
    a: 'The Upload Database workflow supports multi-file CSV and JSON uploads with interactive column-to-node-property and source/target relationship mapping, validation, progress tracking, and batched UNWIND MERGE imports. Binary Neo4j backup (.dump) files are routed to a dedicated safe restoration workflow.',
  },
  {
    q: 'How does GraphQuery AI prevent destructive queries?',
    a: 'Every query passes through a server-side Cypher safety validator before execution. Read-only mode is enforced by default, destructive operations (DELETE, DETACH DELETE, DROP, REMOVE, ALTER, GRANT) are blocked, multi-statement injection is rejected, execution timeouts and result limits apply, and RBAC restricts writes to authorized admins.',
  },
  {
    q: 'Are the Qwen2.5-7B-Instruct QLoRA metrics part of Text-to-Cypher accuracy?',
    a: 'No. Both experiments from our research paper are kept strictly separate. FLAN-T5-Base LoRA powers Text-to-Cypher (validation loss 0.241 / 0.196 / 0.162 across ranks 16 / 32 / 64; 33.3% EM at r=32 in the paper and 44.3% logged in the r=64 notebook). Qwen2.5-7B-Instruct QLoRA is an optional separate module evaluated on MCP tool calling (unseen tool selection: 82.7% → 97.7%).',
  },
  {
    q: 'What if adapter weights are not loaded yet?',
    a: 'GraphQuery AI reports adapter status honestly and never silently substitutes a generic LLM. When adapter weights are absent, you can inspect the exact encoded FLAN-T5 prompt, test the 7-character tokenizer, or use a clearly labeled deterministic schema-aware parser to validate your Neo4j or sandbox workflow end-to-end.',
  },
];

const PIPELINE_STEPS = [
  { icon: Sparkles, label: 'English Question', detail: '"Find all customers who purchased products worth more than 10000."', accent: 'text-[#1d6996]' },
  { icon: Cpu, label: 'FLAN-T5-Base LoRA', detail: 'Schema prompt + 7-char placeholder encoding + 4-beam search', accent: 'text-amber-600' },
  { icon: Terminal, label: 'Cypher Query', detail: 'Validated read-only query with restored Cypher syntax', accent: 'text-[#0e7490]' },
  { icon: Database, label: 'Neo4j Database', detail: 'Parameterized execution with timeout & result limit', accent: 'text-emerald-600' },
  { icon: Table2, label: 'Interactive Results', detail: 'Table, live Cytoscape graph, and raw JSON views', accent: 'text-slate-900' },
];

const TECH_ECOSYSTEM = [
  'Neo4j 5.26',
  'FLAN-T5-Base',
  'PEFT LoRA',
  'Qwen2.5-7B',
  'Unsloth QLoRA',
  'PyTorch MPS',
  'Text2Cypher 2024v1',
  'MCP Protocol',
];

export function LandingPage() {
  const [openFaq, setOpenFaq] = useState(0);

  return (
    <div className="min-h-screen bg-white text-slate-900 overflow-x-clip">
      {/* Top Announcement Bar */}
      <div className="border-b border-slate-200 bg-slate-50 px-4 py-2 text-center text-xs text-slate-600">
        <span>
          New! <strong className="text-slate-900 font-semibold">GraphQuery AI v1.0</strong> | Powered by FLAN-T5-Base LoRA (Rank-64, 104 MB) &amp; Neo4j 5.26{' '}
        </span>
        <a href="#performance" className="ml-1 font-medium text-[#1d6996] underline underline-offset-4 hover:text-[#144c6e] transition">
          Explore Benchmarks
        </a>
      </div>

      {/* Main Header */}
      <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/90 backdrop-blur-xl">
        <div className="mx-auto flex max-w-[1380px] items-center justify-between px-6 py-4">
          <Link to="/" className="shrink-0">
            <BrandMark size={28} />
          </Link>

          <nav className="hidden lg:flex items-center gap-7 text-[13px] font-medium text-slate-600">
            <a href="#how-it-works" className="hover:text-slate-900 transition">How It Works</a>
            <a href="#features" className="hover:text-slate-900 transition">Features</a>
            <a href="#ai-technology" className="hover:text-slate-900 transition">AI Models</a>
            <a href="#database-integration" className="hover:text-slate-900 transition">Databases</a>
            <a href="#performance" className="hover:text-slate-900 transition">Benchmarks</a>
            <a href="#security" className="hover:text-slate-900 transition">Security</a>
            <a href="#faq" className="hover:text-slate-900 transition">FAQ</a>
          </nav>

          <div className="flex items-center gap-4">
            <Link to="/login" className="hidden sm:inline-block text-[13px] font-medium text-slate-700 hover:text-slate-900 transition">
              Sign in
            </Link>
            <Link to="/register" className="btn-primary text-[13px] py-2 px-4">
              Get started free
            </Link>
          </div>
        </div>
      </header>

      {/* HERO — Clean White Neo4j asymmetric layout + live light constellation canvas */}
      <section className="relative min-h-[600px] sm:min-h-[660px] flex flex-col justify-between bg-white overflow-hidden">
        <div className="absolute inset-0 z-0">
          <HeroGraphCanvas density={110} opacity={0.95} />
        </div>

        <div className="relative z-10 mx-auto w-full max-w-[1380px] px-6 pt-20 sm:pt-28 pb-16 pointer-events-none">
          <div className="max-w-2xl pointer-events-auto">
            <h1 className="text-[44px] sm:text-[62px] lg:text-[70px] font-semibold tracking-[-0.03em] leading-[1.04] text-slate-900">
              Ask your database
              <br />
              anything in plain
              <span className="block mt-1 font-bold uppercase tracking-[0.06em] text-[#1d6996] text-[40px] sm:text-[56px] lg:text-[62px]">
                ENGLISH
              </span>
            </h1>

            <p className="mt-5 text-lg sm:text-xl font-medium text-slate-800">
              Go ahead. Query freely.
            </p>
            <p className="mt-2.5 max-w-lg text-sm sm:text-[15px] leading-relaxed text-slate-600">
              Transform natural language into validated Cypher queries with our fine-tuned FLAN-T5-Base LoRA model — private, local-ready, and built for real Neo4j graphs.
            </p>

            <div className="mt-9 flex flex-wrap items-center gap-6">
              <Link to="/register" className="btn-primary px-7 py-3 text-[15px]">
                Get started for free
              </Link>
              <a
                href="#how-it-works"
                className="inline-flex items-center gap-2 text-[15px] font-semibold text-slate-800 hover:text-[#1d6996] transition"
              >
                Explore platform <ArrowRight className="h-4 w-4 text-[#1d6996]" />
              </a>
            </div>
          </div>
        </div>

        <div className="relative z-10 border-t border-slate-200/80 bg-white/90 py-8">
          <div className="mx-auto max-w-[1380px] px-6 text-center">
            <p className="text-xs font-semibold tracking-wide text-slate-500 mb-6">
              Built on open research &amp; enterprise graph infrastructure
            </p>
            <div className="flex flex-wrap items-center justify-center gap-x-10 gap-y-4">
              {TECH_ECOSYSTEM.map((name) => (
                <span
                  key={name}
                  className="text-sm sm:text-base font-semibold tracking-tight text-slate-700 hover:text-[#1d6996] transition"
                >
                  {name}
                </span>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Live Pipeline Preview Strip */}
      <section className="border-t border-slate-200 bg-slate-50 py-20">
        <div className="mx-auto max-w-[1380px] px-6">
          <div className="flex flex-wrap items-end justify-between gap-4 mb-10">
            <div>
              <div className="text-xs font-semibold uppercase tracking-[0.16em] text-[#1d6996] mb-2">
                Live Architecture Demo
              </div>
              <h2 className="text-3xl sm:text-4xl font-semibold tracking-tight text-slate-900">
                English Question → AI Model → Cypher → Neo4j
              </h2>
            </div>
            <div className="flex items-center gap-2">
              <StatusBadge variant="green" dot>Read-Only Validated</StatusBadge>
              <StatusBadge variant="cyan">FLAN-T5-Base LoRA</StatusBadge>
            </div>
          </div>

          <div className="glass-card p-6 sm:p-7">
            <div className="grid lg:grid-cols-12 gap-6 items-stretch">
              <div className="lg:col-span-5 flex flex-col justify-between gap-4">
                <div className="rounded border border-slate-200 bg-white p-4">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-2">
                    Plain English Input
                  </div>
                  <p className="text-sm text-slate-900 leading-relaxed">
                    “Find all customers who purchased products worth more than 10000.”
                  </p>
                </div>
                <div className="rounded border border-sky-200 bg-sky-50 p-4">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-[#1d6996] mb-1.5">
                    Tokenizer-Safe Encoded Prompt
                  </div>
                  <p className="font-mono text-[11px] text-slate-700 leading-relaxed break-words">
                    Translate to Cypher. Question: Find all customers... Schema: Customer{' '}
                    <span className="text-amber-600">_u123_</span>customer_id: STRING, name: STRING
                    <span className="text-amber-600">_u125_</span> ...
                  </p>
                </div>
              </div>
              <div className="lg:col-span-7 flex flex-col gap-3">
                <CypherCodeBlock
                  title="Generated & Validated Cypher"
                  code={`MATCH (c:Customer)-[r:PURCHASED]->(p:Product)\nWHERE r.amount > 10000\nRETURN c, p, r`}
                />
                <div className="grid grid-cols-3 gap-3 text-xs">
                  <div className="rounded border border-slate-200 bg-white p-3">
                    <div className="text-slate-500">Execution Safety</div>
                    <div className="mt-1 font-semibold text-emerald-600">Read-Only ✓</div>
                  </div>
                  <div className="rounded border border-slate-200 bg-white p-3">
                    <div className="text-slate-500">Result Views</div>
                    <div className="mt-1 font-semibold text-slate-900">Table · Graph · JSON</div>
                  </div>
                  <div className="rounded border border-slate-200 bg-white p-3">
                    <div className="text-slate-500">Adapter Size</div>
                    <div className="mt-1 font-semibold text-amber-600">104 MB (Rank 64)</div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 1. How It Works */}
      <section id="how-it-works" className="py-20 border-t border-slate-200 bg-white">
        <div className="mx-auto max-w-[1380px] px-6">
          <div className="max-w-2xl mb-12">
            <div className="text-xs font-semibold uppercase tracking-[0.16em] text-[#1d6996] mb-2">How It Works</div>
            <h2 className="text-3xl sm:text-4xl font-semibold tracking-tight text-slate-900">
              Five steps from plain English to graph insights
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-5 gap-px bg-slate-200 border border-slate-200 rounded-lg overflow-hidden">
            {PIPELINE_STEPS.map((s, idx) => (
              <div key={s.label} className="bg-white p-6 hover:bg-slate-50 transition">
                <div className="flex items-center justify-between mb-5">
                  <s.icon className={`h-5 w-5 ${s.accent}`} />
                  <span className="font-mono text-xs text-slate-600">0{idx + 1}</span>
                </div>
                <h3 className="text-sm font-semibold text-slate-900">{s.label}</h3>
                <p className="mt-2 text-xs text-slate-600 leading-relaxed">{s.detail}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 2. Features */}
      <section id="features" className="py-20 border-t border-slate-200 bg-slate-50">
        <div className="mx-auto max-w-[1380px] px-6">
          <div className="max-w-2xl mb-12">
            <div className="text-xs font-semibold uppercase tracking-[0.16em] text-[#1d6996] mb-2">Platform Capabilities</div>
            <h2 className="text-3xl sm:text-4xl font-semibold tracking-tight text-slate-900">
              Everything an enterprise graph team needs
            </h2>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {[
              { icon: Sparkles, title: 'AI Query Playground', desc: 'Three-pane NL-to-Cypher workspace with live schema sidebar, editable Cypher, regeneration, saving, and instant execution.' },
              { icon: Database, title: 'Neo4j Aura & Self-Hosted', desc: 'Connect existing Neo4j databases securely via neo4j+s:// or bolt:// with Fernet-encrypted credentials and health checks.' },
              { icon: FileUp, title: 'CSV & JSON Graph Importer', desc: 'Upload multiple CSV or JSON files, preview rows, map nodes & relationships, validate records, and run batched UNWIND imports.' },
              { icon: GitBranch, title: 'Dynamic Schema Explorer', desc: 'Automatically inspects real node labels, relationship types, directions, and property types with interactive Cytoscape visualization.' },
              { icon: Network, title: 'Table, Graph & JSON Results', desc: 'Inspect returned records as structured tables, interactive force-directed graphs (zoom/pan/click), or raw JSON payloads.' },
              { icon: Shield, title: 'Multi-Tenant RBAC & Audit Logs', desc: 'Company-isolated workspaces with Company Admin, DBA, Developer, and Viewer roles, plus immutable security audit logs.' },
            ].map((f) => (
              <div key={f.title} className="glass-panel p-6 hover:border-[#76c7db]/40 transition group">
                <f.icon className="h-5 w-5 text-[#1d6996] mb-4 group-hover:text-amber-600 transition" />
                <h3 className="text-base font-semibold text-slate-900">{f.title}</h3>
                <p className="mt-2 text-sm text-slate-600 leading-relaxed">{f.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 3. AI Technology */}
      <section id="ai-technology" className="py-20 border-t border-slate-200 bg-white">
        <div className="mx-auto max-w-[1380px] px-6 grid lg:grid-cols-2 gap-10 items-center">
          <div>
            <div className="text-xs font-semibold uppercase tracking-[0.16em] text-[#1d6996] mb-2">AI Technology</div>
            <h2 className="text-3xl sm:text-4xl font-semibold tracking-tight text-slate-900">
              Compact, domain-specific Small Language Models
            </h2>
            <p className="mt-4 text-slate-600 leading-relaxed">
              Instead of relying on expensive proprietary APIs that send schema metadata off-premises, GraphQuery AI integrates a fine-tuned{' '}
              <strong className="text-slate-900">FLAN-T5-Base (~250M params)</strong> encoder–decoder architecture adapted with{' '}
              <strong className="text-slate-900">LoRA</strong> on a single NVIDIA Tesla T4 GPU.
            </p>
            <ul className="mt-6 space-y-3 text-sm text-slate-700">
              <li className="flex items-start gap-2.5"><Zap className="h-4 w-4 text-amber-600 mt-0.5 shrink-0" /> Reversible placeholder encoding resolves all 7 ASCII symbols missing from T5’s SentencePiece vocabulary (500/500 round-trip exact recovery).</li>
              <li className="flex items-start gap-2.5"><Zap className="h-4 w-4 text-[#1d6996] mt-0.5 shrink-0" /> Question-first prompt construction guarantees user intent is never truncated behind large database schemas.</li>
              <li className="flex items-start gap-2.5"><Zap className="h-4 w-4 text-[#1d6996] mt-0.5 shrink-0" /> Optional <strong className="text-slate-900">Qwen2.5-7B-Instruct 4-bit QLoRA</strong> module included separately for MCP tool calling experiments.</li>
            </ul>
          </div>
          <div className="glass-card p-6">
            <div className="text-xs font-semibold uppercase tracking-wider text-[#1d6996] mb-3">
              7 Missing T5 SentencePiece Characters (Paper Table II)
            </div>
            <div className="grid grid-cols-7 gap-2 text-center mb-5">
              {[
                ['<', '_u60_'],
                ['\\', '_u92_'],
                ['^', '_u94_'],
                ['`', '_u96_'],
                ['{', '_u123_'],
                ['}', '_u125_'],
                ['~', '_u126_'],
              ].map(([ch, ph]) => (
                <div key={ph} className="rounded border border-slate-200 bg-white p-2.5">
                  <div className="font-mono text-lg font-bold text-amber-600">{ch}</div>
                  <div className="mt-1 font-mono text-[10px] text-[#1d6996]">{ph}</div>
                </div>
              ))}
            </div>
            <CypherCodeBlock
              title="Reversible Encoding Example"
              code={`// Before encoding\n{name: 'Tom Hanks'}\n\n// Sent to FLAN-T5-Base\n_u123_name: 'Tom Hanks'_u125_\n\n// Restored after 4-beam generation\n{name: 'Tom Hanks'}`}
            />
          </div>
        </div>
      </section>

      {/* 4. Database Integration */}
      <section id="database-integration" className="py-20 border-t border-slate-200 bg-slate-50">
        <div className="mx-auto max-w-[1380px] px-6 grid lg:grid-cols-3 gap-8">
          <div className="flex flex-col justify-center">
            <div className="text-xs font-semibold uppercase tracking-[0.16em] text-[#1d6996] mb-2">Database Integration</div>
            <h2 className="text-3xl font-semibold tracking-tight text-slate-900">Bring your own Neo4j graph</h2>
            <p className="mt-3 text-slate-600 text-sm leading-relaxed">
              Connect live Neo4j Aura or Docker Neo4j 5.26 clusters, upload multi-file CSV/JSON datasets, or test in a tenant-isolated local sandbox graph.
            </p>
          </div>
          <div className="lg:col-span-2 grid sm:grid-cols-2 gap-4">
            {[
              ['Neo4j Aura & Self-Hosted', 'Supports neo4j+s://, neo4j://, and bolt:// URIs with connection testing, credential encryption, and automatic schema sync.'],
              ['Guided CSV / JSON Import', 'Preview columns, map node labels and primary keys, link relationship source/target endpoints, and track batch progress.'],
              ['Backup Restore Workflow', 'Safe, explicit workflow for .dump and .backup files using neo4j-admin database load — never misclassified as CSV.'],
              ['Dynamic Schema Refresh', 'Reads actual labels, relationship triples, directions, property types, and counts straight from your selected database.'],
            ].map(([title, desc]) => (
              <div key={title} className="glass-panel p-5 hover:border-slate-300 transition">
                <div className="text-sm font-semibold text-slate-900">{title}</div>
                <p className="mt-2 text-xs text-slate-600 leading-relaxed">{desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 5 & 6. Research & Model Performance */}
      <section id="performance" className="py-20 border-t border-slate-200 bg-white">
        <div className="mx-auto max-w-[1380px] px-6">
          <div className="flex flex-wrap items-end justify-between gap-4 mb-10">
            <div>
              <div className="text-xs font-semibold uppercase tracking-[0.16em] text-amber-600 mb-2">Offline Research Benchmarks</div>
              <h2 className="text-3xl sm:text-4xl font-semibold tracking-tight text-slate-900">Research results &amp; model performance</h2>
              <p className="mt-2 text-sm text-slate-600">Reported research experiment metrics from our paper — not live platform accuracy.</p>
            </div>
            <Link to="/register" className="btn-secondary text-sm">
              View interactive charts <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          <div className="grid lg:grid-cols-2 gap-6">
            <div className="glass-card p-6">
              <div className="flex items-center justify-between mb-4">
                <h3 className="font-semibold text-slate-900">FLAN-T5-Base LoRA (Text-to-Cypher)</h3>
                <StatusBadge variant="cyan">1× Tesla T4</StatusBadge>
              </div>
              <div className="grid grid-cols-3 gap-3 mb-5">
                {[
                  { rank: 'Rank 16', loss: '0.241', params: '6.78M (2.67%)' },
                  { rank: 'Rank 32', loss: '0.196', params: '13.57M (5.19%)' },
                  { rank: 'Rank 64', loss: '0.162', params: '27.13M (9.88%)' },
                ].map((r) => (
                  <div key={r.rank} className="rounded border border-slate-200 bg-white p-4 text-center">
                    <div className="text-xs text-slate-600">{r.rank}</div>
                    <div className="mt-1 text-2xl font-bold text-[#1d6996] font-mono">{r.loss}</div>
                    <div className="mt-1 text-[10px] text-slate-500">val loss · {r.params}</div>
                  </div>
                ))}
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                Rank 32 achieved <strong className="text-slate-900">33.3% exact match</strong> (200/600, 95% Wilson CI: 29.7%–37.2%) after 1 epoch on 12,000 examples. The uploaded Rank-64 notebook logs <strong className="text-amber-600">44.3% exact match</strong> on 600 test rows.
              </p>
            </div>

            <div className="glass-card p-6">
              <div className="flex items-center justify-between mb-4">
                <h3 className="font-semibold text-slate-900">Qwen2.5-7B-Instruct QLoRA (Separate MCP Exp.)</h3>
                <StatusBadge variant="amber">Tool Calling</StatusBadge>
              </div>
              <div className="grid grid-cols-2 gap-3 mb-5">
                <div className="rounded border border-slate-200 bg-white p-4">
                  <div className="text-xs text-slate-600">Unseen Tool Selection</div>
                  <div className="mt-1 flex items-baseline gap-2">
                    <span className="text-sm text-slate-500 line-through">82.7%</span>
                    <span className="text-2xl font-bold text-emerald-600 font-mono">97.7%</span>
                  </div>
                  <div className="mt-1 text-[10px] text-slate-500">+15.0 pts on 5 held-out tools (n=300)</div>
                </div>
                <div className="rounded border border-slate-200 bg-white p-4">
                  <div className="text-xs text-slate-600">Unseen Exact Arguments</div>
                  <div className="mt-1 flex items-baseline gap-2">
                    <span className="text-sm text-slate-500 line-through">58.3%</span>
                    <span className="text-2xl font-bold text-[#1d6996] font-mono">67.3%</span>
                  </div>
                  <div className="mt-1 text-[10px] text-slate-500">Valid JSON: 91.7% → 99.7%</div>
                </div>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                Evaluated separately from FLAN-T5 Text-to-Cypher to validate single-T4 QLoRA transfer across 23 MCP tools (18 seen, 5 held out).
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 7. Enterprise Security */}
      <section id="security" className="py-20 border-t border-slate-200 bg-slate-50">
        <div className="mx-auto max-w-[1380px] px-6">
          <div className="max-w-2xl mb-12">
            <div className="text-xs font-semibold uppercase tracking-[0.16em] text-emerald-600 mb-2">Enterprise Security</div>
            <h2 className="text-3xl sm:text-4xl font-semibold tracking-tight text-slate-900">Security-first by architecture</h2>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { icon: Lock, title: 'Encrypted Credentials', desc: 'Neo4j passwords encrypted at rest with Fernet and never returned by APIs or stored in browser storage.' },
              { icon: Shield, title: 'Tenant Isolation', desc: 'Strict company_id scoping on every database connection, import job, query history, and audit record.' },
              { icon: Terminal, title: 'Read-Only Guardrails', desc: 'Blocks DELETE, DETACH DELETE, DROP, REMOVE, stacked queries, and enforces query timeouts & limits.' },
              { icon: BookOpen, title: 'RBAC & Audit Trail', desc: 'Four workspace roles (Company Admin, DBA, Developer, Viewer) with immutable action logging.' },
            ].map((item) => (
              <div key={item.title} className="glass-panel p-5">
                <item.icon className="h-5 w-5 text-[#1d6996] mb-3" />
                <h3 className="text-sm font-semibold text-slate-900">{item.title}</h3>
                <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 8. FAQ */}
      <section id="faq" className="py-20 border-t border-slate-200 bg-white">
        <div className="mx-auto max-w-3xl px-6">
          <div className="text-center mb-10">
            <div className="text-xs font-semibold uppercase tracking-[0.16em] text-[#1d6996] mb-2">FAQ</div>
            <h2 className="text-3xl font-semibold tracking-tight text-slate-900">Frequently asked questions</h2>
          </div>
          <div className="divide-y divide-slate-200 border-y border-slate-200">
            {FAQS.map((f, idx) => (
              <div key={f.q}>
                <button
                  onClick={() => setOpenFaq(openFaq === idx ? -1 : idx)}
                  className="flex w-full items-center justify-between gap-4 py-5 text-left text-sm font-medium text-slate-900 hover:text-[#1d6996] transition"
                >
                  <span>{f.q}</span>
                  <ChevronDown className={`h-4 w-4 text-slate-600 shrink-0 transition-transform ${openFaq === idx ? 'rotate-180 text-[#1d6996]' : ''}`} />
                </button>
                {openFaq === idx && (
                  <div className="pb-5 text-sm text-slate-600 leading-relaxed">{f.a}</div>
                )}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 9. Footer */}
      <footer className="border-t border-slate-200 bg-slate-50 py-12">
        <div className="mx-auto max-w-[1380px] px-6 flex flex-col sm:flex-row items-center justify-between gap-6">
          <div>
            <BrandMark size={24} />
            <div className="mt-1.5 text-xs text-slate-500">Your Database. Your Language. Powered by AI.</div>
          </div>
          <div className="text-xs text-slate-500 text-center sm:text-right">
            Research: Fine-Tuning Small Language Models for Domain-Specific Query Language · KIET Deemed to be University
            <div className="mt-1.5 flex items-center justify-center sm:justify-end gap-5">
              <Link to="/login" className="hover:text-slate-900 transition">Sign in</Link>
              <Link to="/register" className="hover:text-slate-900 transition">Register</Link>
              <a href="https://github.com/Yashcodes07/ToolRouter" target="_blank" rel="noreferrer" className="hover:text-[#1d6996] transition">
                ToolRouter Repo
              </a>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
