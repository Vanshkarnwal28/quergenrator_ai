import React, { useEffect, useState } from 'react';
import { BookOpen, Download, ExternalLink } from 'lucide-react';
import { Layout } from '../components/Layout';
import { StatusBadge } from '../components/StatusBadge';
import { useToast } from '../components/Toast';
import { api } from '../lib/api';

const SECTIONS = [
  {
    id: 'abstract',
    title: '1. Abstract',
    content:
      'Querying graph databases typically requires proficiency in Cypher, creating a barrier for non-technical domain experts. While Text-to-SQL has seen extensive literature, compact locally trainable Text-to-Cypher architectures remain underexplored compared to proprietary API prompting. We fine-tune FLAN-T5-Base (~250M parameters, encoder–decoder) on the public Neo4j Text2Cypher (2024v1) dataset using LoRA on a single free-tier NVIDIA Tesla T4 GPU. Mapping seven Cypher ASCII characters missing from T5’s SentencePiece vocabulary to reversible placeholder tokens enables 500/500 exact round-trip recovery. Validation loss decreases monotonically across LoRA ranks 16 (0.241), 32 (0.196), and 64 (0.162), with Rank 32 reaching 33.3% exact match on 600 held-out test queries (95% Wilson CI: 29.7%–37.2%). Separately, we fine-tune Qwen2.5-7B-Instruct with 4-bit QLoRA on MCP tool calling, improving unseen tool selection from 82.7% to 97.7%.',
  },
  {
    id: 'problem',
    title: '2. Research Problem',
    content:
      'Property graph databases like Neo4j express multi-hop relationships, node labels, edge directions, and property maps using Cypher symbols such as { }, <, ^, `, \\, and ~. Leading Text-to-Cypher systems depend on paid frontier APIs (GPT-4, GPT-4o, GPT-5-mini), introducing recurring token cost, external latency, vendor lock-in, and schema/data privacy risk. Organizations need compact, locally deployable Small Language Models (SLMs) fine-tuned for domain-specific query generation.',
  },
  {
    id: 'gap',
    title: '3. Research Gap',
    content:
      'Compared to Text-to-SQL benchmarks (Spider, BIRD), Text-to-Cypher has far fewer open datasets and fine-tuned SLM benchmarks. Most recent Cypher studies emphasize commercial LLM prompting or retrieval without training compact generative adapters under strict single-T4 hardware budgets. Our work systematically investigates SentencePiece OOV symbol repair, LoRA rank scaling (r ∈ {16, 32, 64}), and cross-family QLoRA feasibility on a single 15 GB GPU.',
  },
  {
    id: 'literature',
    title: '4. Literature Survey',
    table: {
      headers: ['Study', 'Task & Paradigm', 'Key Finding'],
      rows: [
        ['Ozsoy et al. (2024)', 'Text2Cypher; fine-tuning (incl. FLAN-T5-Base)', 'Fine-tuning improves Google-BLEU and exact match over untuned baselines.'],
        ['Chong et al. (2024)', 'Graph QA; embedding retrieval (TransKGQA)', '78% F1 via cosine similarity retrieval without training a generator.'],
        ['BMW AG Study (2026)', 'Text2Cypher; GPT-4 prompting vs. fine-tuning', '96.88% retrieval accuracy; relation interpretation remained top error.'],
        ['Nuutila (2025)', 'Text2Cypher; GPT-4o & GPT-5-mini prompting', 'High on schema-only queries; weaker on context-heavy domain queries.'],
        ['Ozsoy (2025)', 'Text2Cypher; schema filtering & data pruning', 'Filtering helps small models most; pruning roughly halves training cost.'],
        ['Li et al. (2023)', 'Text-to-SQL benchmark (BIRD)', 'T5-Base hits 11.54% execution accuracy vs GPT-4 (46.35%) & human (92.96%).'],
        ['This Work', 'Text2Cypher LoRA (1× T4) + 7B QLoRA MCP', 'Rank study (0.241→0.162); 0.333 EM at r=32; Qwen unseen tool 82.7%→97.7%.'],
      ],
    },
  },
  {
    id: 'methodology',
    title: '5. Proposed Methodology',
    content:
      'Pipeline: (1) Filter neo4j/text2cypher-2024v1 to ASCII-only examples; (2) Construct question-first prompts ("Translate to Cypher. Question: {q} Schema: {s}") so user intent is never truncated; (3) Filter examples exceeding 768 input tokens or 128 target tokens (no silent truncation); (4) Encode the 7 missing SentencePiece ASCII characters with reversible _u<code>_ placeholders; (5) Attach LoRA adapters to attention (q, k, v, o) and FFN (wi_0, wi_1, wo) projections in fp32; (6) Generate Cypher with 4-beam search and decode placeholders before execution.',
  },
  {
    id: 'dataset',
    title: '6. Dataset',
    content:
      'Neo4j Text2Cypher (2024v1, Apache-2.0) contains 44,387 question–schema–Cypher triples (39,554 train / 4,833 official test). After ASCII filtering: 39,511 train / 4,829 test. After enforcing 768-input / 128-target token limits: 21,351 training rows remain (46.0% excluded due to long schemas). From these, 12,000 examples are sampled for training (seed 42), 500 for validation, and 600 length-filtered official test rows for evaluation.',
  },
  {
    id: 'tokenizer',
    title: '7. Tokenizer Adaptation',
    table: {
      headers: ['Character', 'Name', 'ASCII Code', 'Reversible Placeholder'],
      rows: [
        ['<', 'Less-than sign', '60', '_u60_'],
        ['\\', 'Backslash', '92', '_u92_'],
        ['^', 'Caret', '94', '_u94_'],
        ['`', 'Backtick', '96', '_u96_'],
        ['{', 'Left curly brace', '123', '_u123_'],
        ['}', 'Right curly brace', '125', '_u125_'],
        ['~', 'Tilde', '126', '_u126_'],
      ],
    },
  },
  {
    id: 'lora',
    title: '8. LoRA Fine-Tuning (FLAN-T5-Base)',
    content:
      'Trained in fp32 (because T5 is numerically unstable in fp16 and Tesla T4 lacks native bf16) using AdamW (lr=3e-4, cosine schedule, 5% warmup, weight decay 0.01, effective batch 16, 750 steps / 1 epoch, dropout 0.05, α=64 fixed). Rank 32 (13.57M trainable params, 5.19%) trained in ~41.5 minutes (2489 s) on a single T4 GPU.',
  },
  {
    id: 'qlora',
    title: '9. Extended QLoRA Experiment (Qwen2.5-7B-Instruct)',
    content:
      'As a separate feasibility study on decoder-only 7B models, Qwen2.5-7B-Instruct was fine-tuned via Unsloth 4-bit QLoRA (r=32, α=64, 0 dropout, 80.7M trainable / 1.05%, 8-bit AdamW, lr=2e-4, effective batch 16, 166 steps, 151.5 min on T4) on the ToolRouter benchmark of 23 MCP tools (18 seen, 5 held out: add_observations, delete_relations, delete_task, move_file, search_files). Prompts used 5–9 distractor tools and assistant-only loss masking.',
  },
  {
    id: 'results',
    title: '10. Experimental Results',
    content:
      'FLAN-T5-Base LoRA: Validation loss drops steadily from r=16 (0.241, 6.78M params) → r=32 (0.196, 13.57M params) → r=64 (0.162, 27.13M params). Rank 32 reaches 33.3% exact match (200/600, 95% Wilson CI: 29.7%–37.2%); the accompanying r=64/α=128 notebook logs 44.3% exact match on 600 test rows. Qwen2.5-7B ToolRouter (separate task): Seen tool selection 82.7% → 95.4% (Valid JSON 94.7% → 99.6%, Exact Args 56.2% → 65.7%); Unseen tool selection 82.7% → 97.7% (Valid JSON 91.7% → 99.7%, Exact Args 58.3% → 67.3%).',
  },
  {
    id: 'limitations',
    title: '11. Limitations',
    content:
      'Five key threats to validity: (1) 46.0% of training rows were dropped by the 768/128 token filter; (2) single epoch, single seed, 12k subset (not fully converged); (3) exact string match underestimates semantically equivalent Cypher queries without live Neo4j execution accuracy; (4) synthetic/crowdsourced templates may share distributions across splits; (5) no direct zero-shot frontier LLM baseline was evaluated on the exact 600-row split.',
  },
  {
    id: 'future',
    title: '12. Future Work',
    content:
      'Future iterations include: measuring exact match for FLAN-T5 ranks 16 and 64 across multiple seeds, executing predicted queries against live Neo4j instances for execution accuracy, categorizing mismatch error types (wrong edge directions, labels, properties, syntax), applying schema filtering (Ozsoy 2025) to recover the 46% dropped long-schema rows, refining ToolRouter training data to lift exact argument accuracy beyond 67.3%, and benchmarking frontier prompted baselines directly.',
  },
];

export function ResearchPaperPage() {
  const toast = useToast();
  const [pdfAvailable, setPdfAvailable] = useState(false);

  useEffect(() => {
    api.get('/research/model-performance').then((d) => setPdfAvailable(d.paper_pdf_available)).catch(() => {});
  }, []);

  const downloadPdf = async () => {
    try {
      const blob = await api.get('/research/paper-pdf');
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'Fine_Tuning_SLMs_for_Domain_Specific_Query_Language.pdf';
      a.click();
      URL.revokeObjectURL(url);
      toast.success('Research paper PDF downloaded.');
    } catch (err) {
      toast.error(err.message);
    }
  };

  return (
    <Layout title="Research Paper" subtitle="Fine-Tuning Small Language Models for Domain-Specific Query Language">
      {/* Paper Header Card */}
      <div className="glass-card p-6 sm:p-8 mb-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-3xl">
            <StatusBadge variant="indigo">Research Foundation</StatusBadge>
            <h2 className="mt-3 text-2xl sm:text-3xl font-bold text-slate-900 leading-tight">
              Fine-Tuning Small Language Models for Domain-Specific Query Language
            </h2>
            <p className="mt-3 text-sm text-slate-700">
              Vansh Karnwal · Shivam Pandey · Varun Prakash Srivastava · Dr. Ruchi Holker
            </p>
            <p className="text-xs text-slate-500 mt-1">
              Department of Computer Science and Engineering (AI / AIML), KIET Deemed to be University, Ghaziabad, Uttar Pradesh, India
            </p>
          </div>
          <div className="flex flex-col gap-2">
            {pdfAvailable && (
              <button onClick={downloadPdf} className="btn-primary text-xs">
                <Download className="h-4 w-4" /> Download Paper PDF
              </button>
            )}
            <a href="https://github.com/Yashcodes07/ToolRouter" target="_blank" rel="noreferrer" className="btn-secondary text-xs">
              <ExternalLink className="h-3.5 w-3.5" /> ToolRouter Repo
            </a>
          </div>
        </div>
      </div>

      {/* Sections */}
      <div className="grid lg:grid-cols-12 gap-6">
        <aside className="hidden lg:block lg:col-span-3">
          <div className="glass-panel p-4 sticky top-24 space-y-1">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-2 flex items-center gap-1.5">
              <BookOpen className="h-3.5 w-3.5" /> Contents
            </div>
            {SECTIONS.map((s) => (
              <a key={s.id} href={`#${s.id}`} className="block rounded-lg px-2.5 py-1.5 text-xs text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition">
                {s.title}
              </a>
            ))}
          </div>
        </aside>

        <div className="lg:col-span-9 space-y-5">
          {SECTIONS.map((s) => (
            <section key={s.id} id={s.id} className="glass-panel p-6 scroll-mt-24">
              <h3 className="text-base font-semibold text-slate-900 mb-3">{s.title}</h3>
              {s.content && <p className="text-sm text-slate-700 leading-relaxed">{s.content}</p>}
              {s.table && (
                <div className="overflow-x-auto rounded-xl border border-slate-200 mt-2">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-100 text-slate-600 border-b border-slate-200">
                      <tr>
                        {s.table.headers.map((h) => <th key={h} className="px-4 py-2.5 font-semibold">{h}</th>)}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {s.table.rows.map((row, idx) => (
                        <tr key={idx} className="hover:bg-slate-50">
                          {row.map((cell, ci) => (
                            <td key={ci} className={`px-4 py-2.5 ${ci === 3 || ci === 2 ? 'font-mono text-cyan-700' : 'text-slate-700'}`}>
                              {cell}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          ))}
        </div>
      </div>
    </Layout>
  );
}
