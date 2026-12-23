"""Optional tenant-isolated local Sandbox Graph Engine (SQLite-backed).

IMPORTANT:
- Only used when a user explicitly creates/selects a connection with connection_type='sandbox'.
- Real Neo4j Aura / self-hosted connections ALWAYS go through neo4j_service.py.
- Allows full end-to-end testing of schema detection, CSV/JSON upload & import,
  Cypher validation, execution, table/graph/JSON visualization without an external Neo4j server.
"""
from __future__ import annotations

import json
import operator
import re
import time
from typing import Any, Callable, Dict, List, Optional, Tuple

from sqlalchemy.orm import Session

from app.models.entities import DatabaseConnection, SandboxEdge, SandboxNode
from app.services.neo4j_service import format_schema_for_model

SAMPLE_DATASETS: Dict[str, Dict[str, Any]] = {
    "ecommerce": {
        "nodes": [
            ("Customer", "customer_id", {"customer_id": "C001", "name": "Aarav Sharma", "email": "aarav@acme.io", "city": "Bengaluru", "tier": "Enterprise"}),
            ("Customer", "customer_id", {"customer_id": "C002", "name": "Meera Nair", "email": "meera@vertex.co", "city": "Mumbai", "tier": "Enterprise"}),
            ("Customer", "customer_id", {"customer_id": "C003", "name": "Daniel Kim", "email": "dkim@cloudstack.dev", "city": "San Francisco", "tier": "Growth"}),
            ("Customer", "customer_id", {"customer_id": "C004", "name": "Sofia Patel", "email": "sofia@finpulse.ai", "city": "London", "tier": "Enterprise"}),
            ("Customer", "customer_id", {"customer_id": "C005", "name": "Rohan Verma", "email": "rohan@nexora.in", "city": "Delhi", "tier": "Starter"}),
            ("Product", "product_id", {"product_id": "P101", "name": "GraphQuery Enterprise License", "price": 18000, "sku": "GQ-ENT-01"}),
            ("Product", "product_id", {"product_id": "P102", "name": "GPU Inference Cluster Pack", "price": 24500, "sku": "GQ-GPU-04"}),
            ("Product", "product_id", {"product_id": "P103", "name": "Schema Governance Suite", "price": 8500, "sku": "GQ-SEC-02"}),
            ("Product", "product_id", {"product_id": "P104", "name": "Neo4j Migration Toolkit", "price": 6200, "sku": "GQ-MIG-01"}),
            ("Product", "product_id", {"product_id": "P105", "name": "SLM Fine-Tuning Workshop", "price": 12000, "sku": "GQ-EDU-03"}),
            ("Category", "category_id", {"category_id": "CAT1", "name": "Enterprise AI Software"}),
            ("Category", "category_id", {"category_id": "CAT2", "name": "Cloud Infrastructure"}),
            ("Category", "category_id", {"category_id": "CAT3", "name": "Security & Governance"}),
            ("Category", "category_id", {"category_id": "CAT4", "name": "Data Services"}),
        ],
        "edges": [
            ("Customer:C001", "PURCHASED", "Product:P101", {"amount": 18000, "quantity": 1, "date": "2026-10-12"}),
            ("Customer:C001", "PURCHASED", "Product:P103", {"amount": 8500, "quantity": 1, "date": "2026-11-02"}),
            ("Customer:C002", "PURCHASED", "Product:P102", {"amount": 24500, "quantity": 1, "date": "2026-10-28"}),
            ("Customer:C002", "PURCHASED", "Product:P105", {"amount": 12000, "quantity": 1, "date": "2026-11-18"}),
            ("Customer:C003", "PURCHASED", "Product:P104", {"amount": 6200, "quantity": 1, "date": "2026-09-21"}),
            ("Customer:C004", "PURCHASED", "Product:P101", {"amount": 36000, "quantity": 2, "date": "2026-11-29"}),
            ("Customer:C004", "PURCHASED", "Product:P102", {"amount": 24500, "quantity": 1, "date": "2026-12-03"}),
            ("Customer:C005", "PURCHASED", "Product:P103", {"amount": 8500, "quantity": 1, "date": "2026-12-08"}),
            ("Product:P101", "BELONGS_TO", "Category:CAT1", {}),
            ("Product:P102", "BELONGS_TO", "Category:CAT2", {}),
            ("Product:P103", "BELONGS_TO", "Category:CAT3", {}),
            ("Product:P104", "BELONGS_TO", "Category:CAT4", {}),
            ("Product:P105", "BELONGS_TO", "Category:CAT1", {}),
        ],
    },
    "engineering": {
        "nodes": [
            ("Employee", "emp_id", {"emp_id": "E01", "name": "Priya Menon", "role": "Staff ML Engineer", "salary": 165000}),
            ("Employee", "emp_id", {"emp_id": "E02", "name": "Kabir Joshi", "role": "Senior Backend Engineer", "salary": 148000}),
            ("Employee", "emp_id", {"emp_id": "E03", "name": "Elena Brooks", "role": "Platform Security Lead", "salary": 172000}),
            ("Employee", "emp_id", {"emp_id": "E04", "name": "Marcus Chen", "role": "Product Designer", "salary": 132000}),
            ("Employee", "emp_id", {"emp_id": "E05", "name": "Ananya Gupta", "role": "Research Scientist", "salary": 180000}),
            ("Department", "dept_id", {"dept_id": "D1", "name": "Engineering", "budget": 2400000}),
            ("Department", "dept_id", {"dept_id": "D2", "name": "Research", "budget": 1800000}),
            ("Department", "dept_id", {"dept_id": "D3", "name": "Design", "budget": 850000}),
            ("Project", "proj_id", {"proj_id": "PR1", "name": "FLAN-T5 Text2Cypher", "status": "Active"}),
            ("Project", "proj_id", {"proj_id": "PR2", "name": "Zero-Trust Tenant Isolation", "status": "Active"}),
            ("Project", "proj_id", {"proj_id": "PR3", "name": "ToolRouter QLoRA", "status": "Experimental"}),
        ],
        "edges": [
            ("Employee:E01", "WORKS_IN", "Department:D1", {"since": 2023}),
            ("Employee:E02", "WORKS_IN", "Department:D1", {"since": 2024}),
            ("Employee:E03", "WORKS_IN", "Department:D1", {"since": 2022}),
            ("Employee:E04", "WORKS_IN", "Department:D3", {"since": 2024}),
            ("Employee:E05", "WORKS_IN", "Department:D2", {"since": 2023}),
            ("Employee:E01", "CONTRIBUTES_TO", "Project:PR1", {"allocation": 80}),
            ("Employee:E05", "CONTRIBUTES_TO", "Project:PR1", {"allocation": 60}),
            ("Employee:E05", "CONTRIBUTES_TO", "Project:PR3", {"allocation": 40}),
            ("Employee:E02", "CONTRIBUTES_TO", "Project:PR2", {"allocation": 90}),
            ("Employee:E03", "CONTRIBUTES_TO", "Project:PR2", {"allocation": 75}),
        ],
    },
    "movies": {
        "nodes": [
            ("Person", "person_id", {"person_id": "PER1", "name": "Tom Hanks", "born": 1956}),
            ("Person", "person_id", {"person_id": "PER2", "name": "Christopher Nolan", "born": 1970}),
            ("Person", "person_id", {"person_id": "PER3", "name": "Leonardo DiCaprio", "born": 1974}),
            ("Person", "person_id", {"person_id": "PER4", "name": "Cillian Murphy", "born": 1976}),
            ("Movie", "movie_id", {"movie_id": "M1", "title": "Inception", "released": 2010, "imdbRating": 8.8}),
            ("Movie", "movie_id", {"movie_id": "M2", "title": "Oppenheimer", "released": 2023, "imdbRating": 8.3}),
            ("Movie", "movie_id", {"movie_id": "M3", "title": "Cast Away", "released": 2000, "imdbRating": 7.8}),
            ("Movie", "movie_id", {"movie_id": "M4", "title": "Interstellar", "released": 2014, "imdbRating": 8.7}),
        ],
        "edges": [
            ("Person:PER3", "ACTED_IN", "Movie:M1", {"role": "Cobb"}),
            ("Person:PER2", "DIRECTED", "Movie:M1", {}),
            ("Person:PER4", "ACTED_IN", "Movie:M2", {"role": "Oppenheimer"}),
            ("Person:PER2", "DIRECTED", "Movie:M2", {}),
            ("Person:PER1", "ACTED_IN", "Movie:M3", {"role": "Chuck Noland"}),
            ("Person:PER2", "DIRECTED", "Movie:M4", {}),
        ],
    },
    "empty": {"nodes": [], "edges": []},
}


def seed_sandbox(db: Session, conn: DatabaseConnection, dataset: str = "ecommerce") -> Tuple[int, int]:
    spec = SAMPLE_DATASETS.get(dataset, SAMPLE_DATASETS["ecommerce"])
    key_to_id: Dict[str, str] = {}
    for label, id_col, props in spec["nodes"]:
        nkey = f"{label}:{props[id_col]}"
        node = SandboxNode(
            company_id=conn.company_id,
            database_id=conn.id,
            node_key=nkey,
            label=label,
            properties_json=json.dumps(props),
        )
        db.add(node)
        db.flush()
        key_to_id[nkey] = node.id

    edge_count = 0
    for src_key, rtype, tgt_key, props in spec["edges"]:
        if src_key in key_to_id and tgt_key in key_to_id:
            db.add(
                SandboxEdge(
                    company_id=conn.company_id,
                    database_id=conn.id,
                    rel_type=rtype,
                    source_node_id=key_to_id[src_key],
                    target_node_id=key_to_id[tgt_key],
                    properties_json=json.dumps(props),
                )
            )
            edge_count += 1

    db.commit()
    return len(key_to_id), edge_count


def _type_name(val: Any) -> str:
    if isinstance(val, bool):
        return "BOOLEAN"
    if isinstance(val, int):
        return "INTEGER"
    if isinstance(val, float):
        return "FLOAT"
    if isinstance(val, list):
        return "LIST"
    return "STRING"


def get_sandbox_schema(db: Session, conn: DatabaseConnection) -> Dict[str, Any]:
    nodes = (
        db.query(SandboxNode)
        .filter(SandboxNode.database_id == conn.id, SandboxNode.company_id == conn.company_id)
        .all()
    )
    edges = (
        db.query(SandboxEdge)
        .filter(SandboxEdge.database_id == conn.id, SandboxEdge.company_id == conn.company_id)
        .all()
    )
    node_by_id = {n.id: n for n in nodes}

    label_counts: Dict[str, int] = {}
    label_props: Dict[str, Dict[str, str]] = {}
    for n in nodes:
        label_counts[n.label] = label_counts.get(n.label, 0) + 1
        pmap = label_props.setdefault(n.label, {})
        for k, v in json.loads(n.properties_json or "{}").items():
            if k not in pmap and v is not None:
                pmap[k] = _type_name(v)

    triple_counts: Dict[Tuple[str, str, str], int] = {}
    rel_props: Dict[str, Dict[str, str]] = {}
    for e in edges:
        src = node_by_id.get(e.source_node_id)
        tgt = node_by_id.get(e.target_node_id)
        if not src or not tgt:
            continue
        t = (src.label, e.rel_type, tgt.label)
        triple_counts[t] = triple_counts.get(t, 0) + 1
        rmap = rel_props.setdefault(e.rel_type, {})
        for k, v in json.loads(e.properties_json or "{}").items():
            if k not in rmap and v is not None:
                rmap[k] = _type_name(v)

    schema_nodes = [
        {
            "label": lbl,
            "count": label_counts[lbl],
            "properties": [{"name": k, "type": label_props[lbl][k]} for k in sorted(label_props[lbl].keys())],
        }
        for lbl in sorted(label_counts.keys())
    ]
    schema_rels = [
        {
            "source": s,
            "type": r,
            "target": t,
            "count": cnt,
            "properties": [{"name": k, "type": rel_props.get(r, {})[k]} for k in sorted(rel_props.get(r, {}).keys())],
        }
        for (s, r, t), cnt in sorted(triple_counts.items())
    ]
    schema = {
        "nodes": schema_nodes,
        "relationships": schema_rels,
        "labels": sorted(label_counts.keys()),
        "relationship_types": sorted(rel_props.keys()),
        "node_count": len(nodes),
        "relationship_count": len(edges),
        "source": "sandbox_local",
    }
    schema["schema_text"] = format_schema_for_model(schema)
    return schema


def _node_obj(n: SandboxNode) -> Dict[str, Any]:
    props = json.loads(n.properties_json or "{}")
    return {
        "id": n.id,
        "label": n.label,
        "labels": [n.label],
        "properties": props,
        "display_name": str(props.get("name") or props.get("title") or props.get("label") or n.node_key),
    }


def _edge_obj(e: SandboxEdge) -> Dict[str, Any]:
    return {
        "id": e.id,
        "source": e.source_node_id,
        "target": e.target_node_id,
        "type": e.rel_type,
        "properties": json.loads(e.properties_json or "{}"),
    }


_OPS: Dict[str, Callable[[Any, Any], bool]] = {
    "=": operator.eq,
    "<>": operator.ne,
    "!=": operator.ne,
    ">": operator.gt,
    ">=": operator.ge,
    "<": operator.lt,
    "<=": operator.le,
}


def _parse_literal(raw: str, params: Dict[str, Any]) -> Any:
    raw = raw.strip()
    if raw.startswith("$") and raw[1:] in params:
        return params[raw[1:]]
    if (raw.startswith("'") and raw.endswith("'")) or (raw.startswith('"') and raw.endswith('"')):
        return raw[1:-1]
    if raw.lower() == "true":
        return True
    if raw.lower() == "false":
        return False
    try:
        return int(raw) if "." not in raw else float(raw)
    except ValueError:
        return raw


def _eval_predicate(pred: str, ctx: Dict[str, Dict[str, Any]], params: Dict[str, Any]) -> bool:
    p = pred.strip()
    if not p:
        return True
    # toLower(x.prop) CONTAINS toLower('val')
    m = re.match(r"toLower\(\s*(\w+)\.(\w+)\s*\)\s+CONTAINS\s+toLower\(\s*(.+?)\s*\)$", p, flags=re.I)
    if m:
        var, prop, val_raw = m.groups()
        actual = str(ctx.get(var, {}).get("properties", {}).get(prop, "")).lower()
        target = str(_parse_literal(val_raw, params)).lower()
        return target in actual
    # x.prop CONTAINS 'val'
    m = re.match(r"(\w+)\.(\w+)\s+CONTAINS\s+(.+)$", p, flags=re.I)
    if m:
        var, prop, val_raw = m.groups()
        actual = str(ctx.get(var, {}).get("properties", {}).get(prop, ""))
        return str(_parse_literal(val_raw, params)) in actual
    # x.prop IS NOT NULL / IS NULL
    m = re.match(r"(\w+)\.(\w+)\s+IS\s+(NOT\s+)?NULL$", p, flags=re.I)
    if m:
        var, prop, is_not = m.groups()
        val = ctx.get(var, {}).get("properties", {}).get(prop)
        return (val is not None) if is_not else (val is None)
    # x.prop <op> literal
    m = re.match(r"(\w+)\.(\w+)\s*(>=|<=|<>|!=|=|>|<)\s*(.+)$", p)
    if m:
        var, prop, op_str, val_raw = m.groups()
        actual = ctx.get(var, {}).get("properties", {}).get(prop)
        expected = _parse_literal(val_raw, params)
        if actual is None:
            return False
        try:
            if isinstance(expected, (int, float)) and not isinstance(actual, (int, float)):
                actual = float(actual)
            if isinstance(actual, str) and isinstance(expected, str):
                if op_str == "=":
                    return actual.lower() == expected.lower()
                if op_str in ("<>", "!="):
                    return actual.lower() != expected.lower()
            return _OPS[op_str](actual, expected)
        except Exception:
            return False
    return True


def _eval_where(where_str: str, ctx: Dict[str, Dict[str, Any]], params: Dict[str, Any]) -> bool:
    if not where_str:
        return True
    or_groups = re.split(r"\s+OR\s+", where_str, flags=re.I)
    for og in or_groups:
        and_terms = re.split(r"\s+AND\s+", og, flags=re.I)
        if all(_eval_predicate(t, ctx, params) for t in and_terms):
            return True
    return False


def execute_sandbox_cypher(
    db: Session,
    conn: DatabaseConnection,
    cypher: str,
    *,
    parameters: Optional[Dict[str, Any]] = None,
    limit: int = 200,
) -> Dict[str, Any]:
    """Execute read-only Cypher pattern queries against a tenant's sandbox graph."""
    t0 = time.perf_counter()
    params = parameters or {}
    clean = " ".join((cypher or "").strip().rstrip(";").split())

    nodes = (
        db.query(SandboxNode)
        .filter(SandboxNode.database_id == conn.id, SandboxNode.company_id == conn.company_id)
        .all()
    )
    edges = (
        db.query(SandboxEdge)
        .filter(SandboxEdge.database_id == conn.id, SandboxEdge.company_id == conn.company_id)
        .all()
    )
    node_map = {n.id: _node_obj(n) for n in nodes}
    edge_list = [_edge_obj(e) for e in edges]

    # Parse optional LIMIT
    lm = re.search(r"\bLIMIT\s+(\d+)\s*$", clean, flags=re.I)
    effective_limit = min(int(lm.group(1)), limit) if lm else limit
    body = clean[: lm.start()].strip() if lm else clean

    # Extract RETURN clause
    rm = re.search(r"\bRETURN\s+(.+)$", body, flags=re.I)
    return_clause = rm.group(1).strip() if rm else "*"
    match_and_where = body[: rm.start()].strip() if rm else body

    # Extract WHERE clause
    wm = re.search(r"\bWHERE\s+(.+)$", match_and_where, flags=re.I)
    where_str = wm.group(1).strip() if wm else ""
    match_part = match_and_where[: wm.start()].strip() if wm else match_and_where

    # Relationship pattern: MATCH (a:LabelA)-[r:REL]->(b:LabelB)
    rel_pat = re.match(
        r"MATCH\s*\(\s*(\w+)?(?::(\w+))?\s*\)\s*-\[\s*(\w+)?(?::(\w+))?\s*\]->\s*\(\s*(\w+)?(?::(\w+))?\s*\)$",
        match_part,
        flags=re.I,
    )
    node_pat = re.match(
        r"MATCH\s*\(\s*(\w+)?(?::(\w+))?(?:\s*\{([^}]*)\})?\s*\)$",
        match_part,
        flags=re.I,
    )

    bindings: List[Dict[str, Dict[str, Any]]] = []
    if rel_pat:
        svar, slbl, rvar, rtype, tvar, tlbl = rel_pat.groups()
        svar, rvar, tvar = svar or "a", rvar or "r", tvar or "b"
        for e in edge_list:
            if rtype and e["type"] != rtype:
                continue
            sn = node_map.get(e["source"])
            tn = node_map.get(e["target"])
            if not sn or not tn:
                continue
            if slbl and sn["label"] != slbl:
                continue
            if tlbl and tn["label"] != tlbl:
                continue
            ctx = {svar: sn, rvar: e, tvar: tn}
            if _eval_where(where_str, ctx, params):
                bindings.append(ctx)
    elif node_pat:
        nvar, nlbl, inline_props = node_pat.groups()
        nvar = nvar or "n"
        inline_conds: List[Tuple[str, Any]] = []
        if inline_props:
            for item in inline_props.split(","):
                if ":" in item:
                    k, v = item.split(":", 1)
                    inline_conds.append((k.strip(), _parse_literal(v.strip(), params)))
        for n in node_map.values():
            if nlbl and n["label"] != nlbl:
                continue
            if any(n["properties"].get(k) != v for k, v in inline_conds):
                continue
            ctx = {nvar: n}
            if _eval_where(where_str, ctx, params):
                bindings.append(ctx)
    else:
        # Generic fallback: return graph overview slice if complex query syntax
        for e in edge_list[:effective_limit]:
            sn = node_map.get(e["source"])
            tn = node_map.get(e["target"])
            if sn and tn:
                bindings.append({"a": sn, "r": e, "b": tn})
        if not bindings:
            for n in list(node_map.values())[:effective_limit]:
                bindings.append({"n": n})
        return_clause = "*"

    # Check count() aggregation
    cm = re.match(r"count\(\s*(?:DISTINCT\s+)?(\w+|\*)\s*\)(?:\s+AS\s+(\w+))?$", return_clause, flags=re.I)
    if cm:
        target_var, alias = cm.groups()
        col_name = alias or f"count({target_var})"
        if target_var == "*":
            total = len(bindings)
        else:
            seen = {b[target_var]["id"] for b in bindings if target_var in b}
            total = len(seen)
        duration_ms = round((time.perf_counter() - t0) * 1000, 2)
        return {
            "columns": [col_name],
            "rows": [{col_name: total}],
            "raw": [{col_name: total}],
            "graph": {"nodes": [], "edges": []},
            "record_count": 1,
            "duration_ms": duration_ms,
            "executed_cypher": clean,
            "limit_applied": False,
            "source": "sandbox_local",
        }

    # Build result projection
    graph_nodes: Dict[str, Dict[str, Any]] = {}
    graph_edges: Dict[str, Dict[str, Any]] = {}
    items = [x.strip() for x in return_clause.split(",")] if return_clause != "*" else (list(bindings[0].keys()) if bindings else ["n"])

    columns: List[str] = []
    specs: List[Tuple[str, Optional[str], str]] = []  # (var, prop, col_name)
    for it in items:
        am = re.match(r"(\w+)(?:\.(\w+))?(?:\s+AS\s+(\w+))?$", it, flags=re.I)
        if am:
            v, prop, alias = am.groups()
            col = alias or (f"{v}.{prop}" if prop else v)
            columns.append(col)
            specs.append((v, prop, col))

    table_rows: List[Dict[str, Any]] = []
    raw_rows: List[Dict[str, Any]] = []
    for ctx in bindings[:effective_limit]:
        flat_row: Dict[str, Any] = {}
        raw_row: Dict[str, Any] = {}
        for var, prop, col in specs:
            obj = ctx.get(var)
            if obj is None:
                flat_row[col] = None
                raw_row[col] = None
                continue
            if "labels" in obj:  # node
                graph_nodes[obj["id"]] = obj
                if prop:
                    flat_row[col] = obj["properties"].get(prop)
                    raw_row[col] = obj["properties"].get(prop)
                else:
                    flat_row[col] = obj["properties"]
                    raw_row[col] = {"_type": "node", **obj}
            else:  # edge
                graph_edges[obj["id"]] = obj
                if obj["source"] in node_map:
                    graph_nodes[obj["source"]] = node_map[obj["source"]]
                if obj["target"] in node_map:
                    graph_nodes[obj["target"]] = node_map[obj["target"]]
                if prop:
                    flat_row[col] = obj["properties"].get(prop)
                    raw_row[col] = obj["properties"].get(prop)
                else:
                    flat_row[col] = f"[:{obj['type']}] {obj['properties']}"
                    raw_row[col] = {"_type": "relationship", **obj}
        table_rows.append(flat_row)
        raw_rows.append(raw_row)

    duration_ms = round((time.perf_counter() - t0) * 1000, 2)
    return {
        "columns": columns,
        "rows": table_rows,
        "raw": raw_rows,
        "graph": {"nodes": list(graph_nodes.values()), "edges": list(graph_edges.values())},
        "record_count": len(raw_rows),
        "duration_ms": duration_ms,
        "executed_cypher": clean,
        "limit_applied": not bool(lm),
        "source": "sandbox_local",
    }


def batch_import_to_sandbox(
    db: Session,
    conn: DatabaseConnection,
    nodes_by_label: Dict[str, Tuple[str, List[Dict[str, Any]]]],
    rels_by_spec: List[Dict[str, Any]],
) -> Tuple[int, int, List[str]]:
    success = 0
    failed = 0
    errors: List[str] = []

    existing = (
        db.query(SandboxNode)
        .filter(SandboxNode.database_id == conn.id, SandboxNode.company_id == conn.company_id)
        .all()
    )
    key_to_node: Dict[str, SandboxNode] = {n.node_key: n for n in existing}

    for label, (id_col, rows) in nodes_by_label.items():
        for idx, row in enumerate(rows):
            try:
                raw_id = row.get(id_col)
                if raw_id is None or str(raw_id).strip() == "":
                    raise ValueError(f"Missing required ID column '{id_col}'")
                nkey = f"{label}:{raw_id}"
                if nkey in key_to_node:
                    cur = json.loads(key_to_node[nkey].properties_json or "{}")
                    cur.update(row)
                    key_to_node[nkey].properties_json = json.dumps(cur)
                else:
                    node = SandboxNode(
                        company_id=conn.company_id,
                        database_id=conn.id,
                        node_key=nkey,
                        label=label,
                        properties_json=json.dumps(row),
                    )
                    db.add(node)
                    db.flush()
                    key_to_node[nkey] = node
                success += 1
            except Exception as exc:
                failed += 1
                errors.append(f"{label} row {idx + 1}: {exc}")

    for spec in rels_by_spec:
        slbl = spec["source_label"]
        tlbl = spec["target_label"]
        rtype = spec["rel_type"]
        for idx, row in enumerate(spec["rows"]):
            try:
                skey = f"{slbl}:{row['_src']}"
                tkey = f"{tlbl}:{row['_tgt']}"
                if skey not in key_to_node:
                    raise ValueError(f"Source node '{skey}' not found")
                if tkey not in key_to_node:
                    raise ValueError(f"Target node '{tkey}' not found")
                db.add(
                    SandboxEdge(
                        company_id=conn.company_id,
                        database_id=conn.id,
                        rel_type=rtype,
                        source_node_id=key_to_node[skey].id,
                        target_node_id=key_to_node[tkey].id,
                        properties_json=json.dumps(row.get("_props", {})),
                    )
                )
                success += 1
            except Exception as exc:
                failed += 1
                errors.append(f"{rtype} row {idx + 1}: {exc}")

    db.commit()
    return success, failed, errors
