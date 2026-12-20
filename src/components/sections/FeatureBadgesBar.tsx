import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Truck, MapPin, Plane } from 'lucide-react';

export const FeatureBadgesBar: React.FC = () => {
  return (
    <div className="bg-[#FCF9F5] px-3 sm:px-6 lg:px-8 pb-2 sm:pb-4">
      <div className="max-w-7xl mx-auto rounded-[16px] bg-blush/85 border border-line/80 px-3.5 py-2.5 sm:px-6 sm:py-3">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 sm:gap-x-6 text-[11px] sm:text-[13px] font-medium text-ink">
            <span className="inline-flex items-center gap-1.5">
              <Truck className="w-3.5 h-3.5 text-gold shrink-0" />
              <span>Корея 1–2 дня</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-gold shrink-0" />
              <span>Самовывоз в Кванджу</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Plane className="w-3.5 h-3.5 text-gold shrink-0" />
              <span>Авиадоставка по миру</span>
            </span>
          </div>

          <Link
            to="/delivery"
            className="inline-flex items-center justify-center gap-1 h-7 sm:h-8 px-3 rounded-full bg-white hover:bg-cream border border-line text-[11px] sm:text-xs font-semibold text-ink hover:text-gold transition-colors shrink-0"
          >
            <span>Доставка</span>
            <ArrowRight className="w-3 h-3 text-gold" />
          </Link>
        </div>
      </div>
    </div>
  );
};
