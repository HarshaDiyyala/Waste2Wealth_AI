import React, { useEffect, useState } from 'react';
import { ShieldCheck, AlertTriangle, RotateCcw, CheckCircle2, Trash2, Users, KeyRound } from 'lucide-react';
import { apiRequest } from '../lib/api';

interface Props {
  onToast: (msg: string) => void;
}

export const AdminPage: React.FC<Props> = ({ onToast }) => {
  const [subTab, setSubTab] = useState<'overview' | 'users' | 'roles' | 'audit'>('overview');
  const [data, setData] = useState<any>(null);
  const [users, setUsers] = useState<any[]>([]);
  const [matrix, setMatrix] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    try {
      const [ov, usr, mx] = await Promise.all([
        apiRequest('/admin/overview'),
        apiRequest('/admin/users'),
        apiRequest('/admin/roles/matrix'),
      ]);
      setData(ov);
      setUsers(usr);
      setMatrix(mx);
      setError(null);
    } catch (e: any) {
      setError(e.message);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const moderate = async (id: string, action: 'approve' | 'archive') => {
    await apiRequest(`/admin/listings/${id}/moderate`, {
      method: 'POST',
      body: JSON.stringify({ action }),
    });
    onToast(`Listing ${action}d.`);
    load();
  };

  const setUserStatus = async (userId: string, account_status: 'active' | 'suspended') => {
    try {
      await apiRequest(`/admin/users/${userId}/status`, {
        method: 'POST',
        body: JSON.stringify({ account_status, reason: `Updated via Admin Control Center` }),
      });
      onToast(`User account set to ${account_status}.`);
      load();
    } catch (e: any) {
      onToast(e.message);
    }
  };

  const setOrgStatus = async (orgId: string, approval_status: 'approved' | 'rejected') => {
    await apiRequest(`/admin/organizations/${orgId}/status`, {
      method: 'POST',
      body: JSON.stringify({ approval_status }),
    });
    onToast(`Organization ${approval_status}.`);
    load();
  };

  const resetDemo = async () => {
    await apiRequest('/admin/reset-demo', { method: 'POST' });
    onToast('Demonstration dataset restored to clean state.');
    load();
  };

  if (error) {
    return (
      <div className="w2w-card p-8 text-center text-sm text-red-700">
        {error} (Sign in as Platform Admin to access governance controls.)
      </div>
    );
  }

  if (!data) {
    return <div className="py-12 text-center text-sm text-slate-500">Loading administrator control center...</div>;
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-6 w-6 text-emerald-600" />
          <div>
            <h2 className="text-xl font-bold text-slate-900">Administrator Command Center</h2>
            <p className="text-xs text-slate-500">RBAC governance, user & organization approvals, listing moderation & append-only audit logs</p>
          </div>
        </div>
        <button onClick={resetDemo} className="w2w-btn-secondary text-xs">
          <RotateCcw className="h-3.5 w-3.5" /> Reset Demo Dataset
        </button>
      </div>

      <div className="flex flex-wrap gap-2 rounded-xl bg-slate-200/70 p-1 text-xs font-medium">
        <button onClick={() => setSubTab('overview')} className={`rounded-lg px-3.5 py-2 ${subTab === 'overview' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'}`}>Moderation & KPIs</button>
        <button onClick={() => setSubTab('users')} className={`rounded-lg px-3.5 py-2 ${subTab === 'users' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'}`}>Users & Orgs ({users.length})</button>
        <button onClick={() => setSubTab('roles')} className={`rounded-lg px-3.5 py-2 ${subTab === 'roles' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'}`}>Role-Permission Matrix</button>
        <button onClick={() => setSubTab('audit')} className={`rounded-lg px-3.5 py-2 ${subTab === 'audit' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'}`}>Audit Logs</button>
      </div>

      {subTab === 'overview' && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="w2w-card p-4"><div className="text-[11px] text-slate-500">Organizations</div><div className="text-2xl font-bold">{data.stats.total_organizations}</div></div>
            <div className="w2w-card p-4"><div className="text-[11px] text-slate-500">Active Listings</div><div className="text-2xl font-bold text-emerald-700">{data.stats.active_listings}</div></div>
            <div className="w2w-card p-4"><div className="text-[11px] text-slate-500">Flagged for Review</div><div className="text-2xl font-bold text-amber-600">{data.stats.flagged_listings}</div></div>
            <div className="w2w-card p-4"><div className="text-[11px] text-slate-500">Total Transactions</div><div className="text-2xl font-bold">{data.stats.total_transactions}</div></div>
          </div>

          <div className="w2w-card p-5 space-y-3">
            <div className="flex items-center gap-2 font-bold text-slate-900 text-sm">
              <AlertTriangle className="h-4 w-4 text-amber-500" /> Anomaly-Flagged Listings (Human Review Queue)
            </div>
            {data.flagged_listings?.length > 0 ? data.flagged_listings.map((l: any) => (
              <div key={l.id} className="flex flex-col justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50/50 p-4 sm:flex-row sm:items-center">
                <div className="space-y-1 text-xs">
                  <div className="font-bold text-slate-900 text-sm">{l.title}</div>
                  <div className="text-slate-600">{l.seller_name} · ${l.unit_price_usd_per_ton}/ton</div>
                  <div className="text-amber-900">{l.flagged_reason}</div>
                </div>
                <div className="flex gap-2">
                  <button onClick={() => moderate(l.id, 'approve')} className="w2w-btn-primary px-3 py-1.5 text-xs"><CheckCircle2 className="h-3.5 w-3.5" /> Approve</button>
                  <button onClick={() => moderate(l.id, 'archive')} className="w2w-btn-secondary px-3 py-1.5 text-xs text-red-600"><Trash2 className="h-3.5 w-3.5" /> Archive</button>
                </div>
              </div>
            )) : (
              <div className="py-6 text-center text-xs text-slate-400">No flagged listings pending review.</div>
            )}
          </div>
        </div>
      )}

      {subTab === 'users' && (
        <div className="w2w-card overflow-x-auto p-5">
          <div className="mb-3 flex items-center gap-2 font-bold text-slate-900 text-sm">
            <Users className="h-4 w-4 text-emerald-600" /> Registered Users & Organizations
          </div>
          <table className="min-w-full divide-y divide-slate-200 text-xs">
            <thead className="bg-slate-50 text-left text-slate-600">
              <tr>
                <th className="px-3 py-2">User</th>
                <th className="px-3 py-2">Role</th>
                <th className="px-3 py-2">Organization</th>
                <th className="px-3 py-2">Account</th>
                <th className="px-3 py-2">Org Verification</th>
                <th className="px-3 py-2">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {users.map((u) => (
                <tr key={u.id}>
                  <td className="px-3 py-2"><div className="font-semibold text-slate-900">{u.full_name}</div><div className="text-[11px] text-slate-500">{u.email}</div></td>
                  <td className="px-3 py-2 capitalize"><span className="w2w-badge bg-slate-100 text-slate-700">{u.role}</span></td>
                  <td className="px-3 py-2">{u.organization_name}</td>
                  <td className="px-3 py-2 capitalize"><span className={`w2w-badge ${u.account_status === 'suspended' ? 'bg-red-100 text-red-700' : 'bg-emerald-100 text-emerald-800'}`}>{u.account_status || 'active'}</span></td>
                  <td className="px-3 py-2 capitalize">{u.approval_status}</td>
                  <td className="px-3 py-2 space-x-1.5 whitespace-nowrap">
                    {u.role !== 'admin' && (
                      <>
                        {u.account_status === 'suspended' ? (
                          <button onClick={() => setUserStatus(u.id, 'active')} className="text-emerald-700 font-semibold hover:underline">Reactivate</button>
                        ) : (
                          <button onClick={() => setUserStatus(u.id, 'suspended')} className="text-red-600 font-semibold hover:underline">Suspend</button>
                        )}
                        {u.approval_status !== 'approved' && (
                          <button onClick={() => setOrgStatus(u.organization_id, 'approved')} className="text-sky-700 font-semibold hover:underline">Approve Org</button>
                        )}
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {subTab === 'roles' && matrix && (
        <div className="w2w-card overflow-x-auto p-5">
          <div className="mb-3 flex items-center gap-2 font-bold text-slate-900 text-sm">
            <KeyRound className="h-4 w-4 text-emerald-600" /> Centralized Role-Permission Matrix
          </div>
          <table className="min-w-full divide-y divide-slate-200 text-xs">
            <thead className="bg-slate-50 text-left text-slate-600">
              <tr>
                <th className="px-3 py-2">Permission</th>
                {matrix.roles.map((r: string) => <th key={r} className="px-3 py-2 text-center uppercase">{r}</th>)}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {Object.entries(matrix.permission_descriptions).map(([perm, desc]) => (
                <tr key={perm}>
                  <td className="px-3 py-2"><div className="font-mono font-semibold text-slate-800">{perm}</div><div className="text-[11px] text-slate-500">{String(desc)}</div></td>
                  {matrix.roles.map((r: string) => {
                    const has = (matrix.role_permissions[r] || []).includes(perm);
                    return (
                      <td key={r} className="px-3 py-2 text-center">
                        {has ? <span className="text-emerald-600 font-bold">✓</span> : <span className="text-slate-300">—</span>}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {subTab === 'audit' && (
        <div className="w2w-card overflow-x-auto p-5">
          <h3 className="mb-3 text-sm font-bold text-slate-900">Append-Only Audit Logs</h3>
          <table className="min-w-full divide-y divide-slate-200 text-xs">
            <thead className="bg-slate-50 text-left text-slate-600">
              <tr>
                <th className="px-3 py-2">Timestamp</th>
                <th className="px-3 py-2">Action</th>
                <th className="px-3 py-2">Entity</th>
                <th className="px-3 py-2">ID</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(data.audit_logs || []).map((a: any) => (
                <tr key={a.id}>
                  <td className="px-3 py-2 font-mono text-[11px] text-slate-500">{a.created_at}</td>
                  <td className="px-3 py-2 font-semibold text-slate-800">{a.action}</td>
                  <td className="px-3 py-2 text-slate-600">{a.entity_type}</td>
                  <td className="px-3 py-2 font-mono text-[11px] text-slate-400">{(a.entity_id || '').slice(0, 12)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
