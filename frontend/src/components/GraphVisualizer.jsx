import React, { useEffect, useRef, useState } from 'react';
import cytoscape from 'cytoscape';
import { Maximize2, RefreshCw, ZoomIn, ZoomOut } from 'lucide-react';
import { colorForLabel } from '../lib/utils';

export function GraphVisualizer({ graph, height = 430, emptyMessage = 'Run a query returning nodes or relationships to visualize the graph.' }) {
  const containerRef = useRef(null);
  const cyRef = useRef(null);
  const [selected, setSelected] = useState(null);
  const [layoutName, setLayoutName] = useState('cose');

  const nodes = graph?.nodes || [];
  const edges = graph?.edges || [];

  useEffect(() => {
    if (!containerRef.current || nodes.length === 0) return;

    const elements = [
      ...nodes.map((n) => ({
        data: {
          id: n.id,
          label: n.display_name || n.label || n.id,
          nodeLabel: n.label || 'Node',
          color: colorForLabel(n.label),
          raw: n,
          kind: 'node',
        },
      })),
      ...edges.map((e) => ({
        data: {
          id: e.id,
          source: e.source,
          target: e.target,
          label: e.type,
          raw: e,
          kind: 'edge',
        },
      })),
    ];

    const cy = cytoscape({
      container: containerRef.current,
      elements,
      style: [
        {
          selector: 'node',
          style: {
            'background-color': 'data(color)',
            label: 'data(label)',
            color: '#0f172a',
            'font-family': 'Inter, sans-serif',
            'font-size': '11px',
            'font-weight': 600,
            'text-valign': 'bottom',
            'text-margin-y': 6,
            'text-background-color': '#ffffff',
            'text-background-opacity': 0.92,
            'text-background-padding': '3px',
            'text-background-shape': 'roundrectangle',
            width: 34,
            height: 34,
            'border-width': 2.5,
            'border-color': '#ffffff',
          },
        },
        {
          selector: 'node:selected',
          style: {
            'border-color': '#1d6996',
            'border-width': 3.5,
            width: 40,
            height: 40,
          },
        },
        {
          selector: 'edge',
          style: {
            width: 1.8,
            'line-color': '#94a3b8',
            'target-arrow-color': '#1d6996',
            'target-arrow-shape': 'triangle',
            'curve-style': 'bezier',
            label: 'data(label)',
            color: '#475569',
            'font-family': 'JetBrains Mono, monospace',
            'font-size': '9px',
            'text-rotation': 'autorotate',
            'text-background-color': '#f8fafc',
            'text-background-opacity': 0.95,
            'text-background-padding': '2px',
          },
        },
        {
          selector: 'edge:selected',
          style: {
            'line-color': '#d97706',
            'target-arrow-color': '#d97706',
            width: 2.8,
            color: '#b45309',
          },
        },
      ],
      layout: { name: layoutName, animate: true, animationDuration: 400, padding: 36 },
      minZoom: 0.25,
      maxZoom: 3,
    });

    cy.on('tap', 'node', (evt) => setSelected({ kind: 'node', ...evt.target.data('raw') }));
    cy.on('tap', 'edge', (evt) => setSelected({ kind: 'edge', ...evt.target.data('raw') }));
    cy.on('tap', (evt) => {
      if (evt.target === cy) setSelected(null);
    });

    cyRef.current = cy;
    return () => {
      cy.destroy();
      cyRef.current = null;
    };
  }, [nodes, edges, layoutName]);

  if (nodes.length === 0) {
    return (
      <div
        className="flex items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50 text-sm text-slate-500 px-6 text-center"
        style={{ height }}
      >
        {emptyMessage}
      </div>
    );
  }

  const uniqueLabels = [...new Set(nodes.map((n) => n.label || 'Node'))];

  return (
    <div className="relative rounded-xl border border-slate-200 bg-[#f8fafc] overflow-hidden grid-bg">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white px-3 py-2">
        <div className="flex flex-wrap items-center gap-2">
          {uniqueLabels.map((lbl) => (
            <span key={lbl} className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 border border-slate-200 px-2.5 py-0.5 text-[11px] font-medium text-slate-700">
              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: colorForLabel(lbl) }} />
              {lbl}
            </span>
          ))}
        </div>
        <div className="flex items-center gap-1.5">
          <select
            value={layoutName}
            onChange={(e) => setLayoutName(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs text-slate-700 outline-none"
          >
            <option value="cose">Force</option>
            <option value="circle">Circle</option>
            <option value="breadthfirst">Hierarchy</option>
            <option value="grid">Grid</option>
          </select>
          <button type="button" onClick={() => cyRef.current?.zoom(cyRef.current.zoom() * 1.2)} className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900" title="Zoom in">
            <ZoomIn className="h-3.5 w-3.5" />
          </button>
          <button type="button" onClick={() => cyRef.current?.zoom(cyRef.current.zoom() * 0.8)} className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900" title="Zoom out">
            <ZoomOut className="h-3.5 w-3.5" />
          </button>
          <button type="button" onClick={() => cyRef.current?.fit(undefined, 36)} className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900" title="Fit graph">
            <Maximize2 className="h-3.5 w-3.5" />
          </button>
          <button type="button" onClick={() => cyRef.current?.layout({ name: layoutName, animate: true }).run()} className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900" title="Re-run layout">
            <RefreshCw className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div ref={containerRef} style={{ height }} className="w-full" />

      {selected && (
        <div className="absolute bottom-3 left-3 max-w-xs w-72 rounded-xl border border-slate-200 bg-white/95 p-3.5 shadow-xl backdrop-blur-md animate-fade-in">
          <div className="flex items-center justify-between mb-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900">
              <span
                className="h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: selected.kind === 'node' ? colorForLabel(selected.label) : '#d97706' }}
              />
              {selected.kind === 'node' ? selected.label : `[:${selected.type}]`}
            </span>
            <button onClick={() => setSelected(null)} className="text-[11px] text-slate-400 hover:text-slate-800">Close</button>
          </div>
          <div className="max-h-40 overflow-y-auto space-y-1 text-xs">
            {Object.entries(selected.properties || {}).length === 0 ? (
              <p className="text-slate-400 italic">No properties</p>
            ) : (
              Object.entries(selected.properties || {}).map(([k, v]) => (
                <div key={k} className="flex items-start justify-between gap-2 border-b border-slate-100 pb-1">
                  <span className="font-mono text-[#1d6996] shrink-0">{k}</span>
                  <span className="text-slate-700 text-right break-all">{String(v)}</span>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
