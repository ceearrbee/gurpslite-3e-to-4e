// Source-prose visibility control. The converter carries verbatim descriptions
// over from the user's PDFs; we fence that prose with invisible sentinel markers
// and strip it on demand so the output can be shared without redistributing
// copied text (descriptions stay available for personal use). The markers are
// HTML comments, which react-markdown ignores, so they never render even when
// not stripped; only stat lines, names, costs and the audit remain visible.

export const DESC_OPEN = '<!--DESC-->';
export const DESC_CLOSE = '<!--/DESC-->';

/** Fence a block of source-derived prose. Returns '' for empty input. */
export function wrapDescription(text: string): string {
  const t = (text ?? '').trim();
  return t ? `${DESC_OPEN}${t}${DESC_CLOSE}` : '';
}

const DESC_REGION = /<!--DESC-->[\s\S]*?<!--\/DESC-->/g;
const DESC_MARKER = /<!--\/?DESC-->/g;

/**
 * Apply the description toggle to a markdown string. When `hide` is true the
 * fenced prose is removed (and the blank lines it left behind collapsed); when
 * false only the marker comments are stripped, leaving the prose in place.
 */
export function applyDescriptionVisibility(md: string, hide: boolean): string {
  if (hide) {
    return md
      .replace(DESC_REGION, '')
      .replace(/[ \t]+\n/g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  }
  return md.replace(DESC_MARKER, '');
}
