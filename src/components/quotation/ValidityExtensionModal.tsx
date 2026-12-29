// focus-visible:ring-2 focus-visible:ring-primary active:translate-y-px disabled:opacity-50 motion-reduce:transition-none
import React, { useState, useMemo } from 'react';
import {
  Clock,
  Mail,
  Copy,
  Check,
  Building2,
  ShieldAlert,
  Send,
} from 'lucide-react';
import { Button } from '../ui/Button';
import { Modal } from '../ui/Modal';
import { useToast } from '../../context/ToastContext';
import { formatINR } from '../../lib/utils';
import {
  QuoteValidityAnalysis,
  generateExtensionRequestEmail,
} from '../../lib/validityIntelligence';

interface ValidityExtensionModalProps {
  analysis: QuoteValidityAnalysis | null;
  onClose: () => void;
}

export const ValidityExtensionModal: React.FC<ValidityExtensionModalProps> = ({
  analysis,
  onClose,
}) => {
  const { success, error: toastError } = useToast();
  const [extensionDays, setExtensionDays] = useState<number>(30);
  const [isCopied, setIsCopied] = useState(false);

  const emailDraft = useMemo(() => {
    if (!analysis) return { subject: '', body: '', mailtoUrl: '' };
    return generateExtensionRequestEmail(analysis, extensionDays);
  }, [analysis, extensionDays]);

  if (!analysis) return null;

  const handleCopyDraft = async () => {
    try {
      await navigator.clipboard.writeText(
        `Subject: ${emailDraft.subject}\n\n${emailDraft.body}`
      );
      setIsCopied(true);
      success('Draft Copied', 'Validity extension request email copied to clipboard.');
      setTimeout(() => setIsCopied(false), 2500);
    } catch {
      toastError('Copy Failed', 'Please manually copy the draft text below.');
    }
  };

  const handleOpenMailto = () => {
    window.open(emailDraft.mailtoUrl, '_blank');
    success('Email Client Opened', `Draft loaded for ${analysis.vendorName}`);
  };

  const isExpired = analysis.status === 'EXPIRED';

  return (
    <Modal
      isOpen={Boolean(analysis)}
      onClose={onClose}
      maxWidth="2xl"
      title="Request Commercial Price Validity Extension"
      description={`Prevent price escalation for ${analysis.vendorName} quotation (${analysis.quoteRef})`}
    >
      <div className="space-y-4 text-left text-xs">
        {/* Status Callout Banner */}
        <div
          className={`p-3.5 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${isExpired
            ? 'bg-rose-500/10 border-rose-500/30 text-rose-300'
            : 'bg-amber-500/10 border-amber-500/30 text-amber-300'
            }`}
        >
          <div className="flex items-center gap-3">
            <div
              className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${isExpired ? 'bg-rose-500/20 text-rose-400' : 'bg-amber-500/20 text-amber-400'
                }`}
            >
              {isExpired ? <ShieldAlert className="w-5 h-5" /> : <Clock className="w-5 h-5" />}
            </div>
            <div>
              <div className="font-bold text-sm text-foreground flex items-center gap-2">
                <span>{analysis.statusLabel}</span>
                <span className="text-xs font-medium text-muted-foreground">
                  (Expiry Date: {analysis.validUntil})
                </span>
              </div>
              <p className="text-xs text-muted-foreground mt-0.5">
                {isExpired
                  ? 'This quotation has lapsed. A validity extension is required to lock in original rates.'
                  : 'Expiring soon. Securing an extension protects project budget against price revisions.'}
              </p>
            </div>
          </div>

          <div className="text-right shrink-0">
            <span className="text-xs font-semibold text-muted-foreground block">
              Value at Risk
            </span>
            <span className="text-base font-bold font-mono text-foreground">
              {formatINR(analysis.totalPrice)}
            </span>
          </div>
        </div>

        {/* Extension Term Selectors */}
        <div className="p-3.5 rounded-xl bg-surface/80 border border-white/[0.08] space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
              Requested Validity Extension Period
            </span>
            <span className="text-xs font-bold text-primary font-mono">
              +{extensionDays} Calendar Days
            </span>
          </div>

          <div className="grid grid-cols-4 gap-2">
            {[15, 30, 45, 60].map((days) => (
              <button
                key={days}
                type="button"
                onClick={() => setExtensionDays(days)}
                className={`py-2 px-3 rounded-lg border text-xs font-semibold transition-colors motion-reduce:transition-none active:translate-y-px disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer text-center ${extensionDays === days
                  ? 'bg-primary/20 text-primary border-primary/50 shadow-sm shadow-primary/20 ring-1 ring-primary/40'
                  : 'bg-surface hover:bg-surface-elevated text-muted-foreground border-white/[0.08] hover:text-foreground'
                  }`}
              >
                +{days} Days
              </button>
            ))}
          </div>
        </div>

        {/* Recipient & Metadata Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div className="p-3 rounded-xl bg-surface/70 border border-white/[0.08] space-y-1">
            <span className="text-muted-foreground block text-xs uppercase tracking-wider font-semibold">
              Supplier / Contact
            </span>
            <div className="font-semibold text-foreground flex items-center gap-1.5">
              <Building2 className="w-3.5 h-3.5 text-primary" />
              <span>{analysis.vendorName}</span>
            </div>
            <div className="text-primary font-mono text-xs truncate">
              {analysis.contactEmail ? (
                <a
                  href={`mailto:${analysis.contactEmail}`}
                  className="hover:underline"
                  title="Send to email"
                >
                  {analysis.contactEmail}
                </a>
              ) : (
                <span className="text-muted-foreground italic">No email on file</span>
              )}
            </div>
          </div>

          <div className="p-3 rounded-xl bg-surface/70 border border-white/[0.08] space-y-1">
            <span className="text-muted-foreground block text-xs uppercase tracking-wider font-semibold">
              Quoted Equipment & Quote Ref
            </span>
            <div className="font-semibold text-foreground truncate">
              {analysis.make} — {analysis.instrumentType}
            </div>
            <div className="text-muted-foreground font-mono text-xs">
              Ref: <span className="text-foreground">{analysis.quoteRef}</span> ({analysis.quoteDateStr})
            </div>
          </div>
        </div>

        {/* Generated Email Draft Preview */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
              <Mail className="w-3.5 h-3.5 text-primary" />
              <span>Commercial Extension Request Email Draft</span>
            </span>
            <span className="text-xs text-muted-foreground">
              Ready to send via Outlook / Webmail
            </span>
          </div>

          <div className="rounded-xl bg-surface-elevated/90 border border-white/[0.1] p-3.5 space-y-2 font-mono text-xs text-foreground/90 shadow-inner max-h-60 overflow-y-auto whitespace-pre-wrap">
            <div className="pb-2 border-b border-white/[0.08] text-muted-foreground">
              <span className="text-primary font-bold">To:</span> {analysis.contactEmail || 'supplier@vendor.com'}
              <br />
              <span className="text-primary font-bold">Subject:</span> {emailDraft.subject}
            </div>
            <div className="pt-1 text-foreground/85 leading-relaxed font-sans text-xs">
              {emailDraft.body}
            </div>
          </div>
        </div>

        {/* Modal Action Buttons */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-2.5 pt-2 border-t border-white/[0.08]">
          <Button type="button" variant="ghost" size="sm" onClick={onClose}>
            Cancel
          </Button>

          <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
            <Button
              type="button"
              variant="outline"
              size="sm"
              leftIcon={isCopied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
              onClick={handleCopyDraft}
            >
              {isCopied ? 'Draft Copied' : 'Copy Email Text'}
            </Button>

            <Button
              type="button"
              variant="primary"
              size="sm"
              leftIcon={<Send className="w-4 h-4" />}
              onClick={handleOpenMailto}
              className="glow-pill"
            >
              Send via Email Client
            </Button>
          </div>
        </div>
      </div>
    </Modal>
  );
};
