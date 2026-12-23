"""Optional Qwen2.5-7B-Instruct QLoRA (ToolRouter) service.

Separate experimental component from the FLAN-T5-Base Text2Cypher model.
References:
  - toolrouter_qlora_train_eval_2-2.ipynb (v2-r32-lr2e-4)
  - toolrouter_eval_adapter-3.ipynb
  - Research Paper Section V & Table V
"""
from __future__ import annotations

import json
import re
import time
from typing import Any, Dict, List, Optional

from jsonschema import ValidationError, validate

from app.core.config import get_settings

# Exact 23 MCP tools from the ToolRouter research benchmark (18 seen + 5 held-out unseen)
HELD_OUT_UNSEEN_TOOLS = [
    "add_observations",
    "delete_relations",
    "delete_task",
    "move_file",
    "search_files",
]

MCP_TOOLS: List[Dict[str, Any]] = [
    {"name": "add_task", "server": "sqlite-tasks", "split": "seen", "description": "Create a new task with a title, optional description, priority, and due date.", "inputSchema": {"type": "object", "properties": {"title": {"type": "string"}, "description": {"type": "string"}, "priority": {"type": "string", "enum": ["low", "medium", "high"]}}, "required": ["title"]}},
    {"name": "complete_task", "server": "sqlite-tasks", "split": "seen", "description": "Mark an existing task as completed by task ID.", "inputSchema": {"type": "object", "properties": {"task_id": {"type": "integer"}}, "required": ["task_id"]}},
    {"name": "list_tasks", "server": "sqlite-tasks", "split": "seen", "description": "List tasks filtered by optional completion status or priority.", "inputSchema": {"type": "object", "properties": {"status": {"type": "string", "enum": ["all", "pending", "completed"]}, "priority": {"type": "string"}}}},
    {"name": "search_tasks", "server": "sqlite-tasks", "split": "seen", "description": "Search for tasks matching a keyword.", "inputSchema": {"type": "object", "properties": {"keyword": {"type": "string"}}, "required": ["keyword"]}},
    {"name": "delete_task", "server": "sqlite-tasks", "split": "unseen", "description": "Delete a task permanently by its ID.", "inputSchema": {"type": "object", "properties": {"task_id": {"type": "integer"}}, "required": ["task_id"]}},
    {"name": "create_directory", "server": "filesystem", "split": "seen", "description": "Create a new directory or ensure a directory exists.", "inputSchema": {"type": "object", "properties": {"path": {"type": "string"}}, "required": ["path"]}},
    {"name": "directory_tree", "server": "filesystem", "split": "seen", "description": "Get a recursive tree view of files and directories as a JSON structure.", "inputSchema": {"type": "object", "properties": {"path": {"type": "string"}}, "required": ["path"]}},
    {"name": "edit_file", "server": "filesystem", "split": "seen", "description": "Make line-based edits to a text file.", "inputSchema": {"type": "object", "properties": {"path": {"type": "string"}, "edits": {"type": "array", "items": {"type": "object"}}}, "required": ["path", "edits"]}},
    {"name": "get_file_info", "server": "filesystem", "split": "seen", "description": "Retrieve detailed metadata about a file or directory.", "inputSchema": {"type": "object", "properties": {"path": {"type": "string"}}, "required": ["path"]}},
    {"name": "list_directory", "server": "filesystem", "split": "seen", "description": "List all files and directories directly inside a specified path.", "inputSchema": {"type": "object", "properties": {"path": {"type": "string"}}, "required": ["path"]}},
    {"name": "read_multiple_files", "server": "filesystem", "split": "seen", "description": "Read the contents of multiple files simultaneously.", "inputSchema": {"type": "object", "properties": {"paths": {"type": "array", "items": {"type": "string"}}}, "required": ["paths"]}},
    {"name": "read_text_file", "server": "filesystem", "split": "seen", "description": "Read the complete contents of a text file.", "inputSchema": {"type": "object", "properties": {"path": {"type": "string"}}, "required": ["path"]}},
    {"name": "write_file", "server": "filesystem", "split": "seen", "description": "Create a new file or completely overwrite an existing file with new content.", "inputSchema": {"type": "object", "properties": {"path": {"type": "string"}, "content": {"type": "string"}}, "required": ["path", "content"]}},
    {"name": "move_file", "server": "filesystem", "split": "unseen", "description": "Move or rename files and directories from source to destination.", "inputSchema": {"type": "object", "properties": {"source": {"type": "string"}, "destination": {"type": "string"}}, "required": ["source", "destination"]}},
    {"name": "search_files", "server": "filesystem", "split": "unseen", "description": "Recursively search for files and directories matching a pattern.", "inputSchema": {"type": "object", "properties": {"path": {"type": "string"}, "pattern": {"type": "string"}}, "required": ["path", "pattern"]}},
    {"name": "create_entities", "server": "memory", "split": "seen", "description": "Create multiple new entities in the knowledge graph memory.", "inputSchema": {"type": "object", "properties": {"entities": {"type": "array", "items": {"type": "object"}}}, "required": ["entities"]}},
    {"name": "create_relations", "server": "memory", "split": "seen", "description": "Create multiple new relations between entities in the knowledge graph.", "inputSchema": {"type": "object", "properties": {"relations": {"type": "array", "items": {"type": "object"}}}, "required": ["relations"]}},
    {"name": "delete_entities", "server": "memory", "split": "seen", "description": "Delete entities and their associated relations from the knowledge graph.", "inputSchema": {"type": "object", "properties": {"entityNames": {"type": "array", "items": {"type": "string"}}}, "required": ["entityNames"]}},
    {"name": "delete_observations", "server": "memory", "split": "seen", "description": "Delete specific observations from entities in the knowledge graph.", "inputSchema": {"type": "object", "properties": {"deletions": {"type": "array", "items": {"type": "object"}}}, "required": ["deletions"]}},
    {"name": "open_nodes", "server": "memory", "split": "seen", "description": "Open specific nodes in the knowledge graph by their names.", "inputSchema": {"type": "object", "properties": {"names": {"type": "array", "items": {"type": "string"}}}, "required": ["names"]}},
    {"name": "search_nodes", "server": "memory", "split": "seen", "description": "Search for nodes in the knowledge graph based on a query string.", "inputSchema": {"type": "object", "properties": {"query": {"type": "string"}}, "required": ["query"]}},
    {"name": "add_observations", "server": "memory", "split": "unseen", "description": "Add new observations to existing entities in the knowledge graph.", "inputSchema": {"type": "object", "properties": {"observations": {"type": "array", "items": {"type": "object"}}}, "required": ["observations"]}},
    {"name": "delete_relations", "server": "memory", "split": "unseen", "description": "Delete multiple relations from the knowledge graph.", "inputSchema": {"type": "object", "properties": {"relations": {"type": "array", "items": {"type": "object"}}}, "required": ["relations"]}},
]

TOOLS_BY_NAME = {t["name"]: t for t in MCP_TOOLS}


class QwenToolService:
    def __init__(self) -> None:
        self._model = None
        self._loaded_from: Optional[str] = None

    def get_status(self) -> Dict[str, Any]:
        settings = get_settings()
        return {
            "model_name": settings.QWEN_BASE_MODEL,
            "architecture": "Decoder-only Transformer (Qwen2.5, ~7.7B params)",
            "fine_tuning_method": "4-bit QLoRA via Unsloth (r=32, alpha=64, 80.7M trainable / 1.05%, fp16)",
            "task": "MCP Tool Calling (separate experimental component from FLAN-T5 Text-to-Cypher)",
            "adapter_configured": bool(settings.QWEN_ADAPTER_PATH or settings.QWEN_HF_REPO),
            "adapter_loaded": self._model is not None,
            "loaded_from": self._loaded_from,
            "reference_hub_adapter": "Yashcodes07/toolrouter-qwen2.5-7b-lora-v2-r32-lr2e-4",
            "dataset_repo": settings.QWEN_TOOL_DATASET_REPO,
            "total_tools": len(MCP_TOOLS),
            "seen_tools_count": sum(1 for t in MCP_TOOLS if t["split"] == "seen"),
            "unseen_tools_count": len(HELD_OUT_UNSEEN_TOOLS),
            "held_out_tools": HELD_OUT_UNSEEN_TOOLS,
        }

    def list_tools(self) -> List[Dict[str, Any]]:
        return MCP_TOOLS

    def validate_call(self, tool_name: str, arguments: Dict[str, Any]) -> Dict[str, Any]:
        tool = TOOLS_BY_NAME.get(tool_name)
        if not tool:
            return {
                "valid_json": True,
                "tool_exists": False,
                "schema_valid": False,
                "errors": [f"Unknown MCP tool '{tool_name}'."],
            }
        try:
            validate(instance=arguments, schema=tool["inputSchema"])
            return {
                "valid_json": True,
                "tool_exists": True,
                "schema_valid": True,
                "errors": [],
                "tool": tool,
            }
        except ValidationError as exc:
            return {
                "valid_json": True,
                "tool_exists": True,
                "schema_valid": False,
                "errors": [exc.message],
                "tool": tool,
            }

    def route_tool_call(self, query: str, selected_tools: Optional[List[str]] = None) -> Dict[str, Any]:
        t0 = time.perf_counter()
        q = (query or "").strip()
        ql = q.lower()
        pool = [t for t in MCP_TOOLS if not selected_tools or t["name"] in selected_tools]
        if not pool:
            pool = MCP_TOOLS

        # Deterministic schema-aware tool selector when Qwen 4-bit adapter isn't loaded
        name = "search_tasks"
        args: Dict[str, Any] = {}
        path_match = re.search(r"([a-zA-Z0-9_\-./\\]+\.[a-zA-Z0-9]{1,8})", q)
        dir_match = re.search(r"(?:folder|directory|path|in)\s+['\"]?([a-zA-Z0-9_\-./]+)['\"]?", ql)
        id_match = re.search(r"#?(\d+)", q)

        if any(w in ql for w in ("move", "rename")) and path_match:
            paths = re.findall(r"([a-zA-Z0-9_\-./]+\.[a-zA-Z0-9]{1,8})", q)
            name = "move_file"
            args = {"source": paths[0], "destination": paths[1] if len(paths) > 1 else f"archive/{paths[0]}"}
        elif any(w in ql for w in ("delete task", "remove task")) and id_match:
            name = "delete_task"
            args = {"task_id": int(id_match.group(1))}
        elif any(w in ql for w in ("complete task", "mark task", "finish task")) and id_match:
            name = "complete_task"
            args = {"task_id": int(id_match.group(1))}
        elif any(w in ql for w in ("add task", "create task", "new task")):
            title = re.sub(r"^(?:please\s+)?(?:add|create|new)\s+(?:a\s+)?task(?:\s+to|\s*:)?\s*", "", q, flags=re.I).strip()
            name = "add_task"
            args = {"title": title or q, "priority": "high" if "high" in ql else ("low" if "low" in ql else "medium")}
        elif "list tasks" in ql or "show tasks" in ql or "all tasks" in ql:
            name = "list_tasks"
            args = {"status": "completed" if "completed" in ql else ("pending" if "pending" in ql else "all")}
        elif "search" in ql and "task" in ql:
            kw = re.search(r"['\"]([^'\"]+)['\"]", q)
            name = "search_tasks"
            args = {"keyword": kw.group(1) if kw else q.split()[-1]}
        elif ("metadata" in ql or "info" in ql or "size" in ql) and path_match:
            name = "get_file_info"
            args = {"path": path_match.group(1)}
        elif "read" in ql and path_match:
            paths = re.findall(r"([a-zA-Z0-9_\-./]+\.[a-zA-Z0-9]{1,8})", q)
            if len(paths) > 1:
                name = "read_multiple_files"
                args = {"paths": paths}
            else:
                name = "read_text_file"
                args = {"path": paths[0]}
        elif "search" in ql and "file" in ql:
            name = "search_files"
            pat = re.search(r"['\"]([^'\"]+)['\"]", q)
            args = {"path": dir_match.group(1) if dir_match else ".", "pattern": pat.group(1) if pat else "*.py"}
        elif "tree" in ql:
            name = "directory_tree"
            args = {"path": dir_match.group(1) if dir_match else (path_match.group(1) if path_match else ".")}
        elif "create" in ql and ("directory" in ql or "folder" in ql):
            name = "create_directory"
            args = {"path": dir_match.group(1) if dir_match else "new_folder"}
        elif "list" in ql and ("directory" in ql or "folder" in ql or "files" in ql):
            name = "list_directory"
            args = {"path": dir_match.group(1) if dir_match else "."}
        elif "observation" in ql and "add" in ql:
            name = "add_observations"
            args = {"observations": [{"entityName": "Entity", "contents": [q]}]}
        elif "search" in ql and ("node" in ql or "graph" in ql or "entity" in ql):
            kw = re.search(r"['\"]([^'\"]+)['\"]", q)
            name = "search_nodes"
            args = {"query": kw.group(1) if kw else q}
        elif "open" in ql and "node" in ql:
            name = "open_nodes"
            args = {"names": [re.sub(r"open\s+nodes?\s*", "", q, flags=re.I).strip() or "Node"]}
        else:
            name = pool[0]["name"]
            req = pool[0]["inputSchema"].get("required", [])
            args = {r: q for r in req}

        validation = self.validate_call(name, args)
        tool_call_obj = {"name": name, "arguments": args}
        return {
            "tool_call": tool_call_obj,
            "xml_wrapped": f"<tool_call>\n{json.dumps(tool_call_obj, indent=2)}\n</tool_call>",
            "validation": validation,
            "generation_mode": "qwen_qlora" if self._model is not None else "schema_rule_simulator",
            "model_loaded": self._model is not None,
            "latency_ms": round((time.perf_counter() - t0) * 1000, 2),
            "notice": (
                None
                if self._model is not None
                else "Qwen2.5-7B-Instruct 4-bit QLoRA adapter is not loaded locally (requires CUDA GPU + Unsloth). "
                     "Showing deterministic schema-validated MCP tool routing preview."
            ),
        }


qwen_tool_service = QwenToolService()
