import React, { useMemo } from 'react';
import { GraphVisualizer } from './GraphVisualizer';

export function SchemaVisualizer({ schema, height = 420 }) {
  const graph = useMemo(() => {
    const nodes = (schema?.nodes || []).map((n) => ({
      id: `label:${n.label}`,
      label: n.label,
      display_name: `${n.label} (${n.count ?? 0})`,
      properties: Object.fromEntries((n.properties || []).map((p) => [p.name, p.type])),
    }));
    const edges = (schema?.relationships || []).map((r, i) => ({
      id: `rel:${r.source}:${r.type}:${r.target}:${i}`,
      source: `label:${r.source}`,
      target: `label:${r.target}`,
      type: `${r.type}${r.count ? ` (${r.count})` : ''}`,
      properties: Object.fromEntries((r.properties || []).map((p) => [p.name, p.type])),
    }));
    return { nodes, edges };
  }, [schema]);

  return (
    <GraphVisualizer
      graph={graph}
      height={height}
      emptyMessage="No schema nodes detected yet. Connect a Neo4j database or import CSV/JSON data."
    />
  );
}
