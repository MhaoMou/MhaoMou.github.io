import { Publication } from '@/types/publication';

/** One clean venue line, e.g. "arXiv 2609.15755 · 2026" or "American Control Conference · 2024 · Oral Presentation". */
export function venueLine(pub: Publication): string {
  if (pub.type === 'preprint' && pub.arxivId) return `arXiv ${pub.arxivId} · ${pub.year}`;
  const venue = pub.journal || pub.conference || '';
  const parts = [venue, String(pub.year)];
  return parts.filter(Boolean).join(' · ');
}

export interface PubLink { label: string; href: string }

/** Links shown as buttons: arXiv and PDF for preprints, the publisher page otherwise, plus a project page when given. */
export function pubLinks(pub: Publication): PubLink[] {
  const links: PubLink[] = [];
  if (pub.arxivId) {
    links.push({ label: 'arXiv', href: `https://arxiv.org/abs/${pub.arxivId}` });
    links.push({ label: 'PDF', href: pub.pdfUrl || `https://arxiv.org/pdf/${pub.arxivId}` });
  } else {
    if (pub.pdfUrl) links.push({ label: 'PDF', href: pub.pdfUrl });
    if (pub.doi) links.push({ label: 'Paper', href: `https://doi.org/${pub.doi}` });
    else if (pub.url) links.push({ label: 'Paper', href: pub.url });
  }
  if (pub.project) links.push({ label: 'Project', href: pub.project });
  return links;
}

export const PUB_GROUPS: { key: string; title: string; match: (p: Publication) => boolean }[] = [
  { key: 'preprint', title: 'Preprints', match: (p) => p.type === 'preprint' },
  { key: 'journal', title: 'Journal articles', match: (p) => p.type === 'journal' },
  { key: 'conference', title: 'Conference papers', match: (p) => p.type === 'conference' || p.type === 'workshop' },
  { key: 'other', title: 'Other', match: (p) => !['preprint', 'journal', 'conference', 'workshop'].includes(p.type) },
];
