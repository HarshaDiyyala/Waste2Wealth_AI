import React, { useEffect, useState } from 'react';
import { Layers, Plus, X, Users } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { MaterialCategory, WastePool } from '../types';

interface Props {
  categories: MaterialCategory[];
  onToast: (msg: string) => void;
}

export const PoolsPage: React.FC<Props> = ({ categories, onToast }) => {
  const [pools, setPools] = useState<WastePool[]>([]);
  const [showCreate, setShowCreate] = useState(false);
  const [joinPool, setJoinPool] = useState<WastePool | null>(null);
  const [contribKg, setContribKg] = useState('500');

  const [title, setTitle] = useState('');
  const [catSlug, setCatSlug] = useState('textile');
  const [targetKg, setTargetKg] = useState('3000');
  const [city, setCity] = useState('Hyderabad');
  const [stateName, setStateName] = useState('Telangana');

  const loadPools = async () => {
    const data = await apiRequest<WastePool[]>('/pools');
    setPools(data);
  };

  useEffect(() => {
    loadPools().catch((e) => onToast(e.message));
  }, []);

  const createPool = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/pools', {
        method: 'POST',
        body: JSON.stringify({
          title,
          category_slug: catSlug,
          target_quantity_kg: Number(targetKg),
          city,
          state: stateName,
        }),
      });
      setShowCreate(false);
      setTitle('');
      onToast('Collaborative waste pool created.');
      loadPools();
    } catch (err: any) {
      onToast(err.message);
    }
  };

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!joinPool) return;
    try {
      await apiRequest(`/pools/${joinPool.id}/join`, {
        method: 'POST',
        body: JSON.stringify({ contributed_kg: Number(contribKg) }),
      });
      onToast(`Contributed ${contribKg} kg to ${joinPool.title}.`);
      setJoinPool(null);
      loadPools();
    } catch (err: any) {
      onToast(err.message);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Collaborative Waste Pooling</h2>
          <p className="text-xs text-slate-500">Module 10: Combine compatible small waste batches across industries to meet bulk buyer demand.</p>
        </div>
        <button onClick={() => setShowCreate(true)} className="w2w-btn-primary text-xs">
          <Plus className="h-4 w-4" /> Create Waste Pool
        </button>
      </div>

      <div className="grid gap-5 md:grid-cols-2">
        {pools.map((p) => {
          const pct = Math.min(100, Math.round((p.current_quantity_kg / Math.max(p.target_quantity_kg, 1)) * 100));
          return (
            <div key={p.id} className="w2w-card p-5 space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="w2w-badge bg-emerald-50 text-emerald-700 capitalize">{p.category_slug}</span>
                    <span className={`w2w-badge ${p.status === 'Ready' ? 'bg-emerald-100 text-emerald-800' : 'bg-sky-100 text-sky-800'}`}>{p.status}</span>
                    {Boolean(p.is_demo) && <span className="w2w-badge bg-amber-100 text-amber-800">DEMO</span>}
                  </div>
                  <h3 className="mt-2 text-base font-bold text-slate-900">{p.title}</h3>
                  <p className="text-xs text-slate-500">{p.city}, {p.state} · Created by {p.creator_name}</p>
                </div>
                <Layers className="h-5 w-5 text-emerald-600 shrink-0" />
              </div>

              <div>
                <div className="mb-1 flex justify-between text-xs font-medium">
                  <span className="text-slate-700">{Number(p.current_quantity_kg).toLocaleString()} kg pooled</span>
                  <span className="text-slate-500">Target: {Number(p.target_quantity_kg).toLocaleString()} kg ({pct}%)</span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                  <div className="h-full rounded-full bg-emerald-600 transition-all" style={{ width: `${pct}%` }} />
                </div>
              </div>

              <div className="space-y-1.5 rounded-lg bg-slate-50 p-3 text-xs">
                <div className="flex items-center gap-1.5 font-semibold text-slate-700">
                  <Users className="h-3.5 w-3.5" /> Pool Contributions ({p.members.length})
                </div>
                {p.members.map((m) => (
                  <div key={m.id} className="flex justify-between text-slate-600">
                    <span>{m.organization_name}</span>
                    <strong>{Number(m.contributed_kg).toLocaleString()} kg</strong>
                  </div>
                ))}
              </div>

              <button onClick={() => setJoinPool(p)} className="w2w-btn-secondary w-full text-xs">
                Contribute Compatible Batch
              </button>
            </div>
          );
        })}
      </div>

      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between bg-navy-900 px-6 py-4 text-white">
              <h3 className="text-base font-semibold">Create Collaborative Pool</h3>
              <button onClick={() => setShowCreate(false)} className="p-1 text-slate-300 hover:text-white"><X className="h-5 w-5" /></button>
            </div>
            <form onSubmit={createPool} className="space-y-3 p-6">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Pool Title</label>
                <input className="w2w-input" required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g., Telangana Cotton Offcut Pool" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Category</label>
                  <select className="w2w-input" value={catSlug} onChange={(e) => setCatSlug(e.target.value)}>
                    {categories.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Target Qty (kg)</label>
                  <input type="number" className="w2w-input" required min="100" value={targetKg} onChange={(e) => setTargetKg(e.target.value)} />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">City</label>
                  <input className="w2w-input" required value={city} onChange={(e) => setCity(e.target.value)} />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">State</label>
                  <input className="w2w-input" required value={stateName} onChange={(e) => setStateName(e.target.value)} />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowCreate(false)} className="w2w-btn-secondary">Cancel</button>
                <button type="submit" className="w2w-btn-primary">Create Pool</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {joinPool && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between bg-navy-900 px-6 py-4 text-white">
              <h3 className="text-base font-semibold">Contribute to Pool</h3>
              <button onClick={() => setJoinPool(null)} className="p-1 text-slate-300 hover:text-white"><X className="h-5 w-5" /></button>
            </div>
            <form onSubmit={handleJoin} className="space-y-4 p-6">
              <p className="text-xs text-slate-600">{joinPool.title} ({joinPool.category_slug})</p>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Quantity to Contribute (kg)</label>
                <input type="number" className="w2w-input" required min="1" value={contribKg} onChange={(e) => setContribKg(e.target.value)} />
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setJoinPool(null)} className="w2w-btn-secondary">Cancel</button>
                <button type="submit" className="w2w-btn-primary">Join Pool</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
