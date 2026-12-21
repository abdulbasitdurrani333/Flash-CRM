import { useState } from 'react';
import {
  confirmKeywordsRanked,
  fetchMonthlyReportBlob,
  saveLivePortfolio,
  uploadMonthlyReport,
} from '../../services/handover.service.js';
import {
  blobFromInlineSource,
  openOrDownloadPdfBlob,
  resolveInlineReportSource,
  sanitizePdfFilename,
} from '../../utils/monthlyReportPdf.util.js';

const fieldClass =
  'w-full rounded-xl border border-zinc-700 bg-zinc-950/60 px-4 py-2.5 text-sm text-white outline-none transition focus:border-orange-500/50 focus:ring-2 focus:ring-orange-500/20';

const newId = (prefix) =>
  typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID()
    : `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

const formatPkt = (value) => {
  if (!value) return '—';
  return new Date(value).toLocaleString('en-PK', {
    timeZone: 'Asia/Karachi',
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
};

const mapKeywordsList = (rows) => {
  const list = Array.isArray(rows) ? rows : [];
  return list.map((row, i) => {
    if (typeof row === 'string') {
      return {
        keywordId: `kw-${i + 1}`,
        text: row,
        position: null,
        note: null,
        at: null,
        updatedByName: null,
      };
    }
    return {
      keywordId: row.keywordId || `kw-${i + 1}`,
      text: row.text || row.keyword || '',
      position: row.position || row.rank || null,
      note: row.note || null,
      at: row.at || null,
      updatedBy: row.updatedBy || null,
      updatedByName: row.updatedByName || null,
    };
  });
};

/**
 * One editable / view-only keywords block (Website SEO or GBP SEO).
 * Behaviour is identical between the two tabs — same add / edit / rank /
 * delete controls on Tech side, same read-only table on CST side.
 */
function KeywordsBlock({
  kind, // 'website' | 'gbp'
  title,
  hint,
  isTech,
  keywords,
  setKeywords,
  busy,
  setBusy,
  editsBlocked,
  waitingNote,
  setError,
  setMessage,
  leadId,
  onLeadUpdated,
  // SEO Expert — only shown on the Website Keywords block.
  rankedConfirmed,
  confirmBusy,
  onConfirmKeywordsRanked,
  showConfirmKeywordsRanked,
  keywordsRankedConfirmation,
}) {
  const [draft, setDraft] = useState('');
  const [positionDraft, setPositionDraft] = useState('');
  const [noteDraft, setNoteDraft] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [editText, setEditText] = useState('');
  const [editPosition, setEditPosition] = useState('');

  const payloadKeys =
    kind === 'gbp'
      ? { list: 'gbpKeywords', remove: 'removeGbpKeywordIds', readKey: 'gbpKeywords' }
      : kind === 'citation'
        ? {
            list: 'citationPagesKeywords',
            remove: 'removeCitationPagesKeywordIds',
            readKey: 'citationPagesKeywords',
          }
        : {
            list: 'portfolioKeywords',
            remove: 'removeKeywordIds',
            readKey: 'portfolioKeywords',
          };

  const persist = async (nextKeywords, { removeIds } = {}) => {
    if (!isTech || editsBlocked) return;
    setBusy(true);
    setError('');
    try {
      const payload = {
        [payloadKeys.list]: nextKeywords,
        ...(Array.isArray(removeIds) && removeIds.length
          ? { [payloadKeys.remove]: removeIds }
          : {}),
      };
      const updated = await saveLivePortfolio(leadId, payload);
      onLeadUpdated?.(updated);
      const nextList = updated?.handover?.[payloadKeys.readKey];
      if (Array.isArray(nextList)) {
        setKeywords(mapKeywordsList(nextList));
      }
      setMessage(
        kind === 'gbp'
          ? 'GBP SEO keywords updated.'
          : kind === 'citation'
            ? 'Citation Pages SEO keywords updated.'
            : 'Website SEO keywords updated.'
      );
    } catch (err) {
      setError(
        err?.response?.data?.message || 'Failed to save keywords.'
      );
    } finally {
      setBusy(false);
    }
  };

  const addKeyword = async () => {
    if (!isTech || editsBlocked) return;
    const text = draft.trim();
    if (!text) return;
    const existingIdx = keywords.findIndex(
      (k) =>
        String(k.text || '')
          .trim()
          .toLowerCase() === text.toLowerCase()
    );
    let next;
    if (existingIdx >= 0) {
      next = keywords.map((kw, i) =>
        i === existingIdx
          ? {
              ...kw,
              position: positionDraft.trim() || kw.position || null,
              note: noteDraft.trim() || kw.note || null,
              at: new Date().toISOString(),
            }
          : kw
      );
    } else {
      next = [
        ...keywords,
        {
          keywordId: newId(
            kind === 'gbp' ? 'gbp' : kind === 'citation' ? 'cit' : 'kw'
          ),
          text,
          position: positionDraft.trim() || null,
          note: noteDraft.trim() || null,
          at: new Date().toISOString(),
        },
      ];
    }
    setKeywords(next);
    setDraft('');
    setPositionDraft('');
    setNoteDraft('');
    await persist(next);
  };

  const startEdit = (kw) => {
    if (!isTech || editsBlocked) return;
    setEditingId(kw.keywordId);
    setEditText(kw.text || '');
    setEditPosition(kw.position || '');
  };

  const cancelEdit = () => {
    setEditingId(null);
    setEditText('');
    setEditPosition('');
  };

  const saveEdit = async () => {
    if (!isTech || editsBlocked || !editingId) return;
    const text = editText.trim();
    if (!text) {
      setError('Keyword text is required.');
      return;
    }
    const next = keywords.map((kw) =>
      kw.keywordId === editingId
        ? { ...kw, text, position: editPosition.trim() || null }
        : kw
    );
    setKeywords(next);
    cancelEdit();
    await persist(next);
  };

  const removeKeyword = async (keywordId) => {
    if (!isTech || editsBlocked) return;
    const next = keywords.filter((k) => k.keywordId !== keywordId);
    setKeywords(next);
    if (editingId === keywordId) cancelEdit();
    await persist(next, { removeIds: [keywordId] });
  };

  return (
    <div className="rounded-xl border border-zinc-800 bg-zinc-950/40 p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-white">{title}</h3>
          <p className="mt-1 text-xs text-zinc-500">
            {isTech
              ? hint?.tech ||
                'Add, edit, and rank keywords. CST sees updates in real time.'
              : hint?.view ||
                'View-only ranking table managed by Tech.'}
          </p>
        </div>
        {showConfirmKeywordsRanked && isTech ? (
          <button
            type="button"
            disabled={confirmBusy || rankedConfirmed || editsBlocked}
            title={editsBlocked ? waitingNote : undefined}
            onClick={onConfirmKeywordsRanked}
            className="shrink-0 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {rankedConfirmed
              ? 'Keywords Ranked ✓'
              : confirmBusy
                ? 'Confirming…'
                : 'Confirm Keywords Ranked'}
          </button>
        ) : null}
      </div>

      {rankedConfirmed && showConfirmKeywordsRanked ? (
        <p className="mt-2 text-xs text-emerald-400">
          Confirmed by{' '}
          {keywordsRankedConfirmation?.confirmedByName || 'SEO Expert'}
          {keywordsRankedConfirmation?.confirmedAt
            ? ` · ${formatPkt(keywordsRankedConfirmation.confirmedAt)} PKT`
            : ''}
        </p>
      ) : null}

      {isTech ? (
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          <input
            type="text"
            value={draft}
            disabled={editsBlocked}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                addKeyword();
              }
            }}
            placeholder="Keyword…"
            className={`${fieldClass} disabled:cursor-not-allowed disabled:opacity-50`}
          />
          <input
            type="text"
            value={positionDraft}
            disabled={editsBlocked}
            onChange={(e) => setPositionDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                addKeyword();
              }
            }}
            placeholder="Position / Rank e.g. #3"
            className={`${fieldClass} disabled:cursor-not-allowed disabled:opacity-50`}
          />
          <input
            type="text"
            value={noteDraft}
            disabled={editsBlocked}
            onChange={(e) => setNoteDraft(e.target.value)}
            placeholder="Optional notes…"
            className={`${fieldClass} sm:col-span-2 disabled:cursor-not-allowed disabled:opacity-50`}
          />
          <button
            type="button"
            disabled={busy || editsBlocked || !draft.trim()}
            onClick={addKeyword}
            className="sm:col-span-2 shrink-0 rounded-xl bg-orange-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-orange-500 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Add / Update Keyword & Rank
          </button>
        </div>
      ) : null}

      <div className="mt-4 overflow-x-auto rounded-xl border border-zinc-800/80">
        <table className="min-w-full text-left text-sm text-zinc-200">
          <thead className="border-b border-zinc-800 bg-zinc-950/60 text-xs uppercase tracking-wide text-zinc-500">
            <tr>
              <th className="px-3 py-2.5 font-medium w-12">#</th>
              <th className="px-3 py-2.5 font-medium">Keyword</th>
              <th className="px-3 py-2.5 font-medium">Position</th>
              <th className="px-3 py-2.5 font-medium">Updated By</th>
              <th className="px-3 py-2.5 font-medium">Last Updated</th>
              {isTech ? (
                <th className="px-3 py-2.5 font-medium text-right">Actions</th>
              ) : null}
            </tr>
          </thead>
          <tbody>
            {keywords.length === 0 ? (
              <tr>
                <td
                  colSpan={isTech ? 6 : 5}
                  className="px-3 py-8 text-center text-sm text-zinc-500"
                >
                  {isTech
                    ? 'No keywords yet. Add the first keyword above.'
                    : 'No keywords added by Tech yet'}
                </td>
              </tr>
            ) : (
              keywords.map((kw, index) => {
                const editing = isTech && editingId === kw.keywordId;
                return (
                  <tr
                    key={kw.keywordId}
                    className="border-b border-zinc-800/50 last:border-0"
                  >
                    <td className="px-3 py-2.5 tabular-nums text-zinc-500">
                      {index + 1}
                    </td>
                    <td className="px-3 py-2.5">
                      {editing ? (
                        <input
                          type="text"
                          value={editText}
                          onChange={(e) => setEditText(e.target.value)}
                          className={fieldClass}
                        />
                      ) : (
                        <span className="font-medium text-white">
                          {kw.text || '—'}
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2.5">
                      {editing ? (
                        <input
                          type="text"
                          value={editPosition}
                          onChange={(e) => setEditPosition(e.target.value)}
                          placeholder="Not Ranked"
                          className={fieldClass}
                        />
                      ) : (
                        <span className="text-zinc-300">
                          {kw.position?.trim() || 'Not Ranked'}
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-zinc-400">
                      {kw.updatedByName || '—'}
                    </td>
                    <td className="px-3 py-2.5 text-xs text-zinc-500">
                      {formatPkt(kw.at)}
                    </td>
                    {isTech ? (
                      <td className="px-3 py-2.5">
                        <div className="flex justify-end gap-2">
                          {editing ? (
                            <>
                              <button
                                type="button"
                                disabled={busy || editsBlocked}
                                onClick={saveEdit}
                                className="rounded-lg bg-orange-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-orange-500 disabled:cursor-not-allowed disabled:opacity-50"
                              >
                                Save
                              </button>
                              <button
                                type="button"
                                disabled={busy || editsBlocked}
                                onClick={cancelEdit}
                                className="rounded-lg border border-zinc-600 px-2.5 py-1 text-xs font-semibold text-zinc-300 hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-50"
                              >
                                Cancel
                              </button>
                            </>
                          ) : (
                            <>
                              <button
                                type="button"
                                disabled={busy || editsBlocked}
                                onClick={() => startEdit(kw)}
                                className="rounded-lg border border-zinc-600 px-2.5 py-1 text-xs font-semibold text-zinc-200 hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-50"
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                disabled={busy || editsBlocked}
                                onClick={() => removeKeyword(kw.keywordId)}
                                className="rounded-lg border border-red-500/40 px-2.5 py-1 text-xs font-semibold text-red-300 hover:bg-red-500/10 disabled:cursor-not-allowed disabled:opacity-50"
                              >
                                Delete
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    ) : null}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/**
 * Monthly Reports (PDF) block — upload + table, unchanged behavior.
 */
function MonthlyReportsBlock({
  isTech,
  reports,
  busy,
  setBusy,
  editsBlocked,
  setError,
  setMessage,
  leadId,
  onLeadUpdated,
  openReport,
}) {
  const [reportTitle, setReportTitle] = useState('');
  const [reportMonth, setReportMonth] = useState('');
  const [reportFile, setReportFile] = useState(null);

  const onUploadReport = async () => {
    if (editsBlocked) return;
    if (!reportFile) {
      setError('Choose a PDF file to upload.');
      return;
    }
    const name = String(reportFile.name || '').toLowerCase();
    const type = String(reportFile.type || '').toLowerCase();
    if (
      !name.endsWith('.pdf') ||
      (type && type !== 'application/pdf' && type !== 'application/x-pdf')
    ) {
      setError('Only .pdf files are accepted for monthly reports.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const updated = await uploadMonthlyReport(leadId, {
        title: reportTitle.trim() || reportFile.name,
        reportMonth: reportMonth.trim() || undefined,
        file: reportFile,
      });
      onLeadUpdated?.(updated);
      setReportTitle('');
      setReportMonth('');
      setReportFile(null);
      setMessage('Monthly report uploaded.');
    } catch (err) {
      setError(err?.response?.data?.message || 'Failed to upload PDF.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-xl border border-zinc-800 bg-zinc-950/40 p-4">
      <h3 className="text-sm font-semibold text-white">
        Monthly Reports (PDF)
      </h3>
      <p className="mt-1 text-xs text-zinc-500">
        {isTech
          ? 'Upload SEO / delivery PDFs for this client.'
          : 'View and download reports uploaded by Tech.'}
      </p>

      {isTech ? (
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <input
            type="text"
            value={reportMonth}
            disabled={editsBlocked}
            onChange={(e) => setReportMonth(e.target.value)}
            placeholder="Report Month e.g. November 2026"
            className={`${fieldClass} disabled:cursor-not-allowed disabled:opacity-50`}
          />
          <input
            type="text"
            value={reportTitle}
            disabled={editsBlocked}
            onChange={(e) => setReportTitle(e.target.value)}
            placeholder="Report Title"
            className={`${fieldClass} disabled:cursor-not-allowed disabled:opacity-50`}
          />
          <input
            type="file"
            accept="application/pdf,.pdf"
            disabled={editsBlocked}
            onChange={(e) => {
              const file = e.target.files?.[0] || null;
              if (
                file &&
                !String(file.name || '')
                  .toLowerCase()
                  .endsWith('.pdf')
              ) {
                setReportFile(null);
                setError('Only .pdf files are accepted for monthly reports.');
                e.target.value = '';
                return;
              }
              setError('');
              setReportFile(file);
            }}
            className="text-sm text-zinc-400 file:mr-3 file:rounded-lg file:border-0 file:bg-zinc-800 file:px-3 file:py-2 file:text-sm file:font-semibold file:text-white disabled:cursor-not-allowed disabled:opacity-50 sm:col-span-2"
          />
          <button
            type="button"
            disabled={busy || editsBlocked || !reportFile}
            onClick={onUploadReport}
            className="rounded-xl bg-orange-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-orange-500 disabled:cursor-not-allowed disabled:opacity-50 sm:col-span-2"
          >
            {busy ? 'Uploading…' : 'Upload Monthly Report (PDF)'}
          </button>
        </div>
      ) : null}

      <div className="mt-4 overflow-x-auto rounded-xl border border-zinc-800/80">
        <table className="min-w-full text-left text-sm text-zinc-200">
          <thead className="border-b border-zinc-800 bg-zinc-950/60 text-xs uppercase tracking-wide text-zinc-500">
            <tr>
              <th className="px-3 py-2.5 font-medium">Month</th>
              <th className="px-3 py-2.5 font-medium">Title</th>
              <th className="px-3 py-2.5 font-medium">Uploaded By</th>
              <th className="px-3 py-2.5 font-medium">Date</th>
              <th className="px-3 py-2.5 font-medium text-right">PDF</th>
            </tr>
          </thead>
          <tbody>
            {reports.length === 0 ? (
              <tr>
                <td
                  colSpan={5}
                  className="px-3 py-8 text-center text-sm text-zinc-500"
                >
                  No monthly reports yet.
                </td>
              </tr>
            ) : (
              reports.map((report) => (
                <tr
                  key={report.reportId}
                  className="border-b border-zinc-800/50 last:border-0"
                >
                  <td className="px-3 py-2.5 text-zinc-300">
                    {report.reportMonth || '—'}
                  </td>
                  <td className="px-3 py-2.5 font-medium text-white">
                    {report.title}
                  </td>
                  <td className="px-3 py-2.5 text-zinc-400">
                    {report.uploadedByName ||
                      report.uploadedBy?.fullName ||
                      report.uploadedBy?.username ||
                      '—'}
                  </td>
                  <td className="px-3 py-2.5 text-xs text-zinc-500">
                    {formatPkt(report.at)}
                  </td>
                  <td className="px-3 py-2.5">
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => openReport(report)}
                        className="rounded-lg border border-zinc-600 px-3 py-1.5 text-xs font-semibold text-zinc-200 hover:bg-zinc-800"
                      >
                        View
                      </button>
                      <button
                        type="button"
                        onClick={() => openReport(report, { download: true })}
                        className="rounded-lg bg-orange-600/20 px-3 py-1.5 text-xs font-semibold text-orange-300 hover:bg-orange-600/30"
                      >
                        Download
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

const TABS = [
  { id: 'website-seo', label: 'Website SEO Keywords' },
  { id: 'gbp-seo', label: 'Google Business Profile SEO Keywords' },
  { id: 'citation-seo', label: 'Citation Pages SEO Keywords' },
  { id: 'monthly-reports', label: 'Monthly Reports (PDF)' },
];

/**
 * Live Portfolio, Keywords & Tech Monthly Reports — tabbed full-width
 * layout for CST / Tech Head / assigned departments.
 * mode: 'cst' | 'tech'
 */
export default function LivePortfolioSection({
  mode = 'cst',
  leadId,
  keywords: keywordsProp,
  setKeywords,
  gbpKeywords: gbpKeywordsProp,
  setGbpKeywords,
  citationPagesKeywords: citationPagesKeywordsProp,
  setCitationPagesKeywords,
  reports = [],
  keywordsRankedConfirmation = null,
  showConfirmKeywordsRanked = false,
  actionsLocked = false,
  lockedReason = '',
  onLeadUpdated,
}) {
  const isTech = mode === 'tech';
  const keywords = Array.isArray(keywordsProp) ? keywordsProp : [];
  const gbpKeywords = Array.isArray(gbpKeywordsProp) ? gbpKeywordsProp : [];
  const citationPagesKeywords = Array.isArray(citationPagesKeywordsProp)
    ? citationPagesKeywordsProp
    : [];
  const reportRows = Array.isArray(reports) ? reports : [];

  const [activeTab, setActiveTab] = useState('website-seo');
  const [busy, setBusy] = useState(false);
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const rankedConfirmed = Boolean(keywordsRankedConfirmation?.confirmed);
  const editsBlocked = Boolean(actionsLocked);
  const waitingNote =
    lockedReason || 'Waiting for Developer to push to Ongoing (SEO)';

  // GBP + Citation keywords fall back to local state if a parent hasn't
  // threaded a setter through — the component still works end-to-end.
  const [internalGbp, setInternalGbp] = useState(gbpKeywords);
  const effectiveGbp = Array.isArray(gbpKeywordsProp)
    ? gbpKeywords
    : internalGbp;
  const effectiveSetGbp =
    typeof setGbpKeywords === 'function' ? setGbpKeywords : setInternalGbp;

  const [internalCitation, setInternalCitation] = useState(
    citationPagesKeywords
  );
  const effectiveCitation = Array.isArray(citationPagesKeywordsProp)
    ? citationPagesKeywords
    : internalCitation;
  const effectiveSetCitation =
    typeof setCitationPagesKeywords === 'function'
      ? setCitationPagesKeywords
      : setInternalCitation;

  const onConfirmKeywordsRanked = async () => {
    if (!leadId || confirmBusy || editsBlocked) return;
    setConfirmBusy(true);
    setError('');
    try {
      const updated = await confirmKeywordsRanked(leadId);
      onLeadUpdated?.(updated);
      setMessage('Keywords ranked confirmed — Tech Head notified.');
    } catch (err) {
      setError(
        err?.response?.data?.message || 'Failed to confirm keywords ranked.'
      );
    } finally {
      setConfirmBusy(false);
    }
  };

  const openReport = async (report, { download = false } = {}) => {
    const previewWindow = download
      ? null
      : window.open('about:blank', '_blank');
    try {
      const downloadName = sanitizePdfFilename(report);
      const inlineSource = resolveInlineReportSource(report);
      let blob = null;

      if (inlineSource) {
        try {
          blob = await blobFromInlineSource(inlineSource);
        } catch {
          blob = null;
        }
      }

      if (!blob) {
        blob = await fetchMonthlyReportBlob(leadId, report.storedFilename);
      }

      await openOrDownloadPdfBlob({
        blob,
        filename: downloadName,
        download,
        previewWindow,
      });
    } catch (err) {
      if (previewWindow && !previewWindow.closed) previewWindow.close();
      setError(
        err?.message || err?.response?.data?.message || 'Failed to open PDF.'
      );
    }
  };

  return (
    <div className="w-full space-y-4 rounded-2xl border border-zinc-800/80 bg-[#111111] p-5 shadow-xl sm:p-6">
      <div>
        <h2 className="font-display text-lg font-semibold text-white">
          Live Portfolio, Keywords &amp; Tech Monthly Reports
        </h2>
        <p className="mt-1 text-sm text-zinc-500">
          Shared CST ↔ Tech workspace — keywords for Website SEO and Google
          Business Profile, plus monthly PDF reports.
        </p>
        {editsBlocked ? (
          <p className="mt-2 text-xs text-amber-400/90">{waitingNote}</p>
        ) : null}
      </div>

      {message ? (
        <p className="text-sm text-emerald-400" role="status">
          {message}
        </p>
      ) : null}
      {error ? (
        <p className="text-sm text-red-400" role="alert">
          {error}
        </p>
      ) : null}

      <div
        role="tablist"
        aria-label="Live portfolio sections"
        className="flex w-full flex-wrap gap-1 rounded-xl border border-zinc-800/80 bg-[#0D0D0D] p-1"
      >
        {TABS.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex flex-1 items-center justify-center rounded-lg px-3.5 py-2 text-sm font-semibold transition sm:flex-none ${
                active
                  ? 'bg-[#F25E26]/15 text-[#F25E26] ring-1 ring-[#F25E26]/40'
                  : 'text-zinc-400 hover:bg-zinc-800/60 hover:text-zinc-200'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {activeTab === 'website-seo' ? (
        <KeywordsBlock
          kind="website"
          title="Website SEO Keywords"
          hint={{
            tech: 'Add, edit, and rank website SEO keywords. CST sees updates in real time.',
            view: 'View-only ranking table — managed by the SEO Expert.',
          }}
          isTech={isTech}
          keywords={keywords}
          setKeywords={setKeywords}
          busy={busy}
          setBusy={setBusy}
          editsBlocked={editsBlocked}
          waitingNote={waitingNote}
          setError={setError}
          setMessage={setMessage}
          leadId={leadId}
          onLeadUpdated={onLeadUpdated}
          rankedConfirmed={rankedConfirmed}
          confirmBusy={confirmBusy}
          onConfirmKeywordsRanked={onConfirmKeywordsRanked}
          showConfirmKeywordsRanked={showConfirmKeywordsRanked}
          keywordsRankedConfirmation={keywordsRankedConfirmation}
        />
      ) : null}

      {activeTab === 'gbp-seo' ? (
        <KeywordsBlock
          kind="gbp"
          title="Google Business Profile SEO Keywords"
          hint={{
            tech: 'Add, edit, and rank GBP keywords. Same permissions as Website SEO Keywords.',
            view: 'View-only ranking table for GBP keywords — managed by Tech.',
          }}
          isTech={isTech}
          keywords={effectiveGbp}
          setKeywords={effectiveSetGbp}
          busy={busy}
          setBusy={setBusy}
          editsBlocked={editsBlocked}
          waitingNote={waitingNote}
          setError={setError}
          setMessage={setMessage}
          leadId={leadId}
          onLeadUpdated={onLeadUpdated}
          // Confirm Keywords Ranked only applies to the Website SEO list.
          showConfirmKeywordsRanked={false}
        />
      ) : null}

      {activeTab === 'citation-seo' ? (
        <KeywordsBlock
          kind="citation"
          title="Citation Pages SEO Keywords"
          hint={{
            tech: 'Add, edit, and rank Citation Pages keywords. Same permissions as Website SEO Keywords.',
            view: 'View-only ranking table for Citation Pages keywords — managed by Tech.',
          }}
          isTech={isTech}
          keywords={effectiveCitation}
          setKeywords={effectiveSetCitation}
          busy={busy}
          setBusy={setBusy}
          editsBlocked={editsBlocked}
          waitingNote={waitingNote}
          setError={setError}
          setMessage={setMessage}
          leadId={leadId}
          onLeadUpdated={onLeadUpdated}
          showConfirmKeywordsRanked={false}
        />
      ) : null}

      {activeTab === 'monthly-reports' ? (
        <MonthlyReportsBlock
          isTech={isTech}
          reports={reportRows}
          busy={busy}
          setBusy={setBusy}
          editsBlocked={editsBlocked}
          setError={setError}
          setMessage={setMessage}
          leadId={leadId}
          onLeadUpdated={onLeadUpdated}
          openReport={openReport}
        />
      ) : null}
    </div>
  );
}

export const mapKeywordsFromLead = (lead) =>
  mapKeywordsList(lead?.handover?.portfolioKeywords);

export const mapGbpKeywordsFromLead = (lead) =>
  mapKeywordsList(lead?.handover?.gbpKeywords);

export const mapCitationPagesKeywordsFromLead = (lead) =>
  mapKeywordsList(lead?.handover?.citationPagesKeywords);
