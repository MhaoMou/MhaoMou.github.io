'use client';

import Profile from '@/components/home/Profile';
import { ArrowUpRight } from 'lucide-react';
import About from '@/components/home/About';
import SelectedPublications from '@/components/home/SelectedPublications';
import News, { NewsItem } from '@/components/home/News';
import LatestUpdatesWidget from '@/components/home/LatestUpdatesWidget';
import ScholarWidget from '@/components/home/ScholarWidget';
import PublicationsList from '@/components/publications/PublicationsList';
import TextPage from '@/components/pages/TextPage';
import CardPage from '@/components/pages/CardPage';
import type { SiteConfig } from '@/lib/config';
import { Publication } from '@/types/publication';
import { CardItem, CardPageConfig, PublicationPageConfig, TextPageConfig } from '@/types/page';
import FeaturedProjects from '@/components/home/FeaturedProjects';
import { useLocaleStore } from '@/lib/stores/localeStore';

interface SectionConfig {
  id: string;
  type: 'markdown' | 'publications' | 'list' | 'latest_updates' | 'scholar_card' | 'projects';
  title?: string;
  description?: string;
  source?: string;
  filter?: string;
  limit?: number;
  content?: string;
  publications?: Publication[];
  items?: NewsItem[];
  projects?: CardItem[];
  scholarUrl?: string;
  total_citations?: number;
  h_index?: number;
  i10_index?: number;
  last_checked?: string;
  trend?: ScholarTrendPoint[];
}

interface ScholarTrendPoint {
  year: string;
  citations: number;
}

type PageData =
  | { type: 'about'; id: string; sections: SectionConfig[] }
  | { type: 'publication'; id: string; config: PublicationPageConfig; publications: Publication[] }
  | { type: 'text'; id: string; config: TextPageConfig; content: string }
  | { type: 'card'; id: string; config: CardPageConfig };

export interface HomePageLocaleData {
  author: SiteConfig['author'];
  social: SiteConfig['social'];
  features: SiteConfig['features'];
  enableOnePageMode?: boolean;
  researchInterests?: string[];
  pagesToShow: PageData[];
}

interface HomePageClientProps {
  dataByLocale: Record<string, HomePageLocaleData>;
  defaultLocale: string;
}

export default function HomePageClient({ dataByLocale, defaultLocale }: HomePageClientProps) {
  const locale = useLocaleStore((state) => state.locale);
  const fallback = dataByLocale[defaultLocale] || Object.values(dataByLocale)[0];
  const data = dataByLocale[locale] || fallback;

  if (!data) {
    return null;
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 bg-background min-h-screen">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-12">
        <div className="lg:col-span-1">
          <Profile
            author={data.author}
            social={data.social}
            features={data.features}
            researchInterests={data.researchInterests}
          />
        </div>

        <div className="lg:col-span-2 space-y-8">
          {data.pagesToShow.map((page) => (
            <section key={page.id} id={page.id} className="scroll-mt-24 space-y-8">
              {page.type === 'about' && page.sections.map((section: SectionConfig) => {
                switch (section.type) {
                  case 'markdown':
                    return (
                      <About
                        key={section.id}
                        content={section.content || ''}
                        title={section.title}
                      />
                    );
                  case 'publications':
                    return (
                      <SelectedPublications
                        key={section.id}
                        publications={section.publications || []}
                        title={section.title}
                        enableOnePageMode={data.enableOnePageMode}
                      />
                    );
                  case 'list':
                    return (
                      <News
                        key={section.id}
                        items={section.items || []}
                        title={section.title}
                      />
                    );
                  case 'latest_updates':
                    return (
                      <LatestUpdatesWidget
                        key={section.id}
                        items={section.items || []}
                        title={section.title}
                        footer={
                          <p className="flex items-start gap-3 text-sm text-neutral-700 dark:text-neutral-400">
                            <span className="text-xs text-neutral-500 mt-0.5 w-16 flex-shrink-0">Poster</span>
                            <span>
                              <a href="/posters/who-gets-connected.pdf" target="_blank" rel="noopener noreferrer" className="font-medium text-accent hover:underline underline-offset-4">
                                Who Gets Connected? A Classroom Game for Large-Load Interconnection <ArrowUpRight size={14} className="inline -mt-0.5" />
                              </a>
                              <span className="text-neutral-500"> (with Junjie Qin, Purdue ECE)</span>
                            </span>
                          </p>
                        }
                      />
                    );
                  case 'projects':
                    return (
                      <FeaturedProjects
                        key={section.id}
                        items={section.projects || []}
                        title={section.title}
                      />
                    );
                  case 'scholar_card':
                    return (
                      <ScholarWidget
                        key={section.id}
                        href={section.scholarUrl}
                        title={section.title}
                        description={section.description}
                        totalCitations={section.total_citations}
                        hIndex={section.h_index}
                        i10Index={section.i10_index}
                        lastChecked={section.last_checked}
                        trend={section.trend}
                      />
                    );
                  default:
                    return null;
                }
              })}
              {page.type === 'publication' && (
                <PublicationsList
                  config={page.config}
                  publications={page.publications}
                  embedded={true}
                />
              )}
              {page.type === 'text' && (
                <TextPage
                  config={page.config}
                  content={page.content}
                  embedded={true}
                />
              )}
              {page.type === 'card' && (
                <CardPage
                  config={page.config}
                  embedded={true}
                />
              )}
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
