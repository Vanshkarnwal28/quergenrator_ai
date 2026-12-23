import React, { useState } from 'react';
import { ArrowLeftRight, CheckCircle2, Cpu, RefreshCw, Terminal } from 'lucide-react';
import { Layout } from '../components/Layout';
import { StatusBadge } from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../components/Toast';
import { api } from '../lib/api';

export function ModelInfoPage() {
  const { modelStatus, refreshModelStatus, user } = useAuth();
  const toast = useToast();
  const [sampleText, setSampleText] = useState("MATCH (p:Person {name: 'Tom Hanks'})-[r:`ACTED_IN`]->(m:Movie) WHERE m.title =~ '^Cast\\\\.*' AND m.rating < 9 RETURN p, m");
  const [tokPreview, setTokPreview] = useState(null);
  const [loadingModel, setLoadingModel] = useState(false);

  const flan = modelStatus?.flan_t5;
  const qwen = modelStatus?.qwen_toolrouter;
  const canLoad = user?.role === 'Company Admin' || user?.role === 'Database Administrator';

  const runTokenizer = async () => {
    try {
      const res = await api.post('/ai/tokenizer-preview', { text: sampleText });
      setTokPreview(res);
    } catch (err) {
      toast.error(err.message);
    }
  };

  const tryLoadAdapter = async () => {
    setLoadingModel(true);
    try {
      const res = await api.post('/ai/load-model');
      await refreshModelStatus();
      if (res.loaded) toast.success(res.message);
      else toast.error(res.message);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoadingModel(false);
    }
  };

  return (
    <Layout title="Model Information" subtitle="FLAN-T5-Base LoRA integration status, tokenizer adaptation, and optional Qwen2.5-7B module.">
      <div className="grid lg:grid-cols-2 gap-6 mb-6">
        {/* FLAN-T5 Card */}
        <div className="glass-card p-6 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                <Cpu className="h-5 w-5 text-[#1d6996]" />
                FLAN-T5-Base LoRA (Text-to-Cypher)
              </h2>
              <p className="text-xs text-slate-600 mt-0.5">Primary research model integrated into the AI Playground pipeline</p>
            </div>
            <StatusBadge variant={flan?.adapter_loaded ? 'green' : 'amber'} dot>
              {flan?.adapter_loaded ? 'Adapter Loaded' : 'Not Loaded'}
            </StatusBadge>
          </div>

          <div className="grid sm:grid-cols-2 gap-2.5 text-xs">
            {[
              ['Base Model', flan?.model_name || 'google/flan-t5-base'],
              ['Parameters', flan?.parameters || '~250M base'],
              ['Dataset', flan?.dataset || 'neo4j/text2cypher-2024v1'],
              ['Beam Search', `${flan?.num_beams || 4} beams · max ${flan?.max_target_len || 128} tokens`],
              ['ML Stack Installed', flan?.ml_packages_installed ? 'Yes (PyTorch + PEFT)' : 'No (API-only env)'],
              ['Adapter Configured', flan?.adapter_configured ? (flan?.adapter_path || flan?.hf_repo) : 'Not set in .env'],
              ['Loaded LoRA Config', flan?.adapter_config ? `r=${flan.adapter_config.r}, α=${flan.adapter_config.lora_alpha}, drop=${flan.adapter_config.lora_dropout} (peft ${flan.adapter_config.peft_version})` : '—'],
              ['Compute Device', flan?.device || 'unavailable'],
            ].map(([k, v]) => (
              <div key={k} className="rounded-lg border border-slate-200 bg-slate-50 p-2.5">
                <div className="text-[10px] text-slate-500">{k}</div>
                <div className="font-mono text-[11px] text-slate-800 mt-0.5 break-all">{v}</div>
              </div>
            ))}
          </div>

          {flan?.load_error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
              {flan.load_error}
            </div>
          )}

          {canLoad && (
            <button onClick={tryLoadAdapter} disabled={loadingModel} className="btn-primary text-xs">
              <RefreshCw className={`h-3.5 w-3.5 ${loadingModel ? 'animate-spin' : ''}`} />
              {loadingModel ? 'Loading Adapter…' : 'Attempt Load FLAN-T5 Adapter'}
            </button>
          )}
        </div>

        {/* Qwen Card */}
        <div className="glass-card p-6 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Qwen2.5-7B-Instruct QLoRA</h2>
              <p className="text-xs text-slate-600 mt-0.5">Separate optional MCP Tool Calling experiment (NOT Text-to-Cypher)</p>
            </div>
            <StatusBadge variant={qwen?.adapter_loaded ? 'green' : 'slate'} dot>
              {qwen?.adapter_loaded ? 'Loaded' : 'Optional Module'}
            </StatusBadge>
          </div>
          <div className="grid sm:grid-cols-2 gap-2.5 text-xs">
            {[
              ['Base Model', qwen?.model_name || 'unsloth/Qwen2.5-7B-Instruct-bnb-4bit'],
              ['Architecture', qwen?.architecture || 'Decoder-only (~7.7B)'],
              ['Method', '4-bit QLoRA (Unsloth), r=32, α=64'],
              ['Reference Hub Adapter', qwen?.reference_hub_adapter || 'Yashcodes07/toolrouter-qwen2.5-7b-lora-v2-r32-lr2e-4'],
              ['Dataset Repo', qwen?.dataset_repo || 'Yashcodes07/toolrouter-mcp-calls-v2'],
              ['Seen Tools', `${qwen?.seen_tools_count || 18} tools`],
              ['Held-out Unseen Tools', `${qwen?.unseen_tools_count || 5} tools`],
            ].map(([k, v]) => (
              <div key={k} className="rounded-lg border border-slate-200 bg-slate-50 p-2.5">
                <div className="text-[10px] text-slate-500">{k}</div>
                <div className="font-mono text-[11px] text-slate-800 mt-0.5 break-all">{v}</div>
              </div>
            ))}
          </div>
          <div className="text-[11px] text-slate-600 rounded-lg border border-slate-200 bg-slate-50 p-3">
            Held-out unseen tools: <span className="font-mono text-cyan-700">{(qwen?.held_out_tools || []).join(', ')}</span>
          </div>
        </div>
      </div>

      {/* Interactive Reversible Tokenizer Tester */}
      <div className="glass-card p-6 mb-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-semibold text-slate-900 flex items-center gap-2">
              <ArrowLeftRight className="h-4 w-4 text-cyan-700" />
              Interactive 7-Character Reversible Tokenizer Tester
            </h3>
            <p className="text-xs text-slate-600 mt-0.5">
              Tests the exact placeholder logic from <span className="font-mono">flan_t5_base_text2cypher_lora-3.ipynb</span> (500/500 round-trip exact recovery).
            </p>
          </div>
          <button onClick={runTokenizer} className="btn-primary text-xs">Test Encode / Decode</button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-7 gap-2">
          {(flan?.placeholder_chars || []).map((c) => (
            <div key={c.placeholder} className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-center">
              <div className="font-mono text-lg font-bold text-cyan-700">{c.char}</div>
              <div className="font-mono text-[10px] text-[#1d6996]">{c.placeholder}</div>
              <div className="text-[9px] text-slate-500 mt-0.5">ASCII {c.ascii}</div>
            </div>
          ))}
        </div>

        <textarea
          rows={2}
          className="input-field font-mono text-xs"
          value={sampleText}
          onChange={(e) => setSampleText(e.target.value)}
        />

        {tokPreview && (
          <div className="grid md:grid-cols-2 gap-4">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-[#1d6996] mb-1.5">
                Encoded for FLAN-T5 ({tokPreview.total_replaced} replacements)
              </div>
              <pre className="font-mono text-xs text-amber-900 whitespace-pre-wrap break-words">{tokPreview.encoded}</pre>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-emerald-700">Decoded / Restored</span>
                <StatusBadge variant={tokPreview.round_trip_exact ? 'green' : 'red'}>
                  {tokPreview.round_trip_exact ? 'Exact Round-Trip ✓' : 'Mismatch'}
                </StatusBadge>
              </div>
              <pre className="font-mono text-xs text-emerald-800 whitespace-pre-wrap break-words">{tokPreview.decoded}</pre>
            </div>
          </div>
        )}
      </div>

      {/* Adapter Setup Instructions */}
      <div className="glass-panel p-6">
        <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2 mb-3">
          <Terminal className="h-4 w-4 text-[#1d6996]" />
          Supplying Your Trained FLAN-T5-Base LoRA Adapter
        </h3>
        <ol className="space-y-2 text-xs text-slate-700 leading-relaxed">
          {(flan?.setup_instructions || []).map((step, i) => (
            <li key={i} className="flex items-start gap-2">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0 mt-0.5" />
              <span>{step}</span>
            </li>
          ))}
        </ol>
      </div>
    </Layout>
  );
}
