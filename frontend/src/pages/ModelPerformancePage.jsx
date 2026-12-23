import React, { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertTriangle, Cpu, Wrench } from 'lucide-react';
import { Layout } from '../components/Layout';
import { StatusBadge } from '../components/StatusBadge';
import { api } from '../lib/api';

const TOOLTIP_STYLE = {
  backgroundColor: '#ffffff',
  border: '1px solid #e2e8f0',
  borderRadius: '10px',
  fontSize: '12px',
  color: '#0f172a',
};

export function ModelPerformancePage() {
  const [data, setData] = useState(null);

  useEffect(() => {
    api.get('/research/model-performance').then(setData).catch(() => {});
  }, []);

  if (!data) {
    return (
      <Layout title="Model Performance" subtitle="Loading research benchmark metrics…">
        <div className="glass-panel p-12 text-center text-sm text-slate-600">Loading charts…</div>
      </Layout>
    );
  }

  const flan = data.flan_t5_lora;
  const qwen = data.qwen_qlora_toolrouter;
  const seenComp = qwen.comparison.filter((c) => c.split.startsWith('Seen'));
  const unseenComp = qwen.comparison.filter((c) => c.split.startsWith('Unseen'));

  return (
    <Layout
      title="Model Performance Dashboard"
      subtitle="Published offline research experiment results — clearly separated between FLAN-T5 Text-to-Cypher and Qwen2.5 MCP Tool Calling."
    >
      {/* Clear Disclaimer */}
      <div className="mb-6 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-900 flex items-center gap-2.5">
        <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0" />
        <span>{data.disclaimer}</span>
      </div>

      {/* Section 1: FLAN-T5-Base LoRA */}
      <div className="mb-8">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
            <Cpu className="h-5 w-5 text-[#1d6996]" />
            FLAN-T5-Base LoRA Experiments (Text-to-Cypher)
          </h2>
          <StatusBadge variant="indigo">neo4j/text2cypher-2024v1 · 12k train / 500 val / 600 test</StatusBadge>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-5">
          <div className="glass-panel p-4">
            <div className="text-xs text-slate-600">Rank 16 Val Loss (@750)</div>
            <div className="text-2xl font-bold font-mono text-sky-700 mt-1">0.241</div>
            <div className="text-[11px] text-slate-500 mt-0.5">6.78M trainable (2.67%)</div>
          </div>
          <div className="glass-panel p-4">
            <div className="text-xs text-slate-600">Rank 32 Val Loss (@750)</div>
            <div className="text-2xl font-bold font-mono text-[#1d6996] mt-1">0.196</div>
            <div className="text-[11px] text-slate-500 mt-0.5">13.57M trainable (5.19%)</div>
          </div>
          <div className="glass-panel p-4">
            <div className="text-xs text-slate-600">Rank 64 Val Loss (@750)</div>
            <div className="text-2xl font-bold font-mono text-[#1d6996] mt-1">0.162</div>
            <div className="text-[11px] text-slate-500 mt-0.5">27.13M trainable (9.88%)</div>
          </div>
          <div className="glass-panel p-4 border-emerald-200">
            <div className="text-xs text-slate-600">Rank 32 Exact Match (Paper)</div>
            <div className="text-2xl font-bold font-mono text-emerald-600 mt-1">33.3%</div>
            <div className="text-[11px] text-slate-500 mt-0.5">200/600 · CI: 29.7%–37.2%</div>
          </div>
        </div>

        <div className="grid lg:grid-cols-2 gap-5 mb-5">
          {/* Validation Loss Curve */}
          <div className="glass-card p-5">
            <h3 className="text-sm font-semibold text-slate-900 mb-1">Validation Loss by Optimizer Step</h3>
            <p className="text-xs text-slate-500 mb-4">Ranks 16, 32, and 64 (α=64 fixed, dropout=0.05, lr=3e-4, fp32)</p>
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={flan.loss_curve}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="step" stroke="#64748b" fontSize={12} />
                  <YAxis stroke="#64748b" fontSize={12} domain={[0.12, 0.45]} />
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Line type="monotone" dataKey="r16" name="Rank 16" stroke="#38bdf8" strokeWidth={2.5} dot={{ r: 4 }} />
                  <Line type="monotone" dataKey="r32" name="Rank 32" stroke="#818cf8" strokeWidth={2.5} dot={{ r: 4 }} />
                  <Line type="monotone" dataKey="r64" name="Rank 64" stroke="#c084fc" strokeWidth={2.5} dot={{ r: 4 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Trainable Parameter Comparison */}
          <div className="glass-card p-5">
            <h3 className="text-sm font-semibold text-slate-900 mb-1">Trainable Parameters (Millions) vs LoRA Rank</h3>
            <p className="text-xs text-slate-500 mb-4">Diminishing loss reductions with doubling rank capacity</p>
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={flan.ranks.map((r) => ({ rank: `r=${r.rank}`, paramsM: +(r.trainable_params / 1e6).toFixed(2), pct: r.trainable_pct }))}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="rank" stroke="#64748b" fontSize={12} />
                  <YAxis stroke="#64748b" fontSize={12} />
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <Bar dataKey="paramsM" name="Trainable Params (M)" fill="#6366f1" radius={[8, 8, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>

        <div className="glass-panel p-4 text-xs text-slate-600 mb-5">
          <strong className="text-slate-800">Notebook Note:</strong> The uploaded <span className="font-mono text-[#1d6996]">flan_t5_base_text2cypher_lora-3.ipynb</span> notebook (r=64, α=128) recorded <strong className="text-emerald-700">44.3% exact match</strong> (0.443) on 600 test queries in 2583.76 s (4.64 samples/s, overall train loss 1.9589). The published paper reports the Rank-32 baseline exact match of <strong className="text-slate-900">33.3%</strong> (200/600).
        </div>

        {flan.sample_predictions?.length > 0 && (
          <div className="glass-card p-5 overflow-x-auto">
            <h3 className="text-sm font-semibold text-slate-900 mb-1">Qualitative Evaluation Samples (flan_t5_base_text2cypher_lora-3.ipynb, Cell 18)</h3>
            <p className="text-xs text-slate-500 mb-3">Actual Gold vs Predicted Cypher examples printed by the r=64 notebook run</p>
            <table className="w-full text-xs text-left">
              <thead className="border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="py-2 pr-3">Question</th>
                  <th className="py-2 px-3">Gold / Predicted Cypher</th>
                  <th className="py-2 pl-3 whitespace-nowrap">Result</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {flan.sample_predictions.map((ex, i) => (
                  <tr key={i} className="align-top">
                    <td className="py-3 pr-3 text-slate-700 max-w-xs">{ex.question}</td>
                    <td className="py-3 px-3 font-mono text-[11px] space-y-1">
                      <div className="text-emerald-700"><span className="text-slate-500">GOLD:</span> {ex.gold}</div>
                      <div className={ex.match ? 'text-emerald-800' : 'text-amber-900'}><span className="text-slate-500">PRED:</span> {ex.pred}</div>
                    </td>
                    <td className="py-3 pl-3 whitespace-nowrap">
                      <StatusBadge variant={ex.match ? 'green' : 'amber'}>{ex.category}</StatusBadge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Section 2: Separate Qwen2.5-7B-Instruct QLoRA Experiment */}
      <div className="pt-6 border-t border-slate-200">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <Wrench className="h-5 w-5 text-cyan-700" />
              Qwen2.5-7B-Instruct QLoRA (Separate MCP Tool Calling Experiment)
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">Not responsible for FLAN-T5 Text-to-Cypher scores — evaluated on 23 MCP tools (18 seen, 5 held out)</p>
          </div>
          <StatusBadge variant="cyan">4-bit QLoRA · Unsloth · r=32</StatusBadge>
        </div>

        <div className="grid lg:grid-cols-2 gap-5 mb-5">
          <div className="glass-card p-5">
            <h3 className="text-sm font-semibold text-slate-900 mb-1">Unseen Tools (n=300) — Base vs QLoRA Tuned</h3>
            <p className="text-xs text-slate-500 mb-4">Correct tool selection improved 82.7% → 97.7%; exact args 58.3% → 67.3%</p>
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={unseenComp}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="metric" stroke="#64748b" fontSize={12} />
                  <YAxis stroke="#64748b" fontSize={12} domain={[0, 100]} />
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Bar dataKey="base" name="Base Qwen2.5-7B (%)" fill="#475569" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="tuned" name="QLoRA Tuned (%)" fill="#22d3ee" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="glass-card p-5">
            <h3 className="text-sm font-semibold text-slate-900 mb-1">Seen Tools (n=283) — Base vs QLoRA Tuned</h3>
            <p className="text-xs text-slate-500 mb-4">Correct tool selection improved 82.7% → 95.4%; valid JSON 94.7% → 99.6%</p>
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={seenComp}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="metric" stroke="#64748b" fontSize={12} />
                  <YAxis stroke="#64748b" fontSize={12} domain={[0, 100]} />
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Bar dataKey="base" name="Base Qwen2.5-7B (%)" fill="#475569" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="tuned" name="QLoRA Tuned (%)" fill="#818cf8" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>

        {/* Qwen Training Dynamics + Per-Tool Breakdown (from notebooks) */}
        <div className="grid lg:grid-cols-2 gap-5 mb-5">
          <div className="glass-card p-5">
            <h3 className="text-sm font-semibold text-slate-900 mb-1">Qwen2.5-7B QLoRA Training & Val Loss (v2-r32-lr2e-4)</h3>
            <p className="text-xs text-slate-500 mb-4">Response-token-only loss over 166 steps (2,643 examples, 151.5 min on T4)</p>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={qwen.loss_curve}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="step" stroke="#64748b" fontSize={12} />
                  <YAxis stroke="#64748b" fontSize={12} domain={[0.04, 0.11]} />
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Line type="monotone" dataKey="train" name="Train Loss" stroke="#22d3ee" strokeWidth={2.5} dot={{ r: 4 }} />
                  <Line type="monotone" dataKey="val" name="Validation Loss" stroke="#a78bfa" strokeWidth={2.5} dot={{ r: 4 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="glass-card p-5">
            <h3 className="text-sm font-semibold text-slate-900 mb-1">Per-Tool Accuracy — 5 Held-Out Unseen Tools</h3>
            <p className="text-xs text-slate-500 mb-4">From toolrouter_eval_adapter-3.ipynb (n=300)</p>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={qwen.unseen_per_tool} layout="vertical" margin={{ left: 20 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis type="number" stroke="#64748b" fontSize={11} domain={[0, 100]} />
                  <YAxis type="category" dataKey="tool" stroke="#475569" fontSize={11} width={115} />
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                  <Bar dataKey="tool_ok" name="Tool Selection (%)" fill="#22d3ee" radius={[0, 5, 5, 0]} />
                  <Bar dataKey="args_exact" name="Exact Args (%)" fill="#6366f1" radius={[0, 5, 5, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>

        {/* Seen 18 tools breakdown */}
        <div className="glass-card p-5 mb-5">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Per-Tool Accuracy — 18 Seen Tools (toolrouter_eval_adapter-3.ipynb)</h3>
              <p className="text-xs text-slate-500">v2-r32-lr2e-4 · test_seen (n=283) · Hub: <span className="font-mono text-cyan-700">{qwen.hub_adapter_repo}</span></p>
            </div>
            {qwen.v1_smoke_run && (
              <StatusBadge variant="slate">v1 smoke (r=16, n=16): {qwen.v1_smoke_run.test_unseen_n16.tool_correct}% unseen tool</StatusBadge>
            )}
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={qwen.seen_per_tool}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="tool" stroke="#64748b" fontSize={9} angle={-35} textAnchor="end" height={68} interval={0} />
                <YAxis stroke="#64748b" fontSize={11} domain={[0, 100]} />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Bar dataKey="tool_ok" name="Tool Selection (%)" fill="#818cf8" radius={[4, 4, 0, 0]} />
                <Bar dataKey="args_exact" name="Exact Args (%)" fill="#34d399" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Architecture & Training Comparison Table (Paper Table IV) */}
        <div className="glass-card p-5 overflow-x-auto">
          <h3 className="text-sm font-semibold text-slate-900 mb-3">Training Configuration Comparison (Paper Table IV)</h3>
          <table className="w-full text-xs text-left">
            <thead className="border-b border-slate-200 text-slate-600">
              <tr>
                <th className="py-2.5 pr-4">Configuration</th>
                <th className="py-2.5 px-4 text-[#1d6996]">FLAN-T5-Base (Text-to-Cypher)</th>
                <th className="py-2.5 pl-4 text-cyan-700">Qwen2.5-7B-Instruct (MCP Tool Calling)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {data.model_config_comparison.map((row) => (
                <tr key={row.field}>
                  <td className="py-2 pr-4 font-medium text-slate-700">{row.field}</td>
                  <td className="py-2 px-4 font-mono text-slate-800">{row.flan_t5}</td>
                  <td className="py-2 pl-4 font-mono text-slate-800">{row.qwen}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </Layout>
  );
}
