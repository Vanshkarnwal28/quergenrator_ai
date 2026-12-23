import React, { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  AlertTriangle,
  Bookmark,
  Check,
  Code2,
  Copy,
  Database,
  History,
  Network,
  Play,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Table2,
} from 'lucide-react';
import { Layout } from '../components/Layout';
import { GraphVisualizer } from '../components/GraphVisualizer';
import { StatusBadge } from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../components/Toast';
import { api } from '../lib/api';
import { formatCell, formatDuration } from '../lib/utils';

const EXAMPLE_QUESTIONS_BY_LABEL = {
  Customer: [
    'Find all customers who purchased products worth more than 10000.',
    'Show all customers in Bengaluru.',
    'How many customers purchased products?',
  ],
  Employee: [
    'Show all employees who work in the Engineering department.',
    'Find employees with salary more than 150000.',
    'Count how many employees contribute to projects.',
  ],
  Movie: [
    'Which movies were released after 2000 and have an IMDb rating above 8?',
    'Show all people who acted in movies.',
    'How many movies are in the database?',
  ],
};

export function PlaygroundPage() {
  const { databases, activeDbId, setActiveDbId, activeDb, refreshDatabases } = useAuth();
  const toast = useToast();
  const location = useLocation();

  const [schema, setSchema] = useState(null);
  const [recentQueries, setRecentQueries] = useState([]);
  const [question, setQuestion] = useState(location.state?.question || '');
  const [cypher, setCypher] = useState(location.state?.cypher || '');
  const [encodedPrompt, setEncodedPrompt] = useState('');
  const [genMeta, setGenMeta] = useState(null);
  const [validation, setValidation] = useState(null);
  const [result, setResult] = useState(null);
  const [execError, setExecError] = useState('');
  const [resultTab, setResultTab] = useState('table');
  const [generating, setGenerating] = useState(false);
  const [executing, setExecuting] = useState(false);
  const [copied, setCopied] = useState(false);
  const [numBeams, setNumBeams] = useState(4);

  useEffect(() => {
    if (!activeDbId) {
      setSchema(null);
      return;
    }
    api.get(`/databases/${activeDbId}/schema`).then((r) => setSchema(r.schema)).catch(() => setSchema(null));
    api.get(`/history?database_id=${activeDbId}&limit=8`).then(setRecentQueries).catch(() => {});
  }, [activeDbId]);

  const examples = (() => {
    const labels = schema?.labels || [];
    for (const l of labels) {
      if (EXAMPLE_QUESTIONS_BY_LABEL[l]) return EXAMPLE_QUESTIONS_BY_LABEL[l];
    }
    if (labels.length > 0) {
      return [
        `Show all ${labels[0]} records.`,
        `How many ${labels[0]} nodes exist?`,
      ];
    }
    return ['Find all customers who purchased products worth more than 10000.'];
  })();

  const onGenerate = async () => {
    if (!activeDbId) {
      toast.error('Please select or connect a database first.');
      return;
    }
    if (!question.trim()) {
      toast.error('Enter a question in plain English.');
      return;
    }
    setGenerating(true);
    setExecError('');
    try {
      const res = await api.post('/ai/generate', {
        database_id: activeDbId,
        question: question.trim(),
        num_beams: numBeams,
        allow_schema_fallback: true,
      });
      setCypher(res.cypher || '');
      setEncodedPrompt(res.encoded_prompt || '');
      setValidation(res.validation || null);
      setGenMeta(res);
      toast.success(
        res.model_loaded
          ? 'Generated Cypher with FLAN-T5-Base LoRA.'
          : 'Generated via deterministic schema fallback (adapter not loaded).'
      );
    } catch (err) {
      toast.error(err.message);
    } finally {
      setGenerating(false);
    }
  };

  const onValidate = async (q = cypher) => {
    if (!q.trim()) return null;
    try {
      const res = await api.post('/ai/validate', { cypher: q, allow_writes: false });
      setValidation(res);
      return res;
    } catch {
      return null;
    }
  };

  const onExecute = async () => {
    if (!activeDbId) {
      toast.error('Select a database first.');
      return;
    }
    if (!cypher.trim()) {
      toast.error('Generate or type a Cypher query first.');
      return;
    }
    setExecuting(true);
    setExecError('');
    setResult(null);
    try {
      const res = await api.post('/ai/execute', {
        database_id: activeDbId,
        cypher,
        question,
        generation_mode: genMeta?.generation_mode || 'manual',
        limit: 200,
        allow_writes: false,
      });
      setResult(res);
      setValidation(res.validation || null);
      if (res.graph?.nodes?.length > 0 && res.graph?.edges?.length > 0) {
        setResultTab('graph');
      } else {
        setResultTab('table');
      }
      api.get(`/history?database_id=${activeDbId}&limit=8`).then(setRecentQueries).catch(() => {});
      toast.success(`Executed in ${formatDuration(res.duration_ms)} (${res.record_count} records).`);
    } catch (err) {
      setExecError(err.message);
      if (err.data?.detail?.validation) setValidation(err.data.detail.validation);
      toast.error(err.message);
    } finally {
      setExecuting(false);
    }
  };

  const onSaveQuery = async () => {
    if (!cypher.trim()) return;
    try {
      await api.post('/history', {
        database_id: activeDbId || null,
        database_name: activeDb?.name || '',
        question: question || cypher,
        cypher,
        generation_mode: genMeta?.generation_mode || 'manual',
        status: result ? 'success' : 'generated',
        record_count: result?.record_count || 0,
        duration_ms: result?.duration_ms || 0,
        is_saved: true,
        label: question?.slice(0, 60) || 'Saved Cypher Query',
      });
      toast.success('Query saved to your workspace history.');
    } catch (err) {
      toast.error(err.message);
    }
  };

  const onCopy = () => {
    navigator.clipboard.writeText(cypher || '');
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  return (
    <Layout
      title="AI Query Playground"
      subtitle="Translate natural language into validated Cypher queries against your selected graph database."
    >
      {databases.length === 0 ? (
        <div className="glass-card p-10 text-center max-w-xl mx-auto my-12">
          <Database className="h-10 w-10 text-[#1d6996] mx-auto mb-3" />
          <h2 className="text-lg font-semibold text-slate-900">No Database Connected</h2>
          <p className="mt-2 text-sm text-slate-600">
            Connect your Neo4j Aura or self-hosted database, upload CSV/JSON data, or create an instant local sandbox graph to start querying.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link to="/app/databases/connect" className="btn-primary text-sm">Connect Neo4j</Link>
            <button
              onClick={async () => {
                const db = await api.post('/databases/sandbox', { name: 'E-Commerce Sandbox', dataset: 'ecommerce' });
                await refreshDatabases();
                setActiveDbId(db.id);
                toast.success('Sandbox graph launched.');
              }}
              className="btn-secondary text-sm"
            >
              Launch Sample Sandbox
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          {/* LEFT PANEL: DB selector, Schema overview, Examples, Recent */}
          <div className="xl:col-span-3 space-y-4">
            <div className="glass-panel p-4">
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-2">
                Active Database
              </label>
              <select
                value={activeDbId}
                onChange={(e) => {
                  setActiveDbId(e.target.value);
                  setResult(null);
                  setExecError('');
                }}
                className="input-field text-xs"
              >
                {databases.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name} ({d.connection_type})
                  </option>
                ))}
              </select>
              {activeDb && (
                <div className="mt-2.5 flex items-center justify-between text-[11px] text-slate-600">
                  <span>{activeDb.node_count} nodes · {activeDb.relationship_count} rels</span>
                  <StatusBadge variant={activeDb.connection_type === 'sandbox' ? 'cyan' : 'green'}>
                    {activeDb.connection_type}
                  </StatusBadge>
                </div>
              )}
            </div>

            <div className="glass-panel p-4">
              <div className="flex items-center justify-between mb-2.5">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Live Schema</span>
                <Link to="/app/schema" className="text-[11px] text-[#1d6996] hover:underline">Explore →</Link>
              </div>
              {!schema?.nodes?.length ? (
                <p className="text-xs text-slate-500">Empty schema.</p>
              ) : (
                <div className="space-y-2.5 max-h-56 overflow-y-auto pr-1">
                  {schema.nodes.map((n) => (
                    <div key={n.label} className="rounded-lg border border-slate-200 bg-slate-50 p-2.5">
                      <div className="flex items-center justify-between text-xs font-semibold text-[#1d6996]">
                        <span>:{n.label}</span>
                        <span className="text-slate-500 font-mono text-[10px]">{n.count}</span>
                      </div>
                      <div className="mt-1 flex flex-wrap gap-1">
                        {n.properties.map((p) => (
                          <span key={p.name} className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-600">
                            {p.name}
                          </span>
                        ))}
                      </div>
                    </div>
                  ))}
                  {schema.relationships?.length > 0 && (
                    <div className="pt-1 border-t border-slate-200 space-y-1">
                      {schema.relationships.map((r, i) => (
                        <div key={i} className="font-mono text-[10px] text-cyan-800 truncate">
                          (:{r.source})-[:{r.type}]-&gt;(:{r.target})
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="glass-panel p-4">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-2">Example Questions</div>
              <div className="space-y-1.5">
                {examples.map((ex) => (
                  <button
                    key={ex}
                    onClick={() => setQuestion(ex)}
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-left text-xs text-slate-700 hover:border-indigo-500/40 hover:text-slate-900 transition"
                  >
                    {ex}
                  </button>
                ))}
              </div>
            </div>

            <div className="glass-panel p-4">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-2">
                <History className="h-3.5 w-3.5" /> Recent Queries
              </div>
              {recentQueries.length === 0 ? (
                <p className="text-xs text-slate-500">No history for this database yet.</p>
              ) : (
                <div className="space-y-1.5 max-h-48 overflow-y-auto">
                  {recentQueries.map((rq) => (
                    <button
                      key={rq.id}
                      onClick={() => {
                        setQuestion(rq.question);
                        setCypher(rq.cypher);
                      }}
                      className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-left hover:bg-slate-100 transition"
                    >
                      <div className="text-[11px] text-slate-800 truncate">{rq.question}</div>
                      <div className="font-mono text-[10px] text-slate-500 truncate">{rq.cypher}</div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* MAIN PANEL: NL Input, Cypher Editor, Results */}
          <div className="xl:col-span-6 space-y-4">
            {/* Natural Language Input */}
            <div className="glass-card p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                <label className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
                  <Sparkles className="h-4 w-4 text-[#1d6996]" />
                  Ask in Plain English
                </label>
                <div className="flex items-center gap-2 text-xs text-slate-600">
                  <span>Beams:</span>
                  <select
                    value={numBeams}
                    onChange={(e) => setNumBeams(Number(e.target.value))}
                    className="rounded-md border border-slate-300 bg-white px-1.5 py-0.5 text-xs text-slate-800"
                  >
                    {[1, 2, 4, 6].map((b) => <option key={b} value={b}>{b}</option>)}
                  </select>
                </div>
              </div>
              <textarea
                rows={3}
                className="input-field resize-none text-sm"
                placeholder="e.g. Find all customers who purchased products worth more than 10000."
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                onKeyDown={(e) => {
                  if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') onGenerate();
                }}
              />
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] text-slate-500">Tip: Press Ctrl/⌘ + Enter to generate</span>
                <div className="flex items-center gap-2">
                  {genMeta && (
                    <button onClick={onGenerate} disabled={generating} className="btn-secondary py-2 px-3 text-xs">
                      <RefreshCw className={`h-3.5 w-3.5 ${generating ? 'animate-spin' : ''}`} />
                      Regenerate
                    </button>
                  )}
                  <button onClick={onGenerate} disabled={generating} className="btn-primary py-2 px-4 text-xs">
                    <Sparkles className="h-3.5 w-3.5" />
                    {generating ? 'Generating…' : 'Generate Query'}
                  </button>
                </div>
              </div>

              {genMeta?.notice && (
                <div className="mt-3 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-[11px] text-amber-900 flex items-start gap-2">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5 text-amber-600" />
                  <span>{genMeta.notice}</span>
                </div>
              )}
            </div>

            {/* Generated Cypher Editor */}
            <div className="glass-card p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                <span className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
                  <Code2 className="h-4 w-4 text-cyan-700" />
                  Cypher Query Editor
                </span>
                <div className="flex items-center gap-1.5">
                  <button onClick={onCopy} className="btn-ghost py-1 px-2 text-xs">
                    {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                    {copied ? 'Copied' : 'Copy'}
                  </button>
                  <button onClick={onSaveQuery} className="btn-ghost py-1 px-2 text-xs">
                    <Bookmark className="h-3.5 w-3.5" /> Save
                  </button>
                  <button onClick={() => onValidate()} className="btn-secondary py-1 px-2.5 text-xs">
                    Validate
                  </button>
                </div>
              </div>

              <textarea
                rows={4}
                spellCheck={false}
                value={cypher}
                onChange={(e) => setCypher(e.target.value)}
                placeholder="MATCH (n) RETURN n LIMIT 25"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3.5 font-mono text-[13px] leading-relaxed text-cyan-800 placeholder-slate-400 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
              />

              <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-[11px] text-slate-600">
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                  Read-only mode enforced · Max 200 records
                </div>
                <button
                  onClick={onExecute}
                  disabled={executing || !cypher.trim()}
                  className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-4 py-2 text-xs font-semibold text-white transition disabled:opacity-50"
                >
                  <Play className="h-3.5 w-3.5 fill-current" />
                  {executing ? 'Executing…' : 'Execute Query'}
                </button>
              </div>
            </div>

            {/* Execution Error */}
            {execError && (
              <div className="rounded-xl border border-rose-300 bg-rose-50 p-4 text-xs text-rose-800 flex items-start gap-2.5">
                <ShieldAlert className="h-4 w-4 text-rose-600 shrink-0 mt-0.5" />
                <div>
                  <div className="font-semibold">Execution Blocked / Failed</div>
                  <div className="mt-1 opacity-90">{execError}</div>
                </div>
              </div>
            )}

            {/* Results Dashboard */}
            {result && (
              <div className="glass-card p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => setResultTab('table')}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                        resultTab === 'table' ? 'bg-sky-100 text-[#14557c] border border-sky-200' : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <Table2 className="h-3.5 w-3.5" /> Table ({result.record_count})
                    </button>
                    <button
                      onClick={() => setResultTab('graph')}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                        resultTab === 'graph' ? 'bg-sky-100 text-[#14557c] border border-sky-200' : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <Network className="h-3.5 w-3.5" /> Graph ({result.graph?.nodes?.length || 0})
                    </button>
                    <button
                      onClick={() => setResultTab('json')}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                        resultTab === 'json' ? 'bg-sky-100 text-[#14557c] border border-sky-200' : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <Code2 className="h-3.5 w-3.5" /> JSON
                    </button>
                  </div>
                  <StatusBadge variant={result.source === 'sandbox_local' ? 'cyan' : 'green'}>
                    {result.source === 'sandbox_local' ? 'Sandbox Result' : 'Live Neo4j Result'}
                  </StatusBadge>
                </div>

                {resultTab === 'table' && (
                  <div className="overflow-x-auto rounded-xl border border-slate-200">
                    {result.rows?.length === 0 ? (
                      <div className="p-8 text-center text-xs text-slate-600">Query returned 0 records.</div>
                    ) : (
                      <table className="w-full text-left text-xs">
                        <thead className="bg-slate-100 text-slate-600 border-b border-slate-200">
                          <tr>
                            {result.columns.map((c) => (
                              <th key={c} className="px-3.5 py-2.5 font-mono font-semibold whitespace-nowrap">{c}</th>
                            ))}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200">
                          {result.rows.map((row, idx) => (
                            <tr key={idx} className="hover:bg-slate-50">
                              {result.columns.map((c) => (
                                <td key={c} className="px-3.5 py-2.5 font-mono text-[11px] text-slate-800 max-w-xs truncate" title={formatCell(row[c])}>
                                  {formatCell(row[c])}
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </div>
                )}

                {resultTab === 'graph' && <GraphVisualizer graph={result.graph} height={400} />}

                {resultTab === 'json' && (
                  <pre className="max-h-96 overflow-auto rounded-xl border border-slate-200 bg-slate-50 p-4 font-mono text-[11px] text-slate-700">
                    {JSON.stringify(result.raw, null, 2)}
                  </pre>
                )}
              </div>
            )}
          </div>

          {/* RIGHT PANEL: Query info, Execution status, Summary, Encoded Prompt */}
          <div className="xl:col-span-3 space-y-4">
            <div className="glass-panel p-4 space-y-3">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Query Summary</div>
              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <div className="rounded-lg bg-slate-50 border border-slate-200 p-2.5">
                  <div className="text-slate-500 text-[10px]">Status</div>
                  <div className="mt-0.5 font-semibold text-slate-900 capitalize">
                    {result ? 'Success' : execError ? 'Failed' : genMeta ? 'Generated' : 'Idle'}
                  </div>
                </div>
                <div className="rounded-lg bg-slate-50 border border-slate-200 p-2.5">
                  <div className="text-slate-500 text-[10px]">Exec Time</div>
                  <div className="mt-0.5 font-semibold font-mono text-cyan-700">
                    {result ? formatDuration(result.duration_ms) : '—'}
                  </div>
                </div>
                <div className="rounded-lg bg-slate-50 border border-slate-200 p-2.5">
                  <div className="text-slate-500 text-[10px]">Records</div>
                  <div className="mt-0.5 font-semibold font-mono text-slate-900">
                    {result ? result.record_count : '—'}
                  </div>
                </div>
                <div className="rounded-lg bg-slate-50 border border-slate-200 p-2.5">
                  <div className="text-slate-500 text-[10px]">Graph Size</div>
                  <div className="mt-0.5 font-semibold font-mono text-slate-900">
                    {result ? `${result.graph.nodes.length}N / ${result.graph.edges.length}E` : '—'}
                  </div>
                </div>
              </div>
              {genMeta && (
                <div className="pt-2 border-t border-slate-200 text-[11px] space-y-1">
                  <div className="text-slate-500">Generator</div>
                  <StatusBadge variant={genMeta.model_loaded ? 'green' : 'amber'}>
                    {genMeta.model_loaded ? 'FLAN-T5-Base LoRA' : 'Schema Rule Fallback'}
                  </StatusBadge>
                  <div className="text-slate-500 pt-1">Generation latency: <span className="font-mono text-slate-700">{formatDuration(genMeta.latency_ms)}</span></div>
                </div>
              )}
            </div>

            {validation && (
              <div className="glass-panel p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Safety Validation</span>
                  <StatusBadge variant={validation.valid ? 'green' : 'red'}>
                    {validation.valid ? 'Passed' : 'Blocked'}
                  </StatusBadge>
                </div>
                <div className="text-xs text-slate-700 space-y-1">
                  <div>Mode: <strong className="text-slate-900">{validation.is_read_only ? 'Read-Only' : 'Write'}</strong></div>
                  <div>Destructive: <strong className={validation.is_destructive ? 'text-rose-600' : 'text-emerald-600'}>{validation.is_destructive ? 'Yes (Blocked)' : 'No'}</strong></div>
                </div>
                {validation.errors?.map((e, i) => (
                  <div key={i} className="rounded-lg bg-rose-50 border border-rose-200 p-2 text-[11px] text-rose-800">{e}</div>
                ))}
                {validation.warnings?.map((w, i) => (
                  <div key={i} className="rounded-lg bg-amber-50 border border-amber-300 p-2 text-[11px] text-amber-900">{w}</div>
                ))}
              </div>
            )}

            {encodedPrompt && (
              <div className="glass-panel p-4">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-2">
                  Encoded FLAN-T5 Input Prompt
                </div>
                <pre className="max-h-44 overflow-auto rounded-lg border border-slate-200 bg-slate-50 p-2.5 font-mono text-[10px] leading-relaxed text-slate-700 whitespace-pre-wrap break-words">
                  {encodedPrompt}
                </pre>
              </div>
            )}
          </div>
        </div>
      )}
    </Layout>
  );
}
