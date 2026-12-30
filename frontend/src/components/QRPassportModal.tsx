import React, { useEffect, useState } from 'react';
import { X, ShieldCheck, CheckCircle2, Clock, Package } from 'lucide-react';
import { apiRequest } from '../lib/api';

interface Props {
  passportId: string;
  onClose: () => void;
}

function DeterministicQR({ value }: { value: string }) {
  // Deterministic visual 13x13 matrix encoding the passport ID hash (no external network call)
  const cells: boolean[] = [];
  let h = 2166136261;
  for (let i = 0; i < value.length; i++) {
    h ^= value.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const size = 13;
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const inTL = r < 4 && c < 4;
      const inTR = r < 4 && c >= size - 4;
      const inBL = r >= size - 4 && c < 4;
      if (inTL || inTR || inBL) {
        const lr = r < 4 ? r : r - (size - 4);
        const lc = c < 4 ? c : c - (size - 4);
        const border = lr === 0 || lr === 3 || lc === 0 || lc === 3;
        const center = lr === 1 || lr === 2 ? lc === 1 || lc === 2 : false;
        cells.push(border || (lr >= 1 && lr <= 2 && lc >= 1 && lc <= 2 && (lr === 1 && lc === 1 ? false : center)));
      } else {
        h ^= (r * 31 + c * 17);
        h = Math.imul(h, 16777619);
        cells.push((h >>> 0) % 2 === 0);
      }
    }
  }
  return (
    <div className="inline-block rounded-lg border border-slate-200 bg-white p-2.5 shadow-sm">
      <svg width="117" height="117" viewBox="0 0 13 13" role="img" aria-label={`QR code for ${value}`}>
        {cells.map((on, idx) =>
          on ? <rect key={idx} x={idx % size} y={Math.floor(idx / size)} width="1" height="1" fill="#0B1220" /> : null
        )}
      </svg>
    </div>
  );
}

export const QRPassportModal: React.FC<Props> = ({ passportId, onClose }) => {
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiRequest(`/passports/${passportId}`)
      .then(setData)
      .catch((e) => setError(e.message));
  }, [passportId]);

  const badgeClass = (status: string) => {
    if (status === 'Laboratory Verified') return 'bg-emerald-100 text-emerald-800';
    if (status === 'Document Reviewed') return 'bg-teal-100 text-teal-800';
    if (status === 'AI Analysed') return 'bg-sky-100 text-sky-800';
    return 'bg-slate-100 text-slate-700';
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm">
      <div className="relative max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 bg-navy-900 px-6 py-4 text-white">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="h-5 w-5 text-emerald-400" />
            <div>
              <h3 className="text-base font-semibold">Digital Waste Passport</h3>
              <p className="text-xs text-slate-300 font-mono">{passportId}</p>
            </div>
          </div>
          <button onClick={onClose} className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10 hover:text-white" aria-label="Close passport">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-6">
          {error && <div className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</div>}
          {!data && !error && <div className="py-12 text-center text-sm text-slate-500">Loading passport record...</div>}
          {data && (
            <div className="space-y-5">
              <div className="flex flex-col items-start gap-5 sm:flex-row sm:items-center">
                <DeterministicQR value={data.passport_id} />
                <div className="flex-1 space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`w2w-badge ${badgeClass(data.verification_status)}`}>{data.verification_status}</span>
                    {data.is_demo && <span className="w2w-badge bg-amber-100 text-amber-800">DEMO DATA</span>}
                    <span className="w2w-badge bg-slate-100 text-slate-700">{data.recovery_status}</span>
                  </div>
                  <h4 className="text-lg font-bold text-slate-900">{data.title}</h4>
                  <p className="text-sm text-slate-600">
                    Source: <span className="font-medium text-slate-900">{data.source_industry}</span> ({data.industry_type}) · {data.location}
                  </p>
                  <div className="flex flex-wrap gap-4 pt-1 text-sm">
                    <span className="flex items-center gap-1 text-slate-700">
                      <Package className="h-4 w-4 text-emerald-600" />
                      <strong>{Number(data.quantity_kg).toLocaleString()} kg</strong> total ({Number(data.available_quantity_kg).toLocaleString()} kg available)
                    </span>
                    <span className="text-slate-700">Grade <strong>{data.quality_grade}</strong></span>
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <h5 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Declared Specifications</h5>
                <div className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-3">
                  {Object.entries(data.specifications || {}).map(([k, v]) => (
                    <div key={k} className="rounded-lg bg-white p-2 border border-slate-200">
                      <div className="text-[11px] uppercase text-slate-400">{k}</div>
                      <div className="font-medium text-slate-800">{String(v)}</div>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <h5 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Exchange & Recovery Traceability</h5>
                {data.transactions?.length > 0 ? (
                  <div className="space-y-2">
                    {data.transactions.map((t: any) => (
                      <div key={t.id} className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 text-sm">
                        <div className="flex items-center gap-2">
                          {t.status === 'Completed' ? (
                            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                          ) : (
                            <Clock className="h-4 w-4 text-amber-500" />
                          )}
                          <span><strong>{t.buyer_name}</strong> · {Number(t.quantity_kg).toLocaleString()} kg</span>
                        </div>
                        <span className="w2w-badge bg-slate-100 text-slate-700">{t.status}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-slate-500">No completed transfers linked to this passport yet.</p>
                )}
              </div>

              <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                {data.privacy_notice}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
