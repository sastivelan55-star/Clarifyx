import { useState } from 'react';
import { jsPDF } from 'jspdf';
import { 
  ShieldCheck, 
  AlertTriangle, 
  ShieldAlert, 
  HelpCircle, 
  Info, 
  Copy, 
  Check, 
  ChevronDown,
  ChevronRight,
  QrCode,
  Camera,
  MapPin,
  Cpu,
  Download,
  Globe,
  ListChecks,
  ExternalLink,
  BookOpen,
  FileAudio
} from 'lucide-react';
import { Button } from './ui/Button';
import { Badge } from './ui/Badge';
import { IncidentPlaybook, FactCheckMetadata, MediaForensicsMetadata } from '../types';

export interface ResultCardProps {
  result: any;
  metadata?: any;
  scanId?: string;
  target?: string;
  scanType?: string;
  onProceed?: () => void;
}

export default function ResultCard({ result, metadata, scanId, target, scanType, onProceed }: ResultCardProps) {
  const [copied, setCopied] = useState(false);
  const [forensicsOpen, setForensicsOpen] = useState(true);

  if (!result) return null;

  const forensicMeta = metadata || result.metadata;
  const exif = forensicMeta?.exif;
  const qrPayload = forensicMeta?.qrPayload;
  const domainIntel = forensicMeta?.domainIntel;
  const mediaForensics: MediaForensicsMetadata | undefined = forensicMeta?.mediaForensics;
  const factCheck: FactCheckMetadata | undefined = forensicMeta?.factCheck;
  const playbook: IncidentPlaybook | undefined = result.playbook;
  const hasForensicData = Boolean(exif || qrPayload || domainIntel || mediaForensics);

  const score = typeof result.score === 'number' ? result.score : (result.riskScore || 0);
  const rawVerdict = (result.level || result.verdict || 'UNKNOWN').toUpperCase();
  
  // Categorize tone cleanly
  let toneClass = 'tone-low';
  let statusBadgeVariant: 'success' | 'warning' | 'danger' | 'demo' = 'success';
  let StatusIcon = ShieldCheck;
  let verdictLabel = 'LOW RISK';

  if (rawVerdict === 'DANGEROUS' || rawVerdict === 'HIGH' || score >= 70) {
    toneClass = 'tone-high';
    statusBadgeVariant = 'danger';
    StatusIcon = ShieldAlert;
    verdictLabel = 'HIGH RISK';
  } else if (rawVerdict === 'SUSPICIOUS' || rawVerdict === 'MEDIUM' || (score >= 35 && score < 70)) {
    toneClass = 'tone-suspicious';
    statusBadgeVariant = 'warning';
    StatusIcon = AlertTriangle;
    verdictLabel = 'SUSPICIOUS';
  } else if (rawVerdict === 'UNKNOWN' || rawVerdict === 'DEMO_RESULT_ONLY' || rawVerdict === 'UNABLE_TO_VERIFY') {
    toneClass = 'tone-suspicious';
    statusBadgeVariant = 'demo';
    StatusIcon = HelpCircle;
    verdictLabel = rawVerdict.replace(/_/g, ' ');
  }

  // Confidence & Mode indicators
  const confidence = result.confidence !== undefined ? Math.round(result.confidence * 100) : null;
  const mode =
    result.mode ||
    (scanType === 'URL' || scanType === 'MESSAGE'
      ? 'HEURISTIC'
      : scanType === 'IMAGE'
        ? 'FORENSIC_QR'
        : scanType === 'VIDEO'
          ? 'FORENSIC_VIDEO'
          : scanType === 'VOICE'
            ? 'FORENSIC_AUDIO'
            : scanType === 'FAKE_NEWS'
              ? 'LIVE_WEB_FACT_CHECK'
              : 'FORENSIC_ENGINE');

  // Indicators / Signals
  const indicators = result.indicators || result.factors || [];
  if (indicators.length === 0 && result.explanation) {
    indicators.push({ category: 'ANALYSIS', description: result.explanation });
  }

  const handleCopyReport = () => {
    const qrSummary = qrPayload
      ? `\nDecoded QR (${qrPayload.type}): ${qrPayload.raw}`
      : '';
    const domainSummary = domainIntel
      ? `\nDomain Intel: ${domainIntel.domain}${
          domainIntel.domainAgeDays !== null ? ` (Age: ${domainIntel.domainAgeDays} days)` : ''
        }${domainIntel.safeBrowsingMatch ? ' [Safe Browsing Match]' : ''}`
      : '';
    const exifSummary = exif
      ? `\nEXIF Metadata: ${
          exif.stripped
            ? 'Stripped / Absent'
            : [
                exif.make || exif.model ? `Camera: ${[exif.make, exif.model].filter(Boolean).join(' ')}` : null,
                exif.software ? `Software: ${exif.software}` : null,
                exif.hasGps && exif.gps ? `GPS: ${exif.gps.latitude.toFixed(4)}, ${exif.gps.longitude.toFixed(4)}` : null,
              ]
                .filter(Boolean)
                .join(' | ') || 'Present'
        }`
      : '';
    const playbookSummary =
      playbook && rawVerdict !== 'SAFE' && rawVerdict !== 'LOW'
        ? `\nIncident Playbook (${playbook.title} - ${playbook.urgency}):\n${playbook.steps.map((s, idx) => ` ${idx + 1}. ${s}`).join('\n')}`
        : '';
    const mediaSummary = mediaForensics
      ? `\nMedia Container Forensics: Format=${mediaForensics.detectedFormat} | MIME Matched=${mediaForensics.mimeMatched ? 'YES' : 'NO (SPOOFED)'} | SHA-256=${mediaForensics.sha256}${
          mediaForensics.encoderTags?.length ? ` | Tags=${mediaForensics.encoderTags.join(', ')}` : ''
        }`
      : '';
    const factCheckSummary = factCheck
      ? `\nFact-Check (${factCheck.truthStatus}): ${factCheck.explanation}${
          factCheck.sources?.length
            ? `\nVerified Sources:\n${factCheck.sources.map((s) => ` - [${s.source}] ${s.title}: ${s.url}`).join('\n')}`
            : ''
        }`
      : '';

    const reportSummary = `ClarifyX 2.0 Security Report
Target: ${target || 'N/A'}
Scan Type: ${scanType || 'N/A'}
Verdict: ${verdictLabel}
Risk Score: ${score}/100
Confidence: ${confidence !== null ? confidence + '%' : 'N/A'}
Mode: ${mode}${domainSummary}${qrSummary}${exifSummary}${mediaSummary}${factCheckSummary}
Signals:
${indicators.map((ind: any) => ` - [${typeof ind === 'object' ? ind.category || 'SIGNAL' : 'SIGNAL'}] ${typeof ind === 'string' ? ind : ind.description}`).join('\n')}${playbookSummary}
Recommendation: ${result.recommendation || 'Stay vigilant.'}`;

    navigator.clipboard.writeText(reportSummary);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const handleExportPdf = () => {
    const doc = new jsPDF({ unit: 'pt', format: 'a4' });
    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const margin = 40;
    const maxWidth = pageWidth - margin * 2;
    let y = 48;

    const ensureSpace = (heightNeeded: number) => {
      if (y + heightNeeded > pageHeight - 48) {
        doc.addPage();
        y = 48;
      }
    };

    const writeSectionTitle = (title: string) => {
      ensureSpace(28);
      y += 8;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(12);
      doc.setTextColor(15, 23, 42);
      doc.text(title, margin, y);
      y += 6;
      doc.setDrawColor(203, 213, 225);
      doc.line(margin, y, pageWidth - margin, y);
      y += 14;
    };

    const writeWrappedLines = (text: string, fontSize = 10, bold = false, color: [number, number, number] = [51, 65, 85]) => {
      doc.setFont('helvetica', bold ? 'bold' : 'normal');
      doc.setFontSize(fontSize);
      doc.setTextColor(color[0], color[1], color[2]);
      const lines: string[] = doc.splitTextToSize(text, maxWidth);
      for (const line of lines) {
        ensureSpace(fontSize + 5);
        doc.text(line, margin, y);
        y += fontSize + 4;
      }
    };

    // Report Header
    doc.setFillColor(7, 11, 20);
    doc.rect(0, 0, pageWidth, 88, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(18);
    doc.setTextColor(40, 215, 255);
    doc.text('ClarifyX 2.0 — Threat Intelligence Report', margin, 36);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(203, 213, 225);
    doc.text(`Generated: ${new Date().toISOString()}   |   Scan ID: ${scanId || 'N/A'}   |   Vector: ${scanType || 'N/A'}`, margin, 56);
    doc.text(`Detection Engine Mode: ${mode}`, margin, 70);

    y = 112;

    // Executive Summary
    writeSectionTitle('Executive Threat Assessment');
    writeWrappedLines(`Verdict: ${verdictLabel}    |    Risk Score: ${score}/100    |    Confidence: ${confidence !== null ? `${confidence}%` : 'N/A'}`, 11, true, [15, 23, 42]);
    writeWrappedLines(`Target: ${target || 'N/A'}`, 10);
    writeWrappedLines(`Summary: ${result.verdict || result.recommendation || verdictLabel}`, 10);

    // Fact-Check Explanation & Verified Sources
    if (factCheck) {
      writeSectionTitle(`Fact-Check Verification (${factCheck.truthStatus})`);
      writeWrappedLines(factCheck.explanation, 10, false, [15, 23, 42]);
      y += 4;
      if (factCheck.sources && factCheck.sources.length > 0) {
        writeWrappedLines('Verified Web Sources:', 10, true);
        factCheck.sources.forEach((src) => {
          writeWrappedLines(`[${src.source}${src.rating ? ` - ${src.rating}` : ''}] ${src.title}`, 9, true);
          writeWrappedLines(src.snippet, 9);
          writeWrappedLines(src.url, 8, false, [3, 105, 161]);
          y += 2;
        });
      }
    }

    // Detection Signals
    if (indicators.length > 0) {
      writeSectionTitle('Detection Signals & Heuristic Indicators');
      indicators.forEach((ind: any) => {
        const category = typeof ind === 'object' ? ind.category || 'SIGNAL' : 'SIGNAL';
        const desc = typeof ind === 'string' ? ind : ind.description || JSON.stringify(ind);
        writeWrappedLines(`[${category}] ${desc}`, 10);
        y += 2;
      });
    }

    // Forensic Metadata / Decoded QR / Domain Intel
    if (hasForensicData) {
      writeSectionTitle('Forensic Metadata, Decoded QR & Domain Intel');

      if (domainIntel) {
        writeWrappedLines(`Domain: ${domainIntel.domain}`, 10, true);
        if (domainIntel.domainAgeDays !== null && domainIntel.domainAgeDays !== undefined) {
          writeWrappedLines(`Domain Age: ${domainIntel.domainAgeDays} day(s) (Registered: ${domainIntel.registeredAt || 'N/A'})`, 10);
        }
        if (domainIntel.safeBrowsingMatch) {
          writeWrappedLines('Google Safe Browsing: THREAT MATCH FLAGGED', 10, true, [185, 28, 28]);
        }
        y += 4;
      }

      if (qrPayload) {
        writeWrappedLines(`Decoded QR Type: ${qrPayload.type}`, 10, true);
        if (qrPayload.type === 'UPI' && qrPayload.upi) {
          writeWrappedLines(
            `UPI Payee VPA (pa): ${qrPayload.upi.pa || 'N/A'} | Name (pn): ${qrPayload.upi.pn || 'N/A'} | Amount: ${qrPayload.upi.am ? `${qrPayload.upi.cu || 'INR'} ${qrPayload.upi.am}` : 'User-entered'} | Note: ${qrPayload.upi.tn || 'None'}`,
            10
          );
        } else {
          writeWrappedLines(`QR Content: ${qrPayload.url || qrPayload.raw}`, 10);
          if (qrPayload.urlScanVerdict) {
            writeWrappedLines(`QR URL Verdict: ${qrPayload.urlScanVerdict} (${qrPayload.urlScanScore}/100)`, 10);
          }
        }
        y += 4;
      }

      if (exif) {
        if (exif.stripped) {
          writeWrappedLines('EXIF / XMP Metadata: Stripped or absent.', 10);
        } else {
          const parts = [
            exif.make || exif.model ? `Camera: ${[exif.make, exif.model].filter(Boolean).join(' ')}` : null,
            exif.software || exif.creatorTool ? `Software: ${exif.software || exif.creatorTool}` : null,
            exif.dateTimeOriginal ? `Captured At: ${exif.dateTimeOriginal}` : null,
            exif.hasGps && exif.gps ? `GPS Coordinates: ${exif.gps.latitude.toFixed(4)}, ${exif.gps.longitude.toFixed(4)} (PRIVACY RISK)` : null,
          ].filter(Boolean);
          writeWrappedLines(`EXIF / XMP Metadata: ${parts.join(' | ') || 'Present'}`, 10);
        }
      }

      if (mediaForensics) {
        writeWrappedLines(
          `Detected Container: ${mediaForensics.detectedFormat} | MIME Integrity: ${
            mediaForensics.mimeMatched ? 'Verified Match' : 'MISMATCH / SPOOFED'
          } | Size: ${mediaForensics.fileSizeBytes} bytes`,
          10
        );
        writeWrappedLines(`SHA-256: ${mediaForensics.sha256}`, 9);
        if (mediaForensics.encoderTags?.length > 0) {
          writeWrappedLines(`Encoder / Generator Tags: ${mediaForensics.encoderTags.join(', ')}`, 10);
        }
        if (mediaForensics.aiInference) {
          writeWrappedLines(
            `AI Inference (${mediaForensics.aiInference.provider}): ${mediaForensics.aiInference.label} (${Math.round(
              mediaForensics.aiInference.syntheticProbability * 100
            )}%)`,
            10
          );
        }
      }
    }

    // Incident Playbook & Recommendations
    if (playbook && playbook.steps?.length > 0) {
      writeSectionTitle(`Actionable Incident Playbook (${playbook.title} — ${playbook.urgency})`);
      playbook.steps.forEach((step, idx) => {
        writeWrappedLines(`${idx + 1}. ${step}`, 10);
        y += 2;
      });
    }

    if (result.recommendation) {
      writeSectionTitle('Recommended Security Action');
      writeWrappedLines(result.recommendation, 10);
    }

    const safeScanId = (scanId || 'scan').replace(/[^a-zA-Z0-9_-]/g, '_');
    doc.save(`ClarifyX_Report_${safeScanId}.pdf`);
  };

  return (
    <div className={`cx-result-panel ${toneClass}`}>
      <div className="cx-result-header">
        <div className="cx-verdict-banner">
          <div className="cx-verdict-icon">
            <StatusIcon size={28} />
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <h3 className="cx-verdict-title">{verdictLabel}</h3>
              <Badge variant={statusBadgeVariant}>{verdictLabel}</Badge>
              {mode && (
                <span className="cx-badge cx-badge-demo" style={{ fontSize: '10px' }}>
                  {mode}
                </span>
              )}
            </div>
            <p className="cx-verdict-subtitle">
              {target ? `Analysis for: ${target.slice(0, 50)}${target.length > 50 ? '...' : ''}` : 'Threat analysis complete'}
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '20px' }}>
          {confidence !== null && (
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontSize: '18px', fontWeight: 700, fontFamily: 'var(--font-mono)', color: 'var(--cyan-accent)' }}>
                {confidence}%
              </div>
              <div className="cx-score-label">Confidence</div>
            </div>
          )}
          <div className="cx-score-gauge">
            <div className="cx-score-val">{score}<span style={{ fontSize: '16px', color: 'var(--text-dim)' }}>/100</span></div>
            <div className="cx-score-label">Risk Rating</div>
          </div>
        </div>
      </div>

      {/* Threat Bar */}
      <div className="cx-threat-meter">
        <div className="cx-threat-fill" style={{ width: `${Math.max(score, 5)}%` }} />
      </div>

      {/* Fact-Check Explanation & Verified Web Sources */}
      {factCheck && (
        <div
          style={{
            marginBottom: '20px',
            padding: '16px',
            borderRadius: '10px',
            background: '#060910',
            border: `1px solid ${
              factCheck.truthStatus === 'FALSE'
                ? 'var(--risk-high-border)'
                : factCheck.truthStatus === 'TRUE'
                  ? 'var(--risk-low-border)'
                  : 'var(--risk-suspicious-border)'
            }`,
            display: 'flex',
            flexDirection: 'column',
            gap: '14px',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#fff', fontSize: '13px', fontWeight: 700 }}>
              <BookOpen size={16} color="var(--cyan-accent)" />
              <span>Fact-Check Explanation (&ldquo;Why&rdquo;)</span>
            </div>
            <Badge
              variant={
                factCheck.truthStatus === 'FALSE'
                  ? 'danger'
                  : factCheck.truthStatus === 'TRUE'
                    ? 'success'
                    : 'warning'
              }
            >
              {factCheck.truthStatus === 'FALSE'
                ? 'FALSE / FAKE'
                : factCheck.truthStatus === 'TRUE'
                  ? 'VERIFIED TRUE'
                  : factCheck.truthStatus === 'MISLEADING'
                    ? 'MISLEADING'
                    : 'UNVERIFIED'}
            </Badge>
          </div>

          <p style={{ margin: 0, color: 'var(--text-main)', fontSize: '13px', lineHeight: 1.55 }}>
            {factCheck.explanation}
          </p>

          {factCheck.sources && factCheck.sources.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', paddingTop: '10px', borderTop: '1px solid var(--panel-border)' }}>
              <div style={{ fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.07em', color: 'var(--text-muted)' }}>
                Verified Web Sources ({factCheck.sources.length})
              </div>
              {factCheck.sources.map((src, idx) => (
                <div
                  key={idx}
                  style={{
                    padding: '10px 12px',
                    background: '#0D1422',
                    borderRadius: '8px',
                    border: '1px solid var(--panel-border)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '4px',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                      <span className="cx-signal-category">{src.source}</span>
                      {src.rating && <Badge variant="warning">{src.rating}</Badge>}
                      <strong style={{ color: '#fff', fontSize: '12px' }}>{src.title}</strong>
                    </div>
                    <a
                      href={src.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      style={{
                        color: 'var(--cyan-accent)',
                        fontSize: '11px',
                        fontFamily: 'var(--font-mono)',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                        textDecoration: 'none',
                      }}
                    >
                      <span>Source</span>
                      <ExternalLink size={11} />
                    </a>
                  </div>
                  <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: '11.5px', lineHeight: 1.45 }}>
                    {src.snippet}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Signals / Findings */}
      {indicators.length > 0 && (
        <div className="cx-signals-section">
          <div className="cx-signals-title">Observed Signals & Heuristic Indicators</div>
          {indicators.map((ind: any, idx: number) => {
            const category = typeof ind === 'object' ? (ind.category || 'SIGNAL') : 'SIGNAL';
            const desc = typeof ind === 'string' ? ind : (ind.description || JSON.stringify(ind));
            return (
              <div key={idx} className="cx-signal-card">
                <span className="cx-signal-category">{category}</span>
                <span style={{ color: 'var(--text-main)', flex: 1 }}>{desc}</span>
              </div>
            );
          })}
        </div>
      )}

      {/* Collapsible Forensic Metadata / Decoded QR Panel */}
      {hasForensicData && (
        <div
          style={{
            marginTop: '18px',
            background: '#060910',
            border: '1px solid var(--panel-border)',
            borderRadius: '10px',
            overflow: 'hidden',
          }}
        >
          <button
            type="button"
            onClick={() => setForensicsOpen((prev) => !prev)}
            style={{
              width: '100%',
              background: '#0B111E',
              border: 'none',
              borderBottom: forensicsOpen ? '1px solid var(--panel-border)' : 'none',
              padding: '12px 16px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              cursor: 'pointer',
              color: '#fff',
              fontSize: '13px',
              fontWeight: 700,
            }}
          >
            <span style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              {forensicsOpen ? <ChevronDown size={15} color="var(--cyan-accent)" /> : <ChevronRight size={15} color="var(--cyan-accent)" />}
              <span>Forensic Metadata / Decoded QR</span>
            </span>
            <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              {domainIntel && (
                <Badge variant={domainIntel.domainAgeDays !== null && domainIntel.domainAgeDays < 90 ? 'warning' : 'cyan'}>
                  <Globe size={11} />
                  <span>
                    {domainIntel.domainAgeDays !== null ? `AGE: ${domainIntel.domainAgeDays}D` : 'DOMAIN INTEL'}
                  </span>
                </Badge>
              )}
              {qrPayload && (
                <Badge variant={qrPayload.type === 'UPI' ? 'warning' : 'cyan'}>
                  <QrCode size={11} />
                  <span>QR: {qrPayload.type}</span>
                </Badge>
              )}
              {exif?.hasGps && (
                <Badge variant="warning">
                  <MapPin size={11} />
                  <span>GPS EXPOSED</span>
                </Badge>
              )}
              {exif?.detectedSoftwareType && (
                <Badge variant="warning">
                  <Cpu size={11} />
                  <span>{exif.detectedSoftwareType === 'AI_GENERATOR' ? 'AI TAG' : 'EDITED'}</span>
                </Badge>
              )}
              {mediaForensics && (
                <Badge variant={!mediaForensics.mimeMatched ? 'danger' : mediaForensics.aiTagsDetected?.length ? 'warning' : 'cyan'}>
                  <FileAudio size={11} />
                  <span>
                    {!mediaForensics.mimeMatched
                      ? 'MIME SPOOF'
                      : mediaForensics.aiTagsDetected?.length
                        ? 'AI TAG'
                        : 'CONTAINER OK'}
                  </span>
                </Badge>
              )}
            </span>
          </button>

          {forensicsOpen && (
            <div style={{ padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: '14px', fontSize: '12px' }}>
              {/* Domain Age & Threat Intel */}
              {domainIntel && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--cyan-accent)', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', fontSize: '11px' }}>
                    <Globe size={13} />
                    <span>Domain Age & Threat Intelligence</span>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '8px', fontFamily: 'var(--font-mono)' }}>
                    <div style={{ padding: '8px', background: '#0D1422', borderRadius: '6px', border: '1px solid var(--panel-border)' }}>
                      <span style={{ color: 'var(--text-dim)', display: 'block', fontSize: '10px' }}>ROOT DOMAIN</span>
                      <span style={{ color: '#fff', wordBreak: 'break-all' }}>{domainIntel.domain}</span>
                    </div>
                    <div style={{ padding: '8px', background: '#0D1422', borderRadius: '6px', border: '1px solid var(--panel-border)' }}>
                      <span style={{ color: 'var(--text-dim)', display: 'block', fontSize: '10px' }}>DOMAIN AGE</span>
                      <span style={{ color: domainIntel.domainAgeDays !== null && domainIntel.domainAgeDays < 90 ? '#F59E0B' : '#10B981' }}>
                        {domainIntel.domainAgeDays !== null ? `${domainIntel.domainAgeDays} day(s)` : 'Unavailable'}
                      </span>
                    </div>
                    {domainIntel.registeredAt && (
                      <div style={{ padding: '8px', background: '#0D1422', borderRadius: '6px', border: '1px solid var(--panel-border)' }}>
                        <span style={{ color: 'var(--text-dim)', display: 'block', fontSize: '10px' }}>REGISTERED AT</span>
                        <span style={{ color: '#fff' }}>{domainIntel.registeredAt.slice(0, 10)}</span>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Decoded QR Content */}
              {qrPayload && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--cyan-accent)', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', fontSize: '11px' }}>
                    <QrCode size={13} />
                    <span>Decoded QR Payload ({qrPayload.type})</span>
                  </div>

                  {qrPayload.type === 'UPI' && qrPayload.upi ? (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                      <div style={{ padding: '8px 10px', borderRadius: '6px', background: 'var(--risk-suspicious-bg)', border: '1px solid var(--risk-suspicious-border)', color: '#F59E0B', fontSize: '11px' }}>
                        <strong>Quishing Alert:</strong> Scanning a UPI QR code only sends money — never scan a QR code to receive funds.
                      </div>
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '8px', fontFamily: 'var(--font-mono)' }}>
                        <div style={{ padding: '8px', background: '#0D1422', borderRadius: '6px', border: '1px solid var(--panel-border)' }}>
                          <span style={{ color: 'var(--text-dim)', display: 'block', fontSize: '10px' }}>PAYEE VPA (pa)</span>
                          <span style={{ color: '#fff', wordBreak: 'break-all' }}>{qrPayload.upi.pa || 'N/A'}</span>
                        </div>
                        <div style={{ padding: '8px', background: '#0D1422', borderRadius: '6px', border: '1px solid var(--panel-border)' }}>
                          <span style={{ color: 'var(--text-dim)', display: 'block', fontSize: '10px' }}>PAYEE NAME (pn)</span>
                          <span style={{ color: '#fff' }}>{qrPayload.upi.pn || 'N/A'}</span>
                        </div>
                        <div style={{ padding: '8px', background: '#0D1422', borderRadius: '6px', border: '1px solid var(--panel-border)' }}>
                          <span style={{ color: 'var(--text-dim)', display: 'block', fontSize: '10px' }}>AMOUNT (am)</span>
                          <span style={{ color: qrPayload.upi.am ? '#F59E0B' : '#fff' }}>
                            {qrPayload.upi.am ? `${qrPayload.upi.cu || 'INR'} ${qrPayload.upi.am}` : 'User-entered'}
                          </span>
                        </div>
                        <div style={{ padding: '8px', background: '#0D1422', borderRadius: '6px', border: '1px solid var(--panel-border)' }}>
                          <span style={{ color: 'var(--text-dim)', display: 'block', fontSize: '10px' }}>NOTE (tn)</span>
                          <span style={{ color: '#fff' }}>{qrPayload.upi.tn || 'None'}</span>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div style={{ padding: '10px 12px', background: '#0D1422', borderRadius: '6px', border: '1px solid var(--panel-border)', fontFamily: 'var(--font-mono)', color: '#fff', wordBreak: 'break-all' }}>
                      <div>{qrPayload.url || qrPayload.raw}</div>
                      {qrPayload.urlScanVerdict && (
                        <div style={{ marginTop: '6px', color: 'var(--text-muted)', fontSize: '11px' }}>
                          URL Engine Verdict: <strong style={{ color: 'var(--cyan-accent)' }}>{qrPayload.urlScanVerdict}</strong> ({qrPayload.urlScanScore}/100)
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* EXIF / XMP Metadata */}
              {exif && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--text-muted)', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', fontSize: '11px' }}>
                    <Camera size={13} color="var(--cyan-accent)" />
                    <span>EXIF / XMP Forensics</span>
                  </div>

                  {exif.stripped ? (
                    <div style={{ color: 'var(--text-muted)', fontFamily: 'var(--font-mono)', padding: '8px 10px', background: '#0D1422', borderRadius: '6px', border: '1px solid var(--panel-border)' }}>
                      Metadata stripped or absent (common on messaging platforms and synthetic exports).
                    </div>
                  ) : (
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '8px', fontFamily: 'var(--font-mono)' }}>
                      {(exif.make || exif.model) && (
                        <div style={{ padding: '8px', background: '#0D1422', borderRadius: '6px', border: '1px solid var(--panel-border)' }}>
                          <span style={{ color: 'var(--text-dim)', display: 'block', fontSize: '10px' }}>CAMERA DEVICE</span>
                          <span style={{ color: '#fff' }}>{[exif.make, exif.model].filter(Boolean).join(' ')}</span>
                        </div>
                      )}
                      {(exif.software || exif.creatorTool) && (
                        <div style={{ padding: '8px', background: '#0D1422', borderRadius: '6px', border: '1px solid var(--panel-border)' }}>
                          <span style={{ color: 'var(--text-dim)', display: 'block', fontSize: '10px' }}>SOFTWARE / TOOL</span>
                          <span style={{ color: exif.detectedSoftwareType ? '#F59E0B' : '#fff' }}>
                            {exif.software || exif.creatorTool}
                          </span>
                        </div>
                      )}
                      {exif.dateTimeOriginal && (
                        <div style={{ padding: '8px', background: '#0D1422', borderRadius: '6px', border: '1px solid var(--panel-border)' }}>
                          <span style={{ color: 'var(--text-dim)', display: 'block', fontSize: '10px' }}>CAPTURED AT</span>
                          <span style={{ color: '#fff' }}>{exif.dateTimeOriginal}</span>
                        </div>
                      )}
                    </div>
                  )}

                  {exif.hasGps && exif.gps && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '8px 10px', borderRadius: '6px', background: 'var(--risk-suspicious-bg)', border: '1px solid var(--risk-suspicious-border)', color: '#F59E0B', fontSize: '11px' }}>
                      <MapPin size={14} style={{ flexShrink: 0 }} />
                      <span>
                        <strong>GPS Privacy Alert:</strong> Coordinates embedded ({exif.gps.latitude.toFixed(4)}, {exif.gps.longitude.toFixed(4)}). Strip EXIF data before sharing publicly.
                      </span>
                    </div>
                  )}
                </div>
              )}

              {/* Binary Container & Media Forensics (Video / Audio) */}
              {mediaForensics && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--cyan-accent)', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', fontSize: '11px' }}>
                    <FileAudio size={13} />
                    <span>Binary Container &amp; Encoder Forensics</span>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '8px', fontFamily: 'var(--font-mono)' }}>
                    <div style={{ padding: '8px', background: '#0D1422', borderRadius: '6px', border: '1px solid var(--panel-border)' }}>
                      <span style={{ color: 'var(--text-dim)', display: 'block', fontSize: '10px' }}>DETECTED FORMAT</span>
                      <span style={{ color: '#fff' }}>{mediaForensics.detectedFormat}</span>
                    </div>
                    <div style={{ padding: '8px', background: '#0D1422', borderRadius: '6px', border: '1px solid var(--panel-border)' }}>
                      <span style={{ color: 'var(--text-dim)', display: 'block', fontSize: '10px' }}>MIME INTEGRITY</span>
                      <span style={{ color: mediaForensics.mimeMatched ? '#10B981' : '#EF4444', fontWeight: 700 }}>
                        {mediaForensics.mimeMatched ? 'VERIFIED MATCH' : 'MISMATCH / SPOOFED'}
                      </span>
                    </div>
                    <div style={{ padding: '8px', background: '#0D1422', borderRadius: '6px', border: '1px solid var(--panel-border)' }}>
                      <span style={{ color: 'var(--text-dim)', display: 'block', fontSize: '10px' }}>ENCODER / GENERATOR TAGS</span>
                      <span style={{ color: mediaForensics.aiTagsDetected?.length ? '#F59E0B' : '#fff' }}>
                        {mediaForensics.encoderTags?.length ? mediaForensics.encoderTags.join(', ') : 'None detected'}
                      </span>
                    </div>
                    <div style={{ padding: '8px', background: '#0D1422', borderRadius: '6px', border: '1px solid var(--panel-border)' }}>
                      <span style={{ color: 'var(--text-dim)', display: 'block', fontSize: '10px' }}>PAYLOAD SIZE</span>
                      <span style={{ color: '#fff' }}>{(mediaForensics.fileSizeBytes / 1024).toFixed(1)} KB</span>
                    </div>
                  </div>

                  <div style={{ padding: '8px 10px', background: '#0D1422', borderRadius: '6px', border: '1px solid var(--panel-border)', fontFamily: 'var(--font-mono)', fontSize: '11px' }}>
                    <span style={{ color: 'var(--text-dim)', display: 'block', fontSize: '10px' }}>SHA-256 DIGEST</span>
                    <span style={{ color: 'var(--cyan-accent)', wordBreak: 'break-all' }}>{mediaForensics.sha256}</span>
                  </div>

                  {mediaForensics.aiInference && (
                    <div style={{ padding: '8px 10px', borderRadius: '6px', background: 'var(--risk-suspicious-bg)', border: '1px solid var(--risk-suspicious-border)', color: '#F59E0B', fontSize: '11px' }}>
                      <strong>{mediaForensics.aiInference.provider}:</strong> Classified as <code>{mediaForensics.aiInference.label}</code> ({Math.round(mediaForensics.aiInference.syntheticProbability * 100)}% probability).
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Actionable Incident Playbook (shown for non-SAFE verdicts) */}
      {playbook && rawVerdict !== 'SAFE' && rawVerdict !== 'LOW' && (
        <div
          style={{
            marginTop: '18px',
            padding: '16px',
            borderRadius: '10px',
            background: '#060910',
            border: `1px solid ${toneClass === 'tone-high' ? 'var(--risk-high-border)' : 'var(--risk-suspicious-border)'}`,
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', gap: '10px', flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#fff', fontSize: '13px', fontWeight: 700 }}>
              <ListChecks size={16} color="var(--cyan-accent)" />
              <span>{playbook.title}</span>
            </div>
            <Badge variant={playbook.urgency === 'CRITICAL' || playbook.urgency === 'HIGH' ? 'danger' : 'warning'}>
              URGENCY: {playbook.urgency}
            </Badge>
          </div>
          <ol style={{ margin: 0, paddingLeft: '18px', display: 'flex', flexDirection: 'column', gap: '8px', color: 'var(--text-main)', fontSize: '12px', lineHeight: 1.5 }}>
            {playbook.steps.map((step, idx) => (
              <li key={idx}>{step}</li>
            ))}
          </ol>
        </div>
      )}

      {/* SOC Recommended Action */}
      <div className="cx-recommendation-box">
        <Info size={18} style={{ color: 'var(--cyan-accent)', flexShrink: 0, marginTop: '2px' }} />
        <div style={{ flex: 1 }}>
          <strong style={{ color: '#fff', display: 'block', marginBottom: '2px' }}>
            Recommended Security Action
          </strong>
          <span style={{ color: 'var(--text-muted)' }}>
            {result.recommendation || (
              toneClass === 'tone-high'
                ? 'Isolate this asset immediately. Do not provide credentials, personal identity, or execute instructions.'
                : toneClass === 'tone-suspicious'
                ? 'Proceed with caution. Validate certificate authenticity or source identity out-of-band before taking action.'
                : 'Asset exhibits typical safe traits under standard heuristic evaluation. Continue routine operation.'
            )}
          </span>
        </div>
      </div>

      {/* Action Footer */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '20px', paddingTop: '16px', borderTop: '1px solid var(--panel-border)', gap: '10px', flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
          <Button variant="secondary" onClick={handleCopyReport} style={{ fontSize: '12px' }}>
            {copied ? <Check size={14} color="#10B981" /> : <Copy size={14} />}
            <span>{copied ? 'Report Copied to Clipboard' : 'Copy SOC Report'}</span>
          </Button>
          <Button variant="secondary" onClick={handleExportPdf} style={{ fontSize: '12px' }}>
            <Download size={14} />
            <span>Export PDF</span>
          </Button>
        </div>

        {onProceed && toneClass !== 'tone-high' && (
          <Button variant="ghost" onClick={onProceed} style={{ fontSize: '12px' }}>
            Acknowledge & Continue
          </Button>
        )}
      </div>
    </div>
  );
}
