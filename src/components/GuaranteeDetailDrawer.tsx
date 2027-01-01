import React, { useState } from 'react';
import {
  Archive,
  CalendarPlus,
  CheckCircle2,
  Edit3,
  FolderOpen,
  History,
  Mail,
  MessageSquare,
  MinusCircle,
  RotateCcw,
  ShieldCheck,
  X,
  XOctagon,
} from 'lucide-react';
import type { BankGuarantee, GuaranteeHistory, Language } from '../types/guarantee';
import { formatBsReadable } from '../utils/bsDate';
import { formatNpr } from '../utils/format';
import { t, translateBgType, translateWardOrBranch } from '../utils/i18n';
import type { OfficialLetterType } from '../utils/letterTemplates';
import { ExpiryCountdown, StatusBadge, VerificationBadge } from './StatusBadge';

export type LifecycleActionKind =
  | 'renew'
  | 'adjustApg'
  | 'verify'
  | 'release'
  | 'claim'
  | 'archive'
  | 'restore';

interface Props {
  guarantee: BankGuarantee;
  history: GuaranteeHistory[];
  referenceDateAd: string;
  lang: Language;
  onEdit: () => void;
  onAction: (action: LifecycleActionKind) => void;
  onDraftLetter: (guaranteeId: number, letterType: OfficialLetterType) => void;
  onSendContractorSms?: (guaranteeId: number) => Promise<void>;
  onClose: () => void;
}

export const GuaranteeDetailDrawer: React.FC<Props> = ({
  guarantee: g,
  history,
  referenceDateAd,
  lang,
  onEdit,
  onAction,
  onDraftLetter,
  onSendContractorSms,
  onClose,
}) => {
  const [sendingSms, setSendingSms] = useState(false);
  const isClosed = g.status === 'Released' || g.status === 'Claimed';
  const apgPct = g.amount_npr > 0 ? Math.min(100, Math.round((g.apg_adjusted_npr / g.amount_npr) * 100)) : 0;

  return (
    <div className="drawer-backdrop" onClick={onClose}>
      <div className="drawer" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        <div className="modal-header">
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <h3 style={{ margin: 0 }}>{g.contract_id}</h3>
              <span className="badge badge-type">{translateBgType(g.bg_type, lang)}</span>
              <StatusBadge status={g.status} lang={lang} />
              <VerificationBadge status={g.verification_status} lang={lang} />
            </div>
            <div style={{ fontSize: 12, color: '#475569', marginTop: 3 }}>{g.project_name}</div>
          </div>
          <button className="btn btn-ghost btn-sm" onClick={onClose} aria-label={t(lang, 'close')}>
            <X size={18} />
          </button>
        </div>

        <div className="modal-body">
          {/* Prominent Hard Copy Physical File Location Card */}
          <div className="physical-callout" style={{ marginBottom: 14, alignItems: 'center' }}>
            <FolderOpen size={22} style={{ flexShrink: 0 }} />
            <div>
              <div style={{ fontSize: 11, textTransform: 'uppercase', letterSpacing: '0.04em', fontWeight: 700 }}>
                {t(lang, 'physicalFileRef')}
              </div>
              <div style={{ fontSize: 15, fontWeight: 800, marginTop: 2 }}>{g.physical_file_ref}</div>
            </div>
          </div>

          {/* Action Toolbar */}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 7, marginBottom: 12 }}>
            <button className="btn btn-secondary btn-sm" onClick={onEdit}>
              <Edit3 size={14} />
              {t(lang, 'edit')}
            </button>
            {!isClosed && g.is_archived === 0 && (
              <>
                <button className="btn btn-primary btn-sm" onClick={() => onAction('renew')}>
                  <CalendarPlus size={14} />
                  {t(lang, 'renew')}
                </button>
                <button className="btn btn-secondary btn-sm" onClick={() => onAction('verify')}>
                  <ShieldCheck size={14} />
                  {t(lang, 'verify')}
                </button>
                {g.bg_type === 'APG' && g.remaining_balance_npr > 0 && (
                  <button className="btn btn-secondary btn-sm" onClick={() => onAction('adjustApg')}>
                    <MinusCircle size={14} />
                    {t(lang, 'adjustApg')}
                  </button>
                )}
                <button className="btn btn-secondary btn-sm" onClick={() => onAction('release')}>
                  <CheckCircle2 size={14} />
                  {t(lang, 'release')}
                </button>
                <button className="btn btn-alert btn-sm" onClick={() => onAction('claim')}>
                  <XOctagon size={14} />
                  {t(lang, 'claim')}
                </button>
              </>
            )}
            {g.is_archived === 0 ? (
              <button className="btn btn-ghost btn-sm" onClick={() => onAction('archive')}>
                <Archive size={14} />
                {t(lang, 'archive')}
              </button>
            ) : (
              <button className="btn btn-primary btn-sm" onClick={() => onAction('restore')}>
                <RotateCcw size={14} />
                {t(lang, 'restore')}
              </button>
            )}
          </div>

          {/* One-Click Nepali Official Letters Bar */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 6,
              padding: '8px 10px',
              marginBottom: 14,
              borderRadius: 8,
              background: '#f2f6fb',
              border: '1px solid #d8e4f2',
            }}
          >
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                fontSize: 11.5,
                fontWeight: 700,
                color: '#1e3a5f',
                marginRight: 4,
              }}
            >
              <Mail size={13} />
              {lang === 'ne' ? 'नेपाली आधिकारिक चिठी:' : 'Official Letters:'}
            </span>
            <button
              className="btn btn-secondary btn-sm"
              onClick={() => onDraftLetter(g.id, 'verification')}
            >
              {lang === 'ne' ? 'प्रमाणीकरण पत्र' : 'Verification'}
            </button>
            <button
              className="btn btn-secondary btn-sm"
              onClick={() => onDraftLetter(g.id, 'renewal')}
            >
              {lang === 'ne' ? 'म्याद थप ताकेता' : 'Renewal Notice'}
            </button>
            <button
              className="btn btn-secondary btn-sm"
              onClick={() => onDraftLetter(g.id, 'release')}
            >
              {lang === 'ne' ? 'फुकुवा पत्र' : 'Release'}
            </button>
            <button
              className="btn btn-alert btn-sm"
              onClick={() => onDraftLetter(g.id, 'claim')}
            >
              {lang === 'ne' ? 'दाबी पत्र' : 'Claim'}
            </button>
            {onSendContractorSms && g.contact_phone && (
              <button
                className="btn btn-primary btn-sm"
                disabled={sendingSms}
                onClick={async () => {
                  setSendingSms(true);
                  try {
                    await onSendContractorSms(g.id);
                  } finally {
                    setSendingSms(false);
                  }
                }}
                title={g.contact_phone}
              >
                <MessageSquare size={13} />
                {sendingSms
                  ? lang === 'ne'
                    ? 'पठाउँदै...'
                    : 'Sending...'
                  : lang === 'ne'
                  ? 'SMS ताकेता'
                  : 'Send SMS'}
              </button>
            )}
          </div>

          {/* Financial Summary Box */}
          <div
            className="card"
            style={{
              padding: '12px 14px',
              marginBottom: 14,
              background: '#f8fafc',
            }}
          >
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10 }}>
              <div>
                <div style={{ fontSize: 11, color: '#64748b', fontWeight: 700 }}>
                  {lang === 'ne' ? 'जमानत रकम' : 'Guarantee Amount'}
                </div>
                <div className="tabular" style={{ fontSize: 15, fontWeight: 800, color: '#0f172a' }}>
                  {formatNpr(g.amount_npr, lang)}
                </div>
              </div>
              <div>
                <div style={{ fontSize: 11, color: '#64748b', fontWeight: 700 }}>
                  {lang === 'ne' ? 'APG कट्टी भएको' : 'APG Adjusted'}
                </div>
                <div className="tabular" style={{ fontSize: 15, fontWeight: 800, color: '#4338ca' }}>
                  {formatNpr(g.apg_adjusted_npr, lang)}
                </div>
              </div>
              <div>
                <div style={{ fontSize: 11, color: '#64748b', fontWeight: 700 }}>
                  {lang === 'ne' ? 'बाँकी मौज्दात' : 'Remaining Balance'}
                </div>
                <div className="tabular" style={{ fontSize: 15, fontWeight: 800, color: '#15803d' }}>
                  {formatNpr(g.remaining_balance_npr, lang)}
                </div>
              </div>
            </div>
            {g.bg_type === 'APG' && (
              <div style={{ marginTop: 10 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, color: '#475569', marginBottom: 4 }}>
                  <span>APG Recovery Progress</span>
                  <span className="tabular">{apgPct}% adjusted</span>
                </div>
                <div className="bar-track">
                  <div className="bar-fill" style={{ width: `${apgPct}%`, background: '#4338ca' }} />
                </div>
              </div>
            )}
          </div>

          {/* Core Details Grid */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: '1fr 1fr',
              gap: '10px 16px',
              marginBottom: 16,
              fontSize: 13,
            }}
          >
            <div>
              <div className="form-label">Fiscal Year & Ward/Branch</div>
              <div>
                FY {g.fiscal_year} • {translateWardOrBranch(g.ward_or_branch, lang)}
              </div>
            </div>
            <div>
              <div className="form-label">BG Number</div>
              <div className="tabular" style={{ fontWeight: 700 }}>
                {g.bg_number}
              </div>
            </div>
            <div>
              <div className="form-label">Contractor</div>
              <div style={{ fontWeight: 600 }}>{g.contractor_name}</div>
              <div style={{ fontSize: 12, color: '#64748b' }}>
                {g.proprietor_name || '—'} {g.contact_phone ? `• ${g.contact_phone}` : ''}
              </div>
              {g.pan_vat && <div style={{ fontSize: 11.5, color: '#64748b' }}>PAN/VAT: {g.pan_vat}</div>}
            </div>
            <div>
              <div className="form-label">Issuing Bank</div>
              <div style={{ fontWeight: 600 }}>{g.bank_name}</div>
              <div style={{ fontSize: 12, color: '#64748b' }}>{g.bank_branch || '—'}</div>
            </div>
            <div>
              <div className="form-label">Issue & Expiry Date</div>
              <div className="tabular">Issue (AD): {g.issue_date_ad}</div>
              <div className="tabular" style={{ fontWeight: 700 }}>
                Expiry (AD): {g.expiry_date_ad}
              </div>
              <div className="tabular" style={{ fontSize: 12, color: '#475569' }}>
                Expiry (BS): {g.expiry_date_bs} ({formatBsReadable(g.expiry_date_bs, lang)})
                {g.expiry_bs_manual_override === 1 ? ' [Manual]' : ''}
              </div>
            </div>
            <div>
              <div className="form-label">Claim Period & Urgency</div>
              <div className="tabular">
                {g.claim_period_days} days → Deadline: <strong>{g.claim_deadline_ad}</strong>
              </div>
              <div style={{ marginTop: 4 }}>
                <ExpiryCountdown
                  expiryAd={g.expiry_date_ad}
                  referenceDateAd={referenceDateAd}
                  status={g.status}
                  lang={lang}
                />
              </div>
            </div>
          </div>

          {g.remarks && (
            <div style={{ marginBottom: 18 }}>
              <div className="form-label" style={{ marginBottom: 4 }}>
                {lang === 'ne' ? 'कैफियत / चलानी विवरण' : 'Remarks & Correspondence Log'}
              </div>
              <div
                style={{
                  whiteSpace: 'pre-wrap',
                  padding: '10px 12px',
                  background: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  borderRadius: 8,
                  fontSize: 12.5,
                  color: '#334155',
                }}
              >
                {g.remarks}
              </div>
            </div>
          )}

          {/* Chronological Audit History Timeline */}
          <div>
            <h4
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 7,
                margin: '0 0 10px',
                fontSize: 13.5,
                color: '#0f172a',
              }}
            >
              <History size={15} color="#1e3a5f" />
              {lang === 'ne' ? 'कारोबार तथा अडिट इतिहास' : 'Guarantee Audit History'} ({history.length})
            </h4>
            <div className="timeline">
              {history.map((h) => (
                <div key={h.id} className="timeline-item">
                  <div className="timeline-head">
                    <span className="badge badge-type">{h.action_type}</span>
                    <span style={{ fontSize: 11.5, color: '#64748b' }} className="tabular">
                      {h.created_at.slice(0, 19).replace('T', ' ')} UTC • {h.performed_by}
                    </span>
                  </div>
                  <div style={{ fontSize: 13, color: '#0f172a', fontWeight: 500 }}>{h.reason}</div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginTop: 4, fontSize: 11.5, color: '#475569' }}>
                    {h.reference_no && (
                      <span>
                        Ref: <strong>{h.reference_no}</strong>
                      </span>
                    )}
                    {h.previous_expiry_ad && h.new_expiry_ad && h.previous_expiry_ad !== h.new_expiry_ad && (
                      <span className="tabular">
                        Expiry: {h.previous_expiry_ad} → <strong>{h.new_expiry_ad}</strong>
                      </span>
                    )}
                    {h.amount_delta_npr !== 0 && (
                      <span className="tabular">
                        Delta: <strong>{formatNpr(h.amount_delta_npr, lang)}</strong>
                      </span>
                    )}
                    {h.previous_status && h.new_status && h.previous_status !== h.new_status && (
                      <span>
                        Status: {h.previous_status} → <strong>{h.new_status}</strong>
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
