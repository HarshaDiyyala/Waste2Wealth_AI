import React, { useEffect, useState } from 'react';
import { Search, Plus, X, CheckCircle2, AlertTriangle, QrCode } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { BuyerRequirement, MaterialCategory, User } from '../types';

interface Props {
  user: User;
  categories: MaterialCategory[];
  onOpenPassport: (passportId: string) => void;
  onToast: (msg: string) => void;
}

export const ReverseMatchingPage: React.FC<Props> = ({ user, categories, onOpenPassport, onToast }) => {
  const [reqs, setReqs] = useState<BuyerRequirement[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [result, setResult] = useState<any>(null);
  const [showCreate, setShowCreate] = useState(false);

  const [title, setTitle] = useState('');
  const [catSlug, setCatSlug] = useState('textile');
  const [spec, setSpec] = useState('');
  const [qty, setQty] = useState('3000');
  const [grade, setGrade] = useState<'A' | 'B' | 'C'>('B');
  const [budget, setBudget] = useState('360');
  const [city, setCity] = useState(user.city || 'Hyderabad');
  const [stateName, setStateName] = useState(user.state || 'Telangana');

  const loadReqs = async () => {
    const data = await apiRequest<BuyerRequirement[]>('/requirements');
    setReqs(data);
    if (data.length > 0 && !selectedId) {
      runMatch(data[0].id);
    }
  };

  useEffect(() => {
    loadReqs().catch((e) => onToast(e.message));
  }, []);

  const runMatch = async (id: string) => {
    setSelectedId(id);
    try {
      const res = await apiRequest(`/requirements/${id}/reverse-matches`);
      setResult(res);
    } catch (e: any) {
      onToast(e.message);
    }
  };

  const createReq = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const created = await apiRequest<BuyerRequirement>('/requirements', {
        method: 'POST',
        body: JSON.stringify({
          title,
          category_slug: catSlug,
          material_spec: spec,
          required_quantity_kg: Number(qty),
          min_quality_grade: grade,
          max_budget_usd_per_ton: Number(budget),
          delivery_city: city,
          delivery_state: stateName,
        }),
      });
      setShowCreate(false);
      setTitle('');
      setSpec('');
      onToast('Buyer requirement published.');
      await loadReqs();
      runMatch(created.id);
    } catch (err: any) {
      onToast(err.message);
    }
  };

  const canCreate = user.role === 'buyer' || user.role === 'recycler' || user.role === 'admin';

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">AI Waste-to-Demand Reverse Matching</h2>
          <p className="text-xs text-slate-500">Module 7: Buyers publish raw material requirements; AI identifies single or combined supplier batches.</p>
        </div>
        {canCreate && (
          <button onClick={() => setShowCreate(true)} className="w2w-btn-primary text-xs">
            <Plus className="h-4 w-4" /> Publish Buyer Requirement
          </button>
        )}
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        {/* Requirements List */}
        <div className="space-y-2.5">
          <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">Open Feedstock Requirements</div>
          {reqs.map((r) => (
            <button
              key={r.id}
              onClick={() => runMatch(r.id)}
              className={`w-full rounded-xl border p-4 text-left transition ${
                selectedId === r.id ? 'border-emerald-500 bg-emerald-50/50 shadow-sm' : 'border-slate-200 bg-white hover:border-slate-300'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="w2w-badge bg-slate-100 text-slate-700 capitalize">{r.category_slug}</span>
                <span className="text-xs font-semibold text-emerald-700">Max ${r.max_budget_usd_per_ton}/t</span>
              </div>
              <div className="mt-2 text-sm font-bold text-slate-900">{r.title}</div>
              <div className="mt-1 text-xs text-slate-500">
                {r.buyer_name} · <strong>{Number(r.required_quantity_kg).toLocaleString()} kg</strong>
              </div>
            </button>
          ))}
        </div>

        {/* Reverse Match Analysis */}
        <div className="w2w-card p-5 lg:col-span-2">
          {!result ? (
            <div className="flex h-64 items-center justify-center text-sm text-slate-400">
              <Search className="mr-2 h-4 w-4" /> Select a buyer requirement to run reverse matching
            </div>
          ) : (
            <div className="space-y-4">
              <div>
                <h3 className="text-base font-bold text-slate-900">{result.requirement_title}</h3>
                <div className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-3">
                  <div className="rounded-lg bg-slate-50 p-3">
                    <div className="text-[11px] text-slate-500">Required</div>
                    <div className="text-lg font-bold text-slate-900">{Number(result.required_quantity_kg).toLocaleString()} kg</div>
                  </div>
                  <div className="rounded-lg bg-emerald-50 p-3">
                    <div className="text-[11px] text-emerald-700">Combined Supply</div>
                    <div className="text-lg font-bold text-emerald-800">{Number(result.combined_available_kg).toLocaleString()} kg</div>
                  </div>
                  <div className="rounded-lg bg-amber-50 p-3">
                    <div className="text-[11px] text-amber-700">Supply Gap</div>
                    <div className="text-lg font-bold text-amber-800">{Number(result.supply_gap_kg).toLocaleString()} kg</div>
                  </div>
                </div>
              </div>

              {result.pooling_recommended && (
                <div className="flex items-center gap-2 rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-xs text-sky-900">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-sky-600" />
                  No single listing covers the full quantity—<strong>collaborative waste pooling</strong> is recommended to combine suppliers!
                </div>
              )}

              <div className="space-y-3">
                {result.suppliers?.length > 0 ? result.suppliers.map((s: any) => (
                  <div key={s.listing_id} className="rounded-xl border border-slate-200 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="font-bold text-slate-900 text-sm">{s.title}</div>
                        <div className="text-xs text-slate-500">{s.seller_name} · {s.city} ({s.distance_km} km)</div>
                      </div>
                      <span className="w2w-badge bg-emerald-100 text-emerald-800 font-bold">{s.match_score}% Fit</span>
                    </div>
                    <p className="mt-1.5 text-xs text-slate-600">{s.reason}</p>
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2 text-xs">
                      <div className="flex gap-3">
                        <span>Avail: <strong>{Number(s.available_quantity_kg).toLocaleString()} kg</strong></span>
                        <span>Price: <strong className="text-emerald-700">${s.unit_price_usd_per_ton}/t</strong></span>
                        <span className="text-slate-500">{s.verification_status}</span>
                      </div>
                      <button onClick={() => onOpenPassport(s.passport_id)} className="inline-flex items-center gap-1 font-semibold text-emerald-700 hover:underline">
                        <QrCode className="h-3.5 w-3.5" /> Passport
                      </button>
                    </div>
                  </div>
                )) : (
                  <div className="py-10 text-center text-sm text-slate-400">No compatible suppliers currently listed for this requirement.</div>
                )}
              </div>
              {result.can_fulfill_combined && (
                <div className="flex items-center gap-2 text-xs font-medium text-emerald-700">
                  <CheckCircle2 className="h-4 w-4" /> Full demand volume can be fulfilled using the combined available supply.
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between bg-navy-900 px-6 py-4 text-white">
              <h3 className="text-base font-semibold">Publish Buyer Requirement</h3>
              <button onClick={() => setShowCreate(false)} className="p-1 text-slate-300 hover:text-white"><X className="h-5 w-5" /></button>
            </div>
            <form onSubmit={createReq} className="space-y-3 p-6">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Requirement Title</label>
                <input className="w2w-input" required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g., Clean Cotton Cellulose Feedstock" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Category</label>
                  <select className="w2w-input" value={catSlug} onChange={(e) => setCatSlug(e.target.value)}>
                    {categories.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Min Quality Grade</label>
                  <select className="w2w-input" value={grade} onChange={(e) => setGrade(e.target.value as any)}>
                    <option value="A">A</option>
                    <option value="B">B</option>
                    <option value="C">C</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Material Specification</label>
                <textarea className="w2w-input" rows={2} required value={spec} onChange={(e) => setSpec(e.target.value)} placeholder="Moisture limits, purity, blend constraints..." />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Required Quantity (kg)</label>
                  <input type="number" className="w2w-input" required min="1" value={qty} onChange={(e) => setQty(e.target.value)} />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Max Budget ($/ton)</label>
                  <input type="number" className="w2w-input" required min="1" value={budget} onChange={(e) => setBudget(e.target.value)} />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Delivery City</label>
                  <input className="w2w-input" required value={city} onChange={(e) => setCity(e.target.value)} />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">State</label>
                  <input className="w2w-input" required value={stateName} onChange={(e) => setStateName(e.target.value)} />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowCreate(false)} className="w2w-btn-secondary">Cancel</button>
                <button type="submit" className="w2w-btn-primary">Publish & Find Suppliers</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
