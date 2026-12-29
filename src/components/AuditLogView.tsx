import React, { useState } from 'react';
import { History, Search } from 'lucide-react';
import type { GuaranteeHistory, Language } from '../types/guarantee';
import { formatNpr } from '../utils/format';

interface Props {
  history: Array<GuaranteeHistory & { contract_id: string; bg_number: string; contractor_name: string }>;
  lang: Language;
  onSelectGuarantee: (id: number) => void;
}

export const AuditLogView: React.FC<Props> = ({ history, lang, onSelectGuarantee }) => {
  const [query, setQuery] = useState('');
  const [actionFilter, setActionFilter] = useState('ALL');

  const filtered = history.filter((h) => {
    if (actionFilter !== 'ALL' && h.action_type !== actionFilter) return false;
    if (!query.trim()) return true;
    const q = query.toLowerCase();
    return (
      h.contract_id.toLowerCase().includes(q) ||
      h.bg_number.toLowerCase().includes(q) ||
      h.contractor_name.toLowerCase().includes(q) ||
      h.reason.toLowerCase().includes(q) ||
      h.reference_no.toLowerCase().includes(q) ||
      h.performed_by.toLowerCase().includes(q)
    );
  });

  return (
    <div className="card">
      <div className="card-header" style={{ flexWrap: 'wrap' }}>
        <h3 className="card-title">
          <History size={16} color="#1e3a5f" />
          {lang === 'ne' ? 'सम्पूर्ण कारोबार तथा अडिट लग' : 'Global Audit Trail & Guarantee History'} ({filtered.length})
        </h3>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <div className="search-input-wrap" style={{ minWidth: 240 }}>
            <Search size={14} />
            <input
              className="input search-input"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={lang === 'ne' ? 'ठेक्का, कारण वा चलानी खोज्नुहोस्...' : 'Search contract, ref, officer, reason...'}
            />
          </div>
          <select className="select" value={actionFilter} onChange={(e) => setActionFilter(e.target.value)}>
            <option value="ALL">All Actions</option>
            <option value="CREATE">CREATE</option>
            <option value="EDIT">EDIT</option>
            <option value="RENEWAL">RENEWAL</option>
            <option value="APG_ADJUSTMENT">APG_ADJUSTMENT</option>
            <option value="VERIFICATION_CHANGE">VERIFICATION_CHANGE</option>
            <option value="RELEASE">RELEASE</option>
            <option value="CLAIM">CLAIM</option>
            <option value="ARCHIVE">ARCHIVE</option>
            <option value="RESTORE">RESTORE</option>
          </select>
        </div>
      </div>

      <div className="table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th>Timestamp (UTC)</th>
              <th>Action</th>
              <th>Contract & BG</th>
              <th>Reference / Chalani</th>
              <th>Reason & Changes</th>
              <th>Officer</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((h) => (
              <tr key={h.id} onClick={() => onSelectGuarantee(h.guarantee_id)}>
                <td className="tabular" style={{ whiteSpace: 'nowrap', fontSize: 12 }}>
                  {h.created_at.slice(0, 19).replace('T', ' ')}
                </td>
                <td>
                  <span className="badge badge-type">{h.action_type}</span>
                </td>
                <td>
                  <div style={{ fontWeight: 700 }}>{h.contract_id}</div>
                  <div style={{ fontSize: 11.5, color: '#475569' }}>{h.contractor_name}</div>
                  <div style={{ fontSize: 11, color: '#64748b' }} className="tabular">
                    {h.bg_number}
                  </div>
                </td>
                <td style={{ fontWeight: 600, fontSize: 12 }}>{h.reference_no || '—'}</td>
                <td>
                  <div>{h.reason}</div>
                  <div style={{ fontSize: 11.5, color: '#475569', marginTop: 2 }} className="tabular">
                    {h.amount_delta_npr !== 0 && `Amount Δ: ${formatNpr(h.amount_delta_npr, lang)} `}
                    {h.previous_status && h.new_status && h.previous_status !== h.new_status
                      ? `• ${h.previous_status} → ${h.new_status}`
                      : ''}
                  </div>
                </td>
                <td style={{ fontSize: 12.5 }}>{h.performed_by}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
