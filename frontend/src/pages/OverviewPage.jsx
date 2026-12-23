import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  BarChart3,
  Cpu,
  Database,
  FileUp,
  History,
  Plug,
  Sparkles,
  Zap,
} from 'lucide-react';
import { Layout } from '../components/Layout';
import { StatusBadge } from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../components/Toast';
import { api } from '../lib/api';
import { formatDate, formatDuration } from '../lib/utils';

export function OverviewPage() {
  const { user, databases, refreshDatabases, setActiveDbId, modelStatus } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const [recentHistory, setRecentHistory] = useState([]);
  const [launching, setLaunching] = useState(false);

  useEffect(() => {
    api.get('/history?limit=6').then(setRecentHistory).catch(() => {});
  }, []);

  const totalNodes = databases.reduce((s, d) => s + (d.node_count || 0), 0);
  const totalRels = databases.reduce((s, d) => s + (d.relationship_count || 0), 0);

  const launchSandbox = async (dataset) => {
    setLaunching(true);
    try {
      const names = { ecommerce: 'E-Commerce Sales Sandbox', engineering: 'Engineering Org Sandbox', movies: 'Movies Knowledge Graph Sandbox' };
      const db = await api.post('/databases/sandbox', { name: names[dataset], dataset });
      await refreshDatabases();
      setActiveDbId(db.id);
      toast.success(`Created local sandbox "${db.name}".`);
      navigate('/app/playground');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLaunching(false);
    }
  };

  const adapterLoaded = modelStatus?.flan_t5?.adapter_loaded;

  return (
    <Layout
      title={`Welcome, ${user?.full_name?.split(' ')[0] || 'Team'}`}
      subtitle={`${user?.company?.name} · Isolated enterprise graph workspace`}
    >
      {/* Honest Model Status Banner */}
      {!adapterLoaded && (
        <div className="mb-6 rounded-2xl border border-amber-300 bg-amber-50 p-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <Cpu className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <div className="text-sm font-semibold text-amber-900">
                FLAN-T5-Base LoRA Adapter Not Loaded
              </div>
              <p className="text-xs text-slate-700 mt-0.5 max-w-3xl">
                No trained adapter weights are attached to this server yet. GraphQuery AI never substitutes a generic LLM silently —
                you can configure <span className="font-mono text-amber-900">FLAN_T5_ADAPTER_PATH</span> or use the clearly labeled deterministic schema parser in the Playground.
              </p>
            </div>
          </div>
          <Link to="/app/models" className="btn-secondary text-xs py-2">Configure Model</Link>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        {[
          { label: 'Connected Databases', value: databases.length, icon: Database, color: 'text-[#1d6996]' },
          { label: 'Indexed Graph Nodes', value: totalNodes.toLocaleString(), icon: Sparkles, color: 'text-cyan-700' },
          { label: 'Graph Relationships', value: totalRels.toLocaleString(), icon: Plug, color: 'text-[#1d6996]' },
          { label: 'Recent Queries Logged', value: recentHistory.length, icon: History, color: 'text-emerald-600' },
        ].map((k) => (
          <div key={k.label} className="glass-panel p-5">
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-medium text-slate-600">{k.label}</span>
              <k.icon className={`h-4 w-4 ${k.color}`} />
            </div>
            <div className="text-2xl font-bold text-slate-900 font-mono">{k.value}</div>
          </div>
        ))}
      </div>

      <div className="grid lg:grid-cols-3 gap-6">
        {/* Quick Actions */}
        <div className="lg:col-span-2 space-y-6">
          <div className="glass-card p-6">
            <h2 className="text-base font-semibold text-slate-900 mb-4">Quick Actions</h2>
            <div className="grid sm:grid-cols-2 gap-3.5">
              <Link to="/app/playground" className="rounded-xl border border-sky-200 bg-sky-50 p-4 hover:bg-sky-100/80 transition flex items-start gap-3">
                <Sparkles className="h-5 w-5 text-[#1d6996] mt-0.5 shrink-0" />
                <div>
                  <div className="text-sm font-semibold text-slate-900">Open AI Playground</div>
                  <p className="text-xs text-slate-600 mt-0.5">Ask English questions, inspect prompts, validate & run Cypher.</p>
                </div>
              </Link>
              <Link to="/app/databases/connect" className="rounded-xl border border-slate-200 bg-slate-50 p-4 hover:border-slate-300 transition flex items-start gap-3">
                <Plug className="h-5 w-5 text-emerald-600 mt-0.5 shrink-0" />
                <div>
                  <div className="text-sm font-semibold text-slate-900">Connect Neo4j</div>
                  <p className="text-xs text-slate-600 mt-0.5">Attach Neo4j Aura or self-hosted clusters with encrypted creds.</p>
                </div>
              </Link>
              <Link to="/app/databases/upload" className="rounded-xl border border-slate-200 bg-slate-50 p-4 hover:border-slate-300 transition flex items-start gap-3">
                <FileUp className="h-5 w-5 text-cyan-700 mt-0.5 shrink-0" />
                <div>
                  <div className="text-sm font-semibold text-slate-900">Upload CSV / JSON</div>
                  <p className="text-xs text-slate-600 mt-0.5">Map tables into nodes and relationships with live preview.</p>
                </div>
              </Link>
              <Link to="/app/performance" className="rounded-xl border border-slate-200 bg-slate-50 p-4 hover:border-slate-300 transition flex items-start gap-3">
                <BarChart3 className="h-5 w-5 text-[#1d6996] mt-0.5 shrink-0" />
                <div>
                  <div className="text-sm font-semibold text-slate-900">Research Benchmarks</div>
                  <p className="text-xs text-slate-600 mt-0.5">Inspect FLAN-T5 LoRA & Qwen2.5 QLoRA evaluation charts.</p>
                </div>
              </Link>
            </div>
          </div>

          {/* Sandbox quick launch */}
          <div className="glass-panel p-6">
            <div className="flex items-center justify-between gap-3 mb-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                  <Zap className="h-4 w-4 text-cyan-700" />
                  Instant Local Sandbox Graph (For Testing)
                </h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  No Neo4j server running? Launch an explicitly labeled SQLite-backed sandbox graph to test schema detection, Cypher execution & graph visualization.
                </p>
              </div>
            </div>
            <div className="grid sm:grid-cols-3 gap-3 mt-4">
              {[
                { key: 'ecommerce', title: 'E-Commerce Sales', sub: 'Customers → Products → Categories' },
                { key: 'engineering', title: 'Engineering Org', sub: 'Employees → Departments → Projects' },
                { key: 'movies', title: 'Movies KG', sub: 'Persons → ACTED_IN / DIRECTED → Movies' },
              ].map((s) => (
                <button
                  key={s.key}
                  disabled={launching}
                  onClick={() => launchSandbox(s.key)}
                  className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-left hover:border-cyan-500/40 hover:bg-sky-50 transition"
                >
                  <div className="text-xs font-semibold text-slate-900">{s.title}</div>
                  <div className="text-[11px] text-slate-500 mt-1">{s.sub}</div>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Recent Query Activity */}
        <div className="glass-card p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold text-slate-900">Recent Queries</h2>
            <Link to="/app/history" className="text-xs text-[#1d6996] hover:text-[#14557c] inline-flex items-center gap-1">
              View all <ArrowRight className="h-3 w-3" />
            </Link>
          </div>
          {recentHistory.length === 0 ? (
            <p className="text-xs text-slate-500 py-6 text-center">No queries executed yet.</p>
          ) : (
            <div className="space-y-3">
              {recentHistory.map((h) => (
                <div key={h.id} className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <StatusBadge variant={h.status === 'success' ? 'green' : h.status === 'blocked' ? 'red' : 'amber'}>
                      {h.status}
                    </StatusBadge>
                    <span className="text-[11px] text-slate-500">{formatDuration(h.duration_ms)}</span>
                  </div>
                  <div className="text-xs text-slate-800 line-clamp-2">{h.question}</div>
                  <div className="mt-1.5 text-[10px] font-mono text-slate-500 truncate">{h.cypher}</div>
                  <div className="mt-1 text-[10px] text-slate-600">{h.database_name} · {formatDate(h.created_at)}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </Layout>
  );
}
