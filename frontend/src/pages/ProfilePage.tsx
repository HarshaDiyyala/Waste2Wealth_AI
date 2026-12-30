import React, { useEffect, useState } from 'react';
import { Building2, Save, CheckCircle2, ShieldCheck } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { MaterialCategory, User } from '../types';

interface Props {
  user: User;
  categories: MaterialCategory[];
  onToast: (msg: string) => void;
}

export const ProfilePage: React.FC<Props> = ({ user, categories, onToast }) => {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [name, setName] = useState('');
  const [industryType, setIndustryType] = useState('');
  const [city, setCity] = useState('');
  const [stateName, setStateName] = useState('');
  const [desc, setDesc] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [capabilities, setCapabilities] = useState('');
  const [accepted, setAccepted] = useState<string[]>([]);
  const [rejected, setRejected] = useState<string[]>([]);
  const [minQty, setMinQty] = useState('0');
  const [maxQty, setMaxQty] = useState('50000');
  const [monthlyCap, setMonthlyCap] = useState('25000');
  const [procFee, setProcFee] = useState('75');
  const [procDays, setProcDays] = useState('7');
  const [approvalStatus, setApprovalStatus] = useState('approved');

  useEffect(() => {
    apiRequest('/profile/organization')
      .then((org) => {
        setName(org.name || '');
        setIndustryType(org.industry_type || '');
        setCity(org.city || '');
        setStateName(org.state || '');
        setDesc(org.description || '');
        setContactEmail(org.contact_email || '');
        setContactPhone(org.contact_phone || '');
        setCapabilities((org.capabilities || []).join(', '));
        setAccepted(org.accepted_materials || []);
        setRejected(org.rejected_materials || []);
        setMinQty(String(org.min_qty_kg ?? 0));
        setMaxQty(String(org.max_qty_kg ?? 50000));
        setMonthlyCap(String(org.monthly_capacity_kg ?? 25000));
        setProcFee(String(org.processing_fee_usd_per_ton ?? 75));
        setProcDays(String(org.processing_time_days ?? 7));
        setApprovalStatus(org.approval_status || 'approved');
      })
      .catch((e) => onToast(e.message))
      .finally(() => setLoading(false));
  }, []);

  const toggleCat = (slug: string, list: string[], setter: (v: string[]) => void) => {
    setter(list.includes(slug) ? list.filter((s) => s !== slug) : [...list, slug]);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiRequest('/profile/organization', {
        method: 'PUT',
        body: JSON.stringify({
          name,
          industry_type: industryType,
          city,
          state: stateName,
          description: desc,
          contact_email: contactEmail,
          contact_phone: contactPhone,
          capabilities: capabilities.split(',').map((s) => s.trim()).filter(Boolean),
          accepted_materials: accepted,
          rejected_materials: rejected,
          min_qty_kg: Number(minQty) || 0,
          max_qty_kg: Number(maxQty) || 50000,
          monthly_capacity_kg: Number(monthlyCap) || 25000,
          processing_fee_usd_per_ton: Number(procFee) || 75,
          processing_time_days: Number(procDays) || 7,
        }),
      });
      onToast('Organization profile saved.');
    } catch (err: any) {
      onToast(err.message);
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <div className="py-12 text-center text-sm text-slate-500">Loading organization profile...</div>;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Building2 className="h-6 w-6 text-emerald-600" />
          <div>
            <h2 className="text-xl font-bold text-slate-900">
              {user.role === 'recycler' ? 'Processing Profile & Material Acceptance' : 'My Industry Profile'}
            </h2>
            <p className="text-xs text-slate-500">Manage organization details, operating capacity, and material compatibility settings.</p>
          </div>
        </div>
        <span className="w2w-badge bg-emerald-100 text-emerald-800 capitalize">
          <ShieldCheck className="h-3.5 w-3.5" /> Status: {approvalStatus}
        </span>
      </div>

      <form onSubmit={handleSave} className="w2w-card space-y-5 p-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Organization Name</label>
            <input className="w2w-input" required value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Industry / Processing Sector</label>
            <input className="w2w-input" required value={industryType} onChange={(e) => setIndustryType(e.target.value)} />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">City</label>
            <input className="w2w-input" required value={city} onChange={(e) => setCity(e.target.value)} />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">State</label>
            <input className="w2w-input" required value={stateName} onChange={(e) => setStateName(e.target.value)} />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Business Contact Email</label>
            <input type="email" className="w2w-input" value={contactEmail} onChange={(e) => setContactEmail(e.target.value)} placeholder="ops@company.com" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Phone</label>
            <input className="w2w-input" value={contactPhone} onChange={(e) => setContactPhone(e.target.value)} placeholder="+91-..." />
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-slate-700">Company Description & Operations</label>
          <textarea className="w2w-input" rows={3} value={desc} onChange={(e) => setDesc(e.target.value)} />
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-slate-700">Capabilities / Methods (comma-separated)</label>
          <input className="w2w-input" value={capabilities} onChange={(e) => setCapabilities(e.target.value)} placeholder="Baling, Sorting, Pyrolysis Kiln, Extrusion" />
        </div>

        <div>
          <label className="mb-2 block text-xs font-medium text-slate-700">
            {user.role === 'seller' ? 'Generated Waste Categories' : user.role === 'buyer' ? 'Required Material Categories' : 'Accepted Material Categories'}
          </label>
          <div className="flex flex-wrap gap-2">
            {categories.map((c) => {
              const on = accepted.includes(c.slug);
              return (
                <button
                  type="button"
                  key={c.slug}
                  onClick={() => toggleCat(c.slug, accepted, setAccepted)}
                  className={`rounded-full border px-3 py-1 text-xs font-medium transition ${
                    on ? 'border-emerald-600 bg-emerald-600 text-white' : 'border-slate-300 bg-white text-slate-600 hover:border-emerald-400'
                  }`}
                >
                  {on && <CheckCircle2 className="mr-1 inline h-3 w-3" />}
                  {c.name}
                </button>
              );
            })}
          </div>
        </div>

        {user.role === 'recycler' && (
          <>
            <div>
              <label className="mb-2 block text-xs font-medium text-slate-700">Rejected / Excluded Material Categories</label>
              <div className="flex flex-wrap gap-2">
                {categories.map((c) => {
                  const on = rejected.includes(c.slug);
                  return (
                    <button
                      type="button"
                      key={c.slug}
                      onClick={() => toggleCat(c.slug, rejected, setRejected)}
                      className={`rounded-full border px-3 py-1 text-xs font-medium transition ${
                        on ? 'border-red-500 bg-red-600 text-white' : 'border-slate-300 bg-white text-slate-600 hover:border-red-400'
                      }`}
                    >
                      {c.name}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Min Qty (kg)</label>
                <input type="number" className="w2w-input" value={minQty} onChange={(e) => setMinQty(e.target.value)} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Max Qty (kg)</label>
                <input type="number" className="w2w-input" value={maxQty} onChange={(e) => setMaxQty(e.target.value)} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Monthly Cap (kg)</label>
                <input type="number" className="w2w-input" value={monthlyCap} onChange={(e) => setMonthlyCap(e.target.value)} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Indicative Fee ($/t)</label>
                <input type="number" className="w2w-input" value={procFee} onChange={(e) => setProcFee(e.target.value)} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Lead Time (days)</label>
                <input type="number" className="w2w-input" value={procDays} onChange={(e) => setProcDays(e.target.value)} />
              </div>
            </div>
          </>
        )}

        <div className="flex justify-end pt-2">
          <button type="submit" disabled={saving} className="w2w-btn-primary text-xs">
            <Save className="h-4 w-4" /> {saving ? 'Saving...' : 'Save Organization Profile'}
          </button>
        </div>
      </form>
    </div>
  );
};
