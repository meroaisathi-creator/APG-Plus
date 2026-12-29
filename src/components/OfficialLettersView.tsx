import React, { useEffect, useState } from 'react';
import { Copy, FileText, Mail, Printer } from 'lucide-react';
import type { AppSettingsInfo, BankGuarantee, Language } from '../types/guarantee';
import { toNepaliDigits } from '../utils/bsDate';
import {
  buildOfficialNepaliLetter,
  getDefaultCcLines,
  LETTER_TYPE_LABELS,
  type OfficialLetterType,
} from '../utils/letterTemplates';
import { MunicipalCrest } from './MunicipalCrest';

interface Props {
  guarantees: BankGuarantee[];
  initialGuaranteeId?: number | null;
  initialLetterType?: OfficialLetterType;
  referenceDateAd: string;
  settings: AppSettingsInfo;
  lang: Language;
  onExportPdf: (title: string, landscape: boolean) => void;
  onNotify: (msg: string) => void;
}

export const OfficialLettersView: React.FC<Props> = ({
  guarantees,
  initialGuaranteeId,
  initialLetterType = 'verification',
  referenceDateAd,
  settings,
  lang,
  onExportPdf,
  onNotify,
}) => {
  const [selectedId, setSelectedId] = useState<number>(
    initialGuaranteeId ?? guarantees[0]?.id ?? 0
  );
  const [letterType, setLetterType] = useState<OfficialLetterType>(initialLetterType);
  const [patraSankhya, setPatraSankhya] = useState(settings.patraSankhyaPrefix || '२०८३/८४');
  const [chalaniNo, setChalaniNo] = useState(
    settings.defaultChalaniPrefix ? `${settings.defaultChalaniPrefix} ` : ''
  );
  const [letterDateAd, setLetterDateAd] = useState(referenceDateAd);
  const [renewalDays, setRenewalDays] = useState('180');
  const [depositAccountDetails, setDepositAccountDetails] = useState(
    'वीरेन्द्रनगर नगरपालिका, धरौटी / सञ्चित कोष खाता, राष्ट्रिय वाणिज्य बैंक लि., वीरेन्द्रनगर शाखा, सुर्खेत'
  );
  const [signatoryName, setSignatoryName] = useState(settings.signatoryName || '');
  const [signatoryTitle, setSignatoryTitle] = useState(
    settings.signatoryTitleNe || 'प्रमुख प्रशासकीय अधिकृत'
  );
  const [customNote, setCustomNote] = useState('');
  const [ccText, setCcText] = useState('');

  useEffect(() => {
    if (initialGuaranteeId) {
      setSelectedId(initialGuaranteeId);
    }
  }, [initialGuaranteeId]);

  useEffect(() => {
    if (initialLetterType) {
      setLetterType(initialLetterType);
    }
  }, [initialLetterType]);

  const selectedGuarantee =
    guarantees.find((g) => g.id === selectedId) ?? guarantees[0] ?? null;

  useEffect(() => {
    if (selectedGuarantee) {
      setCcText(getDefaultCcLines(letterType, selectedGuarantee).join('\n'));
    }
  }, [selectedGuarantee?.id, letterType]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!selectedGuarantee) {
    return (
      <div className="card" style={{ padding: 36, textAlign: 'center', color: '#64748b' }}>
        {lang === 'ne'
          ? 'पत्राचार तयार गर्न कम्तीमा एउटा बैंक जमानत दर्ता हुनुपर्छ।'
          : 'Register at least one Bank Guarantee to generate official municipal letters.'}
      </div>
    );
  }

  const rendered = buildOfficialNepaliLetter(selectedGuarantee, settings, {
    letterType,
    patraSankhya,
    chalaniNo,
    letterDateAd,
    renewalDays: Number(renewalDays) || 180,
    depositAccountDetails,
    customNote,
    signatoryName,
    signatoryTitle,
    ccLines: ccText.split('\n'),
  });

  const handleCopyPlainText = async () => {
    const plain = [
      `${settings.municipalityNameNe}`,
      `${settings.officeAddressNe}`,
      `पत्र संख्या: ${patraSankhya}   |   चलानी नं.: ${chalaniNo || '.........'}   |   मिति: ${rendered.letterDateBsDisplay}`,
      '',
      ...rendered.recipientLines,
      '',
      `विषय: ${rendered.subject}`,
      '',
      rendered.salutation,
      ...rendered.paragraphs,
      '',
      'तपसिल:',
      ...rendered.summaryRows.map((r, i) => `${toNepaliDigits(i + 1)}. ${r.label}: ${r.value}`),
      '',
      signatoryName || '........................',
      signatoryTitle,
      '',
      'बोधार्थ:',
      ...rendered.ccLines.map((c) => `- ${c}`),
    ].join('\n');

    try {
      await navigator.clipboard.writeText(plain);
      onNotify(lang === 'ne' ? 'पत्रको पाठ क्लिपबोर्डमा कपी भयो।' : 'Letter text copied to clipboard.');
    } catch {
      onNotify('Copy unavailable in this context.');
    }
  };

  return (
    <div className="letter-workspace">
      {/* Left Configuration Panel (hidden on print) */}
      <div className="card no-print letter-controls">
        <div className="card-header">
          <h3 className="card-title">
            <Mail size={16} color="#1e3a5f" />
            {lang === 'ne' ? 'पत्राचार सेटिङ (नेपाली ढाँचा)' : 'Official Letter Composer'}
          </h3>
        </div>
        <div className="card-body" style={{ display: 'flex', flexDirection: 'column', gap: 11 }}>
          <div className="form-field">
            <label className="form-label">
              {lang === 'ne' ? 'बैंक जमानत छान्नुहोस्' : 'Select Bank Guarantee'}
            </label>
            <select
              className="select"
              value={selectedGuarantee.id}
              onChange={(e) => setSelectedId(Number(e.target.value))}
            >
              {guarantees.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.contract_id} — {g.bg_type} — {g.contractor_name} ({g.status})
                </option>
              ))}
            </select>
          </div>

          <div className="form-field">
            <label className="form-label">
              {lang === 'ne' ? 'पत्रको प्रकार' : 'Letter Template Type'}
            </label>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
              {(Object.keys(LETTER_TYPE_LABELS) as OfficialLetterType[]).map((lt) => (
                <button
                  key={lt}
                  type="button"
                  className={`btn btn-sm ${
                    letterType === lt
                      ? lt === 'claim'
                        ? 'btn-crimson'
                        : 'btn-primary'
                      : 'btn-secondary'
                  }`}
                  onClick={() => setLetterType(lt)}
                  style={{ whiteSpace: 'normal', textAlign: 'left', justifyContent: 'flex-start', padding: '7px 9px' }}
                >
                  {lang === 'ne' ? LETTER_TYPE_LABELS[lt].ne : LETTER_TYPE_LABELS[lt].en}
                </button>
              ))}
            </div>
          </div>

          <div className="form-grid">
            <div className="form-field">
              <label className="form-label">पत्र संख्या (Patra No.)</label>
              <input
                className="input"
                value={patraSankhya}
                onChange={(e) => setPatraSankhya(e.target.value)}
              />
            </div>
            <div className="form-field">
              <label className="form-label">चलानी नं. (Chalani No.)</label>
              <input
                className="input"
                value={chalaniNo}
                onChange={(e) => setChalaniNo(e.target.value)}
                placeholder="आ.प्र.शा. ४५२"
              />
            </div>
          </div>

          <div className="form-grid">
            <div className="form-field">
              <label className="form-label">पत्र मिति (AD → Auto BS)</label>
              <input
                type="date"
                className="input tabular"
                value={letterDateAd}
                onChange={(e) => setLetterDateAd(e.target.value)}
              />
            </div>
            {letterType === 'renewal' && (
              <div className="form-field">
                <label className="form-label">म्याद थप अवधि (दिन)</label>
                <input
                  type="number"
                  min="30"
                  max="730"
                  className="input tabular"
                  value={renewalDays}
                  onChange={(e) => setRenewalDays(e.target.value)}
                />
              </div>
            )}
          </div>

          {letterType === 'claim' && (
            <div className="form-field">
              <label className="form-label">नगरपालिकाको खाता विवरण (Deposit Account)</label>
              <textarea
                className="textarea"
                rows={2}
                value={depositAccountDetails}
                onChange={(e) => setDepositAccountDetails(e.target.value)}
              />
            </div>
          )}

          <div className="form-grid">
            <div className="form-field">
              <label className="form-label">हस्ताक्षरकर्ताको नाम</label>
              <input
                className="input"
                value={signatoryName}
                onChange={(e) => setSignatoryName(e.target.value)}
                placeholder="(ऐच्छिक नाम)"
              />
            </div>
            <div className="form-field">
              <label className="form-label">पद (Designation)</label>
              <input
                className="input"
                value={signatoryTitle}
                onChange={(e) => setSignatoryTitle(e.target.value)}
              />
            </div>
          </div>

          <div className="form-field">
            <label className="form-label">थप बुँदा / विशेष नोट (Optional Paragraph)</label>
            <textarea
              className="textarea"
              rows={2}
              value={customNote}
              onChange={(e) => setCustomNote(e.target.value)}
              placeholder="कुनै थप निर्णय मिति वा चलानी विवरण..."
            />
          </div>

          <div className="form-field">
            <label className="form-label">बोधार्थ (CC — एक लाइनमा एक)</label>
            <textarea
              className="textarea"
              rows={3}
              value={ccText}
              onChange={(e) => setCcText(e.target.value)}
            />
          </div>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 4 }}>
            <button
              className="btn btn-primary"
              style={{ flex: 1 }}
              onClick={() => window.print()}
            >
              <Printer size={15} />
              {lang === 'ne' ? 'चिठी प्रिन्ट' : 'Print Letter'}
            </button>
            <button
              className="btn btn-secondary"
              onClick={() =>
                onExportPdf(
                  `Letter_${letterType}_${selectedGuarantee.contract_id}`,
                  false
                )
              }
            >
              <FileText size={15} />
              PDF (A4)
            </button>
            <button className="btn btn-secondary" onClick={handleCopyPlainText} title="Copy text">
              <Copy size={15} />
            </button>
          </div>
        </div>
      </div>

      {/* Right A4 Official Nepal Municipal Letter Preview */}
      <div className="official-letter-sheet portrait-print-target">
        {/* Official Letterhead with Emblem */}
        <div className="letterhead-grid">
          <div style={{ display: 'flex', alignItems: 'center' }}>
            <MunicipalCrest logoDataUrl={settings.municipalityLogoDataUrl} size={74} />
          </div>
          <div className="letterhead-center">
            <div className="lh-gov">{settings.municipalityNameNe}</div>
            <div className="lh-office">नगर कार्यपालिकाको कार्यालय</div>
            <div className="lh-loc">सुर्खेत, कर्णाली प्रदेश, नेपाल</div>
            <div className="lh-en">
              {settings.municipalityNameEn} • {settings.officeAddressEn}
            </div>
          </div>
          <div style={{ width: 74 }} />
        </div>

        {/* Patra Sankhya / Chalani No. / Miti Bar */}
        <div className="letter-meta-row">
          <div>
            <div>
              <strong>पत्र संख्या:</strong> {patraSankhya || '२०८३/८४'}
            </div>
            <div>
              <strong>चलानी नं.:</strong> {chalaniNo || '....................'}
            </div>
          </div>
          <div style={{ textAlign: 'right' }}>
            <div>
              <strong>मिति:</strong> {rendered.letterDateBsDisplay}
            </div>
            <div style={{ fontSize: 11.5, color: '#475569' }}>({rendered.letterDateAd} AD)</div>
          </div>
        </div>

        {/* Recipient Block */}
        <div className="letter-recipient">
          {rendered.recipientLines.map((line, i) => (
            <div key={i}>{line}</div>
          ))}
        </div>

        {/* Subject */}
        <div className="letter-subject">
          <span>विषय: {rendered.subject}</span>
        </div>

        {/* Body */}
        <div className="letter-body">
          <p style={{ marginBottom: 8 }}>{rendered.salutation}</p>
          {rendered.paragraphs.map((para, i) => (
            <p key={i} style={{ textIndent: '2.2em', textAlign: 'justify', margin: '0 0 10px' }}>
              {para}
            </p>
          ))}
        </div>

        {/* Structured Tapasil Table */}
        <div style={{ margin: '14px 0 18px' }}>
          <div style={{ fontWeight: 700, textDecoration: 'underline', marginBottom: 6, fontSize: 13.5 }}>
            तपसिल (बैंक जमानत विवरण):
          </div>
          <table className="letter-tapasil">
            <tbody>
              {rendered.summaryRows.map((row, idx) => (
                <tr key={idx}>
                  <td style={{ width: '34%', fontWeight: 700, background: '#f8fafc' }}>
                    {toNepaliDigits(idx + 1)}. {row.label}
                  </td>
                  <td>{row.value}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Signatory */}
        <div className="letter-signatory">
          <div className="letter-signatory-box">
            <div style={{ height: 42 }} />
            <div style={{ borderTop: '1px solid #334155', paddingTop: 5 }}>
              {signatoryName && <div style={{ fontWeight: 700 }}>{signatoryName}</div>}
              <div style={{ fontWeight: 700 }}>{signatoryTitle}</div>
              <div style={{ fontSize: 11.5, color: '#475569' }}>{settings.municipalityNameNe}</div>
            </div>
          </div>
        </div>

        {/* CC / Bodhartha */}
        {rendered.ccLines.length > 0 && (
          <div className="letter-cc">
            <div style={{ fontWeight: 700, textDecoration: 'underline', marginBottom: 4 }}>बोधार्थ:</div>
            <ol style={{ margin: 0, paddingLeft: 18 }}>
              {rendered.ccLines.map((c, idx) => (
                <li key={idx} style={{ marginBottom: 2 }}>
                  {c}
                </li>
              ))}
            </ol>
          </div>
        )}

        {/* Official Footer Strip */}
        <div className="letter-footer-strip">
          <span>फोन: {settings.officePhone}</span>
          <span>इमेल: {settings.officeEmail}</span>
          <span>वेबसाइट: {settings.officeWebsite}</span>
        </div>
      </div>
    </div>
  );
};
