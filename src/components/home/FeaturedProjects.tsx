'use client';

import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import type { CardItem } from '@/types/page';

interface FeaturedProjectsProps {
  items: CardItem[];
  title?: string;
}

export default function FeaturedProjects({ items, title = 'Featured Projects' }: FeaturedProjectsProps) {
  return (
    <section>
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-2xl font-serif font-bold text-primary">{title}</h2>
        <Link href="/projects" className="text-accent hover:text-accent-dark text-sm font-medium">View All →</Link>
      </div>
      <div className="space-y-4">
        {items.map((item) => (
          <a
            key={item.title}
            href={item.link}
            className="group block rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-800 p-4 shadow-sm transition-shadow hover:shadow-lg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent"
          >
            {item.image && (
              <div className="mb-4 sm:h-44 rounded-md bg-white border border-neutral-200 dark:border-neutral-700 px-3 py-2 flex items-center justify-center overflow-hidden">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={item.image} alt="" loading="lazy" className="max-h-full max-w-full object-contain" />
              </div>
            )}
            <div className="min-w-0">
              <h3 className="font-semibold text-primary leading-tight group-hover:text-accent">
                {item.title} <ArrowUpRight size={15} className="inline -mt-0.5 opacity-60" />
              </h3>
              {item.subtitle && <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-500">{item.subtitle}</p>}
              {item.content && <p className="mt-2 text-sm text-neutral-500 line-clamp-2">{item.content}</p>}
            </div>
          </a>
        ))}
      </div>
    </section>
  );
}
