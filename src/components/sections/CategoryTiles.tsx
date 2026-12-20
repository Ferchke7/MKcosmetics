import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Sparkles } from 'lucide-react';
import { CatalogCategory } from '../../core/types/catalog';
import { groupCategoriesIntoDepartments } from '../../core/constants/beautyTaxonomy';

interface CategoryTilesProps {
  categories: CatalogCategory[];
}

export const CategoryTiles: React.FC<CategoryTilesProps> = ({ categories }) => {
  const departments = useMemo(() => groupCategoriesIntoDepartments(categories || []), [categories]);

  if (!departments || departments.length === 0) return null;

  return (
    <section className="py-8 sm:py-14 bg-[#FCF9F5] border-b border-line/70">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8">
        <header className="flex items-end justify-between mb-5 sm:mb-8">
          <div>
            <p className="eyebrow mb-1">НАВИГАЦИЯ ПО КАТАЛОГУ</p>
            <h2 className="font-serif text-2xl sm:text-4xl font-semibold text-ink">
              Разделы косметики
            </h2>
          </div>
          <Link
            to="/catalog"
            className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold text-gold hover:text-gold-hover transition-colors"
          >
            <span>Все {categories.length} категории</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </header>

        {/* Bento Grid: 5 Structured Beauty Departments instead of 22 scattered links */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5 sm:gap-4">
          {departments.map((dept) => {
            const primarySlug = dept.categories[0]?.slug || '';
            const deptHref = primarySlug ? `/catalog/${primarySlug}` : '/catalog';
            return (
              <div
                key={dept.id}
                className="group bg-white rounded-[22px] border border-line/90 hover:border-gold/50 hover:shadow-soft-lg p-4 sm:p-5 flex flex-col justify-between gap-3.5 transition-all duration-300"
              >
                <div>
                  <Link to={deptHref} className="flex items-center gap-3 mb-3">
                    <div className="w-12 h-12 rounded-2xl overflow-hidden bg-[#F3ECE4] border border-line shrink-0 flex items-center justify-center">
                      {dept.coverPhoto ? (
                        <img
                          src={dept.coverPhoto}
                          alt={dept.title}
                          loading="lazy"
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                        />
                      ) : (
                        <Sparkles className="w-5 h-5 text-gold" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <h3 className="font-serif text-lg sm:text-xl font-bold text-ink group-hover:text-gold transition-colors leading-tight">
                        {dept.title}
                      </h3>
                      <span className="text-[11px] text-muted font-medium">
                        {dept.categories.length} разд. · {dept.totalCount} тов.
                      </span>
                    </div>
                  </Link>

                  <div className="flex flex-wrap gap-1.5">
                    {dept.categories.slice(0, 5).map((sub) => (
                      <Link
                        key={sub.id}
                        to={`/catalog/${sub.slug}`}
                        className="px-2.5 py-1 rounded-full bg-[#FAF7F2] hover:bg-[#161210] hover:text-white border border-line/80 text-[11px] font-medium text-ink transition-colors"
                      >
                        {sub.title}
                      </Link>
                    ))}
                  </div>
                </div>

                <Link
                  to={deptHref}
                  className="pt-2.5 border-t border-line/60 flex items-center justify-between text-xs font-semibold text-gold group-hover:text-ink transition-colors"
                >
                  <span>Открыть раздел</span>
                  <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
                </Link>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
};
