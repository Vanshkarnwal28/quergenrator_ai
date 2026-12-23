import React, { useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { Layout } from '../components/Layout';
import { SchemaVisualizer } from '../components/SchemaVisualizer';
import { StatusBadge } from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../components/Toast';
import { api } from '../lib/api';

export function SchemaExplorerPage() {
  const { databases, activeDbId, setActiveDbId, refreshDatabases } = useAuth();
  const toast = useToast();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);

  const loadSchema = async (id, forceRefresh = false) => {
    if (!id) return;
    setLoading(true);
    try {
      const res = forceRefresh
        ? await api.post(`/databases/${id}/refresh-schema`)
        : await api.get(`/databases/${id}/schema`);
      setData(res);
      if (forceRefresh) {
        await refreshDatabases();
        toast.success('Dynamic schema refreshed.');
      }
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSchema(activeDbId, false);
  }, [activeDbId]);

  const schema = data?.schema;

  return (
    <Layout title="Schema Explorer" subtitle="Automatically detected node labels, relationship directions, and properties from your selected database.">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <div className="flex items-center gap-3">
          <select className="input-field py-2 text-xs w-64" value={activeDbId} onChange={(e) => setActiveDbId(e.target.value)}>
            <option value="">— Select database —</option>
            {databases.map((d) => <option key={d.id} value={d.id}>{d.name} ({d.connection_type})</option>)}
          </select>
          {data && (
            <StatusBadge variant={data.connection_type === 'sandbox' ? 'cyan' : 'green'}>
              {data.connection_type === 'sandbox' ? 'Sandbox Schema' : 'Live Neo4j Schema'}
            </StatusBadge>
          )}
        </div>
        <button onClick={() => loadSchema(activeDbId, true)} disabled={loading || !activeDbId} className="btn-secondary py-2 text-xs">
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh Schema
        </button>
      </div>

      {schema && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div className="glass-panel p-4"><div className="text-xs text-slate-600">Node Labels</div><div className="text-2xl font-bold font-mono text-slate-900 mt-1">{schema.labels?.length || 0}</div></div>
            <div className="glass-panel p-4"><div className="text-xs text-slate-600">Relationship Types</div><div className="text-2xl font-bold font-mono text-slate-900 mt-1">{schema.relationship_types?.length || 0}</div></div>
            <div className="glass-panel p-4"><div className="text-xs text-slate-600">Total Nodes</div><div className="text-2xl font-bold font-mono text-[#1d6996] mt-1">{schema.node_count || 0}</div></div>
            <div className="glass-panel p-4"><div className="text-xs text-slate-600">Total Relationships</div><div className="text-2xl font-bold font-mono text-cyan-700 mt-1">{schema.relationship_count || 0}</div></div>
          </div>

          <div className="glass-card p-5">
            <h3 className="text-sm font-semibold text-slate-900 mb-3">Interactive Schema Graph</h3>
            <SchemaVisualizer schema={schema} height={420} />
          </div>

          <div className="grid lg:grid-cols-2 gap-5">
            <div className="glass-panel p-5">
              <h3 className="text-sm font-semibold text-slate-900 mb-3">Node Labels & Properties</h3>
              <div className="space-y-3">
                {(schema.nodes || []).map((n) => (
                  <div key={n.label} className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                    <div className="flex items-center justify-between mb-2">
                      <span className="font-mono text-sm font-semibold text-[#1d6996]">:{n.label}</span>
                      <StatusBadge variant="slate">{n.count} nodes</StatusBadge>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {(n.properties || []).map((p) => (
                        <span key={p.name} className="rounded-md border border-slate-200 bg-slate-100 px-2 py-0.5 font-mono text-[11px] text-slate-700">
                          {p.name}: <span className="text-cyan-700">{p.type}</span>
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="glass-panel p-5 space-y-4">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 mb-3">Relationships & Directions</h3>
                <div className="space-y-2.5">
                  {(schema.relationships || []).map((r, idx) => (
                    <div key={idx} className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-xs text-cyan-700">
                          (:{r.source})-[:{r.type}]-&gt;(:{r.target})
                        </span>
                        <StatusBadge variant="slate">{r.count}</StatusBadge>
                      </div>
                      {r.properties?.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {r.properties.map((p) => (
                            <span key={p.name} className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-600">
                              {p.name}: {p.type}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <div className="pt-3 border-t border-slate-200">
                <div className="text-xs font-semibold text-slate-700 mb-2">Model-Formatted Schema String (FLAN-T5 Prompt Input)</div>
                <pre className="rounded-xl border border-slate-200 bg-slate-50 p-3 font-mono text-[11px] text-slate-600 whitespace-pre-wrap break-words max-h-40 overflow-auto">
                  {schema.schema_text}
                </pre>
              </div>
            </div>
          </div>
        </div>
      )}
    </Layout>
  );
}
