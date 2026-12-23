import React, { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Wrench, XCircle } from 'lucide-react';
import { Layout } from '../components/Layout';
import { StatusBadge } from '../components/StatusBadge';
import { useToast } from '../components/Toast';
import { api } from '../lib/api';

const SAMPLE_PROMPTS = [
  "Search for tasks with keyword 'deep learning'",
  "Could you give me the detailed metadata for travel/itinerary/2024_trip.txt?",
  "Move draft_report.pdf to archive/final_report.pdf",
  "List all files in the reports folder",
  "Delete task #42",
];

export function ToolCallingPage() {
  const toast = useToast();
  const [toolsData, setToolsData] = useState(null);
  const [query, setQuery] = useState(SAMPLE_PROMPTS[0]);
  const [result, setResult] = useState(null);
  const [filterSplit, setFilterSplit] = useState('all');
  const [routing, setRouting] = useState(false);

  useEffect(() => {
    api.get('/ai/tools').then(setToolsData).catch(() => {});
  }, []);

  const onRoute = async () => {
    if (!query.trim()) return;
    setRouting(true);
    try {
      const res = await api.post('/ai/tools/route', { query });
      setResult(res);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setRouting(false);
    }
  };

  const tools = (toolsData?.tools || []).filter((t) => filterSplit === 'all' || t.split === filterSplit);

  return (
    <Layout
      title="Tool Calling (Qwen2.5-7B QLoRA Module)"
      subtitle="Optional experimental MCP tool routing & JSON Schema validation module from Section V of the research paper."
    >
      <div className="mb-5 rounded-2xl border border-cyan-200 bg-cyan-50 p-4 text-xs text-cyan-900 flex items-start gap-2.5">
        <AlertTriangle className="h-4 w-4 text-cyan-700 shrink-0 mt-0.5" />
        <span>
          <strong>Separate Experiment:</strong> This Qwen2.5-7B-Instruct 4-bit QLoRA module is evaluated on MCP tool calling (unseen tool selection: <strong>82.7% → 97.7%</strong>; unseen exact arguments: <strong>58.3% → 67.3%</strong>), NOT Text-to-Cypher.
        </span>
      </div>

      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 space-y-4">
          <div className="glass-card p-5 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <Wrench className="h-4 w-4 text-cyan-700" />
              Test MCP Tool Selection & JSON Validation
            </h3>
            <div className="flex flex-wrap gap-1.5">
              {SAMPLE_PROMPTS.map((p) => (
                <button key={p} onClick={() => setQuery(p)} className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] text-slate-700 hover:border-cyan-500/40 transition">
                  {p.slice(0, 38)}…
                </button>
              ))}
            </div>
            <textarea rows={3} className="input-field text-sm" value={query} onChange={(e) => setQuery(e.target.value)} />
            <button onClick={onRoute} disabled={routing} className="btn-primary text-xs">
              {routing ? 'Routing…' : 'Generate & Validate Tool Call'}
            </button>
          </div>

          {result && (
            <div className="glass-card p-5 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-slate-900">Structured Tool Call Output</span>
                <StatusBadge variant={result.validation?.schema_valid ? 'green' : 'red'}>
                  {result.validation?.schema_valid ? (
                    <span className="inline-flex items-center gap-1"><CheckCircle2 className="h-3 w-3" /> JSON Schema Valid</span>
                  ) : (
                    <span className="inline-flex items-center gap-1"><XCircle className="h-3 w-3" /> Schema Error</span>
                  )}
                </StatusBadge>
              </div>
              {result.notice && (
                <div className="rounded-lg border border-amber-300 bg-amber-50 p-2.5 text-[11px] text-amber-900">
                  {result.notice}
                </div>
              )}
              <pre className="rounded-xl border border-slate-200 bg-slate-50 p-4 font-mono text-xs text-cyan-800 overflow-x-auto">
                {result.xml_wrapped}
              </pre>
            </div>
          )}
        </div>

        <div className="lg:col-span-6 glass-card p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold text-slate-900">ToolRouter MCP Registry ({tools.length})</h3>
            <div className="flex gap-1 text-xs">
              {['all', 'seen', 'unseen'].map((s) => (
                <button
                  key={s}
                  onClick={() => setFilterSplit(s)}
                  className={`rounded-lg px-2.5 py-1 capitalize ${
                    filterSplit === s ? 'bg-sky-100 text-[#14557c] border border-sky-200' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
          <div className="max-h-[470px] overflow-y-auto space-y-2 pr-1">
            {tools.map((t) => (
              <div key={t.name} className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-semibold text-slate-900">{t.name}</span>
                  <div className="flex gap-1.5">
                    <StatusBadge variant="slate">{t.server}</StatusBadge>
                    <StatusBadge variant={t.split === 'unseen' ? 'cyan' : 'indigo'}>{t.split}</StatusBadge>
                  </div>
                </div>
                <p className="text-[11px] text-slate-600 mt-1">{t.description}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </Layout>
  );
}
