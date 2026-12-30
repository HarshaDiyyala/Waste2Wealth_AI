import React, { useEffect, useState } from 'react';
import { Leaf, Printer, Trophy, DollarSign, Recycle, Info } from 'lucide-react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts';
import { apiRequest } from '../lib/api';

export const ImpactPage: React.FC = () => {
  const [data, setData] = useState<any>(null);

  useEffect(() => {
    apiRequest('/impact/summary').then(setData).catch(() => {});
  }, []);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Circular Impact Proof & Sustainability Leaderboard</h2>
          <p className="text-xs text-slate-500">Module 12: Transaction-linked recovery metrics computed from completed platform exchanges.</p>
        </div>
        <button onClick={() => window.print()} className="no-print w2w-btn-primary text-xs">
          <Printer className="h-4 w-4" /> Export / Print PDF Report
        </button>
      </div>

      {data?.totals && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="w2w-card p-5">
            <div className="flex items-center justify-between text-xs text-slate-500">Waste Recovered <Recycle className="h-4 w-4 text-emerald-600" /></div>
            <div className="mt-2 text-2xl font-bold text-slate-900">{Number(data.totals.waste_recovered_kg).toLocaleString()} kg</div>
          </div>
          <div className="w2w-card p-5">
            <div className="flex items-center justify-between text-xs text-slate-500">Est. CO₂e Avoided <Leaf className="h-4 w-4 text-emerald-600" /></div>
            <div className="mt-2 text-2xl font-bold text-emerald-700">{Number(data.totals.estimated_co2_avoided_kg).toLocaleString()} kg</div>
          </div>
          <div className="w2w-card p-5">
            <div className="flex items-center justify-between text-xs text-slate-500">Economic Value Generated <DollarSign className="h-4 w-4 text-teal-600" /></div>
            <div className="mt-2 text-2xl font-bold text-slate-900">${Number(data.totals.economic_value_usd).toLocaleString()}</div>
          </div>
          <div className="w2w-card p-5">
            <div className="flex items-center justify-between text-xs text-slate-500">Disposal Costs Avoided <DollarSign className="h-4 w-4 text-slate-500" /></div>
            <div className="mt-2 text-2xl font-bold text-slate-900">${Number(data.totals.disposal_cost_avoided_usd).toLocaleString()}</div>
          </div>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="w2w-card p-5">
          <h3 className="mb-3 text-sm font-bold text-slate-900">Recovery by Material Category (kg)</h3>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data?.by_category || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="category_name" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="recovered_kg" fill="#059669" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="w2w-card p-5">
          <div className="mb-3 flex items-center gap-2">
            <Trophy className="h-4 w-4 text-amber-500" />
            <h3 className="text-sm font-bold text-slate-900">Industry Sustainability Leaderboard</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-xs">
              <thead className="bg-slate-50 text-left text-slate-600">
                <tr>
                  <th className="px-3 py-2">#</th>
                  <th className="px-3 py-2">Industry</th>
                  <th className="px-3 py-2">Recovered</th>
                  <th className="px-3 py-2">CO₂e</th>
                  <th className="px-3 py-2">Score</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(data?.leaderboard || []).slice(0, 6).map((b: any, i: number) => (
                  <tr key={b.organization_id}>
                    <td className="px-3 py-2 font-bold text-slate-500">{i + 1}</td>
                    <td className="px-3 py-2 font-semibold text-slate-900">{b.name}</td>
                    <td className="px-3 py-2">{Number(b.recovered_kg).toLocaleString()} kg</td>
                    <td className="px-3 py-2 text-emerald-700">{Number(b.co2_avoided_kg).toLocaleString()} kg</td>
                    <td className="px-3 py-2 font-bold text-navy-900">{b.sustainability_score}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {data?.scoring_formula && (
            <p className="mt-3 text-[11px] font-mono text-slate-500">{data.scoring_formula}</p>
          )}
        </div>
      </div>

      {data?.disclaimer && (
        <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <span>{data.disclaimer}</span>
        </div>
      )}
    </div>
  );
};
