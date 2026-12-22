'use client';

import Link from 'next/link';
import ProjectCard from '@/components/common/ProjectCard';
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
        {items.map((item) => <ProjectCard key={item.title} item={item} compact />)}
      </div>
    </section>
  );
}
