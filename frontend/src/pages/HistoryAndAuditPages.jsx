import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bookmark, Play, Search, ShieldCheck, Trash2 } from 'lucide-react';
import { Layout } from '../components/Layout';
import { StatusBadge } from '../components/StatusBadge';
import { useToast } from '../components/Toast';
import { useAuth } from '../context/AuthContext';
import { api } from '../lib/api';
import { formatDate, formatDuration } from '../lib/utils';

export function QueryHistoryPage() {
  const navigate = useNavigate();
  const toast = useToast();
  const { setActiveDbId } = useAuth();
  const [rows, setRows] = useState([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [savedOnly, setSavedOnly] = useState(false);

  const load = useCallback(async () => {
    const params = new URLSearchParams();
    if (search) params.set('search', search);
    if (statusFilter !== 'all') params.set('status', statusFilter);
    if (savedOnly) params.set('saved_only', 'true');
    const data = await api.get(`/history?${params.toString()}`);
    setRows(data);
  }, [search, statusFilter, savedOnly]);

  useEffect(() => {
    load().catch(() => {});
  }, [load]);

  const onDelete = async (id) => {
    try {
      await api.del(`/history/${id}`);
      setRows((prev) => prev.filter((r) => r.id !== id));
      toast.success('History entry deleted.');
    } catch (err) {
      toast.error(err.message);
    }
  };

  const toggleSave = async (row) => {
    try {
      await api.patch(`/history/${row.id}/save`, { is_saved: !row.is_saved });
      load();
    } catch (err) {
      toast.error(err.message);
    }
  };

  return (
    <Layout title="Query History" subtitle="Search, filter, bookmark, reuse, or delete queries inside your company workspace.">
      <div className="glass-panel p-4 mb-5 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="h-4 w-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            className="input-field pl-9 py-2 text-xs"
            placeholder="Search questions, Cypher, or database name…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <select className="input-field py-2 text-xs w-40" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
          <option value="all">All Statuses</option>
          <option value="success">Success</option>
          <option value="blocked">Blocked</option>
          <option value="error">Error</option>
          <option value="generated">Generated</option>
        </select>
        <button
          onClick={() => setSavedOnly((v) => !v)}
          className={`btn-secondary py-2 px-3 text-xs ${savedOnly ? 'border-[#1d6996] text-[#14557c] bg-sky-50' : ''}`}
        >
          <Bookmark className="h-3.5 w-3.5" /> Saved Only
        </button>
      </div>

      <div className="space-y-3">
        {rows.length === 0 ? (
          <div className="glass-panel p-10 text-center text-sm text-slate-600">No matching query history records.</div>
        ) : (
          rows.map((r) => (
            <div key={r.id} className="glass-panel p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2 mb-1.5">
                  <StatusBadge variant={r.status === 'success' ? 'green' : r.status === 'blocked' ? 'red' : r.status === 'error' ? 'amber' : 'indigo'}>
                    {r.status}
                  </StatusBadge>
                  <span className="text-xs text-slate-600">{r.database_name || 'Unknown DB'}</span>
                  <span className="text-[11px] font-mono text-slate-500">{formatDuration(r.duration_ms)} · {r.record_count} rows</span>
                  <span className="text-[11px] text-slate-600">{formatDate(r.created_at)}</span>
                </div>
                <div className="text-sm font-medium text-slate-900">{r.question}</div>
                <pre className="mt-1.5 font-mono text-xs text-cyan-800 truncate">{r.cypher}</pre>
                {r.error_message && <div className="mt-1 text-xs text-rose-700">{r.error_message}</div>}
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  onClick={() => toggleSave(r)}
                  className={`rounded-lg p-2 border transition ${r.is_saved ? 'border-amber-500/40 text-amber-800 bg-amber-50' : 'border-slate-200 text-slate-600 hover:text-slate-900'}`}
                  title="Toggle bookmark"
                >
                  <Bookmark className={`h-4 w-4 ${r.is_saved ? 'fill-current' : ''}`} />
                </button>
                <button
                  onClick={() => {
                    if (r.database_id) setActiveDbId(r.database_id);
                    navigate('/app/playground', { state: { question: r.question, cypher: r.cypher } });
                  }}
                  className="btn-secondary py-1.5 px-3 text-xs"
                >
                  <Play className="h-3.5 w-3.5" /> Reuse
                </button>
                <button onClick={() => onDelete(r.id)} className="rounded-lg p-2 border border-slate-200 text-rose-600 hover:bg-rose-50">
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </Layout>
  );
}

export function AuditLogsPage() {
  const [logs, setLogs] = useState([]);
  const [error, setError] = useState('');

  useEffect(() => {
    api.get('/audit-logs?limit=150').then(setLogs).catch((e) => setError(e.message));
  }, []);

  return (
    <Layout title="Audit Logs" subtitle="Tenant-scoped security and governance trail for authentication, connections, imports, and queries.">
      {error ? (
        <div className="glass-panel p-8 text-center text-sm text-rose-700">{error}</div>
      ) : (
        <div className="glass-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-100 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3">Timestamp</th>
                  <th className="px-4 py-3">User</th>
                  <th className="px-4 py-3">Action</th>
                  <th className="px-4 py-3">Resource</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {logs.map((l) => (
                  <tr key={l.id} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5 text-slate-600 whitespace-nowrap">{formatDate(l.created_at)}</td>
                    <td className="px-4 py-2.5 text-slate-800">{l.user_email}</td>
                    <td className="px-4 py-2.5 font-mono text-[#1d6996]">{l.action}</td>
                    <td className="px-4 py-2.5 text-slate-600">{l.resource_type}</td>
                    <td className="px-4 py-2.5">
                      <StatusBadge variant={l.status === 'ok' ? 'green' : 'red'}>{l.status}</StatusBadge>
                    </td>
                    <td className="px-4 py-2.5 font-mono text-[11px] text-slate-600 max-w-xs truncate">
                      {JSON.stringify(l.details)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="border-t border-slate-200 px-4 py-2.5 text-[11px] text-slate-500 flex items-center gap-2">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
            All audit logs are strictly isolated by tenant workspace.
          </div>
        </div>
      )}
    </Layout>
  );
}
