import React, { useEffect, useState } from 'react';
import { Network, Info } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { MaterialCategory } from '../types';

interface Props {
  categories: MaterialCategory[];
}

const ROLE_COLOR: Record<string, string> = {
  seller: '#10B981',
  recycler: '#0EA5E9',
  buyer: '#6366F1',
};

const EDGE_COLOR: Record<string, string> = {
  completed_exchange: '#059669',
  potential_match: '#0EA5E9',
  transformation_pathway: '#F59E0B',
};

export const SymbiosisPage: React.FC<Props> = ({ categories }) => {
  const [catFilter, setCatFilter] = useState('all');
  const [graph, setGraph] = useState<any>(null);
  const [selectedNode, setSelectedNode] = useState<any>(null);
  const [selectedEdge, setSelectedEdge] = useState<any>(null);

  useEffect(() => {
    const q = catFilter === 'all' ? '' : `?category=${encodeURIComponent(catFilter)}`;
    apiRequest(`/symbiosis/network${q}`).then((d) => {
      setGraph(d);
      setSelectedNode(null);
      setSelectedEdge(null);
    });
  }, [catFilter]);

  const nodeById = (id: string) => (graph?.nodes || []).find((n: any) => n.id === id);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">AI Industrial Symbiosis Network</h2>
          <p className="text-xs text-slate-500">Module 4: Multi-industry resource flow graph built dynamically from platform records ({graph?.engine || 'graph engine'}).</p>
        </div>
        <select className="w2w-input w-52 text-xs" value={catFilter} onChange={(e) => setCatFilter(e.target.value)}>
          <option value="all">All Material Streams</option>
          {categories.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}
        </select>
      </div>

      {/* Metrics bar */}
      {graph?.metrics && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="w2w-card p-3.5"><div className="text-[11px] text-slate-500">Connected Industries</div><div className="text-xl font-bold text-slate-900">{graph.metrics.node_count}</div></div>
          <div className="w2w-card p-3.5"><div className="text-[11px] text-slate-500">Resource Corridors</div><div className="text-xl font-bold text-emerald-700">{graph.metrics.edge_count}</div></div>
          <div className="w2w-card p-3.5"><div className="text-[11px] text-slate-500">Network Density</div><div className="text-xl font-bold text-slate-900">{graph.metrics.network_density}</div></div>
          <div className="w2w-card p-3.5"><div className="text-[11px] text-slate-500">Total Flow Value</div><div className="text-xl font-bold text-emerald-700">${Number(graph.metrics.total_potential_value_usd).toLocaleString()}</div></div>
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-3">
        {/* Interactive SVG Graph */}
        <div className="w2w-card overflow-hidden p-3 lg:col-span-2">
          <div className="mb-2 flex flex-wrap items-center gap-4 px-2 text-[11px] text-slate-600">
            <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-emerald-500" /> Seller</span>
            <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-sky-500" /> Recycler / Processor</span>
            <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-indigo-500" /> Buyer</span>
            <span className="ml-auto inline-flex items-center gap-2">
              <span className="h-0.5 w-4 bg-emerald-600" /> Completed
              <span className="h-0.5 w-4 bg-sky-500" /> Match
              <span className="h-0.5 w-4 bg-amber-500" /> Pathway
            </span>
          </div>

          <div className="overflow-x-auto rounded-xl bg-navy-950 p-2">
            <svg viewBox="0 0 960 470" className="min-w-[680px] w-full">
              <defs>
                <marker id="arrow" viewBox="0 0 10 10" refX="26" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                  <path d="M 0 1 L 10 5 L 0 9 z" fill="#94A3B8" />
                </marker>
              </defs>

              <text x="150" y="34" fill="#94A3B8" fontSize="11" fontWeight="600" textAnchor="middle">WASTE SELLERS</text>
              <text x="480" y="34" fill="#94A3B8" fontSize="11" fontWeight="600" textAnchor="middle">RECYCLERS / PROCESSORS</text>
              <text x="810" y="34" fill="#94A3B8" fontSize="11" fontWeight="600" textAnchor="middle">INDUSTRIAL BUYERS</text>

              {(graph?.edges || []).map((e: any) => {
                const s = nodeById(e.source);
                const t = nodeById(e.target);
                if (!s || !t) return null;
                const active = selectedEdge?.id === e.id || selectedNode?.id === s.id || selectedNode?.id === t.id;
                const mx = (s.x + t.x) / 2;
                const my = (s.y + t.y) / 2 - 22;
                return (
                  <path
                    key={e.id}
                    d={`M ${s.x} ${s.y} Q ${mx} ${my} ${t.x} ${t.y}`}
                    fill="none"
                    stroke={EDGE_COLOR[e.relationship_type] || '#64748B'}
                    strokeWidth={active ? 3.5 : 2}
                    strokeOpacity={active ? 1 : 0.55}
                    markerEnd="url(#arrow)"
                    className="cursor-pointer transition-all"
                    onClick={() => { setSelectedEdge(e); setSelectedNode(null); }}
                  />
                );
              })}

              {(graph?.nodes || []).map((n: any) => {
                const isSel = selectedNode?.id === n.id;
                return (
                  <g
                    key={n.id}
                    className="cursor-pointer"
                    onClick={() => { setSelectedNode(n); setSelectedEdge(null); }}
                  >
                    <circle
                      cx={n.x}
                      cy={n.y}
                      r={isSel ? 22 : 18}
                      fill={ROLE_COLOR[n.role_type] || '#10B981'}
                      stroke={isSel ? '#FFFFFF' : '#0B1220'}
                      strokeWidth={isSel ? 3 : 2}
                    />
                    <text x={n.x} y={n.y + 4} fill="#FFFFFF" fontSize="10" fontWeight="700" textAnchor="middle">
                      {n.degree}
                    </text>
                    <rect x={n.x - 86} y={n.y + 23} width="172" height="22" rx="6" fill="#0F172A" fillOpacity="0.88" />
                    <text x={n.x} y={n.y + 37} fill="#E2E8F0" fontSize="10" fontWeight="500" textAnchor="middle">
                      {n.label.replace(' [DEMO]', '').slice(0, 26)}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        </div>

        {/* Inspector Panel */}
        <div className="w2w-card p-5 space-y-4">
          <div className="flex items-center gap-2 font-bold text-slate-900">
            <Network className="h-4 w-4 text-emerald-600" /> Flow Inspector
          </div>

          {!selectedNode && !selectedEdge && (
            <div className="rounded-xl bg-slate-50 p-4 text-xs text-slate-600 leading-relaxed">
              Click any <strong>industry node</strong> or <strong>connection curve</strong> on the graph to inspect material flows, volume, estimated value, and symbiosis explanation.
            </div>
          )}

          {selectedNode && (
            <div className="space-y-2.5 text-xs">
              <span className="w2w-badge bg-emerald-100 text-emerald-800 capitalize">{selectedNode.role_type}</span>
              <h4 className="text-sm font-bold text-slate-900">{selectedNode.label}</h4>
              <p className="text-slate-600">{selectedNode.industry_type} · {selectedNode.city}, {selectedNode.state}</p>
              <div className="rounded-lg bg-slate-50 p-3">
                Active Symbiosis Links: <strong>{selectedNode.degree}</strong>
              </div>
            </div>
          )}

          {selectedEdge && (
            <div className="space-y-2.5 text-xs">
              <span className="w2w-badge bg-sky-100 text-sky-800 capitalize">{selectedEdge.relationship_type.replace('_', ' ')}</span>
              <h4 className="text-sm font-bold text-slate-900">{selectedEdge.material}</h4>
              <p className="text-slate-600">{selectedEdge.explanation}</p>
              <div className="grid grid-cols-2 gap-2 rounded-lg bg-slate-50 p-3">
                <div><div className="text-slate-400">Volume</div><strong>{Number(selectedEdge.quantity_kg).toLocaleString()} kg</strong></div>
                <div><div className="text-slate-400">Est. Value</div><strong className="text-emerald-700">${Number(selectedEdge.estimated_value_usd).toLocaleString()}</strong></div>
              </div>
            </div>
          )}

          <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-[11px] text-amber-900">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
            <span>{graph?.data_notice}</span>
          </div>
        </div>
      </div>
    </div>
  );
};
