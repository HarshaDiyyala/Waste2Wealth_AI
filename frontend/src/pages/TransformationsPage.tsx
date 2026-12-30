import React, { useEffect, useState } from 'react';
import { Sparkles, ArrowRight, ShieldAlert, Factory, Calculator } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { MaterialCategory, NavTab } from '../types';

interface Props {
  categories: MaterialCategory[];
  onNavigate: (tab: NavTab) => void;
}

export const TransformationsPage: React.FC<Props> = ({ categories, onNavigate }) => {
  const [catSlug, setCatSlug] = useState('textile');
  const [material, setMaterial] = useState('Cotton Offcuts');
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(false);

  const discover = async (slug = catSlug, mat = material) => {
    setLoading(true);
    try {
      const res = await apiRequest(`/ai/transformations?category=${encodeURIComponent(slug)}&material=${encodeURIComponent(mat)}`);
      setData(res);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    discover('textile', 'Cotton Offcuts');
  }, []);

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-bold text-slate-900">AI Waste Transformation & Alternative Product Discovery</h2>
        <p className="text-xs text-slate-500">Module 5: Discover higher-value recovery pathways validated against the curated platform transformation database.</p>
      </div>

      <div className="w2w-card flex flex-col gap-3 p-4 sm:flex-row sm:items-end">
        <div className="flex-1">
          <label className="mb-1 block text-xs font-medium text-slate-700">Waste Category</label>
          <select className="w2w-input" value={catSlug} onChange={(e) => setCatSlug(e.target.value)}>
            {categories.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}
          </select>
        </div>
        <div className="flex-1">
          <label className="mb-1 block text-xs font-medium text-slate-700">Material Keyword (optional)</label>
          <input className="w2w-input" value={material} onChange={(e) => setMaterial(e.target.value)} placeholder="e.g., cotton, rice husk, PET, sawdust" />
        </div>
        <button onClick={() => discover()} disabled={loading} className="w2w-btn-primary text-xs">
          <Sparkles className="h-4 w-4" /> {loading ? 'Discovering...' : 'Discover Pathways'}
        </button>
      </div>

      {data?.ai_caveat && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900">
          <strong>AI Technical Caveat:</strong> {data.ai_caveat}
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-2">
        {(data?.pathways || []).map((p: any) => (
          <div key={p.id} className="w2w-card flex flex-col justify-between p-5 space-y-4">
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="inline-flex items-center gap-2 text-xs font-semibold text-emerald-700">
                  <span>{p.original_material}</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                  <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-emerald-900">{p.output_product}</span>
                </div>
                <span className="w2w-badge bg-slate-100 text-slate-700">Confidence: {p.confidence_level}</span>
              </div>

              <div className="grid grid-cols-3 gap-2 rounded-xl bg-slate-50 p-3 text-xs">
                <div>
                  <div className="text-slate-400">Est. Processing</div>
                  <div className="font-bold text-slate-900">{p.estimated_processing_cost_usd_ton}/t</div>
                </div>
                <div>
                  <div className="text-slate-400">Possible Output</div>
                  <div className="font-bold text-emerald-700">{p.possible_output_value_usd_ton}/t</div>
                </div>
                <div>
                  <div className="text-slate-400">Est. Yield</div>
                  <div className="font-bold text-slate-900">{Math.round(p.yield_ratio * 100)}%</div>
                </div>
              </div>

              <div className="space-y-2 text-xs text-slate-700">
                <div><strong>Process:</strong> {p.transformation_process}</div>
                <div><strong>Required Capabilities:</strong> {p.required_capabilities}</div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <Factory className="h-3.5 w-3.5 text-slate-400" />
                  {p.potential_industries.map((ind: string) => (
                    <span key={ind} className="rounded-full border border-slate-200 bg-white px-2 py-0.5 text-[11px]">{ind}</span>
                  ))}
                </div>
                <div className="rounded-lg bg-sky-50 p-2.5 text-sky-900">
                  <strong>Feasibility:</strong> {p.feasibility_notes}
                </div>
                <div className="rounded-lg bg-amber-50 p-2.5 text-amber-900">
                  <strong>Safety & Regulatory:</strong> {p.safety_regulatory_notes}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between border-t border-slate-100 pt-3">
              <span className="text-[11px] text-slate-400">Validated via curated DB</span>
              <button onClick={() => onNavigate('simulator')} className="w2w-btn-secondary px-3 py-1.5 text-xs">
                <Calculator className="h-3.5 w-3.5" /> Simulate Economics
              </button>
            </div>
          </div>
        ))}
      </div>

      {data?.disclaimer && (
        <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <span>{data.disclaimer}</span>
        </div>
      )}
    </div>
  );
};
