import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  CheckCircle2,
  Database,
  FileUp,
  GitBranch,
  Plug,
  PowerOff,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trash2,
  Zap,
} from 'lucide-react';
import { Layout } from '../components/Layout';
import { StatusBadge } from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../components/Toast';
import { api } from '../lib/api';
import { formatDate } from '../lib/utils';

export function DatabasesPage() {
  const { databases, refreshDatabases, setActiveDbId, activeDbId, user } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [busyId, setBusyId] = useState('');

  const canManage = user?.role === 'Company Admin' || user?.role === 'Database Administrator';

  const onSync = async (id) => {
    setBusyId(id);
    try {
      await api.post(`/databases/${id}/refresh-schema`);
      await refreshDatabases();
      toast.success('Schema refreshed from database.');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusyId('');
    }
  };

  const onDisconnect = async (id) => {
    setBusyId(id);
    try {
      await api.post(`/databases/${id}/disconnect`);
      await refreshDatabases();
      toast.info('Database disconnected.');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusyId('');
    }
  };

  const onDelete = async (id, name) => {
    if (!window.confirm(`Remove database connection "${name}" from your workspace?`)) return;
    setBusyId(id);
    try {
      await api.del(`/databases/${id}`);
      await refreshDatabases();
      toast.success('Connection removed.');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusyId('');
    }
  };

  return (
    <Layout title="My Databases" subtitle="Manage company-isolated Neo4j connections and sandbox workspaces.">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <div className="text-sm text-slate-600">
          {databases.length} database{databases.length === 1 ? '' : 's'} registered in <strong className="text-slate-900">{user?.company?.name}</strong>
        </div>
        <div className="flex items-center gap-2.5">
          <Link to="/app/databases/upload" className="btn-secondary text-xs">
            <FileUp className="h-3.5 w-3.5" /> Upload CSV / JSON
          </Link>
          <Link to="/app/databases/connect" className="btn-primary text-xs">
            <Plug className="h-3.5 w-3.5" /> Connect Database
          </Link>
        </div>
      </div>

      {databases.length === 0 ? (
        <div className="glass-card p-12 text-center">
          <Database className="h-10 w-10 text-slate-500 mx-auto mb-3" />
          <h3 className="text-base font-semibold text-slate-900">No databases connected yet</h3>
          <p className="text-xs text-slate-600 mt-1.5 max-w-md mx-auto">
            Connect an existing Neo4j Aura or self-hosted Neo4j database, or launch an explicitly labeled local sandbox graph.
          </p>
          <div className="mt-5 flex justify-center gap-3">
            <Link to="/app/databases/connect" className="btn-primary text-xs">Connect Neo4j</Link>
          </div>
        </div>
      ) : (
        <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-5">
          {databases.map((db) => (
            <div
              key={db.id}
              className={`glass-card p-5 flex flex-col justify-between transition ${
                activeDbId === db.id ? 'border-[#1d6996] shadow-glow-sm' : 'hover:border-slate-300'
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-2 mb-3">
                  <div>
                    <h3 className="text-base font-semibold text-slate-900">{db.name}</h3>
                    <div className="font-mono text-[11px] text-slate-500 truncate max-w-[230px] mt-0.5">{db.uri}</div>
                  </div>
                  <StatusBadge variant={db.status === 'connected' ? 'green' : 'slate'} dot>
                    {db.status}
                  </StatusBadge>
                </div>

                <div className="grid grid-cols-2 gap-2.5 text-xs my-4">
                  <div className="rounded-lg bg-slate-50 border border-slate-200 p-2.5">
                    <div className="text-[10px] text-slate-500">Type</div>
                    <div className="font-medium text-slate-800 capitalize mt-0.5">{db.connection_type.replace('_', ' ')}</div>
                  </div>
                  <div className="rounded-lg bg-slate-50 border border-slate-200 p-2.5">
                    <div className="text-[10px] text-slate-500">Database</div>
                    <div className="font-mono text-slate-800 mt-0.5">{db.database_name}</div>
                  </div>
                  <div className="rounded-lg bg-slate-50 border border-slate-200 p-2.5">
                    <div className="text-[10px] text-slate-500">Nodes / Rels</div>
                    <div className="font-mono text-cyan-700 mt-0.5">{db.node_count} / {db.relationship_count}</div>
                  </div>
                  <div className="rounded-lg bg-slate-50 border border-slate-200 p-2.5">
                    <div className="text-[10px] text-slate-500">Schema</div>
                    <div className="mt-0.5">
                      <StatusBadge variant={db.schema_status === 'synced' ? 'green' : 'amber'}>{db.schema_status}</StatusBadge>
                    </div>
                  </div>
                </div>
                <div className="text-[11px] text-slate-500">Last synced: {formatDate(db.last_schema_sync_at || db.last_connected_at)}</div>
              </div>

              <div className="mt-4 pt-3.5 border-t border-slate-200 flex flex-wrap items-center gap-2">
                <button
                  onClick={() => {
                    setActiveDbId(db.id);
                    navigate('/app/playground');
                  }}
                  className="btn-primary py-1.5 px-3 text-xs flex-1"
                >
                  <Sparkles className="h-3.5 w-3.5" /> Query
                </button>
                <button
                  onClick={() => {
                    setActiveDbId(db.id);
                    navigate('/app/schema');
                  }}
                  className="btn-secondary py-1.5 px-2.5 text-xs"
                  title="Schema Explorer"
                >
                  <GitBranch className="h-3.5 w-3.5" />
                </button>
                <button
                  onClick={() => onSync(db.id)}
                  disabled={busyId === db.id}
                  className="btn-secondary py-1.5 px-2.5 text-xs"
                  title="Refresh Schema"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${busyId === db.id ? 'animate-spin' : ''}`} />
                </button>
                {canManage && db.status === 'connected' && (
                  <button
                    onClick={() => onDisconnect(db.id)}
                    className="btn-secondary py-1.5 px-2.5 text-xs text-amber-800"
                    title="Disconnect"
                  >
                    <PowerOff className="h-3.5 w-3.5" />
                  </button>
                )}
                {canManage && (
                  <button
                    onClick={() => onDelete(db.id, db.name)}
                    className="btn-secondary py-1.5 px-2.5 text-xs text-rose-700"
                    title="Delete connection"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </Layout>
  );
}

export function ConnectDatabasePage() {
  const { refreshDatabases, setActiveDbId } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const [form, setForm] = useState({
    name: '',
    connection_type: 'aura',
    uri: 'neo4j+s://',
    username: 'neo4j',
    password: '',
    database_name: 'neo4j',
  });
  const [testResult, setTestResult] = useState(null);
  const [testing, setTesting] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [launching, setLaunching] = useState(false);

  const onTest = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      const res = await api.post('/databases/test-connection', {
        uri: form.uri,
        username: form.username,
        password: form.password,
        database_name: form.database_name,
      });
      setTestResult(res);
      if (res.ok) toast.success('Connection verified!');
      else toast.error(res.message);
    } catch (err) {
      setTestResult({ ok: false, message: err.message });
      toast.error(err.message);
    } finally {
      setTesting(false);
    }
  };

  const onConnect = async (e) => {
    e.preventDefault();
    setConnecting(true);
    try {
      const db = await api.post('/databases/connect', form);
      await refreshDatabases();
      setActiveDbId(db.id);
      toast.success(`Connected to "${db.name}" and synced schema!`);
      navigate('/app/databases');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setConnecting(false);
    }
  };

  const launchSandbox = async (dataset, name) => {
    setLaunching(true);
    try {
      const db = await api.post('/databases/sandbox', { name, dataset });
      await refreshDatabases();
      setActiveDbId(db.id);
      toast.success(`Created sandbox "${name}".`);
      navigate('/app/schema');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLaunching(false);
    }
  };

  return (
    <Layout title="Connect Database" subtitle="Connect Neo4j Aura or self-hosted Neo4j securely using encrypted backend storage.">
      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 glass-card p-6">
          <div className="flex gap-2 mb-5">
            {[
              { id: 'aura', label: 'Neo4j Aura', uri: 'neo4j+s://' },
              { id: 'self_hosted', label: 'Self-Hosted Neo4j', uri: 'bolt://localhost:7687' },
            ].map((t) => (
              <button
                type="button"
                key={t.id}
                onClick={() => setForm({ ...form, connection_type: t.id, uri: t.uri })}
                className={`rounded-xl px-4 py-2 text-xs font-semibold border transition ${
                  form.connection_type === t.id
                    ? 'border-[#1d6996]/50 bg-sky-50 text-slate-900'
                    : 'border-slate-200 bg-slate-50 text-slate-600 hover:text-slate-900'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <form onSubmit={onConnect} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">Connection Name</label>
              <input required className="input-field" placeholder="Production Knowledge Graph" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">Neo4j URI</label>
              <input required className="input-field font-mono text-xs" placeholder="neo4j+s://xxxxxxxx.databases.neo4j.io" value={form.uri} onChange={(e) => setForm({ ...form, uri: e.target.value })} />
            </div>
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">Username</label>
                <input required className="input-field" value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">Database Name</label>
                <input required className="input-field font-mono text-xs" value={form.database_name} onChange={(e) => setForm({ ...form, database_name: e.target.value })} />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">Password</label>
              <input type="password" required className="input-field" placeholder="Stored encrypted with Fernet on backend" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
            </div>

            {testResult && (
              <div className={`rounded-xl border p-3.5 text-xs ${testResult.ok ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-rose-200 bg-rose-50 text-rose-800'}`}>
                {testResult.message}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button type="button" onClick={onTest} disabled={testing} className="btn-secondary text-xs">
                {testing ? 'Testing…' : 'Test Connection'}
              </button>
              <button type="submit" disabled={connecting} className="btn-primary text-xs">
                <CheckCircle2 className="h-4 w-4" />
                {connecting ? 'Connecting…' : 'Connect Database'}
              </button>
            </div>
          </form>
        </div>

        <div className="lg:col-span-5 space-y-5">
          <div className="glass-panel p-5">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 mb-2">
              <ShieldCheck className="h-4 w-4 text-emerald-600" />
              Credential Security Guarantees
            </div>
            <ul className="text-xs text-slate-600 space-y-2 leading-relaxed">
              <li>• Passwords are encrypted at rest with Fernet symmetric encryption before database persistence.</li>
              <li>• Credentials are never returned in any API response or stored in browser localStorage.</li>
              <li>• Connections are strictly isolated by tenant `company_id`.</li>
              <li>• Only Company Admin and Database Administrator roles can add, disconnect, or remove databases.</li>
            </ul>
          </div>

          <div className="glass-panel p-5">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 mb-2">
              <Zap className="h-4 w-4 text-cyan-700" />
              Launch Testing Sandbox (No Neo4j Needed)
            </div>
            <p className="text-xs text-slate-600 mb-3">
              Explicitly labeled local SQLite-backed property graph to evaluate schema explorer, CSV/JSON imports, and Playground immediately.
            </p>
            <div className="space-y-2">
              {[
                { key: 'ecommerce', name: 'E-Commerce Sales Sandbox' },
                { key: 'engineering', name: 'Engineering Org Sandbox' },
                { key: 'movies', name: 'Movies Knowledge Graph Sandbox' },
                { key: 'empty', name: 'Empty Sandbox (for CSV/JSON Import)' },
              ].map((s) => (
                <button
                  key={s.key}
                  disabled={launching}
                  onClick={() => launchSandbox(s.key, s.name)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-left text-xs font-medium text-slate-800 hover:border-cyan-500/40 hover:bg-sky-50 transition"
                >
                  + {s.name}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </Layout>
  );
}
