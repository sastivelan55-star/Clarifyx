"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PlaybookService = void 0;
const FINANCIAL_UPI_CATEGORIES = new Set([
    'UPI_QR_PAYMENT',
    'UPI_SCAM_PATTERN',
    'UPI_PREFILLED_AMOUNT',
    'UPI_UNVERIFIED_MERCHANT',
    'UPI_MALFORMED',
    'CREDENTIAL_THEFT',
    'FINANCIAL_FRAUD',
    'SCAM',
]);
const PHISHING_LINK_CATEGORIES = new Set([
    'PHISHING',
    'QR_PHISHING',
    'SAFE_BROWSING_MATCH',
    'QR_SAFE_BROWSING_MATCH',
    'NEWLY_REGISTERED_DOMAIN',
    'QR_NEWLY_REGISTERED_DOMAIN',
    'RECENTLY_REGISTERED_DOMAIN',
    'QR_RECENTLY_REGISTERED_DOMAIN',
    'OBSFUCATION',
    'QR_OBSFUCATION',
    'SOCIAL_ENGINEERING',
    'MALWARE',
    'SECURITY',
    'QR_SECURITY',
    'MALFORMED',
    'QR_MALFORMED',
]);
class PlaybookService {
    static generatePlaybook(level, signals, scanType) {
        const categories = new Set(signals.map((s) => s.category.toUpperCase()));
        const hasFinancialOrUpi = Array.from(categories).some((c) => FINANCIAL_UPI_CATEGORIES.has(c));
        const hasPhishingOrLink = Array.from(categories).some((c) => PHISHING_LINK_CATEGORIES.has(c));
        const hasGpsPrivacy = categories.has('PRIVACY_EXIF_GPS');
        const hasMediaTampering = categories.has('AI_SYNTHETIC_SOFTWARE') || categories.has('EDITING_SOFTWARE');
        if (level === 'SAFE') {
            if (hasGpsPrivacy) {
                return {
                    title: 'EXIF Location Privacy Protection',
                    urgency: 'LOW',
                    steps: [
                        'Strip embedded EXIF/GPS metadata from this image before sharing it on social media or messaging apps.',
                        'If already uploaded publicly, remove the original post and re-upload a metadata-stripped copy.',
                    ],
                };
            }
            return {
                title: 'Standard Cyber Hygiene',
                urgency: 'LOW',
                steps: [
                    'No active threats were detected, but always verify sender identity before sharing sensitive details.',
                    'Keep multi-factor authentication (2FA) enabled on financial, email, and primary accounts.',
                ],
            };
        }
        if (level === 'UNKNOWN') {
            return {
                title: 'Manual Verification Checklist',
                urgency: 'LOW',
                steps: [
                    'Automated inspection could not definitively verify this payload.',
                    'Cross-check claims or media against trusted primary sources before acting or forwarding.',
                ],
            };
        }
        const isDangerous = level === 'DANGEROUS';
        const steps = [];
        let title = isDangerous ? 'Critical Threat Response Playbook' : 'Suspicious Payload Containment Playbook';
        if (hasFinancialOrUpi) {
            title = isDangerous ? 'Financial & UPI Fraud Containment Playbook' : 'Suspicious Payment & Scam Response Playbook';
            steps.push('Do NOT scan, approve a payment request, or enter your UPI PIN — scanning a QR code only sends money and never receives funds.', 'Never share OTPs, ATM PINs, CVV codes, or remote screen-sharing permissions with unknown callers.', 'If funds were debited or a mandate was authorized, immediately revoke active UPI mandates/autopay and freeze compromised cards via your bank helpline.', 'Report financial or UPI cyber fraud immediately at https://cybercrime.gov.in or dial Helpline 1930 (India).');
        }
        if (hasPhishingOrLink || (!hasFinancialOrUpi && (scanType === 'URL' || scanType === 'MESSAGE'))) {
            if (!hasFinancialOrUpi) {
                title = isDangerous ? 'Phishing & Credential Compromise Playbook' : 'Suspicious Link & Message Playbook';
            }
            steps.push('Do NOT open suspicious URLs, submit login credentials, or download unknown attachments.', 'If you already entered credentials, change your password immediately on the official site and enable app or hardware-based 2FA.', 'Revoke all active browser and account sessions and inspect recent login activity for unauthorized access.');
            if (!hasFinancialOrUpi && isDangerous) {
                steps.push('If banking or payment credentials were exposed, freeze affected cards and report at https://cybercrime.gov.in or dial Helpline 1930.');
            }
        }
        if (hasMediaTampering) {
            if (!hasFinancialOrUpi && !hasPhishingOrLink) {
                title = 'Manipulated / Synthetic Media Verification Playbook';
            }
            steps.push('Metadata indicates AI generation or photo editing; verify this image against an original trusted source before trusting or redistributing it.');
        }
        if (hasGpsPrivacy) {
            steps.push('Strip embedded EXIF/GPS coordinates from this image before sharing it publicly to protect physical location privacy.');
        }
        if (steps.length === 0) {
            steps.push('Isolate this content and avoid interacting with it until verified through an official out-of-band channel.', 'If you suspect compromise or financial loss, report the incident at https://cybercrime.gov.in or dial Helpline 1930.');
        }
        const urgency = isDangerous
            ? hasFinancialOrUpi || categories.has('SAFE_BROWSING_MATCH')
                ? 'CRITICAL'
                : 'HIGH'
            : 'MEDIUM';
        return {
            title,
            urgency,
            steps,
        };
    }
}
exports.PlaybookService = PlaybookService;
