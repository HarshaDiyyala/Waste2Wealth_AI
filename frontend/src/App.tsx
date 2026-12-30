import React, { useEffect, useState } from 'react';
import {
  Recycle, LayoutDashboard, Store, Search, Sparkles, Network, Calculator,
  Layers, ArrowLeftRight, Leaf, ShieldCheck, LogOut, Menu, X, ChevronRight,
  Building2, Factory,
} from 'lucide-react';
import { apiRequest, getStoredToken, setStoredToken } from './lib/api';
import { MaterialCategory, NavTab, PublicStats, User } from './types';
import { LandingPage } from './pages/LandingPage';
import { DashboardPage } from './pages/DashboardPage';
import { MarketplacePage } from './pages/MarketplacePage';
import { ReverseMatchingPage } from './pages/ReverseMatchingPage';
import { TransformationsPage } from './pages/TransformationsPage';
import { SymbiosisPage } from './pages/SymbiosisPage';
import { SimulatorPage } from './pages/SimulatorPage';
import { PoolsPage } from './pages/PoolsPage';
import { TransactionsPage } from './pages/TransactionsPage';
import { ImpactPage } from './pages/ImpactPage';
import { AdminPage } from './pages/AdminPage';
import { ProfilePage } from './pages/ProfilePage';
import { RecyclerPage } from './pages/RecyclerPage';
import { AuthModal } from './components/AuthModal';
import { QRPassportModal } from './components/QRPassportModal';
import { AIAssistant } from './components/AIAssistant';
import { UserRole } from './types';

const ROLE_NAV_MAP: Record<UserRole, Array<{ id: NavTab; label: string; icon: any }>> = {
  seller: [
    { id: 'dashboard', label: 'Seller Overview', icon: LayoutDashboard },
    { id: 'profile', label: 'My Industry', icon: Building2 },
    { id: 'marketplace', label: 'Waste Listings', icon: Store },
    { id: 'transformations', label: 'Transformations', icon: Sparkles },
    { id: 'symbiosis', label: 'Symbiosis Network', icon: Network },
    { id: 'simulator', label: 'Profitability Sim', icon: Calculator },
    { id: 'pools', label: 'Waste Pooling', icon: Layers },
    { id: 'recycler', label: 'Processing Quotes', icon: Factory },
    { id: 'transactions', label: 'Offers & Deals', icon: ArrowLeftRight },
    { id: 'impact', label: 'Impact Reports', icon: Leaf },
  ],
  buyer: [
    { id: 'dashboard', label: 'Buyer Overview', icon: LayoutDashboard },
    { id: 'profile', label: 'My Industry', icon: Building2 },
    { id: 'marketplace', label: 'Find Materials', icon: Store },
    { id: 'reverse', label: 'Reverse Matching', icon: Search },
    { id: 'recycler', label: 'Recovered Products', icon: Factory },
    { id: 'symbiosis', label: 'Symbiosis Network', icon: Network },
    { id: 'simulator', label: 'Cost Simulator', icon: Calculator },
    { id: 'pools', label: 'Waste Pooling', icon: Layers },
    { id: 'transactions', label: 'Offers & Purchases', icon: ArrowLeftRight },
    { id: 'impact', label: 'Impact Reports', icon: Leaf },
  ],
  recycler: [
    { id: 'dashboard', label: 'Recycler Overview', icon: LayoutDashboard },
    { id: 'profile', label: 'Acceptance Profile', icon: Building2 },
    { id: 'recycler', label: 'Processing Ops', icon: Factory },
    { id: 'marketplace', label: 'Waste Feedstock', icon: Store },
    { id: 'transformations', label: 'Transformations', icon: Sparkles },
    { id: 'symbiosis', label: 'Symbiosis Network', icon: Network },
    { id: 'simulator', label: 'Economics Sim', icon: Calculator },
    { id: 'pools', label: 'Waste Pooling', icon: Layers },
    { id: 'transactions', label: 'Transactions', icon: ArrowLeftRight },
    { id: 'impact', label: 'Impact Reports', icon: Leaf },
  ],
  admin: [
    { id: 'admin', label: 'Command Center', icon: ShieldCheck },
    { id: 'dashboard', label: 'Platform Overview', icon: LayoutDashboard },
    { id: 'marketplace', label: 'Listings Review', icon: Store },
    { id: 'reverse', label: 'Buyer Demand', icon: Search },
    { id: 'recycler', label: 'Processing Ops', icon: Factory },
    { id: 'symbiosis', label: 'Symbiosis Network', icon: Network },
    { id: 'transactions', label: 'All Transactions', icon: ArrowLeftRight },
    { id: 'impact', label: 'Impact & Reports', icon: Leaf },
  ],
};

const GUIDED_DEMO_STEPS: Array<{ step: string; tab: NavTab }> = [
  { step: '1–2. Upload & AI Classify Cotton', tab: 'marketplace' },
  { step: '3. Transformation Pathways', tab: 'transformations' },
  { step: '4. Symbiosis Graph', tab: 'symbiosis' },
  { step: '5. Reverse Matching', tab: 'reverse' },
  { step: '6. Profitability Simulator', tab: 'simulator' },
  { step: '7–8. Offers & Acceptance', tab: 'transactions' },
  { step: '9. Waste Pooling', tab: 'pools' },
  { step: '10. Circular Impact Report', tab: 'impact' },
];

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [tab, setTab] = useState<NavTab>('dashboard');
  const [stats, setStats] = useState<PublicStats | null>(null);
  const [categories, setCategories] = useState<MaterialCategory[]>([]);
  const [showAuth, setShowAuth] = useState(false);
  const [passportId, setPassportId] = useState<string | null>(null);
  const [mobileMenu, setMobileMenu] = useState(false);
  const [demoMode, setDemoMode] = useState(false);
  const [demoStepIdx, setDemoStepIdx] = useState(0);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 4000);
  };

  useEffect(() => {
    apiRequest<PublicStats>('/public/stats').then(setStats).catch(() => {});
    apiRequest<MaterialCategory[]>('/categories').then(setCategories).catch(() => {});
    if (getStoredToken()) {
      apiRequest<User>('/auth/me')
        .then(setUser)
        .catch(() => setStoredToken(null));
    }
  }, []);

  const startGuidedDemo = async () => {
    if (!user) {
      try {
        const res = await apiRequest('/auth/login', {
          method: 'POST',
          body: JSON.stringify({ email: 'seller@demo.w2w.ai', password: 'DemoPass123!' }),
        });
        setStoredToken(res.access_token);
        setUser(res.user);
      } catch (e: any) {
        setShowAuth(true);
        return;
      }
    }
    setDemoMode(true);
    setDemoStepIdx(0);
    setTab(GUIDED_DEMO_STEPS[0].tab);
    showToast('Guided 10-step Cotton Waste Demo started [DEMO].');
  };

  const logout = () => {
    setStoredToken(null);
    setUser(null);
    setDemoMode(false);
    setTab('dashboard');
  };

  if (!user) {
    return (
      <>
        <LandingPage
          stats={stats}
          onOpenAuth={() => setShowAuth(true)}
          onStartDemo={startGuidedDemo}
        />
        {showAuth && (
          <AuthModal
            onClose={() => setShowAuth(false)}
            onSuccess={(u) => {
              setUser(u);
              setShowAuth(false);
              setTab(u.role === 'admin' ? 'admin' : 'dashboard');
              apiRequest<PublicStats>('/public/stats').then(setStats).catch(() => {});
              showToast(`Signed in as ${u.full_name} (${u.role})`);
            }}
          />
        )}
      </>
    );
  }

  const visibleNav = ROLE_NAV_MAP[user.role] || ROLE_NAV_MAP.seller;
  const activeTabLabel = visibleNav.find((n) => n.id === tab)?.label || 'Workspace';

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Sidebar */}
      <aside className={`no-print fixed inset-y-0 left-0 z-40 w-64 transform bg-navy-900 text-slate-300 transition-transform lg:static lg:translate-x-0 ${mobileMenu ? 'translate-x-0' : '-translate-x-full'}`}>
        <div className="flex h-full flex-col">
          <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
            <div className="flex items-center gap-2.5 text-white">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500/20 text-emerald-400">
                <Recycle className="h-5 w-5" />
              </div>
              <div>
                <div className="text-sm font-bold leading-none">Waste2Wealth AI</div>
                <div className="mt-0.5 text-[10px] text-slate-400">Circular Network</div>
              </div>
            </div>
            <button onClick={() => setMobileMenu(false)} className="text-slate-400 lg:hidden">
              <X className="h-5 w-5" />
            </button>
          </div>

          <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
            {visibleNav.map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => { setTab(item.id); setMobileMenu(false); }}
                  className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-xs font-medium transition ${
                    active ? 'bg-emerald-600 text-white shadow-sm' : 'text-slate-300 hover:bg-white/5 hover:text-white'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="border-t border-white/10 p-4 space-y-3">
            <div className="rounded-lg bg-white/5 p-2.5 text-xs">
              <div className="font-semibold text-white truncate">{user.full_name}</div>
              <div className="text-[11px] text-emerald-300 capitalize">{user.role}</div>
              <div className="text-[10px] text-slate-400 truncate">{user.organization_name}</div>
            </div>
            <button onClick={logout} className="flex w-full items-center justify-center gap-2 rounded-lg border border-white/15 py-2 text-xs font-medium text-slate-300 hover:bg-white/10 hover:text-white">
              <LogOut className="h-3.5 w-3.5" /> Sign Out
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="no-print sticky top-0 z-30 flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <button onClick={() => setMobileMenu(true)} className="rounded-lg border border-slate-200 p-1.5 text-slate-600 lg:hidden">
              <Menu className="h-5 w-5" />
            </button>
            <h1 className="text-sm font-bold text-slate-900">
              {activeTabLabel}
            </h1>
          </div>
          <div className="flex items-center gap-2">
            {!demoMode && (
              <button onClick={startGuidedDemo} className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100">
                Guided Demo
              </button>
            )}
            <button onClick={() => setPassportId('W2W-TEX-2026-001')} className="hidden rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 sm:inline-flex">
              Sample Passport
            </button>
          </div>
        </header>

        {/* Guided Demo Progress Bar */}
        {demoMode && (
          <div className="no-print flex flex-wrap items-center justify-between gap-2 border-b border-emerald-200 bg-emerald-50 px-4 py-2 text-xs text-emerald-900 sm:px-6">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded bg-emerald-700 px-2 py-0.5 text-[10px] font-bold text-white">DEMO WALKTHROUGH</span>
              <strong>{GUIDED_DEMO_STEPS[demoStepIdx].step}</strong>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => {
                  const next = (demoStepIdx + 1) % GUIDED_DEMO_STEPS.length;
                  setDemoStepIdx(next);
                  setTab(GUIDED_DEMO_STEPS[next].tab);
                }}
                className="inline-flex items-center gap-1 rounded-md bg-emerald-700 px-2.5 py-1 font-semibold text-white hover:bg-emerald-800"
              >
                Next Step <ChevronRight className="h-3.5 w-3.5" />
              </button>
              <button onClick={() => setDemoMode(false)} className="text-emerald-800 hover:underline">Close</button>
            </div>
          </div>
        )}

        <main className="flex-1 p-4 sm:p-6">
          {tab === 'dashboard' && <DashboardPage user={user} stats={stats} onNavigate={setTab} />}
          {tab === 'profile' && <ProfilePage user={user} categories={categories} onToast={showToast} />}
          {tab === 'recycler' && <RecyclerPage user={user} categories={categories} onToast={showToast} />}
          {tab === 'marketplace' && (
            <MarketplacePage
              user={user}
              categories={categories}
              onOpenPassport={setPassportId}
              onNavigate={setTab}
              onToast={showToast}
            />
          )}
          {tab === 'reverse' && (
            <ReverseMatchingPage
              user={user}
              categories={categories}
              onOpenPassport={setPassportId}
              onToast={showToast}
            />
          )}
          {tab === 'transformations' && <TransformationsPage categories={categories} onNavigate={setTab} />}
          {tab === 'symbiosis' && <SymbiosisPage categories={categories} />}
          {tab === 'simulator' && <SimulatorPage />}
          {tab === 'pools' && <PoolsPage categories={categories} onToast={showToast} />}
          {tab === 'transactions' && <TransactionsPage user={user} onOpenPassport={setPassportId} onToast={showToast} />}
          {tab === 'impact' && <ImpactPage />}
          {tab === 'admin' && (user.role === 'admin' ? <AdminPage onToast={showToast} /> : <div className="w2w-card p-8 text-center text-sm text-red-700">Access denied: administrator permissions required.</div>)}
        </main>
      </div>

      {passportId && <QRPassportModal passportId={passportId} onClose={() => setPassportId(null)} />}
      <AIAssistant onNavigate={setTab} />

      {toast && (
        <div className="no-print fixed bottom-5 left-5 z-50 rounded-xl bg-navy-900 px-4 py-3 text-xs font-medium text-white shadow-xl ring-1 ring-emerald-500/40">
          {toast}
        </div>
      )}
    </div>
  );
}
