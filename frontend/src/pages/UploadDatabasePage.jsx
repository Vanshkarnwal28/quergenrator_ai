import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Database,
  FileUp,
  HardDriveDownload,
  Plus,
  Trash2,
} from 'lucide-react';
import { Layout } from '../components/Layout';
import { StatusBadge } from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../components/Toast';
import { api } from '../lib/api';

export function UploadDatabasePage() {
  const { databases, activeDbId, setActiveDbId, refreshDatabases } = useAuth();
  const toast = useToast();
  const [tab, setTab] = useState('csv');
  const [uploadedFiles, setUploadedFiles] = useState([]);
  const [uploading, setUploading] = useState(false);
  const [nodeMappings, setNodeMappings] = useState([]);
  const [relMappings, setRelMappings] = useState([]);
  const [importing, setImporting] = useState(false);
  const [jobResult, setJobResult] = useState(null);
  const [backupGuide, setBackupGuide] = useState(null);

  useEffect(() => {
    api.get('/databases/backup-restore-guide?database_name=neo4j').then(setBackupGuide).catch(() => {});
  }, []);

  const handleFiles = async (e) => {
    const list = Array.from(e.target.files || []);
    if (!list.length) return;
    setUploading(true);
    setJobResult(null);
    const fd = new FormData();
    list.forEach((f) => fd.append('files', f));
    try {
      const res = await api.upload('/databases/upload', fd);
      setUploadedFiles((prev) => [...prev, ...res.files]);
      if (res.errors?.length) {
        toast.error(res.errors[0].error);
      } else {
        toast.success(`Uploaded ${res.files.length} file(s). Configure node & relationship mappings below.`);
      }
      // Auto-add a starter node mapping suggestion for the first uploaded file
      res.files.forEach((f) => {
        const cleanLabel = f.filename.replace(/\.(csv|json)$/i, '').replace(/s$/i, '');
        const label = cleanLabel.charAt(0).toUpperCase() + cleanLabel.slice(1);
        setNodeMappings((prev) => [
          ...prev,
          {
            file_id: f.file_id,
            label,
            id_column: f.columns[0] || '',
            properties: f.columns.slice(1),
          },
        ]);
      });
    } catch (err) {
      toast.error(err.message);
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const fileById = Object.fromEntries(uploadedFiles.map((f) => [f.file_id, f]));

  const runImport = async () => {
    if (!activeDbId) {
      toast.error('Select a target database first.');
      return;
    }
    if (!nodeMappings.length && !relMappings.length) {
      toast.error('Add at least one node or relationship mapping.');
      return;
    }
    setImporting(true);
    setJobResult(null);
    try {
      const res = await api.post('/databases/import', {
        database_id: activeDbId,
        node_mappings: nodeMappings.filter((n) => n.file_id && n.label && n.id_column),
        relationship_mappings: relMappings.filter((r) => r.file_id && r.rel_type && r.source_label && r.target_label),
      });
      setJobResult(res);
      await refreshDatabases();
      toast.success(`Import completed: ${res.success_records} succeeded, ${res.failed_records} failed.`);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setImporting(false);
    }
  };

  return (
    <Layout title="Upload Database" subtitle="Import multi-file CSV/JSON datasets into Neo4j or review the compatible backup restoration workflow.">
      <div className="flex gap-2 mb-6">
        <button
          onClick={() => setTab('csv')}
          className={`rounded-xl px-4 py-2 text-xs font-semibold border transition ${
            tab === 'csv' ? 'border-[#1d6996]/50 bg-sky-50 text-slate-900' : 'border-slate-200 bg-slate-50 text-slate-600 hover:text-slate-900'
          }`}
        >
          <FileUp className="h-3.5 w-3.5 inline mr-1.5" /> CSV / JSON Graph Importer
        </button>
        <button
          onClick={() => setTab('backup')}
          className={`rounded-xl px-4 py-2 text-xs font-semibold border transition ${
            tab === 'backup' ? 'border-[#1d6996]/50 bg-sky-50 text-slate-900' : 'border-slate-200 bg-slate-50 text-slate-600 hover:text-slate-900'
          }`}
        >
          <HardDriveDownload className="h-3.5 w-3.5 inline mr-1.5" /> Neo4j Backup Restoration Workflow
        </button>
      </div>

      {tab === 'csv' ? (
        <div className="space-y-6">
          {/* Step 1: Target DB + Upload */}
          <div className="glass-card p-6 grid lg:grid-cols-12 gap-6 items-center">
            <div className="lg:col-span-5">
              <label className="block text-xs font-semibold text-slate-700 mb-2">Target Database</label>
              <select className="input-field text-xs" value={activeDbId} onChange={(e) => setActiveDbId(e.target.value)}>
                <option value="">— Select database —</option>
                {databases.map((d) => (
                  <option key={d.id} value={d.id}>{d.name} ({d.connection_type})</option>
                ))}
              </select>
              <p className="text-[11px] text-slate-500 mt-2">
                Tip: Create an Empty Sandbox in Connect Database to test imports without an external Neo4j server.
              </p>
            </div>
            <div className="lg:col-span-7">
              <label className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50 p-6 cursor-pointer hover:border-[#1d6996] transition">
                <FileUp className="h-7 w-7 text-[#1d6996] mb-2" />
                <span className="text-sm font-medium text-slate-900">
                  {uploading ? 'Parsing uploaded files…' : 'Upload one or more CSV / JSON files'}
                </span>
                <span className="text-xs text-slate-500 mt-1">Supports multiple .csv and .json files (up to 25 MB each)</span>
                <input type="file" multiple accept=".csv,.json" className="hidden" onChange={handleFiles} />
              </label>
            </div>
          </div>

          {/* Step 2: File Previews */}
          {uploadedFiles.length > 0 && (
            <div className="space-y-4">
              <h3 className="text-sm font-semibold text-slate-900">Uploaded Data Preview ({uploadedFiles.length} file(s))</h3>
              <div className="grid lg:grid-cols-2 gap-4">
                {uploadedFiles.map((f) => (
                  <div key={f.file_id} className="glass-panel p-4">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-xs font-semibold text-slate-900 font-mono">{f.filename}</span>
                      <StatusBadge variant="cyan">{f.file_type.toUpperCase()} · {f.row_count} rows</StatusBadge>
                    </div>
                    <div className="overflow-x-auto rounded-lg border border-slate-200 max-h-40">
                      <table className="w-full text-[11px] text-left">
                        <thead className="bg-slate-100 text-slate-600">
                          <tr>
                            {f.columns.map((c) => <th key={c} className="px-2 py-1.5 font-mono">{c}</th>)}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200">
                          {f.preview_rows.slice(0, 4).map((r, i) => (
                            <tr key={i}>
                              {f.columns.map((c) => <td key={c} className="px-2 py-1 text-slate-700 truncate max-w-[140px]">{String(r[c] ?? '')}</td>)}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Step 3: Node Mappings */}
          {uploadedFiles.length > 0 && (
            <div className="glass-card p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-900">Node Label & Property Mappings</h3>
                <button
                  type="button"
                  onClick={() =>
                    setNodeMappings((prev) => [
                      ...prev,
                      { file_id: uploadedFiles[0].file_id, label: 'Node', id_column: uploadedFiles[0].columns[0] || '', properties: [] },
                    ])
                  }
                  className="btn-secondary py-1.5 px-3 text-xs"
                >
                  <Plus className="h-3.5 w-3.5" /> Add Node Mapping
                </button>
              </div>

              {nodeMappings.map((nm, idx) => {
                const file = fileById[nm.file_id];
                return (
                  <div key={idx} className="rounded-xl border border-slate-200 bg-slate-50 p-4 grid sm:grid-cols-12 gap-3 items-end">
                    <div className="sm:col-span-3">
                      <label className="text-[10px] text-slate-500">File</label>
                      <select className="input-field py-1.5 text-xs" value={nm.file_id} onChange={(e) => {
                        const f = fileById[e.target.value];
                        const copy = [...nodeMappings];
                        copy[idx] = { ...nm, file_id: e.target.value, id_column: f?.columns[0] || '', properties: f?.columns.slice(1) || [] };
                        setNodeMappings(copy);
                      }}>
                        {uploadedFiles.map((f) => <option key={f.file_id} value={f.file_id}>{f.filename}</option>)}
                      </select>
                    </div>
                    <div className="sm:col-span-3">
                      <label className="text-[10px] text-slate-500">Node Label</label>
                      <input className="input-field py-1.5 text-xs" value={nm.label} onChange={(e) => {
                        const copy = [...nodeMappings]; copy[idx].label = e.target.value; setNodeMappings(copy);
                      }} />
                    </div>
                    <div className="sm:col-span-3">
                      <label className="text-[10px] text-slate-500">ID Column (MERGE Key)</label>
                      <select className="input-field py-1.5 text-xs font-mono" value={nm.id_column} onChange={(e) => {
                        const copy = [...nodeMappings]; copy[idx].id_column = e.target.value; setNodeMappings(copy);
                      }}>
                        {(file?.columns || []).map((c) => <option key={c} value={c}>{c}</option>)}
                      </select>
                    </div>
                    <div className="sm:col-span-2">
                      <div className="text-[10px] text-slate-500 mb-1">Properties</div>
                      <div className="text-[10px] font-mono text-[#1d6996] truncate">{nm.properties.join(', ') || 'ID only'}</div>
                    </div>
                    <div className="sm:col-span-1 flex justify-end">
                      <button onClick={() => setNodeMappings(nodeMappings.filter((_, i) => i !== idx))} className="p-2 text-rose-600 hover:bg-rose-50 rounded-lg">
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Step 4: Relationship Mappings */}
          {uploadedFiles.length > 0 && (
            <div className="glass-card p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-900">Relationship Mappings</h3>
                <button
                  type="button"
                  onClick={() => {
                    const f = uploadedFiles[0];
                    setRelMappings((prev) => [
                      ...prev,
                      {
                        file_id: f.file_id,
                        rel_type: 'RELATED_TO',
                        source_label: nodeMappings[0]?.label || 'Customer',
                        source_column: f.columns[0] || '',
                        source_key_property: f.columns[0] || '',
                        target_label: nodeMappings[1]?.label || 'Product',
                        target_column: f.columns[1] || f.columns[0] || '',
                        target_key_property: f.columns[1] || f.columns[0] || '',
                        properties: f.columns.slice(2),
                      },
                    ]);
                  }}
                  className="btn-secondary py-1.5 px-3 text-xs"
                >
                  <Plus className="h-3.5 w-3.5" /> Add Relationship Mapping
                </button>
              </div>

              {relMappings.length === 0 ? (
                <p className="text-xs text-slate-500">Optional: add a relationship mapping (e.g. `(Customer)-[:PURCHASED]-&gt;(Product)`).</p>
              ) : (
                relMappings.map((rm, idx) => {
                  const file = fileById[rm.file_id];
                  const update = (patch) => {
                    const copy = [...relMappings];
                    copy[idx] = { ...rm, ...patch };
                    setRelMappings(copy);
                  };
                  return (
                    <div key={idx} className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
                      <div className="grid sm:grid-cols-4 gap-3">
                        <div>
                          <label className="text-[10px] text-slate-500">Source File</label>
                          <select className="input-field py-1.5 text-xs" value={rm.file_id} onChange={(e) => update({ file_id: e.target.value })}>
                            {uploadedFiles.map((f) => <option key={f.file_id} value={f.file_id}>{f.filename}</option>)}
                          </select>
                        </div>
                        <div>
                          <label className="text-[10px] text-slate-500">Relationship Type</label>
                          <input className="input-field py-1.5 text-xs font-mono" value={rm.rel_type} onChange={(e) => update({ rel_type: e.target.value.toUpperCase() })} />
                        </div>
                        <div>
                          <label className="text-[10px] text-slate-500">Source Label → Key Prop</label>
                          <div className="flex gap-1.5">
                            <input className="input-field py-1.5 text-xs" placeholder="Customer" value={rm.source_label} onChange={(e) => update({ source_label: e.target.value })} />
                            <input className="input-field py-1.5 text-xs font-mono" placeholder="customer_id" value={rm.source_key_property} onChange={(e) => update({ source_key_property: e.target.value })} />
                          </div>
                        </div>
                        <div>
                          <label className="text-[10px] text-slate-500">Target Label → Key Prop</label>
                          <div className="flex gap-1.5">
                            <input className="input-field py-1.5 text-xs" placeholder="Product" value={rm.target_label} onChange={(e) => update({ target_label: e.target.value })} />
                            <input className="input-field py-1.5 text-xs font-mono" placeholder="product_id" value={rm.target_key_property} onChange={(e) => update({ target_key_property: e.target.value })} />
                          </div>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex flex-wrap gap-3 text-xs">
                          <label className="flex items-center gap-1.5 text-slate-600">
                            Source Col:
                            <select className="rounded border border-slate-300 bg-slate-100 px-2 py-1 font-mono text-[11px]" value={rm.source_column} onChange={(e) => update({ source_column: e.target.value })}>
                              {(file?.columns || []).map((c) => <option key={c} value={c}>{c}</option>)}
                            </select>
                          </label>
                          <label className="flex items-center gap-1.5 text-slate-600">
                            Target Col:
                            <select className="rounded border border-slate-300 bg-slate-100 px-2 py-1 font-mono text-[11px]" value={rm.target_column} onChange={(e) => update({ target_column: e.target.value })}>
                              {(file?.columns || []).map((c) => <option key={c} value={c}>{c}</option>)}
                            </select>
                          </label>
                        </div>
                        <button onClick={() => setRelMappings(relMappings.filter((_, i) => i !== idx))} className="text-xs text-rose-600 hover:underline">Remove</button>
                      </div>
                    </div>
                  );
                })
              )}

              <div className="pt-2 flex justify-end">
                <button onClick={runImport} disabled={importing || !activeDbId} className="btn-primary text-sm px-6">
                  <Database className="h-4 w-4" />
                  {importing ? 'Importing into Database…' : 'Validate & Import Data'}
                </button>
              </div>
            </div>
          )}

          {/* Import Result */}
          {jobResult && (
            <div className="glass-card p-6 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                  {jobResult.failed_records === 0 ? (
                    <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                  ) : (
                    <AlertCircle className="h-5 w-5 text-amber-600" />
                  )}
                  Import Status: {jobResult.status}
                </div>
                <StatusBadge variant="green">{jobResult.progress_pct}%</StatusBadge>
              </div>
              <div className="h-2 w-full rounded-full bg-slate-200 overflow-hidden">
                <div className="h-full bg-gradient-to-r from-indigo-500 to-emerald-400 transition-all" style={{ width: `${jobResult.progress_pct}%` }} />
              </div>
              <div className="grid grid-cols-3 gap-3 text-xs">
                <div className="rounded-lg bg-slate-50 p-3 border border-slate-200">Total: <strong className="text-slate-900 font-mono">{jobResult.total_records}</strong></div>
                <div className="rounded-lg bg-emerald-50 p-3 border border-emerald-200">Succeeded: <strong className="text-emerald-700 font-mono">{jobResult.success_records}</strong></div>
                <div className="rounded-lg bg-rose-50 p-3 border border-rose-200">Failed: <strong className="text-rose-700 font-mono">{jobResult.failed_records}</strong></div>
              </div>
              {jobResult.errors?.length > 0 && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-mono text-rose-800 max-h-32 overflow-auto">
                  {jobResult.errors.map((e, i) => <div key={i}>{e}</div>)}
                </div>
              )}
            </div>
          )}
        </div>
      ) : (
        <div className="glass-card p-6 space-y-5 max-w-4xl">
          <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-900">
            <strong>Important:</strong> Binary Neo4j backup files (<span className="font-mono">.dump</span>, <span className="font-mono">.backup</span>) are NOT ordinary CSV uploads. Use the safe, supported Neo4j restoration commands below and then reconnect the restored database in GraphQuery AI.
          </div>
          {backupGuide && (
            <>
              <div>
                <h3 className="text-sm font-semibold text-slate-900 mb-2">Requirements</h3>
                <ul className="space-y-1.5 text-xs text-slate-700">
                  {backupGuide.requirements.map((r, i) => <li key={i}>• {r}</li>)}
                </ul>
              </div>
              <div className="space-y-3">
                <h3 className="text-sm font-semibold text-slate-900">Restoration Steps</h3>
                {backupGuide.commands.map((c) => (
                  <div key={c.step} className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                    <div className="text-xs font-semibold text-[#1d6996] mb-1.5">Step {c.step}: {c.title}</div>
                    <pre className="font-mono text-xs text-cyan-800 overflow-x-auto">{c.command}</pre>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      )}
    </Layout>
  );
}
