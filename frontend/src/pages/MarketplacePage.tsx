import React, { useEffect, useState } from 'react';
import {
  Search, Plus, Sparkles, QrCode, Users, DollarSign, Upload, X, CheckCircle2, FileText,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { MaterialCategory, NavTab, User, WasteListing } from '../types';

interface Props {
  user: User;
  categories: MaterialCategory[];
  onOpenPassport: (passportId: string) => void;
  onNavigate: (tab: NavTab) => void;
  onToast: (msg: string) => void;
}

export const MarketplacePage: React.FC<Props> = ({ user, categories, onOpenPassport, onNavigate, onToast }) => {
  const [listings, setListings] = useState<WasteListing[]>([]);
  const [category, setCategory] = useState('all');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  const [showCreate, setShowCreate] = useState(false);
  const [matchResult, setMatchResult] = useState<any>(null);
  const [offerListing, setOfferListing] = useState<WasteListing | null>(null);
  const [offerQty, setOfferQty] = useState('1000');
  const [offerPrice, setOfferPrice] = useState('300');
  const [offerMsg, setOfferMsg] = useState('');
  const [draftText, setDraftText] = useState<string | null>(null);

  // Create form state
  const [title, setTitle] = useState('');
  const [catSlug, setCatSlug] = useState('textile');
  const [subcategory, setSubcategory] = useState('');
  const [desc, setDesc] = useState('');
  const [qty, setQty] = useState('1500');
  const [price, setPrice] = useState('310');
  const [grade, setGrade] = useState<'A' | 'B' | 'C'>('A');
  const [moisture, setMoisture] = useState('8');
  const [purity, setPurity] = useState('96');
  const [city, setCity] = useState(user.city || 'Hyderabad');
  const [stateName, setStateName] = useState(user.state || 'Telangana');
  const [imageB64, setImageB64] = useState<string | null>(null);
  const [imageMime, setImageMime] = useState('image/jpeg');
  const [aiClass, setAiClass] = useState<any>(null);
  const [priceEst, setPriceEst] = useState<any>(null);
  const [busyAi, setBusyAi] = useState(false);

  const loadListings = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (category !== 'all') params.set('category', category);
      if (search.trim()) params.set('q', search.trim());
      const data = await apiRequest<WasteListing[]>(`/listings?${params.toString()}`);
      setListings(data);
    } catch (e: any) {
      onToast(e.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadListings();
  }, [category]);

  const handleImageUpload = (file: File | undefined) => {
    if (!file) return;
    if (file.size > 4 * 1024 * 1024) {
      onToast('Please upload an image smaller than 4 MB.');
      return;
    }
    setImageMime(file.type || 'image/jpeg');
    const reader = new FileReader();
    reader.onload = () => setImageB64(String(reader.result));
    reader.readAsDataURL(file);
  };

  const runAIClassify = async () => {
    if (!title.trim()) {
      onToast('Enter a material title before running AI classification.');
      return;
    }
    setBusyAi(true);
    try {
      const res = await apiRequest('/ai/classify', {
        method: 'POST',
        body: JSON.stringify({
          title,
          description: desc,
          hint_category: catSlug,
          image_base64: imageB64,
          mime_type: imageMime,
        }),
      });
      setAiClass(res);
      if (res.category_slug) setCatSlug(res.category_slug);
      if (res.subcategory) setSubcategory(res.subcategory);
      onToast(`AI classified as ${res.category_slug} (${Math.round((res.confidence || 0.7) * 100)}% confidence).`);
    } catch (e: any) {
      onToast(e.message);
    } finally {
      setBusyAi(false);
    }
  };

  const runPriceEstimate = async () => {
    try {
      const res = await apiRequest('/ai/price-estimate', {
        method: 'POST',
        body: JSON.stringify({
          category_slug: catSlug,
          quantity_kg: Number(qty) || 1000,
          quality_grade: grade,
          purity_pct: purity ? Number(purity) : null,
          moisture_pct: moisture ? Number(moisture) : null,
        }),
      });
      setPriceEst(res);
      setPrice(String(Math.round(res.estimated_price_mid_usd_per_ton)));
    } catch (e: any) {
      onToast(e.message);
    }
  };

  const submitListing = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const created = await apiRequest<WasteListing>('/listings', {
        method: 'POST',
        body: JSON.stringify({
          title,
          category_slug: catSlug,
          subcategory,
          description: desc,
          quantity_kg: Number(qty),
          unit_price_usd_per_ton: Number(price),
          quality_grade: grade,
          moisture_pct: moisture ? Number(moisture) : null,
          purity_pct: purity ? Number(purity) : null,
          location_city: city,
          location_state: stateName,
          specifications: { grade, moisture: `${moisture}%`, purity: `${purity}%` },
          ai_profile: aiClass || {},
          verification_status: aiClass ? 'AI Analysed' : 'Seller Declared',
        }),
      });
      onToast(
        created.listing_status === 'Flagged'
          ? 'Listing saved and flagged for human review due to anomaly check.'
          : `Listing published! Passport ID: ${created.passport_id}`
      );
      setShowCreate(false);
      setTitle('');
      setDesc('');
      setAiClass(null);
      setPriceEst(null);
      setImageB64(null);
      loadListings();
    } catch (err: any) {
      onToast(err.message);
    }
  };

  const viewMatches = async (listingId: string) => {
    try {
      const res = await apiRequest(`/listings/${listingId}/matches`);
      setMatchResult(res);
    } catch (e: any) {
      onToast(e.message);
    }
  };

  const generateDraft = async () => {
    if (!offerListing) return;
    try {
      const res = await apiRequest('/ai/draft-contract', {
        method: 'POST',
        body: JSON.stringify({
          listing_id: offerListing.id,
          offer_price_usd_per_ton: Number(offerPrice),
          quantity_kg: Number(offerQty),
          draft_type: 'offer',
        }),
      });
      setDraftText(res.draft_text);
      setOfferMsg(res.draft_text.slice(0, 260));
    } catch (e: any) {
      onToast(e.message);
    }
  };

  const submitOffer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!offerListing) return;
    try {
      await apiRequest('/offers', {
        method: 'POST',
        body: JSON.stringify({
          listing_id: offerListing.id,
          quantity_kg: Number(offerQty),
          offered_price_usd_per_ton: Number(offerPrice),
          message: offerMsg,
        }),
      });
      onToast('Offer submitted! Track it in Offers & Transactions.');
      setOfferListing(null);
      setDraftText(null);
    } catch (err: any) {
      onToast(err.message);
    }
  };

  const canList = user.role === 'seller' || user.role === 'recycler' || user.role === 'admin';
  const canOffer = user.role === 'buyer' || user.role === 'recycler' || user.role === 'admin';

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Industrial Waste Marketplace</h2>
          <p className="text-xs text-slate-500">AI-classified listings, indicative pricing, explainable buyer matching & Digital Waste Passports</p>
        </div>
        {canList && (
          <button onClick={() => setShowCreate(true)} className="w2w-btn-primary text-xs">
            <Plus className="h-4 w-4" /> Upload Waste Listing
          </button>
        )}
      </div>

      {/* Filters */}
      <div className="w2w-card flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            className="w2w-input pl-9"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && loadListings()}
            placeholder="Search material, city, or description..."
          />
        </div>
        <select className="w2w-input sm:w-52" value={category} onChange={(e) => setCategory(e.target.value)}>
          <option value="all">All Material Categories</option>
          {categories.map((c) => (
            <option key={c.slug} value={c.slug}>{c.name}</option>
          ))}
        </select>
        <button onClick={loadListings} className="w2w-btn-secondary text-xs">Filter</button>
      </div>

      {/* Listings Grid */}
      {loading ? (
        <div className="py-12 text-center text-sm text-slate-500">Loading marketplace listings...</div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {listings.map((l) => (
            <div key={l.id} className="w2w-card flex flex-col justify-between p-5">
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <span className="w2w-badge bg-emerald-50 text-emerald-700 capitalize">{l.category_slug}</span>
                  <div className="flex gap-1">
                    {Boolean(l.is_demo) && <span className="w2w-badge bg-amber-100 text-amber-800">DEMO</span>}
                    <span className="w2w-badge bg-slate-100 text-slate-700">{l.verification_status}</span>
                  </div>
                </div>
                <h3 className="text-sm font-bold text-slate-900">{l.title}</h3>
                <p className="line-clamp-2 text-xs text-slate-600">{l.description}</p>
                <div className="grid grid-cols-2 gap-2 rounded-lg bg-slate-50 p-2.5 text-xs">
                  <div><span className="text-slate-400">Available:</span> <strong className="text-slate-800">{Number(l.available_quantity_kg).toLocaleString()} kg</strong></div>
                  <div><span className="text-slate-400">Price:</span> <strong className="text-emerald-700">${l.unit_price_usd_per_ton}/t</strong></div>
                  <div><span className="text-slate-400">Grade:</span> <strong>{l.quality_grade}</strong></div>
                  <div><span className="text-slate-400">Location:</span> <strong>{l.location_city}</strong></div>
                </div>
                <div className="text-[11px] text-slate-500">{l.seller_name}</div>
              </div>

              <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-100 pt-3">
                <button onClick={() => onOpenPassport(l.passport_id)} className="w2w-btn-secondary px-2.5 py-1.5 text-xs">
                  <QrCode className="h-3.5 w-3.5" /> Passport
                </button>
                <button onClick={() => viewMatches(l.id)} className="w2w-btn-secondary px-2.5 py-1.5 text-xs">
                  <Users className="h-3.5 w-3.5" /> Matches
                </button>
                {canOffer && l.organization_id !== user.organization_id && (
                  <button
                    onClick={() => {
                      setOfferListing(l);
                      setOfferQty(String(Math.min(1000, l.available_quantity_kg)));
                      setOfferPrice(String(l.unit_price_usd_per_ton));
                      setDraftText(null);
                    }}
                    className="w2w-btn-primary ml-auto px-3 py-1.5 text-xs"
                  >
                    Submit Offer
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Create Listing + AI Classification Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm">
          <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between bg-navy-900 px-6 py-4 text-white">
              <div>
                <h3 className="text-base font-semibold">Upload Industrial Waste Listing</h3>
                <p className="text-xs text-slate-300">Module 1: AI Classification + Module 3: Indicative Price Estimation</p>
              </div>
              <button onClick={() => setShowCreate(false)} className="rounded-lg p-1 text-slate-300 hover:bg-white/10"><X className="h-5 w-5" /></button>
            </div>
            <form onSubmit={submitListing} className="space-y-4 p-6">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Material Title</label>
                <input className="w2w-input" required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g., 100% Unbleached Cotton Cutting Offcuts" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Description & Declared Characteristics</label>
                <textarea className="w2w-input" rows={3} required value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="Describe material source, color, baling format, moisture, contamination..." />
              </div>

              <div className="rounded-xl border border-dashed border-emerald-300 bg-emerald-50/40 p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50">
                    <Upload className="h-3.5 w-3.5" />
                    {imageB64 ? 'Photo Attached' : 'Attach Material Photo'}
                    <input type="file" accept="image/*" className="hidden" onChange={(e) => handleImageUpload(e.target.files?.[0])} />
                  </label>
                  <button type="button" onClick={runAIClassify} disabled={busyAi} className="w2w-btn-primary text-xs">
                    <Sparkles className="h-3.5 w-3.5" /> {busyAi ? 'Analysing...' : 'Run AI Classification'}
                  </button>
                </div>
                {aiClass && (
                  <div className="mt-3 rounded-lg bg-white p-3 text-xs border border-emerald-200 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-emerald-800">
                        AI Profile: {aiClass.category_slug} — {aiClass.subcategory}
                      </span>
                      <span className="w2w-badge bg-emerald-100 text-emerald-800">
                        {Math.round((aiClass.confidence || 0) * 100)}% · {aiClass.engine}
                      </span>
                    </div>
                    <p className="text-slate-600">{aiClass.summary}</p>
                    <p className="text-[11px] text-amber-800">{aiClass.verification_disclaimer}</p>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Category</label>
                  <select className="w2w-input" value={catSlug} onChange={(e) => setCatSlug(e.target.value)}>
                    {categories.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Quantity (kg)</label>
                  <input type="number" className="w2w-input" required min="1" value={qty} onChange={(e) => setQty(e.target.value)} />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Quality Grade</label>
                  <select className="w2w-input" value={grade} onChange={(e) => setGrade(e.target.value as any)}>
                    <option value="A">Grade A (Clean/High)</option>
                    <option value="B">Grade B (Standard)</option>
                    <option value="C">Grade C (Mixed/Needs Sort)</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Moisture (%)</label>
                  <input type="number" step="0.1" className="w2w-input" value={moisture} onChange={(e) => setMoisture(e.target.value)} />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Purity (%)</label>
                  <input type="number" step="0.1" className="w2w-input" value={purity} onChange={(e) => setPurity(e.target.value)} />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Price ($/ton)</label>
                  <div className="flex gap-1.5">
                    <input type="number" className="w2w-input" required min="0" value={price} onChange={(e) => setPrice(e.target.value)} />
                    <button type="button" onClick={runPriceEstimate} className="w2w-btn-secondary px-2" title="Indicative Price Estimate">
                      <DollarSign className="h-4 w-4 text-emerald-700" />
                    </button>
                  </div>
                </div>
              </div>

              {priceEst && (
                <div className="rounded-lg border border-sky-200 bg-sky-50 p-3 text-xs text-sky-900">
                  <strong>Indicative Baseline:</strong> ${priceEst.estimated_price_min_usd_per_ton}–${priceEst.estimated_price_max_usd_per_ton}/ton (Est. total: ${priceEst.estimated_total_value_min_usd}–${priceEst.estimated_total_value_max_usd}). Not a live market quote.
                </div>
              )}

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
                <button type="submit" className="w2w-btn-primary">Publish Listing & Generate Passport</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Explainable Buyer-Seller Matches Modal */}
      {matchResult && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm">
          <div className="max-h-[88vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between bg-navy-900 px-6 py-4 text-white">
              <div>
                <h3 className="text-base font-semibold">Intelligent Buyer Matches</h3>
                <p className="text-xs text-slate-300">{matchResult.listing_title}</p>
              </div>
              <button onClick={() => setMatchResult(null)} className="p-1 text-slate-300 hover:text-white"><X className="h-5 w-5" /></button>
            </div>
            <div className="space-y-3 p-6">
              {matchResult.matches?.length > 0 ? matchResult.matches.map((m: any) => (
                <div key={m.requirement_id} className="rounded-xl border border-slate-200 p-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="font-bold text-slate-900 text-sm">{m.buyer_name}</div>
                      <div className="text-xs text-slate-500">{m.requirement_title} · {m.city}</div>
                    </div>
                    <div className="rounded-lg bg-emerald-100 px-3 py-1 text-sm font-bold text-emerald-800">{m.match_score}% Match</div>
                  </div>
                  <p className="text-xs text-slate-700">{m.reason}</p>
                  <div className="grid grid-cols-3 gap-2 text-[11px] sm:grid-cols-5">
                    <div className="rounded bg-slate-50 p-1.5 text-center">Mat: <strong>{m.breakdown.material_compatibility}%</strong></div>
                    <div className="rounded bg-slate-50 p-1.5 text-center">Qty: <strong>{m.breakdown.quantity_compatibility}%</strong></div>
                    <div className="rounded bg-slate-50 p-1.5 text-center">Qual: <strong>{m.breakdown.quality_compatibility}%</strong></div>
                    <div className="rounded bg-slate-50 p-1.5 text-center">Dist: <strong>{m.distance_km} km</strong></div>
                    <div className="rounded bg-slate-50 p-1.5 text-center">Freight: <strong>${m.estimated_logistics_usd_per_ton}/t</strong></div>
                  </div>
                </div>
              )) : (
                <div className="py-8 text-center text-sm text-slate-500">No compatible open buyer requirements found for this category yet.</div>
              )}
              <div className="flex justify-end pt-2">
                <button onClick={() => { setMatchResult(null); onNavigate('reverse'); }} className="w2w-btn-secondary text-xs">
                  Open Reverse Matching
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Submit Offer + AI Contract Draft Modal */}
      {offerListing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm">
          <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between bg-navy-900 px-6 py-4 text-white">
              <div>
                <h3 className="text-base font-semibold">Submit Purchase Offer</h3>
                <p className="text-xs text-slate-300">{offerListing.title}</p>
              </div>
              <button onClick={() => setOfferListing(null)} className="p-1 text-slate-300 hover:text-white"><X className="h-5 w-5" /></button>
            </div>
            <form onSubmit={submitOffer} className="space-y-4 p-6">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Quantity (kg)</label>
                  <input type="number" className="w2w-input" required min="1" max={offerListing.available_quantity_kg} value={offerQty} onChange={(e) => setOfferQty(e.target.value)} />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Offered Price ($/ton)</label>
                  <input type="number" className="w2w-input" required min="1" value={offerPrice} onChange={(e) => setOfferPrice(e.target.value)} />
                </div>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-600">
                  Est. Total: <strong className="text-emerald-700">${(((Number(offerQty) || 0) / 1000) * (Number(offerPrice) || 0)).toFixed(2)}</strong>
                </span>
                <button type="button" onClick={generateDraft} className="w2w-btn-secondary px-3 py-1.5 text-xs">
                  <FileText className="h-3.5 w-3.5" /> AI Draft Offer Letter
                </button>
              </div>
              {draftText && (
                <pre className="whitespace-pre-wrap rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700">{draftText}</pre>
              )}
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Message to Seller</label>
                <textarea className="w2w-input" rows={3} value={offerMsg} onChange={(e) => setOfferMsg(e.target.value)} placeholder="Include pickup schedule, sample inspection request, or payment terms..." />
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setOfferListing(null)} className="w2w-btn-secondary">Cancel</button>
                <button type="submit" className="w2w-btn-primary">
                  <CheckCircle2 className="h-4 w-4" /> Send Offer
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
