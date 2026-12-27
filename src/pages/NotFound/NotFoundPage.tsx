import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Search } from 'lucide-react';
import { SEOHead } from '../../components/common/SEOHead';

export const NotFoundPage: React.FC = () => {
  return (
    <div className="min-h-[70vh] bg-[#FDFBF7] flex items-center justify-center px-4 py-16">
      <SEOHead
        title="Страница не найдена (404) | MK KOREA COSMETIC"
        description="Запрошенная страница не существует или была перемещена. Перейдите в каталог оригинальной корейской косметики MK KOREA COSMETIC."
        noindex
      />
      <div className="text-center max-w-md bg-paper p-8 sm:p-10 rounded-3xl border border-line shadow-sm space-y-5">
        <div className="w-16 h-16 rounded-full bg-cream text-gold mx-auto flex items-center justify-center">
          <Search className="w-7 h-7" />
        </div>
        <div className="space-y-2">
          <p className="eyebrow text-gold">ОШИБКА 404</p>
          <h1 className="font-serif text-3xl font-normal text-ink">Страница не найдена</h1>
          <p className="text-xs sm:text-sm text-ink/60 leading-relaxed">
            Возможно, эта страница была перемещена или ссылка устарела.
          </p>
        </div>
        <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
          <Link
            to="/catalog"
            className="btn-gold w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-full text-xs uppercase tracking-wider font-semibold"
          >
            В каталог
          </Link>
          <Link
            to="/"
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-full border border-line text-ink hover:border-gold hover:text-gold text-xs uppercase tracking-wider font-semibold transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> На главную
          </Link>
        </div>
      </div>
    </div>
  );
};
