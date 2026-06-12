import React, { useEffect, useMemo, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { extractTextFromPDF } from './lib/pdfWorker';
import {
  convertCore,
  convertMagicSystem,
  convertTranshuman,
  convertWWII,
  type ConversionResult,
  type ConvertedEntry,
} from './lib/converter';
import { applyDescriptionVisibility } from './lib/engine/descriptions';
import { groupByCategory } from './lib/engine/document';
import { classifySources, type ClassifiedSources } from './lib/engine/normalize';
import { downloadDocumentHtml, exportSupplementPdf, hasExportableDocument } from './lib/export';

type ConversionModule = 'core' | 'magic' | 'transhuman' | 'wwii';

const MODULE_LABELS: Record<ConversionModule, string> = {
  core: 'Core (base 3e → 4e)',
  magic: 'Magic (adds to core 4e Lite)',
  transhuman: 'Transhuman Space (adds to core 4e Lite)',
  wwii: 'WWII (adds to core 4e Lite)',
};

function AppHeader() {
  return (
    <header>
      <div className="container" style={{ paddingBottom: 0 }}>
        <h1>GURPS 3e → 4e Converter</h1>
      </div>
    </header>
  );
}

interface FileUploaderProps {
  files: File[];
  handleFileChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
}

function FileUploader({ files, handleFileChange }: FileUploaderProps) {
  return (
    <div style={{ marginBottom: '1.5rem' }}>
      <label htmlFor="pdf-upload" style={{ display: 'block', marginBottom: '0.5rem', fontWeight: 600 }}>
        1. Upload PDFs
      </label>
      <label htmlFor="pdf-upload" className={`file-drop-zone ${files.length > 0 ? 'success' : ''}`}>
        <input
          id="pdf-upload"
          type="file"
          accept="application/pdf"
          multiple
          style={{ display: 'none' }}
          onChange={handleFileChange}
          aria-label="Upload PDF files"
        />
        {files.length > 0 ? (
          <>
            <span style={{ fontWeight: 600, marginBottom: '0.5rem' }}>
              {files.length} file{files.length !== 1 ? 's' : ''} selected
            </span>
            <ul
              style={{
                color: 'var(--text-secondary)',
                fontSize: '0.875rem',
                textAlign: 'left',
                margin: 0,
                paddingLeft: '1.5rem',
              }}
            >
              {files.map((f, i) => (
                <li key={i}>{f.name}</li>
              ))}
            </ul>
          </>
        ) : (
          <span style={{ color: 'var(--text-secondary)' }}>
            Click to select PDFs (GURPS Lite 3e, GURPS Update, optionally Transhuman / WWII Lite)
          </span>
        )}
      </label>
    </div>
  );
}

interface ModuleSelectorProps {
  activeModules: Record<ConversionModule, boolean>;
  toggleModule: (module: ConversionModule) => void;
}

function ModuleSelector({ activeModules, toggleModule }: ModuleSelectorProps) {
  const order: ConversionModule[] = ['core', 'magic', 'transhuman', 'wwii'];
  return (
    <fieldset style={{ marginBottom: '1.5rem', border: 'none', padding: 0 }}>
      <legend style={{ display: 'block', marginBottom: '0.5rem', fontWeight: 600, fontSize: '1rem' }}>
        2. Select Conversion Modules
      </legend>
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: '0.5rem',
          background: '#f9fafb',
          padding: '1rem',
          borderRadius: '4px',
          border: '1px solid var(--border-color)',
        }}
      >
        {order.map((m) => (
          <label key={m} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={activeModules[m]}
              onChange={() => toggleModule(m)}
              aria-label={MODULE_LABELS[m]}
            />
            <span>{MODULE_LABELS[m]}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function EntryView({
  entry,
  id,
  hideDescriptions,
}: {
  entry: ConvertedEntry;
  id?: string;
  hideDescriptions: boolean;
}) {
  const changed = entry.changes.length > 0;
  return (
    <div
      id={id}
      style={{
        border: `1px solid ${changed ? '#bfdbfe' : 'var(--border-color)'}`,
        borderRadius: '6px',
        marginBottom: '1rem',
        overflow: 'hidden',
        scrollMarginTop: '1rem',
      }}
    >
      <div
        style={{
          padding: '0.5rem 0.75rem',
          background: changed ? '#eff6ff' : '#f9fafb',
          borderBottom: '1px solid var(--border-color)',
          fontWeight: 600,
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '0.5rem',
        }}
      >
        <span>{entry.name}</span>
        <span style={{ fontSize: '0.75rem', fontWeight: 500, color: 'var(--text-secondary)' }}>
          {!entry.matched ? 'no rule found' : changed ? `${entry.changes.length} change(s)` : 'unchanged'}
        </span>
      </div>
      <div className="entry-grid">
        <div className="entry-pane">
          <div className="pane-label">3e Source</div>
          <div className="layout-3e">
            <ReactMarkdown remarkPlugins={[remarkGfm]}>
              {applyDescriptionVisibility(entry.original3e, hideDescriptions)}
            </ReactMarkdown>
          </div>
        </div>
        <div className="entry-pane">
          <div className="pane-label">Audit</div>
          {changed ? (
            entry.changes.map((c, i) => (
              <div
                key={i}
                style={{
                  marginBottom: '0.75rem',
                  fontSize: '0.8125rem',
                  borderLeft: '3px solid var(--accent-color)',
                  paddingLeft: '0.5rem',
                }}
              >
                <div style={{ textTransform: 'uppercase', fontSize: '0.7rem', color: 'var(--text-secondary)' }}>
                  {c.field}
                </div>
                <div>
                  <span style={{ background: '#fef2f2', padding: '0 0.25rem', borderRadius: 3 }}>{c.before}</span>
                  {' → '}
                  <span style={{ background: '#f0fdf4', padding: '0 0.25rem', borderRadius: 3 }}>{c.after}</span>
                </div>
                <div style={{ marginTop: '0.25rem', fontStyle: 'italic', color: 'var(--text-secondary)' }}>
                  “{c.ruleQuote}”
                </div>
                <div style={{ fontSize: '0.7rem', color: 'var(--text-secondary)' }}>{c.ruleRef}</div>
              </div>
            ))
          ) : (
            <div style={{ color: 'var(--text-secondary)', fontSize: '0.8125rem' }}>
              No changes.
            </div>
          )}
        </div>
        <div className="entry-pane">
          <div className="pane-label">4e Reconstruction</div>
          <div className="layout-4e">
            <ReactMarkdown remarkPlugins={[remarkGfm]}>
              {applyDescriptionVisibility(entry.reconstructed4e, hideDescriptions)}
            </ReactMarkdown>
          </div>
        </div>
      </div>
    </div>
  );
}

type Heading = { level: 2 | 3; text: string; slug: string };

function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

/** Extract ## / ### headings from the document markdown, with unique slugs. */
function extractHeadings(markdown: string): Heading[] {
  const seen = new Map<string, number>();
  const headings: Heading[] = [];
  for (const line of markdown.split('\n')) {
    const m = line.match(/^(#{2,3})\s+(.*)$/);
    if (!m) continue;
    const text = m[2].trim();
    let slug = slugify(text);
    const n = seen.get(slug) ?? 0;
    seen.set(slug, n + 1);
    if (n > 0) slug = `${slug}-${n}`;
    headings.push({ level: m[1].length as 2 | 3, text, slug });
  }
  return headings;
}

/** The first "### …" heading of a reconstructed block (the 4e entry title). */
function entryTitle(entry: ConvertedEntry): string {
  const m = entry.reconstructed4e.match(/^###\s+(.*)$/m);
  return m ? m[1].trim() : entry.name4e ?? entry.name;
}

/**
 * A section's 4e document: the rules preamble (if any) followed by each converted
 * entry as its own clickable block that jumps to the matching Audit entry. A
 * sticky side index lists the preamble headings, categories and entry titles.
 */
function DocumentView({
  result,
  sectionIdx,
  hideDescriptions,
  onOpenAudit,
}: {
  result: ConversionResult;
  sectionIdx: number;
  hideDescriptions: boolean;
  onOpenAudit: (sectionIdx: number, entryIdx: number) => void;
}) {
  const groups = useMemo(() => groupByCategory(result.entries), [result.entries]);
  const idxOf = useMemo(() => {
    const m = new Map<ConvertedEntry, number>();
    result.entries.forEach((e, i) => m.set(e, i));
    return m;
  }, [result.entries]);

  const filteredPreamble = result.preamble
    ? applyDescriptionVisibility(result.preamble, hideDescriptions)
    : '';
  const preambleHeadings = useMemo(
    () => (filteredPreamble ? extractHeadings(filteredPreamble) : []),
    [filteredPreamble]
  );

  const preId = (slug: string) => `pre-${sectionIdx}-${slug}`;
  const catId = (cat: string) => `cat-${sectionIdx}-${slugify(cat)}`;
  const docId = (entryIdx: number) => `doc-${sectionIdx}-${entryIdx}`;

  // Walk preamble headings in document order so injected ids match index slugs.
  const preCursor = { i: -1 };
  const preComponents = {
    h2: ({ children }: { children?: React.ReactNode }) => (
      <h2 id={preId(preambleHeadings[++preCursor.i]?.slug ?? '')}>{children}</h2>
    ),
    h3: ({ children }: { children?: React.ReactNode }) => (
      <h3 id={preId(preambleHeadings[++preCursor.i]?.slug ?? '')}>{children}</h3>
    ),
  };

  return (
    <div className="doc-with-index">
      <nav className="doc-index" aria-label="Section index">
        {preambleHeadings.map((h) => (
          <a key={`p-${h.slug}`} href={`#${preId(h.slug)}`} className={`doc-index-l${h.level}`}>
            {h.text}
          </a>
        ))}
        {groups.map(([cat, catEntries]) => (
          <React.Fragment key={`idx-${cat}`}>
            <a href={`#${catId(cat)}`} className="doc-index-l2">
              {cat}
            </a>
            {catEntries.map((e) => {
              const i = idxOf.get(e)!;
              return (
                <a key={`idx-${i}`} href={`#${docId(i)}`} className="doc-index-l3">
                  {entryTitle(e)}
                </a>
              );
            })}
          </React.Fragment>
        ))}
      </nav>
      <div className="layout-4e">
        {filteredPreamble && (
          <ReactMarkdown remarkPlugins={[remarkGfm]} components={preComponents}>
            {filteredPreamble}
          </ReactMarkdown>
        )}
        {groups.map(([cat, catEntries]) => (
          <React.Fragment key={`doc-${cat}`}>
            <h2 id={catId(cat)}>{cat}</h2>
            {catEntries.map((e) => {
              const i = idxOf.get(e)!;
              return (
                <div
                  key={i}
                  id={docId(i)}
                  className="doc-entry"
                  // Not a <button>: the entry body is block-level markdown
                  // (headings, paragraphs), which a button can't contain.
                  role="button"
                  tabIndex={0}
                  title="Show how this was converted (Audit)"
                  onClick={() => onOpenAudit(sectionIdx, i)}
                  onKeyDown={(ev) => {
                    if (ev.key === 'Enter' || ev.key === ' ') {
                      ev.preventDefault();
                      onOpenAudit(sectionIdx, i);
                    }
                  }}
                >
                  <ReactMarkdown remarkPlugins={[remarkGfm]}>
                    {applyDescriptionVisibility(e.reconstructed4e, hideDescriptions)}
                  </ReactMarkdown>
                </div>
              );
            })}
          </React.Fragment>
        ))}
      </div>
    </div>
  );
}

interface ResultViewerProps {
  result: ConversionResult[];
  setResult: (res: ConversionResult[] | null) => void;
  recognitionStatus: ClassifiedSources | null;
}

function RecognitionSummary({ src }: { src: ClassifiedSources }) {
  const items = [
    { label: 'GURPS Lite 3e', found: !!src.lite3e },
    { label: 'GURPS Update', found: !!src.update },
    { label: 'GURPS Lite 4e', found: !!src.lite4e },
    { label: 'Transhuman Space Lite', found: !!src.transhuman },
    { label: 'WWII Lite', found: !!src.wwii },
    { label: 'Skill Categories', found: !!src.skillCategories },
  ];
  return (
    <div style={{ marginBottom: '1.5rem', padding: '1rem', background: '#f9fafb', border: '1px solid var(--border-color)', borderRadius: '4px' }}>
      <h3 style={{ marginTop: 0, fontSize: '1rem' }}>Recognized Sources</h3>
      <ul style={{ margin: 0, paddingLeft: '1.5rem', fontSize: '0.875rem' }}>
        {items.map(it => (
          <li key={it.label} style={{ color: it.found ? 'inherit' : 'var(--text-secondary)' }}>
            {it.label}: {it.found ? <span style={{color: 'green', fontWeight: 600}}>found</span> : <span>missing</span>}
          </li>
        ))}
      </ul>
      {!src.lite4e && (
        <p style={{ marginTop: '0.5rem', marginBottom: 0, fontSize: '0.8125rem', color: 'var(--text-secondary)' }}>
          Note: GURPS Lite 4e is optional but improves expansion filtering.
        </p>
      )}
    </div>
  );
}

function ResultViewer({ result, setResult, recognitionStatus }: ResultViewerProps) {
  const [onlyChanged, setOnlyChanged] = useState(false);
  const [view, setView] = useState<'document' | 'audit'>('document');
  // Descriptions (text copied from the source PDFs) are hidden by default so the
  // output is suitable for sharing; the user can reveal them for personal use.
  const [hideDescriptions, setHideDescriptions] = useState(true);
  // The Audit entry a 4e click should scroll to once the Audit tab has mounted.
  const pendingScroll = React.useRef<string | null>(null);
  const canExport = hasExportableDocument(result);

  // Clicking a 4e entry sends the reader to its Audit entry: switch tabs, drop
  // the "only changed" filter so the target is present, then scroll/flash it
  // after the Audit list renders (see the effect below).
  const openAudit = (sectionIdx: number, entryIdx: number) => {
    pendingScroll.current = `audit-${sectionIdx}-${entryIdx}`;
    setOnlyChanged(false);
    setView('audit');
  };

  useEffect(() => {
    if (view !== 'audit' || !pendingScroll.current) return;
    const el = document.getElementById(pendingScroll.current);
    pendingScroll.current = null;
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      el.classList.add('audit-highlight');
      window.setTimeout(() => el.classList.remove('audit-highlight'), 1600);
    }
  }, [view]);

  const tabStyle = (active: boolean): React.CSSProperties => ({
    padding: '0.5rem 1rem',
    background: active ? 'var(--accent-color)' : '#f3f4f6',
    color: active ? '#fff' : 'var(--text-secondary)',
    border: '1px solid var(--border-color)',
    borderRadius: '4px',
    cursor: 'pointer',
    fontWeight: 500,
  });

  return (
    <div className="glass-panel">
      <div
        className="results-toolbar no-print"
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: '1.5rem',
          borderBottom: '1px solid var(--border-color)',
          paddingBottom: '1rem',
          flexWrap: 'wrap',
          gap: '1rem',
        }}
      >
        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
          <h2 style={{ fontSize: '1.25rem', margin: '0 1rem 0 0' }}>Results</h2>
          <button style={tabStyle(view === 'document')} onClick={() => setView('document')}>
            4e Document
          </button>
          <button style={tabStyle(view === 'audit')} onClick={() => setView('audit')}>
            Audit / Changelog
          </button>
        </div>
        <div style={{ display: 'flex', gap: '1rem', alignItems: 'center', flexWrap: 'wrap' }}>
          <label
            style={{ display: 'flex', gap: '0.4rem', alignItems: 'center', fontSize: '0.875rem' }}
            title="Descriptions are text copied from your source PDFs. Hide them when sharing the output; show them for your own use."
          >
            <input
              type="checkbox"
              aria-label="Hide descriptions copied from the source PDFs"
              checked={hideDescriptions}
              onChange={() => setHideDescriptions((v) => !v)}
            />
            Hide descriptions (for sharing)
          </label>
          {view === 'audit' && (
            <label style={{ display: 'flex', gap: '0.4rem', alignItems: 'center', fontSize: '0.875rem' }}>
              <input type="checkbox" aria-label="Show only changed entries" checked={onlyChanged} onChange={() => setOnlyChanged((v) => !v)} />
              Show only changed entries
            </label>
          )}
          <button
            className="btn"
            disabled={!canExport}
            onClick={() => downloadDocumentHtml(result, { hideDescriptions })}
            title="Download the 4e Document as a standalone HTML file"
          >
            Export HTML
          </button>
          <button
            className="btn"
            disabled={!canExport}
            onClick={() => exportSupplementPdf(result, { hideDescriptions })}
            title="Render the 4e Document as a GURPS-style supplement and save as PDF"
          >
            Export PDF
          </button>
          <button className="btn" onClick={() => setResult(null)}>
            Reset
          </button>
        </div>
      </div>

      {recognitionStatus && <RecognitionSummary src={recognitionStatus} />}

      {result.map((res, idx) => {
        const entries = onlyChanged ? res.entries.filter((e) => e.changes.length > 0) : res.entries;
        const skipped = res.skippedEntries || [];
        return (
          <details key={idx} open style={{ marginBottom: '1.5rem' }}>
            <summary
              style={{
                padding: '1rem',
                fontSize: '1.1rem',
                fontWeight: 600,
                cursor: 'pointer',
                color: 'var(--accent-color)',
                background: '#f9fafb',
                border: '1px solid var(--border-color)',
                borderRadius: '4px',
              }}
            >
              {idx + 1}. {res.moduleName}
            </summary>
            <div style={{ padding: '1rem 0' }}>
              {res.error ? (
                <div
                  style={{
                    color: 'var(--error-color)',
                    padding: '0.75rem',
                    background: '#fee2e2',
                    borderRadius: '4px',
                    border: '1px solid #fca5a5',
                  }}
                >
                  {res.error}
                </div>
              ) : (
                <>
                  <p
                    className="section-summary"
                    style={{ margin: '0 0 0.5rem 0', color: 'var(--text-secondary)', fontSize: '0.875rem' }}
                  >
                    {res.sectionSummary}
                  </p>
                  {res.updateExcerpt && (
                    <blockquote
                      style={{
                        margin: '0 0 1rem 0',
                        padding: '0.5rem 0.75rem',
                        borderLeft: '3px solid var(--border-color)',
                        color: 'var(--text-secondary)',
                        fontSize: '0.8125rem',
                      }}
                    >
                      {res.updateExcerpt}
                    </blockquote>
                  )}
                  {view === 'document' ? (
                    res.entries.length > 0 || res.preamble ? (
                      <DocumentView
                        result={res}
                        sectionIdx={idx}
                        hideDescriptions={hideDescriptions}
                        onOpenAudit={openAudit}
                      />
                    ) : (
                      <div style={{ color: 'var(--text-secondary)' }}>No 4e document generated.</div>
                    )
                  ) : entries.length === 0 ? (
                    <div style={{ color: 'var(--text-secondary)' }}>No entries to display.</div>
                  ) : (
                    entries.map((e) => (
                      <EntryView
                        key={res.entries.indexOf(e)}
                        id={`audit-${idx}-${res.entries.indexOf(e)}`}
                        entry={e}
                        hideDescriptions={hideDescriptions}
                      />
                    ))
                  )}

                  {view === 'audit' && skipped.length > 0 && (
                    <details style={{ marginTop: '1.5rem' }}>
                      <summary style={{ cursor: 'pointer', fontWeight: 600, color: 'var(--text-secondary)' }}>
                        Skipped entries ({skipped.length})
                      </summary>
                      <div style={{ padding: '0.5rem 0', fontSize: '0.875rem', color: 'var(--text-secondary)' }}>
                        <ul style={{ paddingLeft: '1.5rem' }}>
                          {skipped.map((s, i) => (
                            <li key={i}>
                              <strong>{s.name}</strong> ({s.category}): {s.reason}
                            </li>
                          ))}
                        </ul>
                      </div>
                    </details>
                  )}
                </>
              )}
            </div>
          </details>
        );
      })}
    </div>
  );
}

function App() {
  const [files, setFiles] = useState<File[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [result, setResult] = useState<ConversionResult[] | null>(null);
  const [recognitionStatus, setRecognitionStatus] = useState<ClassifiedSources | null>(null);

  const [activeModules, setActiveModules] = useState<Record<ConversionModule, boolean>>({
    core: true,
    magic: true,
    transhuman: false,
    wwii: false,
  });

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      setFiles(Array.from(e.target.files));
      setError('');
    }
  };

  const toggleModule = (module: ConversionModule) => {
    setActiveModules((prev) => ({ ...prev, [module]: !prev[module] }));
  };

  const hasEnoughFiles = files.length > 0;

  const runners: Record<
    ConversionModule,
    (texts: string[], onProgress: (s: string) => void) => Promise<ConversionResult>
  > = useMemo(
    () => ({
      core: convertCore,
      magic: convertMagicSystem,
      transhuman: convertTranshuman,
      wwii: convertWWII,
    }),
    []
  );

  const handleConvert = async () => {
    if (files.length === 0) {
      setError('Please upload the required PDF files.');
      return;
    }
    setIsProcessing(true);
    setError('');
    setResult(null);
    setRecognitionStatus(null);
    try {
      const extractedTexts: string[] = [];
      for (const file of files) {
        setStatus(`Extracting text from ${file.name}...`);
        extractedTexts.push(await extractTextFromPDF(file));
      }
      
      setStatus('Classifying sources...');
      const src = classifySources(extractedTexts);
      setRecognitionStatus(src);

      const missingModules: string[] = [];
      if (activeModules.core && (!src.update || !src.lite3e)) missingModules.push('Core (requires Lite 3e, Update)');
      if (activeModules.magic && (!src.update || !src.lite3e)) missingModules.push('Magic (requires Lite 3e, Update)');
      if (activeModules.transhuman && (!src.update || !src.lite3e || !src.transhuman)) missingModules.push('Transhuman Space (requires Lite 3e, Update, Transhuman Space Lite)');
      if (activeModules.wwii && (!src.update || !src.lite3e || !src.wwii)) missingModules.push('WWII (requires Lite 3e, Update, WWII Lite)');

      if (missingModules.length > 0) {
        throw new Error(`Cannot convert selected modules due to missing PDFs:\n- ${missingModules.join('\n- ')}`);
      }

      setStatus('Processing...');
      const results: ConversionResult[] = [];
      for (const m of Object.keys(runners) as ConversionModule[]) {
        if (!activeModules[m]) continue;
        results.push(await runners[m](extractedTexts, (msg) => setStatus(`${MODULE_LABELS[m]}: ${msg}`)));
      }
      if (results.length === 0) throw new Error('No modules selected for conversion.');
      setResult(results);
      setStatus('');
    } catch (err) {
      console.error(err);
      setError(err instanceof Error ? err.message : 'An unexpected error occurred.');
      setStatus('');
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <>
      <AppHeader />
      <main className="container" style={{ paddingTop: 0 }}>
        {!result && (
          <div className="glass-panel" style={{ maxWidth: '640px' }}>
            <div style={{ marginBottom: '2rem', paddingBottom: '1rem', borderBottom: '1px solid var(--border-color)' }}>
              <p style={{ margin: '0 0 1rem 0', lineHeight: 1.5 }}>
                This tool converts GURPS 3rd Edition material to 4th Edition. It parses the conversion
                tables out of the GURPS Update PDF and the source content out of GURPS Lite 3e, then for
                each entry shows the original 3e block, an audit of exactly what changed (with the rule
                quoted), and a reconstructed 4e block. All information is drawn strictly from the PDFs you
                upload, nothing else.
              </p>
              <p style={{ margin: 0, fontSize: '0.875rem', color: 'var(--text-secondary)' }}>
                Provide your legally owned free PDFs from Steve Jackson Games:
              </p>
              <ul style={{ margin: '0.5rem 0 0 0', fontSize: '0.875rem', color: 'var(--text-secondary)', paddingLeft: '1.5rem' }}>
                <li>
                  <a href="https://www.sjgames.com/gurps/lite/3e/" target="_blank" rel="noreferrer" style={{ color: 'var(--accent-color)' }}>
                    GURPS Lite 3e
                  </a>{' '}
                  and{' '}
                  <a href="https://www.sjgames.com/gurps/books/update/" target="_blank" rel="noreferrer" style={{ color: 'var(--accent-color)' }}>
                    GURPS Update
                  </a>{' '}
                  (required for the Core section)
                </li>
                <li><a href="https://www.sjgames.com/gurps/lite/">GURPS Lite Fourth Edition</a> (the 4e baseline, lets the expansions show only what they add).</li>
                <li><a href="https://www.sjgames.com/gurps/transhuman/">Transhuman Space Lite</a>, <a href="https://www.sjgames.com/gurps/ww2/">GURPS WWII Lite</a> (for those expansion sections).</li>
              </ul>
            </div>

            <FileUploader files={files} handleFileChange={handleFileChange} />
            <ModuleSelector activeModules={activeModules} toggleModule={toggleModule} />

            {error && (
              <div style={{ color: 'var(--error-color)', marginBottom: '1rem', padding: '0.75rem', background: '#fee2e2', borderRadius: '4px', border: '1px solid #fca5a5', whiteSpace: 'pre-wrap' }}>
                {error}
              </div>
            )}
            {status && (
              <div style={{ color: 'var(--accent-color)', marginBottom: '1rem', padding: '0.75rem', background: '#eff6ff', borderRadius: '4px', border: '1px solid #bfdbfe' }}>
                {status}
              </div>
            )}
            {recognitionStatus && !result && <RecognitionSummary src={recognitionStatus} />}

            <button className="btn" onClick={handleConvert} disabled={isProcessing || !hasEnoughFiles} style={{ width: '100%' }}>
              {isProcessing ? 'Converting...' : 'Run Selected Conversions'}
            </button>
          </div>
        )}

        {result && <ResultViewer result={result} setResult={setResult} recognitionStatus={recognitionStatus} />}
      </main>

      <footer
        style={{
          marginTop: '4rem',
          padding: '2rem 1rem',
          borderTop: '1px solid var(--border-color)',
          textAlign: 'center',
          fontSize: '0.875rem',
          color: 'var(--text-secondary)',
        }}
      >
        <div className="container" style={{ maxWidth: '800px' }}>
          This is an unofficial fan-made conversion aid; it is not official and is not endorsed by or
          affiliated with Steve Jackson Games. GURPS is a trademark of Steve Jackson Games, and its
          rules and art are copyrighted by Steve Jackson Games. All rights are reserved by Steve
          Jackson Games. This game aid is released for free distribution, not for resale, under the
          permissions granted in the{' '}
          <a href="http://www.sjgames.com/general/online_policy.html" target="_blank" rel="noreferrer" style={{ color: 'inherit', textDecoration: 'underline' }}>
            Steve Jackson Games Online Policy
          </a>
          .
        </div>
      </footer>
    </>
  );
}

export default App;
