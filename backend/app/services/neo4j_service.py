"""Real Neo4j Python Driver service.

Supports:
  - Neo4j Aura (neo4j+s://..., neo4j+ssc://...)
  - Self-hosted Neo4j (bolt://..., neo4j://..., bolt+s://...)

Features:
  - Connection testing with strict timeout
  - Dynamic schema extraction (labels, rel types, directions, properties, counts)
  - Read-only transactions by default with execution timeout
  - Result extraction into unified table rows + graph (nodes/edges) + JSON
"""
from __future__ import annotations

import time
from typing import Any, Dict, List, Tuple

from neo4j import GraphDatabase, RoutingControl
from neo4j.exceptions import AuthError, Neo4jError, ServiceUnavailable
from neo4j.graph import Node, Path, Relationship

from app.core.config import get_settings
from app.services.cypher_validator import apply_safe_limit


def detect_connection_type(uri: str) -> str:
    u = (uri or "").lower().strip()
    if u.startswith("sandbox://"):
        return "sandbox"
    if "databases.neo4j.io" in u or u.startswith("neo4j+s://") or u.startswith("neo4j+ssc://"):
        return "aura"
    return "self_hosted"


def test_neo4j_connection(
    uri: str,
    username: str,
    password: str,
    database_name: str = "neo4j",
    timeout: float = 8.0,
) -> Dict[str, Any]:
    t0 = time.perf_counter()
    driver = None
    try:
        driver = GraphDatabase.driver(
            uri,
            auth=(username, password),
            connection_timeout=timeout,
            max_connection_lifetime=60,
        )
        driver.verify_connectivity()
        with driver.session(database=database_name) as session:
            rec = session.run("RETURN 1 AS ok, $db AS db", {"db": database_name}, timeout=timeout).single()
            if not rec:
                raise RuntimeError("No response from database.")
        latency_ms = round((time.perf_counter() - t0) * 1000, 2)
        return {
            "ok": True,
            "connection_type": detect_connection_type(uri),
            "database_name": database_name,
            "latency_ms": latency_ms,
            "message": f"Successfully connected to Neo4j database '{database_name}' ({latency_ms} ms).",
        }
    except AuthError as exc:
        return {"ok": False, "message": f"Authentication failed: {exc.message}"}
    except ServiceUnavailable as exc:
        return {"ok": False, "message": f"Database unreachable at '{uri}': {exc}"}
    except Exception as exc:
        return {"ok": False, "message": f"Connection error: {exc}"}
    finally:
        if driver is not None:
            driver.close()


def format_schema_for_model(schema: Dict[str, Any]) -> str:
    """Format dynamic schema in the Neo4j Text2Cypher prompt style for FLAN-T5."""
    node_parts: List[str] = []
    for node in schema.get("nodes", []):
        props = ", ".join(f"{p['name']}: {p.get('type', 'STRING')}" for p in node.get("properties", []))
        node_parts.append(f"{node['label']} {{{props}}}")

    rel_parts: List[str] = []
    rel_prop_parts: List[str] = []
    for rel in schema.get("relationships", []):
        rel_parts.append(f"(:{rel['source']})-[:{rel['type']}]->(:{rel['target']})")
        if rel.get("properties"):
            rp = ", ".join(f"{p['name']}: {p.get('type', 'STRING')}" for p in rel["properties"])
            rel_prop_parts.append(f"{rel['type']} {{{rp}}}")

    node_str = ", ".join(node_parts) if node_parts else "None"
    rel_prop_str = ", ".join(rel_prop_parts) if rel_prop_parts else "None"
    rel_str = ", ".join(rel_parts) if rel_parts else "None"
    return f"Node properties: {node_str} Relationship properties: {rel_prop_str} The relationships: {rel_str}"


def _neo4j_type_name(val: Any) -> str:
    if isinstance(val, bool):
        return "BOOLEAN"
    if isinstance(val, int):
        return "INTEGER"
    if isinstance(val, float):
        return "FLOAT"
    if isinstance(val, list):
        return "LIST"
    return "STRING"


def fetch_neo4j_schema(
    uri: str,
    username: str,
    password: str,
    database_name: str = "neo4j",
    timeout: float = 12.0,
) -> Dict[str, Any]:
    driver = GraphDatabase.driver(uri, auth=(username, password), connection_timeout=timeout)
    try:
        with driver.session(database=database_name) as session:
            labels = [
                r["label"]
                for r in session.run("CALL db.labels() YIELD label RETURN label ORDER BY label", timeout=timeout)
            ]
            rel_types = [
                r["relationshipType"]
                for r in session.run(
                    "CALL db.relationshipTypes() YIELD relationshipType RETURN relationshipType ORDER BY relationshipType",
                    timeout=timeout,
                )
            ]

            node_count = session.run("MATCH (n) RETURN count(n) AS c", timeout=timeout).single()["c"]
            rel_count = session.run("MATCH ()-[r]->() RETURN count(r) AS c", timeout=timeout).single()["c"]

            nodes: List[Dict[str, Any]] = []
            for label in labels:
                safe_lbl = label.replace("`", "``")
                c = session.run(f"MATCH (n:`{safe_lbl}`) RETURN count(n) AS c", timeout=timeout).single()["c"]
                sample_rows = session.run(
                    f"MATCH (n:`{safe_lbl}`) RETURN properties(n) AS props LIMIT 25",
                    timeout=timeout,
                )
                prop_types: Dict[str, str] = {}
                for row in sample_rows:
                    for k, v in (row["props"] or {}).items():
                        if k not in prop_types and v is not None:
                            prop_types[k] = _neo4j_type_name(v)
                nodes.append({
                    "label": label,
                    "count": c,
                    "properties": [{"name": k, "type": prop_types[k]} for k in sorted(prop_types.keys())],
                })

            # Dynamic relationship directions & properties
            rel_triples = session.run(
                """
                MATCH (a)-[r]->(b)
                WITH DISTINCT labels(a)[0] AS src, type(r) AS rtype, labels(b)[0] AS tgt, count(r) AS cnt
                RETURN src, rtype, tgt, cnt
                ORDER BY rtype, src, tgt
                LIMIT 200
                """,
                timeout=timeout,
            )
            relationships: List[Dict[str, Any]] = []
            seen_rel_props: Dict[str, List[Dict[str, str]]] = {}
            for rt in rel_types:
                safe_rt = rt.replace("`", "``")
                sample_r = session.run(
                    f"MATCH ()-[r:`{safe_rt}`]->() RETURN properties(r) AS props LIMIT 25",
                    timeout=timeout,
                )
                rprop_types: Dict[str, str] = {}
                for row in sample_r:
                    for k, v in (row["props"] or {}).items():
                        if k not in rprop_types and v is not None:
                            rprop_types[k] = _neo4j_type_name(v)
                seen_rel_props[rt] = [{"name": k, "type": rprop_types[k]} for k in sorted(rprop_types.keys())]

            for row in rel_triples:
                if row["src"] and row["tgt"]:
                    relationships.append({
                        "source": row["src"],
                        "type": row["rtype"],
                        "target": row["tgt"],
                        "count": row["cnt"],
                        "properties": seen_rel_props.get(row["rtype"], []),
                    })

            schema = {
                "nodes": nodes,
                "relationships": relationships,
                "labels": labels,
                "relationship_types": rel_types,
                "node_count": node_count,
                "relationship_count": rel_count,
                "source": "neo4j_live",
            }
            schema["schema_text"] = format_schema_for_model(schema)
            return schema
    finally:
        driver.close()


def _serialize_value(val: Any, graph_nodes: Dict[str, Dict], graph_edges: Dict[str, Dict]) -> Any:
    if isinstance(val, Node):
        nid = str(getattr(val, "element_id", val.id))
        labels = list(val.labels)
        props = {k: _plain_json(v) for k, v in dict(val).items()}
        graph_nodes[nid] = {
            "id": nid,
            "label": labels[0] if labels else "Node",
            "labels": labels,
            "properties": props,
            "display_name": str(props.get("name") or props.get("title") or props.get("label") or props.get("id") or nid),
        }
        return {"_type": "node", "id": nid, "labels": labels, "properties": props}
    if isinstance(val, Relationship):
        eid = str(getattr(val, "element_id", val.id))
        src = str(getattr(val.start_node, "element_id", val.start_node.id))
        tgt = str(getattr(val.end_node, "element_id", val.end_node.id))
        props = {k: _plain_json(v) for k, v in dict(val).items()}
        if src not in graph_nodes:
            _serialize_value(val.start_node, graph_nodes, graph_edges)
        if tgt not in graph_nodes:
            _serialize_value(val.end_node, graph_nodes, graph_edges)
        graph_edges[eid] = {
            "id": eid,
            "source": src,
            "target": tgt,
            "type": val.type,
            "properties": props,
        }
        return {"_type": "relationship", "id": eid, "type": val.type, "source": src, "target": tgt, "properties": props}
    if isinstance(val, Path):
        for n in val.nodes:
            _serialize_value(n, graph_nodes, graph_edges)
        for r in val.relationships:
            _serialize_value(r, graph_nodes, graph_edges)
        return {
            "_type": "path",
            "nodes": [str(getattr(n, "element_id", n.id)) for n in val.nodes],
            "relationships": [r.type for r in val.relationships],
        }
    if isinstance(val, list):
        return [_serialize_value(x, graph_nodes, graph_edges) for x in val]
    if isinstance(val, dict):
        return {k: _serialize_value(v, graph_nodes, graph_edges) for k, v in val.items()}
    return _plain_json(val)


def _plain_json(v: Any) -> Any:
    if v is None or isinstance(v, (bool, int, float, str)):
        return v
    if isinstance(v, list):
        return [_plain_json(x) for x in v]
    if isinstance(v, dict):
        return {str(k): _plain_json(val) for k, val in v.items()}
    return str(v)


def execute_neo4j_query(
    uri: str,
    username: str,
    password: str,
    database_name: str,
    cypher: str,
    *,
    parameters: Dict[str, Any] | None = None,
    limit: int = 200,
    allow_writes: bool = False,
    timeout: float | None = None,
) -> Dict[str, Any]:
    settings = get_settings()
    exec_timeout = timeout or settings.DEFAULT_QUERY_TIMEOUT_SECONDS
    safe_cypher, limit_applied = apply_safe_limit(cypher, limit)

    driver = GraphDatabase.driver(uri, auth=(username, password), connection_timeout=exec_timeout)
    t0 = time.perf_counter()
    try:
        routing = RoutingControl.WRITE if allow_writes else RoutingControl.READ
        with driver.session(database=database_name) as session:
            def _work(tx):
                res = tx.run(safe_cypher, parameters or {}, timeout=exec_timeout)
                keys = list(res.keys())
                recs = [dict(r) for r in res]
                summary = res.consume()
                return keys, recs, summary

            if allow_writes:
                keys, recs, summary = session.execute_write(_work)
            else:
                keys, recs, summary = session.execute_read(_work)

        duration_ms = round((time.perf_counter() - t0) * 1000, 2)
        graph_nodes: Dict[str, Dict] = {}
        graph_edges: Dict[str, Dict] = {}
        table_rows: List[Dict[str, Any]] = []
        raw_rows: List[Dict[str, Any]] = []

        for r in recs[:limit]:
            serialized = {k: _serialize_value(v, graph_nodes, graph_edges) for k, v in r.items()}
            raw_rows.append(serialized)
            flat: Dict[str, Any] = {}
            for k, v in serialized.items():
                if isinstance(v, dict) and v.get("_type") == "node":
                    flat[k] = v.get("properties", {})
                elif isinstance(v, dict) and v.get("_type") == "relationship":
                    flat[k] = f"[:{v.get('type')}] {v.get('properties', {})}"
                else:
                    flat[k] = v
            table_rows.append(flat)

        return {
            "columns": keys,
            "rows": table_rows,
            "raw": raw_rows,
            "graph": {"nodes": list(graph_nodes.values()), "edges": list(graph_edges.values())},
            "record_count": len(raw_rows),
            "duration_ms": duration_ms,
            "executed_cypher": safe_cypher,
            "limit_applied": limit_applied,
            "source": "neo4j_live",
            "counters": {
                "nodes_created": summary.counters.nodes_created,
                "relationships_created": summary.counters.relationships_created,
                "properties_set": summary.counters.properties_set,
            },
        }
    except Neo4jError as exc:
        raise RuntimeError(f"Neo4j query error ({exc.code}): {exc.message}") from exc
    finally:
        driver.close()


def batch_import_to_neo4j(
    uri: str,
    username: str,
    password: str,
    database_name: str,
    nodes_by_label: Dict[str, Tuple[str, List[Dict[str, Any]]]],
    rels_by_spec: List[Dict[str, Any]],
) -> Tuple[int, int, List[str]]:
    """Batch UNWIND import into Neo4j using MERGE semantics."""
    driver = GraphDatabase.driver(uri, auth=(username, password), connection_timeout=15.0)
    success = 0
    failed = 0
    errors: List[str] = []
    try:
        with driver.session(database=database_name) as session:
            for label, (id_col, rows) in nodes_by_label.items():
                safe_lbl = label.replace("`", "``")
                safe_id = id_col.replace("`", "``")
                for i in range(0, len(rows), 250):
                    chunk = rows[i : i + 250]
                    try:
                        session.run(
                            f"UNWIND $rows AS row MERGE (n:`{safe_lbl}` {{`{safe_id}`: row.`{safe_id}`}}) SET n += row",
                            {"rows": chunk},
                            timeout=30.0,
                        ).consume()
                        success += len(chunk)
                    except Exception as exc:
                        failed += len(chunk)
                        errors.append(f"Node batch {label}[{i}:{i+len(chunk)}]: {exc}")

            for spec in rels_by_spec:
                slbl = spec["source_label"].replace("`", "``")
                skey = spec["source_key"].replace("`", "``")
                tlbl = spec["target_label"].replace("`", "``")
                tkey = spec["target_key"].replace("`", "``")
                rtype = spec["rel_type"].replace("`", "``")
                rows = spec["rows"]
                for i in range(0, len(rows), 250):
                    chunk = rows[i : i + 250]
                    try:
                        session.run(
                            f"""
                            UNWIND $rows AS row
                            MATCH (a:`{slbl}` {{`{skey}`: row._src}})
                            MATCH (b:`{tlbl}` {{`{tkey}`: row._tgt}})
                            MERGE (a)-[r:`{rtype}`]->(b)
                            SET r += row._props
                            """,
                            {"rows": chunk},
                            timeout=30.0,
                        ).consume()
                        success += len(chunk)
                    except Exception as exc:
                        failed += len(chunk)
                        errors.append(f"Rel batch {rtype}[{i}:{i+len(chunk)}]: {exc}")
        return success, failed, errors
    finally:
        driver.close()
