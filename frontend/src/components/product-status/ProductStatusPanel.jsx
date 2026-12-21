const UPSELL_SERVICE_LABELS = {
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

const resolveStatus = (statusRaw, activeRaw) => {
  if (statusRaw === 'inactive') return 'inactive';
  if (statusRaw === 'active') return 'active';
  return activeRaw === false ? 'inactive' : 'active';
};

/**
 * Collect every sold service for a lead — base service + each upsell row
 * (both the CST ledger and legacy handover-upscale rows exposed via
 * `lead.upsells` for the Tech department view).
 */
const collectSoldServices = (lead) => {
  const items = [];
  const baseTitle = String(lead?.servicesOffered || '').trim();
  if (baseTitle) {
    items.push({
      key: 'base',
      title: baseTitle,
      kind: 'Base service',
      status: resolveStatus(
        lead?.servicesOfferedStatus,
        lead?.servicesOfferedActive
      ),
      updatedAt: lead?.servicesOfferedStatusUpdatedAt || null,
    });
  }

  // Tech department view returns a sanitized `upsells` array; CST view
  // keeps the full `handover.upsellLedger`. We read whichever is present.
  const techUpsells = Array.isArray(lead?.upsells) ? lead.upsells : [];
  const ledgerRows = Array.isArray(lead?.handover?.upsellLedger)
    ? lead.handover.upsellLedger
    : [];
  const rows = techUpsells.length ? techUpsells : ledgerRows;

  for (const row of rows) {
    const label =
      row?.title ||
      UPSELL_SERVICE_LABELS[row?.service] ||
      (row?.service === 'other' ? row?.serviceOther : '') ||
      'Upsell';
    items.push({
      key: String(row?.entryId || label),
      title: label,
      kind: row?.entryId === 'handover-upscale' ? 'Handover upsell' : 'Upsell',
      status: resolveStatus(row?.status, row?.active),
      updatedAt: row?.statusUpdatedAt || null,
    });
  }

  return items;
};

/**
 * Read-only "Product Status" panel for Tech Head + assigned department
 * views. Shows the same Active / Inactive badges CST sees on the Sold
 * Services tab, with no toggles. Status is written only by CST; every
 * other viewer is strictly view-only (and the backend also enforces a
 * 403 on non-CST writes).
 */
export default function ProductStatusPanel({ lead }) {
  const items = collectSoldServices(lead);
  const inactiveCount = items.filter((i) => i.status === 'inactive').length;

  return (
    <div className="rounded-2xl border border-zinc-800/80 bg-[#111111] p-5 shadow-xl sm:p-6">
      <div>
        <h2 className="font-display text-lg font-semibold text-white">
          Product Status
        </h2>
        <p className="mt-1 text-sm text-zinc-500">
          Read-only view of every service sold to this client. Status is
          set by CST on the Sold Services tab — Tech Head and assigned
          specialists see it here but cannot change it.
        </p>
        {inactiveCount > 0 ? (
          <p className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-zinc-600 bg-zinc-800/60 px-2.5 py-0.5 text-[11px] font-semibold text-zinc-300">
            <span className="h-1.5 w-1.5 rounded-full bg-zinc-400" aria-hidden />
            {inactiveCount} service{inactiveCount === 1 ? '' : 's'} marked
            Inactive
          </p>
        ) : null}
      </div>

      {items.length === 0 ? (
        <p className="mt-4 text-sm text-zinc-500">
          No services sold yet.
        </p>
      ) : (
        <div className="mt-4 space-y-2">
          {items.map((item) => {
            const inactive = item.status === 'inactive';
            return (
              <div
                key={item.key}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-800 bg-zinc-950/40 px-4 py-3"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p
                      className={`text-sm font-semibold ${
                        inactive ? 'text-zinc-400' : 'text-white'
                      }`}
                    >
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
                  {item.updatedAt ? (
                    <p className="mt-1 text-[11px] text-zinc-500">
                      Status set {formatPkt(item.updatedAt)}
                    </p>
                  ) : null}
                </div>

                <span
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${
                    inactive
                      ? 'border-zinc-600 bg-zinc-800/60 text-zinc-300'
                      : 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200'
                  }`}
                  title={inactive ? 'Inactive — read only' : 'Active — read only'}
                >
                  <span
                    className={`h-2 w-2 rounded-full ${
                      inactive ? 'bg-zinc-400' : 'bg-emerald-400'
                    }`}
                    aria-hidden
                  />
                  {inactive ? 'Inactive' : 'Active'}
                </span>
              </div>
            );
          })}
        </div>
      )}

      <p className="mt-4 text-[11px] text-zinc-500">
        Only CST can change these statuses. This view is read-only.
      </p>
    </div>
  );
}
