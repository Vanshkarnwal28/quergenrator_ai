"""Research paper metrics & PDF download endpoints.

All metrics are preserved faithfully from:
  - FINAL_RESEARCH_PAPER.pdf ("Fine-Tuning Small Language Models for Domain-Specific Query Language")
  - flan_t5_base_text2cypher_lora-3.ipynb (r=64 training & test evaluation logs)
  - toolrouter_qlora_train_eval_2-2.ipynb & toolrouter_eval_adapter-3.ipynb (Qwen2.5-7B QLoRA v2-r32-lr2e-4)

These are explicitly labeled as research experiment results, NOT live platform accuracy.
"""
from __future__ import annotations

from pathlib import Path

from fastapi import APIRouter, HTTPException
from fastapi.responses import FileResponse

from app.core.config import get_settings
from app.services.cypher_tokenizer import CHAR_METADATA

router = APIRouter(prefix="/research", tags=["Research & Benchmarks"])

MODEL_PERFORMANCE_DATA = {
    "disclaimer": "All figures below are reported offline research experiment results from the published paper and accompanying training notebooks, NOT live production platform accuracy.",
    "paper": {
        "title": "Fine-Tuning Small Language Models for Domain-Specific Query Language",
        "authors": [
            {"name": "Vansh Karnwal", "role": "Department of CSE (AI), KIET Deemed to be University"},
            {"name": "Shivam Pandey", "role": "Department of CSE (AI), KIET Deemed to be University"},
            {"name": "Varun Prakash Srivastava", "role": "Department of CSE (AI), KIET Deemed to be University"},
            {"name": "Dr. Ruchi Holker", "role": "Assistant Professor, CSE (AIML), KIET Deemed to be University"},
        ],
        "dataset": "neo4j/text2cypher-2024v1 (Apache-2.0)",
        "total_dataset_rows": 44387,
        "train_split_full": 39554,
        "test_split_full": 4833,
        "ascii_filtered_train": 39511,
        "ascii_filtered_test": 4829,
        "length_filtered_train": 21351,
        "train_used": 12000,
        "val_used": 500,
        "test_eval_used": 600,
        "hardware": "NVIDIA Tesla T4 (15 GB, Google Colab free tier)",
        "code_repo": "https://github.com/Yashcodes07/ToolRouter",
    },
    "flan_t5_lora": {
        "model": "google/flan-t5-base",
        "architecture": "Encoder-Decoder (12 enc + 12 dec layers, d_model=768, d_ff=2048)",
        "task": "Text-to-Cypher Generation",
        "precision": "fp32 (T5 half-precision instability on T4)",
        "target_modules": ["q", "k", "v", "o", "wi_0", "wi_1", "wo"],
        "learning_rate": "3e-4 (cosine, 5% warmup, weight decay 0.01)",
        "effective_batch_size": 16,
        "epochs": 1,
        "optimizer_steps": 750,
        "num_beams": 4,
        "seed": 42,
        "ranks": [
            {"rank": 16, "alpha": 64, "scaling": 4, "trainable_params": 6782976, "total_params": 254360832, "trainable_pct": 2.67, "loss_200": 0.421, "loss_400": 0.283, "loss_600": 0.245, "loss_750": 0.241},
            {"rank": 32, "alpha": 64, "scaling": 2, "trainable_params": 13565952, "total_params": 261143808, "trainable_pct": 5.19, "loss_200": 0.343, "loss_400": 0.229, "loss_600": 0.201, "loss_750": 0.196, "exact_match_paper": 33.3, "wilson_ci_95": "29.7% – 37.2%"},
            {"rank": 64, "alpha": 64, "scaling": 1, "trainable_params": 27131904, "total_params": 274709760, "trainable_pct": 9.88, "loss_200": 0.284, "loss_400": 0.190, "loss_600": 0.166, "loss_750": 0.162, "exact_match_notebook": 44.3, "notebook_note": "Uploaded r=64, alpha=128 notebook (flan_t5_base_text2cypher_lora-3.ipynb) logs 0.443 EM on 600 test rows (2583.76s)."},
        ],
        "loss_curve": [
            {"step": 200, "r16": 0.421, "r32": 0.343, "r64": 0.284, "r64_train": 1.746},
            {"step": 400, "r16": 0.283, "r32": 0.229, "r64": 0.190, "r64_train": 1.021},
            {"step": 600, "r16": 0.245, "r32": 0.201, "r64": 0.166, "r64_train": 0.925},
            {"step": 750, "r16": 0.241, "r32": 0.196, "r64": 0.162, "r64_train": 0.941},
        ],
        "exact_match_r32_paper": 33.3,
        "exact_match_r32_count": "200 / 600",
        "exact_match_r32_ci": "29.7% – 37.2%",
        "exact_match_r64_notebook": 44.3,
        "r64_notebook_metrics": {
            "lora_r": 64,
            "lora_alpha": 128,
            "trainable_params": 27131904,
            "total_params": 274709760,
            "trainable_pct": 9.8766,
            "train_runtime_sec": 2583.76,
            "train_samples_per_second": 4.644,
            "train_loss_overall": 1.9589,
            "exact_match_600": 0.443,
        },
        "sample_predictions": [
            {
                "question": "Fetch the Topic where label ends with Ca!",
                "gold": "MATCH (n:Topic) WHERE n.label =~'Ca.*' RETURN n",
                "pred": "MATCH (n:Topic) WHERE n.label =~'Ca' RETURN n",
                "match": False,
                "category": "Regex wildcard omitted",
            },
            {
                "question": "Fetch the distinct values of the last_name from Author where either affiliation is Nice - Sophia Antipolis or last_name is not null!",
                "gold": "MATCH (n:Author) WHERE n.affiliation = 'Nice - Sophia Antipolis' OR n.last_name IS NOT NULL RETURN DISTINCT n.last_name AS last_name",
                "pred": "MATCH (n:Author) WHERE n.affiliation = 'Nice - Sophia Antipolis' OR n.last_name IS NOT NULL RETURN DISTINCT n.last_name AS last_name",
                "match": True,
                "category": "Exact match",
            },
            {
                "question": "List the names of three characters who have a book1BetweennessCentrality of 0.",
                "gold": "MATCH (c:Character) WHERE c.book1BetweennessCentrality = 0.0 RETURN c.name LIMIT 3",
                "pred": "MATCH (c:Character) WHERE c.book1BetweennessCentrality = 0 RETURN c.name",
                "match": False,
                "category": "Missing LIMIT 3 & float format",
            },
            {
                "question": "Are there any nodes that are connected with Categories where category_id is 088fbf884bd7c6533956a45531b362b7 and share a common property with Report, for which report_no equals SPbU-IP-00-03?",
                "gold": "MATCH (a:Categories{category_id:'088fbf884bd7c6533956a45531b362b7'})-[r]->(n), (d:Report{report_no:'SPbU-IP-00-03'}) WHERE ANY(key in keys(n) WHERE n[key] = d[key]) RETURN n",
                "pred": "MATCH (a:Categories{category_id:'088fbf884bd7c6533956a45531b362b7'}), (b:Report{report_no:'SPbU-IP-00-03'}) WHERE ANY(key in keys(a) WHERE a[key] = b[key]) RETURN b",
                "match": False,
                "category": "Missing 1-hop relationship",
            },
            {
                "question": "\"who's your daddy\"",
                "gold": "MATCH (child:Person)-[:FOLLOWS]->(parent:Person) RETURN child.name AS ChildName, parent.name AS ParentName",
                "pred": "MATCH (p:Person)-[:ACTED_IN]->(m:Movie) RETURN p.name",
                "match": False,
                "category": "Ambiguous / noisy prompt",
            },
        ],
        "tokenizer_round_trip": "500 / 500 (100%)",
        "missing_characters": CHAR_METADATA,
    },
    "qwen_qlora_toolrouter": {
        "model": "unsloth/Qwen2.5-7B-Instruct-bnb-4bit",
        "architecture": "Decoder-only Transformer (~7.7B params)",
        "task": "MCP Tool Calling (Separate Experiment from Text-to-Cypher)",
        "method": "4-bit QLoRA via Unsloth (r=32, alpha=64, 0 dropout, fp16, 8-bit AdamW)",
        "trainable_params": 80740352,
        "total_params": 7696356864,
        "trainable_pct": 1.05,
        "train_examples": 2643,
        "val_examples": 150,
        "optimizer_steps": 166,
        "training_time_min": 151.5,
        "learning_rate": "2e-4 (cosine, 8 warmup steps, weight decay 0.01)",
        "seed": 3407,
        "hub_adapter_repo": "Yashcodes07/toolrouter-qwen2.5-7b-lora-v2-r32-lr2e-4",
        "dataset_repo_v2": "Yashcodes07/toolrouter-mcp-calls-v2",
        "dataset_repo_v1": "Yashcodes07/toolrouter-mcp-calls",
        "v1_smoke_run": {
            "run_name": "run1-r16-lr2e-4",
            "lora_r": 16,
            "lora_alpha": 32,
            "train_examples": 2180,
            "steps": 20,
            "trainable_params": 40370176,
            "trainable_pct": 0.5273,
            "test_seen_n16": {"json_valid": 93.8, "tool_correct": 87.5, "schema_valid": 87.5, "args_exact": 43.8},
            "test_unseen_n16": {"json_valid": 100.0, "tool_correct": 100.0, "schema_valid": 100.0, "args_exact": 75.0},
        },
        "loss_curve": [
            {"step": 50, "train": 0.0961, "val": 0.0534},
            {"step": 100, "train": 0.0744, "val": 0.0563},
            {"step": 150, "train": 0.0741, "val": 0.0493},
            {"step": 166, "train": 0.0744, "val": 0.0490},
        ],
        "comparison": [
            {
                "split": "Seen Tools (n=283)",
                "metric": "Valid JSON",
                "base": 94.7,
                "tuned": 99.6,
            },
            {
                "split": "Seen Tools (n=283)",
                "metric": "Correct Tool",
                "base": 82.7,
                "tuned": 95.4,
            },
            {
                "split": "Seen Tools (n=283)",
                "metric": "Schema Valid",
                "base": 82.7,
                "tuned": 95.4,
                "note": "95.4% in eval notebook output; paper Table V marks 'n/r'.",
            },
            {
                "split": "Seen Tools (n=283)",
                "metric": "Exact Args",
                "base": 56.2,
                "tuned": 65.7,
            },
            {
                "split": "Unseen Tools (n=300)",
                "metric": "Valid JSON",
                "base": 91.7,
                "tuned": 99.7,
            },
            {
                "split": "Unseen Tools (n=300)",
                "metric": "Correct Tool",
                "base": 82.7,
                "tuned": 97.7,
            },
            {
                "split": "Unseen Tools (n=300)",
                "metric": "Schema Valid",
                "base": 82.7,
                "tuned": 97.7,
                "note": "97.7% in eval notebook output; paper Table V marks 'n/r'.",
            },
            {
                "split": "Unseen Tools (n=300)",
                "metric": "Exact Args",
                "base": 58.3,
                "tuned": 67.3,
            },
        ],
        "unseen_per_tool": [
            {"tool": "add_observations", "tool_ok": 93, "args_exact": 57},
            {"tool": "delete_relations", "tool_ok": 98, "args_exact": 55},
            {"tool": "delete_task", "tool_ok": 98, "args_exact": 85},
            {"tool": "move_file", "tool_ok": 98, "args_exact": 92},
            {"tool": "search_files", "tool_ok": 100, "args_exact": 48},
        ],
        "seen_per_tool": [
            {"tool": "add_task", "tool_ok": 100, "args_exact": 83},
            {"tool": "complete_task", "tool_ok": 95, "args_exact": 62},
            {"tool": "create_directory", "tool_ok": 100, "args_exact": 47},
            {"tool": "create_entities", "tool_ok": 100, "args_exact": 20},
            {"tool": "create_relations", "tool_ok": 95, "args_exact": 42},
            {"tool": "delete_entities", "tool_ok": 100, "args_exact": 100},
            {"tool": "delete_observations", "tool_ok": 92, "args_exact": 77},
            {"tool": "directory_tree", "tool_ok": 76, "args_exact": 48},
            {"tool": "edit_file", "tool_ok": 100, "args_exact": 69},
            {"tool": "get_file_info", "tool_ok": 100, "args_exact": 90},
            {"tool": "list_directory", "tool_ok": 94, "args_exact": 61},
            {"tool": "list_tasks", "tool_ok": 100, "args_exact": 67},
            {"tool": "open_nodes", "tool_ok": 100, "args_exact": 100},
            {"tool": "read_multiple_files", "tool_ok": 100, "args_exact": 100},
            {"tool": "read_text_file", "tool_ok": 100, "args_exact": 93},
            {"tool": "search_nodes", "tool_ok": 82, "args_exact": 41},
            {"tool": "search_tasks", "tool_ok": 100, "args_exact": 90},
            {"tool": "write_file", "tool_ok": 93, "args_exact": 40},
        ],
    },
    "model_config_comparison": [
        {"field": "Architecture", "flan_t5": "Encoder–decoder", "qwen": "Decoder-only"},
        {"field": "Parameters", "flan_t5": "≈250 M", "qwen": "≈7.7 B"},
        {"field": "Method", "flan_t5": "LoRA, fp32", "qwen": "QLoRA, 4-bit base, fp16"},
        {"field": "LoRA r / α", "flan_t5": "32 / 64 (also 16, 64)", "qwen": "32 / 64"},
        {"field": "Trainable params", "flan_t5": "13.6 M (5.19%)", "qwen": "80.7 M (1.05%)"},
        {"field": "Learning rate", "flan_t5": "3×10⁻⁴", "qwen": "2×10⁻⁴"},
        {"field": "Effective batch", "flan_t5": "16", "qwen": "16"},
        {"field": "Train examples", "flan_t5": "12,000", "qwen": "2,643"},
        {"field": "Optimizer steps", "flan_t5": "750", "qwen": "166"},
        {"field": "Training time", "flan_t5": "41.5 min", "qwen": "151.5 min"},
        {"field": "Hardware", "flan_t5": "Tesla T4", "qwen": "Tesla T4"},
        {"field": "Task", "flan_t5": "Text-to-Cypher", "qwen": "MCP tool calling"},
    ],
    "paper_pdf_available": Path(get_settings().RESEARCH_PAPER_PDF).exists(),
}


@router.get("/model-performance")
def get_model_performance():
    settings = get_settings()
    data = dict(MODEL_PERFORMANCE_DATA)
    data["paper_pdf_available"] = Path(settings.RESEARCH_PAPER_PDF).exists()
    return data


@router.get("/paper-pdf")
def download_paper_pdf():
    pdf_path = Path(get_settings().RESEARCH_PAPER_PDF)
    if not pdf_path.exists():
        raise HTTPException(status_code=404, detail="Research paper PDF not found on server.")
    return FileResponse(
        path=str(pdf_path),
        media_type="application/pdf",
        filename="Fine_Tuning_SLMs_for_Domain_Specific_Query_Language.pdf",
    )
