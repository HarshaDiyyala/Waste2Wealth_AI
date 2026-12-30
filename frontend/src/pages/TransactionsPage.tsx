import React, { useEffect, useState } from 'react';
import { ArrowLeftRight, Check, X, QrCode, FileText } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { Offer, Transaction, User } from '../types';

interface Props {
  user: User;
  onOpenPassport: (passportId: string) => void;
  onToast: (msg: string) => void;
}

export const TransactionsPage: React.FC<Props> = ({ user, onOpenPassport, onToast }) => {
  const [offers, setOffers] = useState<Offer[]>([]);
  const [txs, setTxs] = useState<Transaction[]>([]);
  const [draftModal, setDraftModal] = useState<any>(null);

  const loadAll = async () => {
    const [o, t] = await Promise.all([
      apiRequest<Offer[]>('/offers'),
      apiRequest<Transaction[]>('/transactions'),
    ]);
    setOffers(o);
    setTxs(t);
  };

  useEffect(() => {
    loadAll().catch((e) => onToast(e.message));
  }, []);

  const actOffer = async (offerId: string, action: 'accept' | 'reject' | 'withdraw') => {
    try {
      const res = await apiRequest(`/offers/${offerId}/action`, {
        method: 'POST',
        body: JSON.stringify({ action }),
      });
      onToast(
        action === 'accept'
          ? `Offer accepted! Transaction ${res.transaction_id} created.`
          : `Offer ${res.status.toLowerCase()}.`
      );
      loadAll();
    } catch (e: any) {
      onToast(e.message);
    }
  };

  const advanceTx = async (txId: string, nextStatus: string) => {
    try {
      await apiRequest(`/transactions/${txId}/status`, {
        method: 'POST',
        body: JSON.stringify({ status: nextStatus, note: `Updated by ${user.full_name}` }),
      });
      onToast(`Transaction moved to "${nextStatus}".`);
      loadAll();
    } catch (e: any) {
      onToast(e.message);
    }
  };

  const previewAgreement = async (tx: Transaction) => {
    try {
      const res = await apiRequest('/ai/draft-contract', {
        method: 'POST',
        body: JSON.stringify({
          listing_id: tx.listing_id,
          offer_price_usd_per_ton: tx.agreed_price_usd_per_ton,
          quantity_kg: tx.quantity_kg,
          draft_type: 'agreement',
        }),
      });
      setDraftModal(res);
    } catch (e: any) {
      onToast(e.message);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-slate-900">Offers & Transaction Lifecycle</h2>
        <p className="text-xs text-slate-500">Backend-validated state transitions: Accepted → Pickup Scheduled → In Transit → Delivered → Completed</p>
      </div>

      {/* Offers */}
      <div className="w2w-card p-5 space-y-3">
        <h3 className="text-base font-bold text-slate-900">Active & Historical Offers ({offers.length})</h3>
        {offers.length === 0 ? (
          <div className="py-6 text-center text-xs text-slate-400">No offers yet. Buyers can submit offers from the Marketplace.</div>
        ) : (
          <div className="space-y-2.5">
            {offers.map((o) => {
              const isSeller = o.seller_org_id === user.organization_id || user.role === 'admin';
              const isBuyer = o.buyer_org_id === user.organization_id;
              return (
                <div key={o.id} className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 p-4 sm:flex-row sm:items-center">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-sm text-slate-900">{o.listing_title}</span>
                      <span className={`w2w-badge ${
                        o.status === 'Accepted' ? 'bg-emerald-100 text-emerald-800'
                          : o.status === 'Pending' ? 'bg-amber-100 text-amber-800'
                          : 'bg-slate-100 text-slate-600'
                      }`}>{o.status}</span>
                    </div>
                    <div className="text-xs text-slate-600">
                      {o.buyer_name} → {o.seller_name} · <strong>{Number(o.quantity_kg).toLocaleString()} kg</strong> @ <strong className="text-emerald-700">${o.offered_price_usd_per_ton}/t</strong>
                    </div>
                    {o.message && <div className="text-xs italic text-slate-500">"{o.message}"</div>}
                  </div>
                  {o.status === 'Pending' && (
                    <div className="flex flex-wrap gap-2">
                      {isSeller && (
                        <>
                          <button onClick={() => actOffer(o.id, 'accept')} className="w2w-btn-primary px-3 py-1.5 text-xs">
                            <Check className="h-3.5 w-3.5" /> Accept
                          </button>
                          <button onClick={() => actOffer(o.id, 'reject')} className="w2w-btn-secondary px-3 py-1.5 text-xs text-red-600">
                            <X className="h-3.5 w-3.5" /> Reject
                          </button>
                        </>
                      )}
                      {isBuyer && !isSeller && (
                        <button onClick={() => actOffer(o.id, 'withdraw')} className="w2w-btn-secondary px-3 py-1.5 text-xs">
                          Withdraw
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Transactions */}
      <div className="w2w-card p-5 space-y-3">
        <div className="flex items-center gap-2">
          <ArrowLeftRight className="h-4 w-4 text-emerald-600" />
          <h3 className="text-base font-bold text-slate-900">Transactions & Delivery Tracking ({txs.length})</h3>
        </div>
        {txs.length === 0 ? (
          <div className="py-6 text-center text-xs text-slate-400">No transactions yet.</div>
        ) : (
          <div className="space-y-3">
            {txs.map((t) => (
              <div key={t.id} className="rounded-xl border border-slate-200 p-4 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-slate-900">{t.listing_title}</span>
                      <span className={`w2w-badge ${t.status === 'Completed' ? 'bg-emerald-100 text-emerald-800' : 'bg-sky-100 text-sky-800'}`}>{t.status}</span>
                      {Boolean(t.is_demo) && <span className="w2w-badge bg-amber-100 text-amber-800">DEMO</span>}
                    </div>
                    <div className="mt-1 text-xs text-slate-600">
                      {t.seller_name} → {t.buyer_name} · {Number(t.quantity_kg).toLocaleString()} kg · <strong className="text-emerald-700">${Number(t.total_value_usd).toLocaleString()}</strong>
                    </div>
                  </div>
                  <div className="text-right text-xs text-emerald-700 font-medium">
                    Est. CO₂e avoided: {Number(t.co2_avoided_kg).toLocaleString()} kg
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
                  <div className="flex gap-2">
                    <button onClick={() => onOpenPassport(t.passport_id)} className="w2w-btn-secondary px-2.5 py-1 text-xs">
                      <QrCode className="h-3.5 w-3.5" /> Passport
                    </button>
                    <button onClick={() => previewAgreement(t)} className="w2w-btn-secondary px-2.5 py-1 text-xs">
                      <FileText className="h-3.5 w-3.5" /> Draft Agreement
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {t.allowed_next_statuses?.map((ns) => (
                      <button
                        key={ns}
                        onClick={() => advanceTx(t.id, ns)}
                        className={ns === 'Cancelled' ? 'w2w-btn-secondary px-2.5 py-1 text-xs text-red-600' : 'w2w-btn-primary px-2.5 py-1 text-xs'}
                      >
                        Mark {ns}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {draftModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm">
          <div className="max-h-[88vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between bg-navy-900 px-6 py-4 text-white">
              <h3 className="text-base font-semibold">AI Draft Agreement (Review Required)</h3>
              <button onClick={() => setDraftModal(null)} className="p-1 text-slate-300 hover:text-white"><X className="h-5 w-5" /></button>
            </div>
            <div className="space-y-4 p-6">
              <pre className="whitespace-pre-wrap rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-800">{draftModal.draft_text}</pre>
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">{draftModal.disclaimer}</div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
