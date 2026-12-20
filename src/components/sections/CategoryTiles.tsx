import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Grid } from 'lucide-react';
import { CatalogCategory } from '../../core/types/catalog';

interface CategoryTilesProps {
  categories: CatalogCategory[];
}

export const CategoryTiles: React.FC<CategoryTilesProps> = ({ categories }) => {
  const cleanCategories = useMemo(
    () =>
      (categories || [])
        .filter((c) => c.title && !/^все товары/i.test(c.title.trim()) && (c.count || 0) > 0)
        .slice(0, 12),
    [categories]
  );

  if (cleanCategories.length === 0) return null;

  return (
    <section className="py-6 sm:py-12 bg-[#FCF9F5] border-b border-line/70">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8">
        <header className="flex items-end justify-between mb-4 sm:mb-7">
          <h2 className="font-serif text-2xl sm:text-4xl font-semibold text-ink">
            Категории
          </h2>
          <Link
            to="/catalog"
            className="inline-flex items-center gap-1 text-xs sm:text-sm font-semibold text-gold hover:underline"
          >
            <span>Весь каталог</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </header>

        {/* Mobile: Compact Horizontal Story-Style Circular Scroll | Desktop: Clean 6-col Grid */}
        <div className="flex sm:grid sm:grid-cols-3 lg:grid-cols-6 gap-3.5 sm:gap-5 overflow-x-auto no-scrollbar pb-1 -mx-3 px-3 sm:mx-0 sm:px-0">
          {cleanCategories.map((c) => (
            <Link
              key={c.id}
              to={`/catalog/${c.slug}`}
              className="group shrink-0 w-[84px] sm:w-auto flex flex-col items-center text-center sm:p-4 sm:rounded-card sm:bg-white sm:border sm:border-line/80 sm:hover:border-gold sm:hover:shadow-soft transition-all duration-300 cursor-pointer active:scale-95 touch-manipulation select-none"
            >
              <div className="w-[72px] h-[72px] sm:w-20 sm:h-20 rounded-full p-0.5 ring-2 ring-gold/35 group-hover:ring-gold bg-white mb-2 sm:mb-3 shrink-0 flex items-center justify-center overflow-hidden shadow-2xs transition-all">
                {c.photo ? (
                  <img
                    src={c.photo}
                    alt={c.title}
                    loading="lazy"
                    className="w-full h-full rounded-full object-cover group-hover:scale-105 transition-transform duration-500"
                  />
                ) : (
                  <Grid className="w-6 h-6 text-muted group-hover:text-gold transition-colors" />
                )}
              </div>
              <h3 className="font-medium text-xs sm:text-sm text-ink group-hover:text-gold transition-colors line-clamp-2 sm:line-clamp-1 leading-tight">
                {c.title}
              </h3>
              <span className="hidden sm:inline text-xs text-muted mt-1">{c.count} товаров</span>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
};
