import React, { useEffect, useState } from 'react';
import { Calculator, Award, RefreshCw } from 'lucide-react';
import {
  ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, Cell,
} from 'recharts';
import { apiRequest } from '../lib/api';

export const SimulatorPage: React.FC = () => {
  const [params, setParams] = useState({
    quantity_kg: 2400,
    selling_price_usd_per_ton: 320,
    processing_cost_usd_per_ton: 175,
    transport_cost_usd_per_ton: 38,
    storage_cost_usd_per_ton_month: 18,
    storage_months: 2,
    other_ops_cost_usd: 65,
    expected_yield_ratio: 0.82,
    output_selling_price_usd_per_ton: 650,
    disposal_cost_avoided_usd_per_ton: 55,
  });
  const [result, setResult] = useState<any>(null);
  const [loading, setLoading] = useState(false);

  const runSim = async () => {
    setLoading(true);
    try {
      const res = await apiRequest('/simulator/run', {
        method: 'POST',
        body: JSON.stringify(params),
      });
      setResult(res);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    runSim();
  }, []);

  const update = (key: string, val: string) => {
    setParams((p) => ({ ...p, [key]: Number(val) }));
  };

  const chartData = (result?.options || []).map((o: any) => ({
    name: `Opt ${o.option_key}`,
    label: o.label,
    profit: o.net_profit_usd,
    revenue: o.gross_revenue_usd,
    expenses: o.total_expenses_usd,
    isBest: o.option_key === result?.best_option?.option_key,
  }));

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">AI Circular Profitability & Decision Simulator</h2>
          <p className="text-xs text-slate-500">Module 6: Deterministic comparison of Options A–E using transparent mathematical formulas. Zero LLM math.</p>
        </div>
        <button onClick={runSim} disabled={loading} className="w2w-btn-primary text-xs">
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} /> Recalculate Scenarios
        </button>
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        {/* Inputs */}
        <div className="w2w-card p-5 space-y-3">
          <div className="flex items-center gap-2 font-bold text-slate-900 text-sm">
            <Calculator className="h-4 w-4 text-emerald-600" /> Scenario Assumptions
          </div>
          {[
            ['quantity_kg', 'Available Quantity (kg)', '100'],
            ['selling_price_usd_per_ton', 'Direct Selling Price ($/t)', '5'],
            ['processing_cost_usd_per_ton', 'Processing Cost ($/t)', '5'],
            ['output_selling_price_usd_per_ton', 'Recovered Output Price ($/t)', '10'],
            ['expected_yield_ratio', 'Conversion Yield (0.05–1.0)', '0.01'],
            ['transport_cost_usd_per_ton', 'Transport Cost ($/t)', '5'],
            ['storage_cost_usd_per_ton_month', 'Storage Cost ($/t/mo)', '2'],
            ['storage_months', 'Storage Duration (months)', '1'],
            ['other_ops_cost_usd', 'Other Ops Cost ($ fixed)', '10'],
          ].map(([key, label, step]) => (
            <div key={key}>
              <label className="mb-1 block text-xs font-medium text-slate-600">{label}</label>
              <input
                type="number"
                step={step}
                className="w2w-input py-1.5 text-xs"
                value={(params as any)[key]}
                onChange={(e) => update(key, e.target.value)}
              />
            </div>
          ))}
          <button onClick={runSim} className="w2w-btn-primary w-full text-xs mt-2">Update Comparison</button>
        </div>

        {/* Results & Chart */}
        <div className="space-y-5 lg:col-span-2">
          {result?.best_option && (
            <div className="rounded-2xl bg-navy-900 p-5 text-white flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-400">
                  <Award className="h-6 w-6" />
                </div>
                <div>
                  <div className="text-xs text-emerald-300 font-semibold">Best Scenario Under Supplied Assumptions</div>
                  <div className="text-lg font-bold">Option {result.best_option.option_key}: {result.best_option.label}</div>
                </div>
              </div>
              <div className="text-right">
                <div className="text-xs text-slate-400">Net Profit</div>
                <div className="text-2xl font-bold text-emerald-400">${Number(result.best_option.net_profit_usd).toLocaleString()}</div>
                <div className="text-[11px] text-slate-400">+${Number(result.best_option.advantage_over_disposal_usd).toLocaleString()} vs disposal</div>
              </div>
            </div>
          )}

          <div className="w2w-card p-5">
            <h3 className="mb-3 text-sm font-bold text-slate-900">Net Profit Comparison (USD)</h3>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                  <YAxis tick={{ fontSize: 12 }} />
                  <Tooltip formatter={(v: any) => `$${Number(v).toLocaleString()}`} />
                  <Bar dataKey="profit" radius={[6, 6, 0, 0]}>
                    {chartData.map((entry: any, i: number) => (
                      <Cell key={i} fill={entry.isBest ? '#059669' : '#64748B'} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="w2w-card overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-xs">
              <thead className="bg-slate-50 text-left text-slate-600">
                <tr>
                  <th className="px-4 py-3 font-semibold">Scenario</th>
                  <th className="px-4 py-3 font-semibold">Revenue</th>
                  <th className="px-4 py-3 font-semibold">Expenses</th>
                  <th className="px-4 py-3 font-semibold">Net Profit</th>
                  <th className="px-4 py-3 font-semibold">Margin</th>
                  <th className="px-4 py-3 font-semibold">Break-Even</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(result?.options || []).map((o: any) => (
                  <tr key={o.option_key} className={o.option_key === result?.best_option?.option_key ? 'bg-emerald-50/50' : ''}>
                    <td className="px-4 py-3">
                      <div className="font-bold text-slate-900">{o.option_key}: {o.label}</div>
                      <div className="text-[10px] text-slate-400 font-mono">{o.formula}</div>
                    </td>
                    <td className="px-4 py-3">${Number(o.gross_revenue_usd).toLocaleString()}</td>
                    <td className="px-4 py-3">${Number(o.total_expenses_usd).toLocaleString()}</td>
                    <td className={`px-4 py-3 font-bold ${o.net_profit_usd >= 0 ? 'text-emerald-700' : 'text-red-600'}`}>
                      ${Number(o.net_profit_usd).toLocaleString()}
                    </td>
                    <td className="px-4 py-3">{o.profit_margin_pct}%</td>
                    <td className="px-4 py-3">{o.break_even_quantity_kg !== null ? `${Number(o.break_even_quantity_kg).toLocaleString()} kg` : 'N/A'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {result?.methodology_note && (
            <p className="text-[11px] text-slate-500">{result.methodology_note}</p>
          )}
        </div>
      </div>
    </div>
  );
};
