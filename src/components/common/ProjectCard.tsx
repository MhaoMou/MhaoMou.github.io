import { ArrowUpRight } from 'lucide-react';
import type { CardItem } from '@/types/page';

/** A project as one clickable card: square thumbnail on the left, text on the right (stacked on small screens).
 *  Used by the homepage's Featured Projects (compact) and by the Projects page (full description and tags). */
export default function ProjectCard({ item, compact = false }: { item: CardItem; compact?: boolean }) {
  return (
    <a
      href={item.link}
      className="group flex flex-col sm:flex-row gap-4 sm:gap-5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-800 p-4 shadow-sm transition-shadow hover:shadow-lg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent"
    >
      {item.image && (
        <div className={`${compact ? 'sm:w-36 sm:h-36' : 'sm:w-44 sm:h-44'} h-48 w-full flex-shrink-0 rounded-lg bg-white border border-neutral-200 dark:border-neutral-700 p-2 flex items-center justify-center overflow-hidden`}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={item.image} alt="" loading="lazy" className="max-h-full max-w-full object-contain" />
        </div>
      )}
      <div className="min-w-0 flex flex-col">
        <h3 className={`${compact ? 'text-base' : 'text-lg'} font-semibold text-primary leading-tight group-hover:text-accent`}>
          {item.title} <ArrowUpRight size={15} className="inline -mt-0.5 opacity-60" />
        </h3>
        {item.subtitle && <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">{item.subtitle}</p>}
        {item.content && (
          <p className={`mt-2 text-sm text-neutral-500 dark:text-neutral-400 leading-relaxed ${compact ? 'line-clamp-3' : ''}`}>{item.content}</p>
        )}
        {!compact && item.tags && (
          <div className="flex flex-wrap gap-2 mt-3">
            {item.tags.map((tag) => (
              <span key={tag} className="text-xs text-neutral-500 bg-white dark:bg-neutral-900 px-2 py-0.5 rounded-full border border-neutral-200 dark:border-neutral-700">{tag}</span>
            ))}
          </div>
        )}
      </div>
    </a>
  );
}
