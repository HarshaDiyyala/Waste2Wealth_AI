import React, { useEffect, useState } from 'react';
import { Factory, Plus, Check, X, PackageCheck, ArrowRight } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { MaterialCategory, User } from '../types';

interface Props {
  user: User;
  categories: MaterialCategory[];
  onToast: (msg: string) => void;
}

export const RecyclerPage: React.FC<Props> = ({ user, categories, onToast }) => {
  const [subTab, setSubTab] = useState<'opportunities' | 'quotations' | 'jobs' | 'products'>(
    user.role === 'buyer' ? 'products' : 'opportunities'
  );
  const [opps, setOpps] = useState<any[]>([]);
  const [quotations, setQuotations] = useState<any[]>([]);
  const [jobs, setJobs] = useState<any[]>([]);
  const [products, setProducts] = useState<any[]>([]);

  const [quoteOpp, setQuoteOpp] = useState<any>(null);
  const [qMethod, setQMethod] = useState('');
  const [qFee, setQFee] = useState('75');
  const [qDays, setQDays] = useState('7');
  const [qOut, setQOut] = useState('');
  const [qYield, setQYield] = useState('0.80');
  const [qQty, setQQty] = useState('1000');

  const [showProduct, setShowProduct] = useState(false);
  const [pTitle, setPTitle] = useState('');
  const [pCat, setPCat] = useState('agri');
  const [pQty, setPQty] = useState('1000');
  const [pPrice, setPPrice] = useState('350');
  const [pSpecs, setPSpecs] = useState('');
  const [pSource, setPSource] = useState('');

  const loadAll = async () => {
    const reqs: Promise<any>[] = [
      apiRequest('/recovered-products').then(setProducts),
      apiRequest('/quotations').then(setQuotations),
      apiRequest('/processing-jobs').then(setJobs),
    ];
    if (user.role === 'recycler') {
      reqs.push(apiRequest('/recycler/opportunities').then((d) => setOpps(d.opportunities || [])));
    }
    await Promise.all(reqs).catch((e) => onToast(e.message));
  };

  useEffect(() => {
    loadAll();
  }, []);

  const submitQuote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quoteOpp) return;
    try {
      await apiRequest('/quotations', {
        method: 'POST',
        body: JSON.stringify({
          listing_id: quoteOpp.listing_id,
          input_quantity_kg: Number(qQty),
          processing_method: qMethod,
          processing_fee_usd_per_ton: Number(qFee),
          estimated_duration_days: Number(qDays),
          estimated_output_product: qOut,
          estimated_yield_ratio: Number(qYield),
        }),
      });
      onToast('Processing quotation submitted to seller.');
      setQuoteOpp(null);
      setSubTab('quotations');
      loadAll();
    } catch (err: any) {
      onToast(err.message);
    }
  };

  const actQuotation = async (id: string, action: 'accept' | 'reject' | 'withdraw') => {
    try {
      const res = await apiRequest(`/quotations/${id}/action`, {
        method: 'POST',
        body: JSON.stringify({ action }),
      });
      onToast(
        action === 'accept'
          ? `Quotation accepted! Processing Job ${res.processing_job_id} created.`
          : `Quotation ${res.status.toLowerCase()}.`
      );
      loadAll();
    } catch (err: any) {
      onToast(err.message);
    }
  };

  const advanceJob = async (jobId: string, status: string) => {
    try {
      await apiRequest(`/processing-jobs/${jobId}/status`, {
        method: 'POST',
        body: JSON.stringify({ status }),
      });
      onToast(`Processing job moved to "${status}".`);
      loadAll();
    } catch (err: any) {
      onToast(err.message);
    }
  };

  const publishProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/recovered-products', {
        method: 'POST',
        body: JSON.stringify({
          title: pTitle,
          category_slug: pCat,
          source_waste_description: pSource,
          quantity_kg: Number(pQty),
          unit_price_usd_per_ton: Number(pPrice),
          quality_grade: 'A',
          specifications: pSpecs,
        }),
      });
      onToast('Recovered product published to marketplace.');
      setShowProduct(false);
      setPTitle('');
      setPSpecs('');
      setPSource('');
      loadAll();
    } catch (err: any) {
      onToast(err.message);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Factory className="h-6 w-6 text-emerald-600" />
          <div>
            <h2 className="text-xl font-bold text-slate-900">
              {user.role === 'buyer' ? 'Recovered Products Marketplace' : 'Recycler & Processing Operations'}
            </h2>
            <p className="text-xs text-slate-500">
              Cross-role processing quotations, strict job lifecycle tracking, and secondary recovered products.
            </p>
          </div>
        </div>
        {user.role === 'recycler' && (
          <button onClick={() => setShowProduct(true)} className="w2w-btn-primary text-xs">
            <Plus className="h-4 w-4" /> Publish Recovered Product
          </button>
        )}
      </div>

      {/* Sub-navigation */}
      <div className="flex flex-wrap gap-2 rounded-xl bg-slate-200/70 p-1 text-xs font-medium">
        {user.role === 'recycler' && (
          <button onClick={() => setSubTab('opportunities')} className={`rounded-lg px-3.5 py-2 ${subTab === 'opportunities' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'}`}>
            Opportunities ({opps.length})
          </button>
        )}
        <button onClick={() => setSubTab('quotations')} className={`rounded-lg px-3.5 py-2 ${subTab === 'quotations' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'}`}>
          Quotations ({quotations.length})
        </button>
        <button onClick={() => setSubTab('jobs')} className={`rounded-lg px-3.5 py-2 ${subTab === 'jobs' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'}`}>
          Processing Jobs ({jobs.length})
        </button>
        <button onClick={() => setSubTab('products')} className={`rounded-lg px-3.5 py-2 ${subTab === 'products' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'}`}>
          Recovered Products ({products.length})
        </button>
      </div>

      {/* Opportunities */}
      {subTab === 'opportunities' && user.role === 'recycler' && (
        <div className="grid gap-4 md:grid-cols-2">
          {opps.map((o) => (
            <div key={o.listing_id} className="w2w-card p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="w2w-badge bg-emerald-50 text-emerald-700 capitalize">{o.category_slug}</span>
                <span className="w2w-badge bg-sky-100 text-sky-800 font-bold">{o.compatibility_score}% Match</span>
              </div>
              <h3 className="text-sm font-bold text-slate-900">{o.title}</h3>
              <p className="text-xs text-slate-500">{o.seller_name} · {o.location}</p>
              <div className="grid grid-cols-2 gap-2 rounded-lg bg-slate-50 p-3 text-xs">
                <div><span className="text-slate-400">Available:</span> <strong>{Number(o.available_quantity_kg).toLocaleString()} kg</strong></div>
                <div><span className="text-slate-400">Est. Fee:</span> <strong className="text-emerald-700">${o.estimated_processing_fee_usd}</strong></div>
              </div>
              <div className="text-xs text-slate-700 flex items-center gap-1.5">
                <ArrowRight className="h-3.5 w-3.5 text-emerald-600" />
                Potential Output: <strong>{o.potential_output_product}</strong>
              </div>
              <button
                onClick={() => {
                  setQuoteOpp(o);
                  setQQty(String(Math.min(2000, o.available_quantity_kg)));
                  setQOut(o.potential_output_product);
                  setQMethod('Sorting & Thermal/Mechanical Processing');
                }}
                className="w2w-btn-primary w-full text-xs"
              >
                Submit Processing Quotation
              </button>
            </div>
          ))}
          {opps.length === 0 && <div className="col-span-2 py-10 text-center text-sm text-slate-400">No matching listings found for your accepted material categories.</div>}
        </div>
      )}

      {/* Quotations */}
      {subTab === 'quotations' && (
        <div className="space-y-3">
          {quotations.map((q) => {
            const isSeller = q.seller_org_id === user.organization_id || user.role === 'admin';
            const isRecycler = q.recycler_org_id === user.organization_id;
            return (
              <div key={q.id} className="w2w-card flex flex-col justify-between gap-3 p-4 sm:flex-row sm:items-center">
                <div className="space-y-1 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-slate-900">{q.listing_title}</span>
                    <span className={`w2w-badge ${q.status === 'Accepted' ? 'bg-emerald-100 text-emerald-800' : q.status === 'Submitted' ? 'bg-amber-100 text-amber-800' : 'bg-slate-100 text-slate-600'}`}>{q.status}</span>
                  </div>
                  <div className="text-slate-600">
                    {q.recycler_name} → {q.seller_name} · <strong>{q.processing_method}</strong>
                  </div>
                  <div className="text-slate-500">
                    {Number(q.input_quantity_kg).toLocaleString()} kg · Fee: <strong>${q.processing_fee_usd_per_ton}/t</strong> · {q.estimated_duration_days} days · Est. Output: <strong>{q.estimated_output_product}</strong> ({Math.round(q.estimated_yield_ratio * 100)}% yield)
                  </div>
                </div>
                {q.status === 'Submitted' && (
                  <div className="flex gap-2">
                    {isSeller && (
                      <>
                        <button onClick={() => actQuotation(q.id, 'accept')} className="w2w-btn-primary px-3 py-1.5 text-xs"><Check className="h-3.5 w-3.5" /> Accept</button>
                        <button onClick={() => actQuotation(q.id, 'reject')} className="w2w-btn-secondary px-3 py-1.5 text-xs text-red-600"><X className="h-3.5 w-3.5" /> Reject</button>
                      </>
                    )}
                    {isRecycler && !isSeller && (
                      <button onClick={() => actQuotation(q.id, 'withdraw')} className="w2w-btn-secondary px-3 py-1.5 text-xs">Withdraw</button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
          {quotations.length === 0 && <div className="w2w-card py-10 text-center text-xs text-slate-400">No processing quotations yet.</div>}
        </div>
      )}

      {/* Jobs */}
      {subTab === 'jobs' && (
        <div className="space-y-3">
          {jobs.map((j) => (
            <div key={j.id} className="w2w-card p-4 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-slate-900">{j.output_product}</span>
                    <span className="w2w-badge bg-sky-100 text-sky-800">{j.status}</span>
                  </div>
                  <div className="mt-1 text-xs text-slate-600">
                    Input: {j.listing_title} ({Number(j.input_quantity_kg).toLocaleString()} kg) · {j.recycler_name}
                  </div>
                </div>
                <div className="text-right text-xs text-emerald-700 font-semibold">
                  Recovered: {Number(j.recovered_output_kg || 0).toLocaleString()} kg
                </div>
              </div>
              {user.role === 'recycler' && j.allowed_next_statuses?.length > 0 && (
                <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-2.5">
                  {j.allowed_next_statuses.map((ns: string) => (
                    <button key={ns} onClick={() => advanceJob(j.id, ns)} className="w2w-btn-primary px-2.5 py-1 text-xs">
                      Mark {ns}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ))}
          {jobs.length === 0 && <div className="w2w-card py-10 text-center text-xs text-slate-400">No active processing jobs yet.</div>}
        </div>
      )}

      {/* Recovered Products */}
      {subTab === 'products' && (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {products.map((p) => (
            <div key={p.id} className="w2w-card p-5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="w2w-badge bg-teal-100 text-teal-800"><PackageCheck className="h-3 w-3" /> Recovered Product</span>
                <span className="w2w-badge bg-slate-100 text-slate-700">{p.verification_status}</span>
              </div>
              <h3 className="text-sm font-bold text-slate-900">{p.title}</h3>
              <p className="text-xs text-slate-600">{p.source_waste_description}</p>
              <div className="rounded-lg bg-slate-50 p-2.5 text-xs space-y-1">
                <div className="flex justify-between"><span>Available:</span><strong>{Number(p.quantity_kg).toLocaleString()} kg</strong></div>
                <div className="flex justify-between"><span>Price:</span><strong className="text-emerald-700">${p.unit_price_usd_per_ton}/ton</strong></div>
                <div className="text-[11px] text-slate-500">{p.specifications}</div>
              </div>
              <div className="text-[11px] text-slate-500">{p.recycler_name} · {p.location_city}</div>
            </div>
          ))}
        </div>
      )}

      {/* Submit Quotation Modal */}
      {quoteOpp && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between bg-navy-900 px-6 py-4 text-white">
              <h3 className="text-base font-semibold">Submit Processing Quotation</h3>
              <button onClick={() => setQuoteOpp(null)} className="p-1 text-slate-300 hover:text-white"><X className="h-5 w-5" /></button>
            </div>
            <form onSubmit={submitQuote} className="space-y-3 p-6 text-xs">
              <div className="font-semibold text-slate-900">{quoteOpp.title}</div>
              <div>
                <label className="mb-1 block font-medium text-slate-700">Processing Method</label>
                <input className="w2w-input" required value={qMethod} onChange={(e) => setQMethod(e.target.value)} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div><label className="mb-1 block font-medium text-slate-700">Input Qty (kg)</label><input type="number" className="w2w-input" required value={qQty} onChange={(e) => setQQty(e.target.value)} /></div>
                <div><label className="mb-1 block font-medium text-slate-700">Processing Fee ($/t)</label><input type="number" className="w2w-input" required value={qFee} onChange={(e) => setQFee(e.target.value)} /></div>
                <div><label className="mb-1 block font-medium text-slate-700">Duration (days)</label><input type="number" className="w2w-input" required value={qDays} onChange={(e) => setQDays(e.target.value)} /></div>
                <div><label className="mb-1 block font-medium text-slate-700">Est. Yield Ratio (0.05–1)</label><input type="number" step="0.01" className="w2w-input" required value={qYield} onChange={(e) => setQYield(e.target.value)} /></div>
              </div>
              <div><label className="mb-1 block font-medium text-slate-700">Estimated Recovered Output Product</label><input className="w2w-input" required value={qOut} onChange={(e) => setQOut(e.target.value)} /></div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setQuoteOpp(null)} className="w2w-btn-secondary">Cancel</button>
                <button type="submit" className="w2w-btn-primary">Send Quotation</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Publish Recovered Product Modal */}
      {showProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between bg-navy-900 px-6 py-4 text-white">
              <h3 className="text-base font-semibold">Publish Recovered Product</h3>
              <button onClick={() => setShowProduct(false)} className="p-1 text-slate-300 hover:text-white"><X className="h-5 w-5" /></button>
            </div>
            <form onSubmit={publishProduct} className="space-y-3 p-6 text-xs">
              <div><label className="mb-1 block font-medium text-slate-700">Product Title</label><input className="w2w-input" required value={pTitle} onChange={(e) => setPTitle(e.target.value)} placeholder="e.g., Mechanically Recovered Cotton Fibre" /></div>
              <div className="grid grid-cols-3 gap-3">
                <div><label className="mb-1 block font-medium text-slate-700">Category</label><select className="w2w-input" value={pCat} onChange={(e) => setPCat(e.target.value)}>{categories.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}</select></div>
                <div><label className="mb-1 block font-medium text-slate-700">Quantity (kg)</label><input type="number" className="w2w-input" required value={pQty} onChange={(e) => setPQty(e.target.value)} /></div>
                <div><label className="mb-1 block font-medium text-slate-700">Price ($/ton)</label><input type="number" className="w2w-input" required value={pPrice} onChange={(e) => setPPrice(e.target.value)} /></div>
              </div>
              <div><label className="mb-1 block font-medium text-slate-700">Source Waste Feedstock</label><input className="w2w-input" value={pSource} onChange={(e) => setPSource(e.target.value)} placeholder="Derived from..." /></div>
              <div><label className="mb-1 block font-medium text-slate-700">Output Specifications</label><textarea className="w2w-input" rows={2} value={pSpecs} onChange={(e) => setPSpecs(e.target.value)} /></div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowProduct(false)} className="w2w-btn-secondary">Cancel</button>
                <button type="submit" className="w2w-btn-primary">Publish Product</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
