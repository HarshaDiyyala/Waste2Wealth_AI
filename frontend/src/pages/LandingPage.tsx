import React from 'react';
import {
  Recycle, ArrowRight, Sparkles, Network, Calculator, ShieldCheck,
  TrendingUp, Leaf, CheckCircle2, Factory, Search, FileCheck2,
} from 'lucide-react';
import { PublicStats } from '../types';

interface Props {
  stats: PublicStats | null;
  onOpenAuth: () => void;
  onStartDemo: () => void;
}

const CAPABILITIES = [
  { icon: Sparkles, title: 'AI Waste Classification', desc: 'Upload photos or specs to generate structured material profiles with confidence & clarifying questions.' },
  { icon: Factory, title: 'Transformation Discovery', desc: 'Uncover higher-value pathways (e.g., cotton → rag paper pulp, rice husk → biochar) validated by a curated database.' },
  { icon: Network, title: 'Industrial Symbiosis Graph', desc: 'Interactive multi-industry resource network connecting sellers, recyclers, and buyers from live records.' },
  { icon: Calculator, title: 'Profitability Simulator', desc: 'Deterministic Options A–E scenario modeling: direct sale, process, ship, pool, or store—zero LLM math.' },
  { icon: Search, title: 'Reverse Matching', desc: 'Demand-first discovery that finds single or combined suppliers to close buyer feedstock gaps.' },
  { icon: ShieldCheck, title: 'Digital Waste Passport', desc: 'Unique batch IDs & QR traceability with explicit verification tiers and privacy-safe views.' },
];

const DEMO_STEPS = [
  '1. Cotton Waste Upload',
  '2. AI Profile Analysis',
  '3. Transformation Paths',
  '4. Symbiosis Graph',
  '5. Reverse Matching',
  '6. Profitability Model',
  '7. Buyer Offer',
  '8. Seller Acceptance',
  '9. Digital Passport',
  '10. Impact Report',
];

export const LandingPage: React.FC<Props> = ({ stats, onOpenAuth, onStartDemo }) => {
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-white/10 bg-navy-900/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3.5 sm:px-6 lg:px-8">
          <div className="flex items-center gap-2.5 text-white">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-500/20 text-emerald-400">
              <Recycle className="h-5 w-5" />
            </div>
            <div>
              <div className="text-base font-bold tracking-tight">Waste2Wealth AI</div>
              <div className="hidden text-[11px] text-slate-400 sm:block">Industrial Circular Economy Network</div>
            </div>
          </div>
          <nav className="hidden items-center gap-6 text-sm text-slate-300 md:flex">
            <a href="#problem" className="hover:text-white">Problem</a>
            <a href="#capabilities" className="hover:text-white">AI Modules</a>
            <a href="#symbiosis" className="hover:text-white">Symbiosis</a>
            <a href="#opportunities" className="hover:text-white">Live Listings</a>
          </nav>
          <div className="flex items-center gap-2.5">
            <button onClick={onStartDemo} className="hidden rounded-lg border border-emerald-500/40 px-3.5 py-2 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/10 sm:inline-flex">
              Guided Demo
            </button>
            <button onClick={onOpenAuth} className="w2w-btn-primary text-xs sm:text-sm">
              Launch Platform <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="relative overflow-hidden bg-navy-900 text-white">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_25%_20%,rgba(16,185,129,0.16),transparent_45%),radial-gradient(circle_at_80%_75%,rgba(13,148,136,0.14),transparent_45%)]" />
        <div className="relative mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8 lg:py-24">
          <div className="max-w-3xl space-y-6">
            <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-300">
              <Leaf className="h-3.5 w-3.5" />
              Turning Industrial Waste Into Valuable Resources
            </div>
            <h1 className="text-4xl font-extrabold leading-tight tracking-tight sm:text-5xl">
              AI-Powered Industrial Waste Intelligence & Circular Economy Network
            </h1>
            <p className="text-base text-slate-300 sm:text-lg">
              Connect manufacturers, recyclers, and raw-material buyers in one intelligent ecosystem. Discover hidden transformation pathways, simulate deterministic profitability, and track transaction-linked recovery.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button onClick={onOpenAuth} className="w2w-btn-primary px-6 py-3 text-sm">
                Sign In / Explore Workspace <ArrowRight className="h-4 w-4" />
              </button>
              <button onClick={onStartDemo} className="inline-flex items-center gap-2 rounded-lg border border-slate-600 bg-white/5 px-5 py-3 text-sm font-semibold text-white transition hover:bg-white/10">
                Run 10-Step Cotton Demo
              </button>
            </div>
          </div>

          {/* Live Platform Stats from DB */}
          <div className="mt-12 grid grid-cols-2 gap-4 sm:grid-cols-4">
            <div className="rounded-xl border border-white/10 bg-white/5 p-4 backdrop-blur">
              <div className="text-2xl font-bold text-white">{stats ? stats.registered_industries : '—'}</div>
              <div className="text-xs text-slate-400">Registered Industries</div>
            </div>
            <div className="rounded-xl border border-white/10 bg-white/5 p-4 backdrop-blur">
              <div className="text-2xl font-bold text-emerald-400">
                {stats ? `${Number(stats.available_material_kg).toLocaleString()} kg` : '—'}
              </div>
              <div className="text-xs text-slate-400">Available Material Supply</div>
            </div>
            <div className="rounded-xl border border-white/10 bg-white/5 p-4 backdrop-blur">
              <div className="text-2xl font-bold text-white">
                {stats ? `${Number(stats.waste_recovered_kg).toLocaleString()} kg` : '—'}
              </div>
              <div className="text-xs text-slate-400">Completed Recovery</div>
            </div>
            <div className="rounded-xl border border-white/10 bg-white/5 p-4 backdrop-blur">
              <div className="text-2xl font-bold text-teal-300">
                {stats ? `${Number(stats.estimated_co2_avoided_kg).toLocaleString()} kg` : '—'}
              </div>
              <div className="text-xs text-slate-400">Est. CO₂e Avoided</div>
            </div>
          </div>
          {stats?.data_notice && (
            <p className="mt-3 text-[11px] text-slate-400">{stats.data_notice}</p>
          )}
        </div>
      </section>

      {/* Problem Statement */}
      <section id="problem" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="grid gap-10 lg:grid-cols-2 lg:items-center">
          <div className="space-y-4">
            <span className="text-xs font-semibold uppercase tracking-wider text-emerald-700">The Core Problem</span>
            <h2 className="text-3xl font-bold tracking-tight text-slate-900">
              Valuable industrial by-products are discarded simply because supply and demand stay disconnected.
            </h2>
            <p className="text-sm leading-relaxed text-slate-600">
              Factories routinely pay disposal fees for clean cotton offcuts, dry rice husk, PET trim, untreated sawdust, and alloy turnings—while nearby manufacturers buy virgin inputs because they lack verified discovery, transformation intelligence, and transparent logistics economics.
            </p>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {[
              { title: 'Wasted Capital', body: 'Disposal fees destroy margins when secondary markets go undiscovered.' },
              { title: 'Blind Logistics', body: 'Buyers cannot assess distance, grade, and bulk pooling viability.' },
              { title: 'Missing Transformations', body: 'Listing waste "as-is" hides higher-value processing options.' },
              { title: 'Trust Gaps', body: 'Without structured specs & verification tiers, deals stall.' },
            ].map((item) => (
              <div key={item.title} className="w2w-card p-4">
                <h3 className="text-sm font-semibold text-slate-900">{item.title}</h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">{item.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* AI Capabilities */}
      <section id="capabilities" className="border-y border-slate-200 bg-white py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mb-10 max-w-2xl">
            <span className="text-xs font-semibold uppercase tracking-wider text-emerald-700">Platform Architecture</span>
            <h2 className="mt-1 text-3xl font-bold tracking-tight text-slate-900">12 Integrated Circular Intelligence Modules</h2>
            <p className="mt-2 text-sm text-slate-600">
              Every insight is grounded in real SQLite records, transparent scoring formulas, and curated transformation data.
            </p>
          </div>
          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {CAPABILITIES.map((c) => {
              const Icon = c.icon;
              return (
                <div key={c.title} className="w2w-card p-5">
                  <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700">
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="text-base font-semibold text-slate-900">{c.title}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-600">{c.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Symbiosis Flow */}
      <section id="symbiosis" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="rounded-2xl bg-navy-900 p-8 text-white sm:p-10">
          <div className="grid gap-8 lg:grid-cols-2 lg:items-center">
            <div className="space-y-3">
              <span className="text-xs font-semibold uppercase tracking-wider text-emerald-400">Industrial Symbiosis</span>
              <h2 className="text-2xl font-bold sm:text-3xl">One industry’s by-product becomes another’s raw material.</h2>
              <p className="text-sm text-slate-300">
                Our graph engine maps live sellers, recyclers, and buyers to reveal multi-industry corridors and pooled supply opportunities.
              </p>
            </div>
            <div className="space-y-2.5 text-sm">
              {[
                ['Textile Industry', 'Cotton Offcuts', 'Specialty Paper Manufacturing'],
                ['Agricultural Processing', 'Dry Rice Husk', 'Biochar & Biomass Briquettes'],
                ['Wood Processing', 'Untreated Sawdust', 'Industrial Pellet Energy'],
                ['Automotive Machining', '6061 Aluminium Swarf', 'Secondary Alloy Ingots'],
              ].map(([from, mat, to]) => (
                <div key={from} className="flex flex-wrap items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-4 py-2.5">
                  <span className="font-semibold text-white">{from}</span>
                  <ArrowRight className="h-3.5 w-3.5 text-emerald-400" />
                  <span className="rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-xs font-medium text-emerald-300">{mat}</span>
                  <ArrowRight className="h-3.5 w-3.5 text-emerald-400" />
                  <span className="text-slate-200">{to}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Featured Opportunities */}
      <section id="opportunities" className="mx-auto max-w-7xl px-4 pb-16 sm:px-6 lg:px-8">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
          <div>
            <span className="text-xs font-semibold uppercase tracking-wider text-emerald-700">Live Exchange Feed</span>
            <h2 className="text-2xl font-bold text-slate-900">Featured Material Opportunities</h2>
          </div>
          <button onClick={onOpenAuth} className="w2w-btn-secondary text-xs">
            View Full Marketplace <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {(stats?.featured_listings || []).map((l) => (
            <div key={l.id} className="w2w-card flex flex-col justify-between p-5">
              <div>
                <div className="mb-2 flex items-center justify-between gap-2">
                  <span className="w2w-badge bg-emerald-50 text-emerald-700 capitalize">{l.category_slug}</span>
                  <span className="w2w-badge bg-slate-100 text-slate-600">{l.verification_status}</span>
                </div>
                <h3 className="text-sm font-bold text-slate-900">{l.title}</h3>
                <p className="mt-1 text-xs text-slate-500">{l.seller_name} · {l.location_city}</p>
              </div>
              <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs">
                <span className="font-semibold text-slate-800">{Number(l.available_quantity_kg).toLocaleString()} kg</span>
                <span className="font-bold text-emerald-700">${l.unit_price_usd_per_ton}/ton</span>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 10-Step Demo CTA */}
      <section className="border-t border-slate-200 bg-white py-14">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-2xl font-bold text-slate-900">End-to-End 10-Step Hackathon Walkthrough</h2>
              <p className="text-sm text-slate-600">Explore every connected module using clearly labelled demonstration data.</p>
            </div>
            <button onClick={onStartDemo} className="w2w-btn-primary">
              Start Guided Demo <ArrowRight className="h-4 w-4" />
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            {DEMO_STEPS.map((s) => (
              <span key={s} className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-medium text-slate-700">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" /> {s}
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="bg-navy-950 py-10 text-slate-400">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-4 px-4 text-xs sm:flex-row sm:items-center sm:px-6 lg:px-8">
          <div className="flex items-center gap-2 text-white">
            <Recycle className="h-4 w-4 text-emerald-400" />
            <span className="font-semibold">Waste2Wealth AI</span>
            <span className="text-slate-500">— Software-only Circular Economy Ecosystem</span>
          </div>
          <div className="flex flex-wrap gap-4">
            <span className="inline-flex items-center gap-1"><TrendingUp className="h-3.5 w-3.5" /> Deterministic Finance</span>
            <span className="inline-flex items-center gap-1"><FileCheck2 className="h-3.5 w-3.5" /> Transparent Estimates</span>
            <span className="inline-flex items-center gap-1"><ShieldCheck className="h-3.5 w-3.5" /> RBAC Security</span>
          </div>
        </div>
      </footer>
    </div>
  );
};
