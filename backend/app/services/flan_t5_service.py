"""FLAN-T5-Base Text2Cypher LoRA inference service.

Follows the exact pipeline from flan_t5_base_text2cypher_lora-3.ipynb:
1. Load google/flan-t5-base base model (fp32 for stability).
2. Attach trained PEFT LoRA adapter (from local path or private HF Hub repo).
3. Load tokenizer + placeholders.json.
4. Build prompt: "Translate to Cypher. Question: {enc(norm(q))} Schema: {enc(norm(schema))}"
5. Generate with 4-beam search (max_new_tokens=128).
6. Decode reversible placeholders (_u60_, _u92_, _u94_, _u96_, _u123_, _u125_, _u126_).
7. Validate generated Cypher before returning.

Scientific integrity rule:
- Never claim the fine-tuned adapter is running when weights are not loaded.
- Never silently substitute a generic LLM.
- If the adapter is missing, report exact status + setup instructions, and only
  provide a clearly labeled deterministic schema-aware template parser when requested.
"""
from __future__ import annotations

import json
import os
import re
import time
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

from app.core.config import get_settings
from app.services.cypher_tokenizer import (
    CHAR_METADATA,
    ENC,
    build_flan_t5_input,
    decode_cypher,
    encode_cypher,
    norm,
)
from app.services.cypher_validator import validate_cypher


class FlanT5Service:
    def __init__(self) -> None:
        self._model = None
        self._tokenizer = None
        self._placeholders: Dict[str, str] = dict(ENC)
        self._loaded_from: Optional[str] = None
        self._load_error: Optional[str] = None
        self._device: str = "cpu"
        self._ml_available: bool = self._check_ml_packages()

    @staticmethod
    def _check_ml_packages() -> bool:
        try:
            import torch  # noqa: F401
            import transformers  # noqa: F401
            import peft  # noqa: F401
            return True
        except Exception:
            return False

    def get_status(self) -> Dict[str, Any]:
        settings = get_settings()
        adapter_path = settings.FLAN_T5_ADAPTER_PATH.strip()
        hf_repo = settings.FLAN_T5_HF_REPO.strip()
        adapter_exists_local = bool(adapter_path and Path(adapter_path).exists() and (Path(adapter_path) / "adapter_config.json").exists())
        adapter_cfg = None
        if adapter_exists_local:
            try:
                raw_cfg = json.loads((Path(adapter_path) / "adapter_config.json").read_text(encoding="utf-8"))
                adapter_cfg = {
                    "r": raw_cfg.get("r"),
                    "lora_alpha": raw_cfg.get("lora_alpha"),
                    "lora_dropout": raw_cfg.get("lora_dropout"),
                    "target_modules": raw_cfg.get("target_modules"),
                    "peft_version": raw_cfg.get("peft_version"),
                    "base_model": raw_cfg.get("base_model_name_or_path"),
                }
            except Exception:
                adapter_cfg = None

        return {
            "model_name": settings.FLAN_T5_BASE_MODEL,
            "architecture": "Encoder-Decoder (T5, 12 enc + 12 dec layers, d_model=768, d_ff=2048)",
            "parameters": "~250M base (261.1M w/ r=32 LoRA; 274.7M w/ r=64 LoRA)",
            "fine_tuning_method": (
                f"LoRA r={adapter_cfg['r']}, α={adapter_cfg['lora_alpha']}, dropout={adapter_cfg['lora_dropout']} (fp32)"
                if adapter_cfg
                else "LoRA (targets: q, k, v, o, wi_0, wi_1, wo; dropout=0.05; fp32)"
            ),
            "adapter_config": adapter_cfg,
            "dataset": "neo4j/text2cypher-2024v1 (12,000 train / 500 val / 600 test)",
            "num_beams": settings.FLAN_T5_NUM_BEAMS,
            "max_input_len": settings.FLAN_T5_MAX_INPUT_LEN,
            "max_target_len": settings.FLAN_T5_MAX_TARGET_LEN,
            "ml_packages_installed": self._ml_available,
            "adapter_configured": bool(adapter_path or hf_repo),
            "adapter_path": adapter_path or None,
            "adapter_exists_local": adapter_exists_local,
            "hf_repo": hf_repo or None,
            "hf_token_configured": bool(settings.HF_TOKEN.strip()),
            "adapter_loaded": self._model is not None,
            "loaded_from": self._loaded_from,
            "device": self._device if self._model is not None else "unavailable",
            "load_error": self._load_error,
            "active_mode": "flan_t5_lora" if self._model is not None else "adapter_not_loaded",
            "placeholder_chars": CHAR_METADATA,
            "setup_instructions": [
                "1. Export your trained adapter folder (containing adapter_config.json, adapter_model.safetensors, tokenizer files, and placeholders.json) from Google Drive.",
                "2. Install ML dependencies: pip install -r backend/requirements-ml.txt",
                "3. Set FLAN_T5_ADAPTER_PATH=/path/to/adapter (or FLAN_T5_HF_REPO=user/repo + HF_TOKEN=hf_...) in .env.",
                "4. Set AUTO_LOAD_MODELS=true or call POST /api/ai/load-model to activate live FLAN-T5-Base LoRA inference.",
            ],
        }

    def load_model(self) -> Tuple[bool, str]:
        settings = get_settings()
        if not self._ml_available:
            self._load_error = (
                "PyTorch / Transformers / PEFT are not installed in this environment. "
                "Install backend/requirements-ml.txt to load the actual FLAN-T5-Base LoRA model."
            )
            return False, self._load_error

        adapter_source = settings.FLAN_T5_ADAPTER_PATH.strip() or settings.FLAN_T5_HF_REPO.strip()
        if not adapter_source:
            self._load_error = (
                "No FLAN-T5 LoRA adapter configured. Set FLAN_T5_ADAPTER_PATH or FLAN_T5_HF_REPO in .env."
            )
            return False, self._load_error

        try:
            import torch
            from peft import PeftModel
            from transformers import AutoModelForSeq2SeqLM, AutoTokenizer

            token = settings.HF_TOKEN.strip() or None
            device = "cuda" if torch.cuda.is_available() else ("mps" if torch.backends.mps.is_available() else "cpu")

            tok = AutoTokenizer.from_pretrained(adapter_source, token=token)
            try:
                base_model = AutoModelForSeq2SeqLM.from_pretrained(
                    settings.FLAN_T5_BASE_MODEL,
                    dtype=torch.float32,
                    token=token,
                )
            except TypeError:
                base_model = AutoModelForSeq2SeqLM.from_pretrained(
                    settings.FLAN_T5_BASE_MODEL,
                    torch_dtype=torch.float32,
                    token=token,
                )
            model = PeftModel.from_pretrained(base_model, adapter_source, token=token)
            # Note: On Apple Silicon MPS, fp32 T5 generation is cleanest; fall back to CPU if MPS errors occur.
            model.to(device)
            model.eval()

            # Load placeholders.json if present alongside adapter
            ph_path = Path(adapter_source) / "placeholders.json"
            if ph_path.exists():
                self._placeholders = json.loads(ph_path.read_text(encoding="utf-8"))
            else:
                self._placeholders = dict(ENC)

            self._tokenizer = tok
            self._model = model
            self._device = device
            self._loaded_from = adapter_source
            self._load_error = None
            return True, f"FLAN-T5-Base LoRA adapter loaded from {adapter_source} on {device}."
        except Exception as exc:
            self._model = None
            self._tokenizer = None
            self._loaded_from = None
            self._load_error = f"Failed to load adapter from {adapter_source}: {exc}"
            return False, self._load_error

    def generate(
        self,
        question: str,
        schema_text: str,
        schema_dict: Optional[Dict[str, Any]] = None,
        num_beams: int = 4,
        allow_schema_fallback: bool = True,
    ) -> Dict[str, Any]:
        t0 = time.perf_counter()
        settings = get_settings()
        encoded_prompt = build_flan_t5_input(question, schema_text, self._placeholders)

        if self._model is not None and self._tokenizer is not None:
            import torch

            inputs = self._tokenizer(
                [encoded_prompt],
                return_tensors="pt",
                padding=True,
                truncation=True,
                max_length=settings.FLAN_T5_MAX_INPUT_LEN,
            ).to(self._device)
            with torch.no_grad():
                generated = self._model.generate(
                    **inputs,
                    max_new_tokens=settings.FLAN_T5_MAX_TARGET_LEN,
                    num_beams=num_beams or settings.FLAN_T5_NUM_BEAMS,
                )
            raw_decoded = self._tokenizer.batch_decode(generated, skip_special_tokens=True)[0]
            restored_cypher = norm(decode_cypher(raw_decoded, self._placeholders))
            latency_ms = round((time.perf_counter() - t0) * 1000, 2)
            validation = validate_cypher(restored_cypher)

            return {
                "cypher": restored_cypher,
                "raw_model_output": raw_decoded,
                "encoded_prompt": encoded_prompt,
                "generation_mode": "flan_t5_lora",
                "model_loaded": True,
                "model_label": f"FLAN-T5-Base LoRA ({self._loaded_from})",
                "num_beams": num_beams or settings.FLAN_T5_NUM_BEAMS,
                "latency_ms": latency_ms,
                "placeholders_restored": raw_decoded != restored_cypher,
                "validation": validation,
                "notice": None,
            }

        # Honest fallback when trained adapter weights are missing
        if not allow_schema_fallback:
            return {
                "cypher": "",
                "raw_model_output": "",
                "encoded_prompt": encoded_prompt,
                "generation_mode": "adapter_not_loaded",
                "model_loaded": False,
                "model_label": "FLAN-T5-Base LoRA (Adapter Not Loaded)",
                "num_beams": num_beams,
                "latency_ms": round((time.perf_counter() - t0) * 1000, 2),
                "placeholders_restored": False,
                "validation": None,
                "notice": (
                    "The trained FLAN-T5-Base LoRA adapter is not loaded in this environment. "
                    "Configure FLAN_T5_ADAPTER_PATH or FLAN_T5_HF_REPO to run live fine-tuned inference. "
                    "No generic LLM was substituted."
                ),
            }

        cypher = _deterministic_schema_template(question, schema_dict or {})
        encoded_cypher = encode_cypher(norm(cypher), self._placeholders)
        restored_cypher = decode_cypher(encoded_cypher, self._placeholders)
        validation = validate_cypher(restored_cypher)
        latency_ms = round((time.perf_counter() - t0) * 1000, 2)

        return {
            "cypher": restored_cypher,
            "raw_model_output": encoded_cypher,
            "encoded_prompt": encoded_prompt,
            "generation_mode": "schema_rule_fallback",
            "model_loaded": False,
            "model_label": "Deterministic Schema-Aware Fallback (FLAN-T5 Adapter Not Loaded)",
            "num_beams": num_beams,
            "latency_ms": latency_ms,
            "placeholders_restored": encoded_cypher != restored_cypher,
            "validation": validation,
            "notice": (
                "FLAN-T5-Base LoRA adapter weights are not present locally, so a transparent, "
                "rule-based schema parser generated this Cypher query from your live database schema. "
                "No external/generic LLM was substituted."
            ),
        }


def _find_matching_label(q_lower: str, labels: List[str]) -> Optional[str]:
    for lbl in sorted(labels, key=len, reverse=True):
        base = lbl.lower()
        variants = [base, base + "s", base + "es"]
        if base.endswith("y"):
            variants.append(base[:-1] + "ies")
        for v in variants:
            if re.search(rf"\b{re.escape(v)}\b", q_lower):
                return lbl
    return labels[0] if labels else None


def _pick_numeric_prop(props: List[str], hints: List[str]) -> Optional[str]:
    for h in hints:
        for p in props:
            if h in p.lower():
                return p
    for p in props:
        if any(k in p.lower() for k in ("amount", "price", "total", "salary", "rating", "score", "year", "released", "count", "age", "budget", "cost", "value")):
            return p
    return None


def _pick_name_prop(props: List[str]) -> Optional[str]:
    for k in ("name", "title", "label", "city", "department", "email"):
        for p in props:
            if p.lower() == k or k in p.lower():
                return p
    return props[0] if props else None


def _deterministic_schema_template(question: str, schema: Dict[str, Any]) -> str:
    """Transparent, non-LLM rule-based Cypher template builder driven by live DB schema."""
    q = (question or "").strip()
    ql = q.lower()
    nodes = schema.get("nodes", []) or []
    rels = schema.get("relationships", []) or []
    labels = [n["label"] for n in nodes if n.get("label")]
    node_props = {n["label"]: [p["name"] for p in n.get("properties", [])] for n in nodes if n.get("label")}

    if not labels:
        return "MATCH (n) RETURN n LIMIT 25"

    # Extract explicit limit (e.g. "top 5", "first 3", "limit 10")
    limit = 50
    lm = re.search(r"\b(?:top|first|limit|show)\s+(\d+)\b", ql)
    if lm:
        limit = min(int(lm.group(1)), 500)

    # Extract numeric threshold (e.g. "more than 10000", "above 8", "over 500", "less than 50", "> 2000")
    num_op = None
    num_val = None
    nm = re.search(r"(?:more than|greater than|above|over|exceeds?|after|>)\s*\$?([\d,]+(?:\.\d+)?)", ql)
    if nm:
        num_op, num_val = ">", nm.group(1).replace(",", "")
    else:
        nm = re.search(r"(?:at least|>=)\s*\$?([\d,]+(?:\.\d+)?)", ql)
        if nm:
            num_op, num_val = ">=", nm.group(1).replace(",", "")
        else:
            nm = re.search(r"(?:less than|below|under|before|<)\s*\$?([\d,]+(?:\.\d+)?)", ql)
            if nm:
                num_op, num_val = "<", nm.group(1).replace(",", "")

    # Try matching a relationship triple in schema whose source & target appear in question
    mentioned_labels = [
        lbl for lbl in labels
        if re.search(rf"\b{re.escape(lbl.lower())}(?:s|es)?\b", ql)
        or (lbl.lower().endswith("y") and re.search(rf"\b{re.escape(lbl.lower()[:-1])}ies\b", ql))
    ]
    chosen_rel = None
    for rel in rels:
        src, tgt = rel.get("source"), rel.get("target")
        if src in mentioned_labels and tgt in mentioned_labels:
            chosen_rel = rel
            break
    if not chosen_rel and ("bought" in ql or "purchased" in ql or "ordered" in ql):
        for rel in rels:
            if any(k in rel.get("type", "").lower() for k in ("purchas", "buy", "order")):
                chosen_rel = rel
                break
    if not chosen_rel and ("work" in ql or "employee" in ql or "department" in ql):
        for rel in rels:
            if any(k in rel.get("type", "").lower() for k in ("work", "member", "belong")):
                chosen_rel = rel
                break
    if not chosen_rel and ("act" in ql or "direct" in ql or "movie" in ql):
        for rel in rels:
            if any(k in rel.get("type", "").lower() for k in ("act", "direct")):
                chosen_rel = rel
                break
    if not chosen_rel and mentioned_labels:
        # Pick any relationship connected to the first mentioned label if question mentions connecting verbs
        if any(w in ql for w in ("with", "in", "who", "from", "connected", "related", "belong", "purchase", "work", "manage")):
            for rel in rels:
                if rel.get("source") == mentioned_labels[0] or rel.get("target") == mentioned_labels[0]:
                    if any(w in ql for w in (rel.get("type", "").lower().split("_")[0], (rel.get("target") or "").lower(), (rel.get("source") or "").lower())):
                        chosen_rel = rel
                        break

    # Extract quoted literal or "in X" / "named X" / "from X"
    quoted = re.search(r"['\"]([^'\"]+)['\"]", q)
    filter_text = quoted.group(1) if quoted else None
    if not filter_text:
        im = re.search(r"\b(?:in the|in|named|called|from)\s+([A-Z][a-zA-Z0-9\s\-]{1,30}?)(?:\s+(?:department|city|category|team|country|state|and|who|with)|\s*[?.!,]|$)", q)
        if im:
            filter_text = im.group(1).strip()

    is_count = any(w in ql for w in ("how many", "count", "number of", "total number"))

    if chosen_rel:
        src = chosen_rel["source"]
        tgt = chosen_rel["target"]
        rtype = chosen_rel["type"]
        rprops = [p["name"] for p in chosen_rel.get("properties", [])]
        svar = src[0].lower()
        tvar = tgt[0].lower() if tgt[0].lower() != svar else "t"
        where_clauses: List[str] = []

        if num_op and num_val is not None:
            rprop = _pick_numeric_prop(rprops, ["amount", "total", "price", "quantity", "value", "score", "cost"])
            tprop = _pick_numeric_prop(node_props.get(tgt, []), ["price", "rating", "released", "amount", "salary", "year", "value"])
            sprop = _pick_numeric_prop(node_props.get(src, []), ["amount", "salary", "age", "rating", "released"])
            if rprop:
                where_clauses.append(f"r.{rprop} {num_op} {num_val}")
            elif tprop:
                where_clauses.append(f"{tvar}.{tprop} {num_op} {num_val}")
            elif sprop:
                where_clauses.append(f"{svar}.{sprop} {num_op} {num_val}")

        if filter_text:
            tname_prop = _pick_name_prop(node_props.get(tgt, []))
            sname_prop = _pick_name_prop(node_props.get(src, []))
            # Prefer city/department/category match on target or source
            matched_prop = None
            for p in node_props.get(tgt, []):
                if p.lower() in ql or p.lower() in ("name", "title", "category", "department", "city"):
                    matched_prop = (tvar, p)
                    break
            if not matched_prop:
                for p in node_props.get(src, []):
                    if p.lower() in ("city", "country", "department", "name"):
                        matched_prop = (svar, p)
                        break
            if matched_prop:
                safe_val = filter_text.replace("'", "\\'")
                where_clauses.append(f"toLower({matched_prop[0]}.{matched_prop[1]}) CONTAINS toLower('{safe_val}')")
            elif tname_prop:
                safe_val = filter_text.replace("'", "\\'")
                where_clauses.append(f"toLower({tvar}.{tname_prop}) CONTAINS toLower('{safe_val}')")
            elif sname_prop:
                safe_val = filter_text.replace("'", "\\'")
                where_clauses.append(f"toLower({svar}.{sname_prop}) CONTAINS toLower('{safe_val}')")

        where_str = f" WHERE {' AND '.join(where_clauses)}" if where_clauses else ""
        if is_count:
            return f"MATCH ({svar}:{src})-[r:{rtype}]->({tvar}:{tgt}){where_str} RETURN count(DISTINCT {svar}) AS total"
        return f"MATCH ({svar}:{src})-[r:{rtype}]->({tvar}:{tgt}){where_str} RETURN {svar}, r, {tvar} LIMIT {limit}"

    # Single-node fallback
    target_lbl = _find_matching_label(ql, labels)
    var = target_lbl[0].lower() if target_lbl else "n"
    props = node_props.get(target_lbl, [])
    where_clauses = []

    if num_op and num_val is not None:
        hints = []
        if "released" in ql or "year" in ql or "after" in ql or "before" in ql:
            hints = ["released", "year", "founded"]
        elif "rating" in ql or "imdb" in ql:
            hints = ["rating", "imdbRating", "score"]
        elif "salary" in ql:
            hints = ["salary", "compensation"]
        elif "price" in ql:
            hints = ["price", "cost", "amount"]
        nprop = _pick_numeric_prop(props, hints)
        if nprop:
            where_clauses.append(f"{var}.{nprop} {num_op} {num_val}")

    if filter_text:
        prop = _pick_name_prop(props)
        if "city" in ql and "city" in [p.lower() for p in props]:
            prop = next(p for p in props if p.lower() == "city")
        elif "department" in ql and "department" in [p.lower() for p in props]:
            prop = next(p for p in props if p.lower() == "department")
        if prop:
            safe_val = filter_text.replace("'", "\\'")
            where_clauses.append(f"toLower({var}.{prop}) CONTAINS toLower('{safe_val}')")

    where_str = f" WHERE {' AND '.join(where_clauses)}" if where_clauses else ""
    if is_count:
        return f"MATCH ({var}:{target_lbl}){where_str} RETURN count({var}) AS total"
    return f"MATCH ({var}:{target_lbl}){where_str} RETURN {var} LIMIT {limit}"


flan_t5_service = FlanT5Service()
