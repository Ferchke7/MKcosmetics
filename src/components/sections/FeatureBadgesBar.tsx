import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';

export const FeatureBadgesBar: React.FC = () => {
  return (
    <div className="bg-blush border-y border-line py-4 px-4 sm:px-6 lg:px-8">
      <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 sm:gap-4">
        <p className="text-xs sm:text-sm font-medium text-ink leading-relaxed">
          Курьер по Корее 1–2 дня
          <span className="mx-2 text-gold">·</span>
          Самовывоз в Кванджу
          <span className="mx-2 text-gold">·</span>
          Авиадоставка по миру
        </p>
        <Link
          to="/delivery"
          className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold text-gold hover:text-gold-hover transition-colors shrink-0"
        >
          <span>Подробнее</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>
    </div>
  );
};
