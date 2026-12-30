import React, { useEffect, useState } from 'react';
import {
  Package, Users, ArrowLeftRight, Leaf, TrendingUp, AlertCircle,
  Sparkles, Network, Calculator, ArrowRight, Bell, Check,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { NavTab, NotificationItem, PublicStats, User } from '../types';

interface Props {
  user: User;
  stats: PublicStats | null;
  onNavigate: (tab: NavTab) => void;
}

export const DashboardPage: React.FC<Props> = ({ user, stats, onNavigate }) => {
  const [opps, setOpps] = useState<any[]>([]);
  const [notifs, setNotifs] = useState<NotificationItem[]>([]);

  useEffect(() => {
    apiRequest('/ai/opportunities').then((d) => setOpps(d.insights || [])).catch(() => {});
    apiRequest('/notifications').then((d) => setNotifs(d || [])).catch(() => {});
  }, []);

  const markRead = async (id: string) => {
    await apiRequest(`/notifications/${id}/read`, { method: 'POST' }).catch(() => {});
    setNotifs((prev) => prev.map((n) => (n.id === id ? { ...n, is_read: 1 } : n)));
  };

  return (
    <div className="space-y-6">
      {/* Welcome header */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl bg-navy-900 p-6 text-white sm:flex-row sm:items-center">
        <div>
          <div className="mb-1 flex flex-wrap items-center gap-2">
            <span className="w2w-badge bg-emerald-500/20 text-emerald-300 capitalize">{user.role} Workspace</span>
            {Boolean(user.is_demo) && <span className="w2w-badge bg-amber-500/20 text-amber-300">DEMO ACCOUNT</span>}
          </div>
          <h2 className="text-2xl font-bold tracking-tight">Welcome, {user.full_name}</h2>
          <p className="text-sm text-slate-300">{user.organization_name} · {user.industry_type} ({user.city})</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button onClick={() => onNavigate('marketplace')} className="w2w-btn-primary text-xs">
            Explore Marketplace <ArrowRight className="h-3.5 w-3.5" />
          </button>
          <button onClick={() => onNavigate('simulator')} className="rounded-lg border border-white/20 px-3.5 py-2 text-xs font-semibold text-white hover:bg-white/10">
            Profitability Simulator
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="w2w-card p-5">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium">Active Material Supply</span>
            <Package className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900">
            {stats ? `${Number(stats.available_material_kg).toLocaleString()} kg` : '—'}
          </div>
          <div className="mt-1 text-xs text-slate-500">{stats?.active_listings ?? 0} active listings</div>
        </div>
        <div className="w2w-card p-5">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium">Open Buyer Demand</span>
            <Users className="h-4 w-4 text-teal-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900">{stats?.open_requirements ?? '—'}</div>
          <div className="mt-1 text-xs text-slate-500">{stats?.active_pools ?? 0} active cooperative pools</div>
        </div>
        <div className="w2w-card p-5">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium">Recovered Value</span>
            <TrendingUp className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900">
            ${stats ? Number(stats.economic_value_usd).toLocaleString() : '—'}
          </div>
          <div className="mt-1 text-xs text-slate-500">{stats?.completed_exchanges ?? 0} completed exchanges</div>
        </div>
        <div className="w2w-card p-5">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium">Est. CO₂e Avoided</span>
            <Leaf className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-emerald-700">
            {stats ? `${Number(stats.estimated_co2_avoided_kg).toLocaleString()} kg` : '—'}
          </div>
          <div className="mt-1 text-xs text-slate-500">Category factor baseline</div>
        </div>
      </div>

      {/* Main grid */}
      <div className="grid gap-6 lg:grid-cols-3">
        {/* Module 9 Opportunity Finder */}
        <div className="w2w-card p-5 lg:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="text-base font-bold text-slate-900">AI Circular Economy Opportunity Finder</h3>
              <p className="text-xs text-slate-500">Aggregated supply–demand corridor gaps from live database records</p>
            </div>
            <button onClick={() => onNavigate('reverse')} className="text-xs font-semibold text-emerald-700 hover:underline">
              Reverse Match →
            </button>
          </div>
          <div className="space-y-3">
            {opps.map((o) => (
              <div key={o.category_slug} className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-semibold text-sm text-slate-900">{o.category_name}</div>
                  <span className={`w2w-badge ${
                    o.opportunity_type.includes('Deficit')
                      ? 'bg-amber-100 text-amber-800'
                      : o.opportunity_type.includes('Balanced')
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-sky-100 text-sky-800'
                  }`}>
                    {o.opportunity_type}
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-600">{o.explanation}</p>
                <div className="mt-2 flex gap-4 text-[11px] font-medium text-slate-500">
                  <span>Supply: {Number(o.supply_kg).toLocaleString()} kg</span>
                  <span>Demand: {Number(o.demand_kg).toLocaleString()} kg</span>
                  <span>Net: {Number(o.net_balance_kg).toLocaleString()} kg</span>
                </div>
              </div>
            ))}
            {opps.length === 0 && (
              <div className="rounded-lg border border-dashed border-slate-300 p-6 text-center text-xs text-slate-500">
                No aggregated opportunities yet.
              </div>
            )}
          </div>
        </div>

        {/* Notifications */}
        <div className="w2w-card p-5">
          <div className="mb-3 flex items-center gap-2">
            <Bell className="h-4 w-4 text-emerald-600" />
            <h3 className="text-base font-bold text-slate-900">Smart Notifications</h3>
          </div>
          <div className="space-y-2.5">
            {notifs.map((n) => (
              <div
                key={n.id}
                className={`rounded-lg border p-3 text-xs ${n.is_read ? 'border-slate-200 bg-white text-slate-500' : 'border-emerald-200 bg-emerald-50/50 text-slate-800'}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="font-semibold">{n.title}</div>
                  {!n.is_read && (
                    <button onClick={() => markRead(n.id)} className="text-emerald-700 hover:text-emerald-900" title="Mark read">
                      <Check className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
                <p className="mt-1 leading-relaxed">{n.message}</p>
                <button onClick={() => onNavigate(n.link_tab || 'dashboard')} className="mt-1.5 font-semibold text-emerald-700 hover:underline">
                  View →
                </button>
              </div>
            ))}
            {notifs.length === 0 && (
              <div className="py-8 text-center text-xs text-slate-400">All caught up! No notifications.</div>
            )}
          </div>
        </div>
      </div>

      {/* Quick Module Shortcuts */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <button onClick={() => onNavigate('transformations')} className="w2w-card flex items-center gap-3 p-4 text-left hover:border-emerald-400">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700"><Sparkles className="h-5 w-5" /></div>
          <div><div className="text-sm font-semibold text-slate-900">AI Transformations</div><div className="text-xs text-slate-500">Discover higher-value outputs</div></div>
        </button>
        <button onClick={() => onNavigate('symbiosis')} className="w2w-card flex items-center gap-3 p-4 text-left hover:border-emerald-400">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-teal-50 text-teal-700"><Network className="h-5 w-5" /></div>
          <div><div className="text-sm font-semibold text-slate-900">Symbiosis Network</div><div className="text-xs text-slate-500">Explore multi-industry flows</div></div>
        </button>
        <button onClick={() => onNavigate('simulator')} className="w2w-card flex items-center gap-3 p-4 text-left hover:border-emerald-400">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-sky-50 text-sky-700"><Calculator className="h-5 w-5" /></div>
          <div><div className="text-sm font-semibold text-slate-900">Profitability Simulator</div><div className="text-xs text-slate-500">Compare Options A–E</div></div>
        </button>
      </div>

      <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
        <span>
          Records marked <strong>[DEMO]</strong> are clearly labelled demonstration entries. AI estimates, transformation pathways, and impact numbers are preliminary decision-support outputs, not third-party certifications.
        </span>
      </div>
    </div>
  );
};
