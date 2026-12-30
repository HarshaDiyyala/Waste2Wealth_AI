import React, { useState } from 'react';
import { X, Recycle, ArrowRight } from 'lucide-react';
import { apiRequest, setStoredToken } from '../lib/api';
import { User, UserRole } from '../types';

interface Props {
  onSuccess: (user: User) => void;
  onClose: () => void;
}

const DEMO_ACCOUNTS: Array<{ label: string; email: string; pass: string; role: string; desc: string }> = [
  { label: 'Industrial Seller', email: 'seller@demo.w2w.ai', pass: 'DemoPass123!', role: 'seller', desc: 'Deccan Looms & Textiles [DEMO]' },
  { label: 'Industrial Buyer', email: 'buyer@demo.w2w.ai', pass: 'DemoPass123!', role: 'buyer', desc: 'GreenLeaf Specialty Paper [DEMO]' },
  { label: 'Recycler / Processor', email: 'recycler@demo.w2w.ai', pass: 'DemoPass123!', role: 'recycler', desc: 'TerraCarbon Biochar Labs [DEMO]' },
  { label: 'Platform Admin', email: 'admin@demo.w2w.ai', pass: 'AdminPass123!', role: 'admin', desc: 'Governance & Moderation' },
];

export const AuthModal: React.FC<Props> = ({ onSuccess, onClose }) => {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [email, setEmail] = useState('seller@demo.w2w.ai');
  const [password, setPassword] = useState('DemoPass123!');
  const [fullName, setFullName] = useState('');
  const [orgName, setOrgName] = useState('');
  const [industryType, setIndustryType] = useState('Textile Manufacturing');
  const [city, setCity] = useState('Hyderabad');
  const [stateName, setStateName] = useState('Telangana');
  const [role, setRole] = useState<Exclude<UserRole, 'admin'>>('seller');

  const doLogin = async (loginEmail: string, loginPass: string) => {
    setError(null);
    setLoading(true);
    try {
      const res = await apiRequest('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: loginEmail, password: loginPass }),
      });
      setStoredToken(res.access_token);
      onSuccess(res.user);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (mode === 'login') {
      await doLogin(email, password);
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const res = await apiRequest('/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          full_name: fullName,
          email,
          password,
          role,
          organization_name: orgName,
          industry_type: industryType,
          city,
          state: stateName,
        }),
      });
      setStoredToken(res.access_token);
      onSuccess(res.user);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm">
      <div className="relative max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 bg-navy-900 px-6 py-4 text-white">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500/20 text-emerald-400">
              <Recycle className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-semibold">Waste2Wealth AI</h3>
              <p className="text-xs text-slate-300">{mode === 'login' ? 'Sign in to your workspace' : 'Register an industrial organization'}</p>
            </div>
          </div>
          <button onClick={onClose} className="rounded-lg p-1 text-slate-300 hover:bg-white/10" aria-label="Close auth modal">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          <div className="flex rounded-lg bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => { setMode('login'); setError(null); }}
              className={`flex-1 rounded-md py-1.5 text-sm font-medium transition ${mode === 'login' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'}`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => { setMode('register'); setError(null); setEmail(''); setPassword(''); }}
              className={`flex-1 rounded-md py-1.5 text-sm font-medium transition ${mode === 'register' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'}`}
            >
              Register Industry
            </button>
          </div>

          {error && <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}

          <form onSubmit={handleSubmit} className="space-y-3">
            {mode === 'register' && (
              <>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">Full Name</label>
                    <input className="w2w-input" required value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Priya Sharma" />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">Role</label>
                    <select className="w2w-input" value={role} onChange={(e) => setRole(e.target.value as any)}>
                      <option value="seller">Industrial Waste Seller</option>
                      <option value="buyer">Industrial Buyer</option>
                      <option value="recycler">Recycler / Processor</option>
                    </select>
                  </div>
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">Organization Name</label>
                    <input className="w2w-input" required value={orgName} onChange={(e) => setOrgName(e.target.value)} placeholder="Deccan Industries Ltd" />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">Industry Type</label>
                    <input className="w2w-input" required value={industryType} onChange={(e) => setIndustryType(e.target.value)} />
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
              </>
            )}

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Work Email</label>
              <input type="email" className="w2w-input" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@company.com" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Password</label>
              <input type="password" className="w2w-input" required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" />
            </div>

            <button type="submit" disabled={loading} className="w2w-btn-primary w-full py-2.5">
              {loading ? 'Please wait...' : mode === 'login' ? 'Sign In' : 'Create Organization Account'}
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>

          {mode === 'login' && (
            <div className="border-t border-slate-200 pt-4">
              <p className="mb-2.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
                One-Click Demonstration Accounts [DEMO]
              </p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {DEMO_ACCOUNTS.map((acc) => (
                  <button
                    key={acc.email}
                    type="button"
                    disabled={loading}
                    onClick={() => doLogin(acc.email, acc.pass)}
                    className="flex flex-col items-start rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-left transition hover:border-emerald-400 hover:bg-emerald-50/50"
                  >
                    <span className="text-xs font-semibold text-slate-900">{acc.label}</span>
                    <span className="text-[11px] text-slate-500">{acc.desc}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
