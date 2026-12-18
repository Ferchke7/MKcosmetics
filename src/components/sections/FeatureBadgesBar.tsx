import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Truck, MapPin, Plane } from 'lucide-react';

export const FeatureBadgesBar: React.FC = () => {
  return (
    <div className="bg-[#FCF9F5] px-3 sm:px-6 lg:px-8 pb-3 sm:pb-4">
      <div className="max-w-7xl mx-auto rounded-[18px] bg-blush/90 border border-line/80 px-3.5 py-3 sm:px-6 sm:py-3.5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5 md:gap-4">
          <div className="grid grid-cols-1 sm:flex sm:flex-wrap items-center gap-2 sm:gap-x-6 sm:gap-y-1.5 text-xs sm:text-[13px] font-medium text-ink">
            <span className="inline-flex items-center gap-2">
              <Truck className="w-3.5 h-3.5 text-gold shrink-0" />
              <span>Курьер по Корее 1–2 дня</span>
            </span>
            <span className="inline-flex items-center gap-2">
              <MapPin className="w-3.5 h-3.5 text-gold shrink-0" />
              <span>Самовывоз в Кванджу</span>
            </span>
            <span className="inline-flex items-center gap-2">
              <Plane className="w-3.5 h-3.5 text-gold shrink-0" />
              <span>Авиадоставка по миру</span>
            </span>
          </div>

          <Link
            to="/delivery"
            className="inline-flex items-center justify-center gap-1.5 h-8 px-3.5 rounded-full bg-white/85 hover:bg-white border border-line text-xs font-semibold text-ink hover:text-gold transition-colors shrink-0 w-fit"
          >
            <span>Условия доставки</span>
            <ArrowRight className="w-3.5 h-3.5 text-gold" />
          </Link>
        </div>
      </div>
    </div>
  );
};
