import { Link } from 'react-router-dom';
import OpsStatusEditor from '../ops/OpsStatusEditor.jsx';
import { DevelopedWebsiteLink } from '../tech/DevelopedWebsiteUrlField.component.jsx';
import ProjectNumberBadge from '../tech/ProjectNumberBadge.jsx';
import { techHeadClientPath } from '../../utils/techDetailNav.util.js';

const formatPkt = (value) => {
  if (!value) return '—';
  return new Date(value).toLocaleString('en-PK', {
    timeZone: 'Asia/Karachi',
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
};

const CREATIVE_DEPT_LABEL = {
  'Content Writer': 'Content',
  'Graphic Designer': 'Design',
  'Social Media Manager': 'Social Media',
};

const UPSELL_SERVICE_LABEL = {
  seo: 'SEO',
  web: 'Web',
  citation_pages: 'Citation Pages',
  other: 'Other',
};

/**
 * Sold Services for Tech Head card — base services + every ledger row
 * with a single `status` ('active'|'inactive') from Sold Services toggles.
 * Handover-seeded upscale rows that never made it into the ledger are
 * read as active by default (CST has yet to toggle them).
 */
const collectSoldServices = (lead) => {
  const items = [];
  const base = String(lead?.servicesOffered || '').trim();
  if (base) {
    const baseStatus =
      lead?.servicesOfferedStatus ||
      (lead?.servicesOfferedActive === false ? 'inactive' : 'active');
    items.push({ key: 'base', label: base, status: baseStatus });
  }
  const rows = Array.isArray(lead?.handover?.upsellLedger)
    ? lead.handover.upsellLedger
    : [];
  for (const row of rows) {
    const label =
      row?.title ||
      UPSELL_SERVICE_LABEL[row?.service] ||
      (row?.service === 'other' ? row?.serviceOther : '') ||
      'Upsell';
    const status =
      row?.status || (row?.active === false ? 'inactive' : 'active');
    items.push({ key: String(row.entryId || label), label, status });
  }
  return items;
};

const CREATIVE_STATUS_RANK = {
  Pending: 0,
  'In Progress': 1,
  Submitted: 2,
};

const normalizeCreativeStatus = (raw) => {
  const value = String(raw || '').trim();
  if (value === 'open') return 'Pending';
  if (value === 'done') return 'Submitted';
  if (value === 'Pending' || value === 'In Progress' || value === 'Submitted') {
    return value;
  }
  return 'Pending';
};

const creativeStatusBadgeClass = (status) => {
  if (status === 'Submitted') {
    return 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300';
  }
  if (status === 'In Progress') {
    return 'border-amber-500/35 bg-amber-500/10 text-amber-300';
  }
  return 'border-sky-500/35 bg-sky-500/10 text-sky-300';
};

/** One glance badge per creative department (least-complete status wins). */
const summarizeCreativeBadges = (lead) => {
  const rows = Array.isArray(lead?.handover?.creativeRequests)
    ? lead.handover.creativeRequests
    : [];
  if (!rows.length) return [];

  const byDept = new Map();
  for (const row of rows) {
    const dept = row.department;
    const label = CREATIVE_DEPT_LABEL[dept];
    if (!label) continue;
    const status = normalizeCreativeStatus(row.status);
    const prev = byDept.get(label);
    if (
      !prev ||
      (CREATIVE_STATUS_RANK[status] ?? 99) <
        (CREATIVE_STATUS_RANK[prev] ?? 99)
    ) {
      byDept.set(label, status);
    }
  }

  const order = ['Content', 'Design', 'Social Media'];
  return order
    .filter((label) => byDept.has(label))
    .map((label) => ({ label, status: byDept.get(label) }));
};

/**
 * Structured Tech Head project card (Assigned / Completed) — mirrors Incoming Queue layout.
 * Work fields only; never billing / phone / email / GMB link.
 */
export default function TechHeadProjectCard({
  lead,
  statusText,
  metaLine,
  headerExtra = null,
  actions = null,
  showOpsEditor = true,
  onOpsUpdated,
  detailFrom = 'assigned',
}) {
  const assignees = Array.isArray(lead.handover?.assignedTechIds)
    ? lead.handover.assignedTechIds
    : lead.handover?.assignedTechId
      ? [lead.handover.assignedTechId]
      : [];

  const creativeBadges = summarizeCreativeBadges(lead);
  const soldServices = collectSoldServices(lead);
  const hasInactiveSoldService = soldServices.some(
    (s) => s.status === 'inactive'
  );

  return (
    <li className="rounded-xl border border-zinc-800/60 bg-zinc-900/40 p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <ProjectNumberBadge lead={lead} size="lg" />
            <Link
              to={techHeadClientPath(lead._id, { from: detailFrom })}
              className="cursor-pointer font-display text-lg font-semibold text-white underline-offset-2 transition hover:text-orange-300 hover:underline"
            >
              {lead.businessName || '—'}
            </Link>
            {statusText ? (
              <span className="rounded-full bg-zinc-800 px-2.5 py-0.5 text-[11px] font-semibold text-zinc-300 ring-1 ring-zinc-600">
                {statusText}
              </span>
            ) : null}
            {headerExtra}
          </div>
          {metaLine ? (
            <p className="mt-0.5 text-sm text-zinc-500">{metaLine}</p>
          ) : null}

          {creativeBadges.length ? (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {creativeBadges.map(({ label, status }) => (
                <span
                  key={label}
                  className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${creativeStatusBadgeClass(
                    status
                  )}`}
                  title={`${label}: ${status}`}
                >
                  {label}: {status}
                </span>
              ))}
            </div>
          ) : null}

          <div className="mt-2 flex flex-wrap gap-1.5">
            {assignees.length ? (
              assignees.map((t) => {
                const id = typeof t === 'object' ? t._id : t;
                const name =
                  typeof t === 'object'
                    ? t.fullName || t.username || 'Specialist'
                    : 'Specialist';
                const jd = typeof t === 'object' ? t.jd : null;
                return (
                  <span
                    key={String(id)}
                    className="inline-flex items-center rounded-full border border-[#F25E26]/35 bg-[#F25E26]/10 px-2.5 py-0.5 text-[11px] font-semibold text-[#F25E26]"
                  >
                    {name}
                    {jd ? ` · ${jd}` : ''}
                  </span>
                );
              })
            ) : (
              <span className="text-xs text-zinc-500">No specialists</span>
            )}
          </div>

          <dl className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3 text-sm">
            <div>
              <dt className="text-[11px] uppercase text-zinc-500">
                Service Areas
              </dt>
              <dd className="text-zinc-300">{lead.serviceAreas || '—'}</dd>
            </div>
            <div>
              <dt className="text-[11px] uppercase text-zinc-500">
                Client Services
              </dt>
              <dd className="text-zinc-300">{lead.clientServices || '—'}</dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-[11px] uppercase text-zinc-500">
                Sold Services
              </dt>
              <dd className="mt-1 flex flex-wrap gap-1.5">
                {soldServices.length === 0 ? (
                  <span className="text-zinc-500">—</span>
                ) : (
                  soldServices.map((item) => {
                    const inactive = item.status === 'inactive';
                    return (
                      <span
                        key={item.key}
                        title={`${item.label}: ${
                          inactive ? 'Inactive' : 'Active'
                        }`}
                        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                          inactive
                            ? 'border-zinc-600 bg-zinc-800/50 text-zinc-400 line-through decoration-zinc-600'
                            : 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200'
                        }`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            inactive ? 'bg-zinc-500' : 'bg-emerald-400'
                          }`}
                          aria-hidden
                        />
                        {item.label}
                      </span>
                    );
                  })
                )}
              </dd>
            </div>
            <div>
              <dt className="text-[11px] uppercase text-zinc-500">
                Social Links
              </dt>
              <dd className="whitespace-pre-wrap text-zinc-300">
                {lead.socialLinks?.trim() || '—'}
              </dd>
            </div>
            <div>
              <dt className="text-[11px] uppercase text-zinc-500">
                Source Link
              </dt>
              <dd className="text-zinc-300">
                {lead.websiteLink ? (
                  <a
                    href={lead.websiteLink}
                    target="_blank"
                    rel="noreferrer"
                    className="text-orange-400 hover:underline"
                  >
                    Open source link
                  </a>
                ) : (
                  '—'
                )}
              </dd>
            </div>
          </dl>
        </div>
        <div className="flex flex-col items-end gap-2">
          <DevelopedWebsiteLink url={lead.handover?.developedWebsiteUrl} />
          {actions}
        </div>
      </div>

      {showOpsEditor ? (
        <div className="mt-4 border-t border-zinc-800 pt-4">
          <OpsStatusEditor
            leadId={lead._id}
            lead={lead}
            handover={lead.handover}
            onUpdated={onOpsUpdated}
          />
        </div>
      ) : null}
    </li>
  );
}

export { formatPkt as formatPktForTechHeadCard };
