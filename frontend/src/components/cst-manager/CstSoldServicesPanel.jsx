import { useMemo, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import useAuth from '../../hooks/useAuth.hook.js';
import { setClientSoldServiceActive } from '../../services/handover.service.js';
import {
  formatMoneyAmount,
  getUnifiedUpsellLedger,
} from '../../utils/formatPayment.util.js';

const SERVICE_LABELS = {
  seo: 'SEO',
  web: 'Web',
  citation_pages: 'Citation Pages',
  other: 'Other',
};

const formatPkt = (value) => {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString('en-PK', {
    timeZone: 'Asia/Karachi',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
};

/**
 * Build the "Sold Services" list — base services from close + every upsell ledger row.
 * Handover-upscale rows seeded via getUnifiedUpsellLedger are flagged source = 'handover'
 * and are read-only here (no active toggle until the CST saves them into the ledger).
 */
const resolveStatus = (statusRaw, activeRaw) => {
  if (statusRaw === 'inactive') return 'inactive';
  if (statusRaw === 'active') return 'active';
  return activeRaw === false ? 'inactive' : 'active';
};

const buildSoldItems = (lead) => {
  const items = [];
  const baseTitle = String(lead?.servicesOffered || '').trim();
  if (baseTitle) {
    const status = resolveStatus(
      lead?.servicesOfferedStatus,
      lead?.servicesOfferedActive
    );
    items.push({
      entryId: 'base',
      title: baseTitle,
      kind: 'Base service',
      totalAmount: Number(lead?.paymentOffered ?? lead?.salesAmount) || 0,
      paidAmount: Number(lead?.paymentReceived) || 0,
      createdAt: lead?.closedAt || null,
      status,
      active: status === 'active',
      updatedAt: lead?.servicesOfferedStatusUpdatedAt || null,
      canToggle: true,
    });
  }

  const ledger = getUnifiedUpsellLedger(lead);
  for (const row of ledger) {
    const label =
      row.title ||
      SERVICE_LABELS[row.service] ||
      (row.service === 'other' ? row.serviceOther : '') ||
      'Upsell';
    const status = resolveStatus(row.status, row.active);
    items.push({
      entryId: row.entryId,
      title: label,
      kind:
        row.source === 'handover' ? 'Handover upsell' : 'Upsell',
      totalAmount: Number(row.totalAmount) || 0,
      paidAmount: Number(row.paidAmount) || 0,
      createdAt: row.createdAt || null,
      status,
      active: status === 'active',
      updatedAt: row.statusUpdatedAt || null,
      canToggle: row.source !== 'handover',
    });
  }

  return items;
};

/**
 * Client Detail → Sold Services tab.
 * Shows every service / product sold to this client (base services + each
 * upsell ledger row) with an Active / Not Active toggle per row.
 */
export default function CstSoldServicesPanel({
  lead,
  readOnly = false,
  onLeadUpdated,
}) {
  const { user } = useAuth();
  // Strict: only the CST Manager role may toggle status. Super Admin,
  // Admin / Auditor, Tech Head and Tech Team see the controls disabled;
  // the backend also enforces this with a 403.
  const canToggle = !readOnly && user?.role === 'cst_manager';
  const items = useMemo(() => buildSoldItems(lead), [lead]);
  const [savingId, setSavingId] = useState(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const mutation = useMutation({
    mutationFn: ({ entryId, active }) =>
      setClientSoldServiceActive(lead._id, entryId, active),
    onMutate: ({ entryId }) => {
      setSavingId(entryId);
      setError('');
      setMessage('');
    },
    onSuccess: (updated) => {
      setMessage('Status updated.');
      onLeadUpdated?.(updated);
    },
    onError: (err) => {
      setError(err?.response?.data?.message || 'Failed to update status.');
    },
    onSettled: () => setSavingId(null),
  });

  const handleToggle = (entryId, nextActive) => {
    mutation.mutate({ entryId, active: nextActive });
  };

  return (
    <div className="rounded-2xl border border-zinc-800/80 bg-[#111111] p-5 shadow-xl sm:p-6">
      <div>
        <h2 className="font-display text-lg font-semibold text-white">
          Sold Services
        </h2>
        <p className="mt-1 text-sm text-zinc-500">
          Everything sold to this client so far — base services and every
          upsell added. Toggle whether each one is still active.
        </p>
        {!canToggle ? (
          <p className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-zinc-600 bg-zinc-800/60 px-2.5 py-0.5 text-[11px] font-semibold text-zinc-300">
            <span className="h-1.5 w-1.5 rounded-full bg-zinc-400" aria-hidden />
            View only — only CST Manager can change service status
          </p>
        ) : null}
      </div>

      {error ? (
        <p className="mt-3 text-sm text-red-400" role="alert">
          {error}
        </p>
      ) : null}
      {message ? (
        <p className="mt-3 text-sm text-emerald-400" role="status">
          {message}
        </p>
      ) : null}

      {items.length === 0 ? (
        <p className="mt-4 text-sm text-zinc-500">
          No services sold yet.
        </p>
      ) : (
        <div className="mt-4 space-y-2">
          {items.map((item) => {
            const pending = Math.max(
              0,
              item.totalAmount - item.paidAmount
            );
            const isSaving = savingId === item.entryId;
            return (
              <div
                key={item.entryId}
                className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-zinc-800 bg-zinc-950/40 px-4 py-3"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-semibold text-white">
                      {item.title}
                    </p>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ring-1 ${
                        item.kind === 'Base service'
                          ? 'bg-sky-500/15 text-sky-300 ring-sky-500/40'
                          : 'bg-[#F25E26]/15 text-[#F25E26] ring-[#F25E26]/35'
                      }`}
                    >
                      {item.kind}
                    </span>
                  </div>
                  <div className="mt-1.5 text-xs text-zinc-400">
                    Total{' '}
                    <span className="font-semibold text-white">
                      {formatMoneyAmount(item.totalAmount)}
                    </span>
                    {' · '}
                    Paid{' '}
                    <span className="font-semibold text-emerald-300">
                      {formatMoneyAmount(item.paidAmount)}
                    </span>
                    {pending > 0 ? (
                      <>
                        {' · '}
                        Pending{' '}
                        <span className="font-semibold text-amber-300">
                          {formatMoneyAmount(pending)}
                        </span>
                      </>
                    ) : null}
                    {item.createdAt ? (
                      <>
                        {' · '}
                        <span className="text-zinc-500">
                          Sold {formatPkt(item.createdAt)}
                        </span>
                      </>
                    ) : null}
                  </div>
                </div>

                <div
                  className="flex shrink-0 items-center gap-2"
                  role="radiogroup"
                  aria-label={`${item.title} status`}
                >
                  {[
                    { v: true, label: 'Active' },
                    { v: false, label: 'Not Active' },
                  ].map((opt) => {
                    const active = item.active === opt.v;
                    const disabled =
                      !canToggle ||
                      !item.canToggle ||
                      (isSaving && active !== opt.v);
                    return (
                      <label
                        key={String(opt.v)}
                        className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                          active
                            ? opt.v
                              ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-300'
                              : 'border-zinc-600 bg-zinc-800/60 text-zinc-300'
                            : 'border-zinc-700 text-zinc-500 hover:border-zinc-500 hover:text-zinc-300'
                        } ${disabled ? 'cursor-not-allowed opacity-60' : ''}`}
                      >
                        <input
                          type="radio"
                          name={`sold-active-${item.entryId}`}
                          className="sr-only"
                          checked={active}
                          disabled={disabled}
                          onChange={() => {
                            if (active) return;
                            handleToggle(item.entryId, opt.v);
                          }}
                        />
                        <span
                          className={`h-2 w-2 rounded-full ${
                            active
                              ? opt.v
                                ? 'bg-emerald-400'
                                : 'bg-zinc-400'
                              : 'bg-zinc-600'
                          }`}
                        />
                        {opt.label}
                      </label>
                    );
                  })}
                  {!item.canToggle ? (
                    <span className="text-[10px] italic text-zinc-500">
                      (save upsell to toggle)
                    </span>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
