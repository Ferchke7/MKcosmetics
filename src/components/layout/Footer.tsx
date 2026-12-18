import React from 'react';
import { Link } from 'react-router-dom';
import { Send, Phone, MapPin, ShieldCheck, Clock, Award } from 'lucide-react';
import { BRAND_CONFIG } from '../../core/constants/brand';
import { InstagramIcon } from '../ui/InstagramIcon';

export const Footer: React.FC = () => {
  return (
    <footer className="bg-ink text-[#F2E7DF]/85 pt-12 pb-24 md:pb-12 border-t border-line/20">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Main 4 Footer Columns */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8 pb-10 border-b border-paper/10 text-xs sm:text-sm">
          {/* Col 1: Brand Info */}
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <picture>
                <source srcSet="/logo.webp" type="image/webp" />
                <img
                  src="/logo.png"
                  alt="MK KOREA"
                  loading="lazy"
                  decoding="async"
                  className="w-14 h-14 rounded-full object-contain bg-white p-0.5 border border-line/40 shadow-sm shrink-0"
                />
              </picture>
              <div>
                <div className="font-serif text-lg sm:text-xl font-bold tracking-wider text-paper uppercase">
                  MK KOREA
                </div>
                <div className="text-[11px] sm:text-xs uppercase tracking-widest text-gold font-semibold">
                  COSMETIC • KOREA
                </div>
              </div>
            </div>
            <p className="text-[#E6D9CE]/75 leading-relaxed">
              Интернет-магазин и оптовый отдел люксовой и профессиональной корейской косметики напрямую из Южной Кореи.
            </p>
            <div className="flex flex-col gap-2 pt-2">
              <a
                href={BRAND_CONFIG.telegramChannelUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-paper/10 hover:bg-[#229ED9] hover:text-white text-paper transition-all text-xs sm:text-sm w-fit"
                title="Telegram"
              >
                <Send className="w-3.5 h-3.5 text-[#229ED9]" />
                <span className="font-mono font-medium">{BRAND_CONFIG.telegramChannel || '@mkcosmetkor'}</span>
              </a>
              <a
                href={BRAND_CONFIG.instagramUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-paper/10 hover:bg-[#E1306C] hover:text-white text-paper transition-all text-xs sm:text-sm w-fit"
                title="Instagram"
              >
                <InstagramIcon className="w-3.5 h-3.5 text-[#E1306C]" />
                <span className="font-mono font-medium">{BRAND_CONFIG.instagramHandle || '@muhabbat.kim.mk'}</span>
              </a>
              <a
                href={BRAND_CONFIG.whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-paper/10 hover:bg-[#25D366] hover:text-white text-paper transition-all text-xs sm:text-sm w-fit"
                title="WhatsApp"
              >
                <Phone className="w-3.5 h-3.5 text-[#25D366]" />
                <span className="font-mono font-medium">{BRAND_CONFIG.phoneDisplay || '+82 10 8390 5577'}</span>
              </a>
            </div>
          </div>

          {/* Col 2: Catalog Links & Top Brands */}
          <div className="space-y-3">
            <h5 className="font-serif text-sm sm:text-base font-bold text-paper uppercase tracking-wider">Каталог</h5>
            <ul className="space-y-1.5 text-[#E6D9CE]/80">
              <li><Link to="/catalog" className="hover:text-gold transition-colors">Все товары</Link></li>
              <li><Link to="/catalog?categorySlug=krema-588144" className="hover:text-gold transition-colors">Крема для лица</Link></li>
              <li><Link to="/catalog?categorySlug=nabory-588136" className="hover:text-gold transition-colors">Наборы ухода</Link></li>
              <li><Link to="/catalog?categorySlug=maski-588137" className="hover:text-gold transition-colors">Маски для лица</Link></li>
              <li><Link to="/catalog?categorySlug=ochishchenie-588146" className="hover:text-gold transition-colors">Очищение</Link></li>
              <li><Link to="/catalog?categorySlug=probniki-686456" className="text-sale hover:underline font-semibold">Пробники и миниатюры</Link></li>
            </ul>
            <div className="pt-2 border-t border-paper/10">
              <div className="text-[11px] uppercase tracking-wider text-gold font-semibold mb-1.5">Популярные бренды</div>
              <div className="flex flex-wrap gap-x-2 gap-y-1 text-xs text-[#E6D9CE]/80">
                <Link to="/catalog?brand=The%20History%20of%20Whoo" className="hover:text-gold transition-colors">Whoo</Link>
                <span>•</span>
                <Link to="/catalog?brand=Sulwhasoo" className="hover:text-gold transition-colors">Sulwhasoo</Link>
                <span>•</span>
                <Link to="/catalog?brand=O%20HUI" className="hover:text-gold transition-colors">O HUI</Link>
                <span>•</span>
                <Link to="/catalog?brand=SU%3AM37" className="hover:text-gold transition-colors">SU:M37</Link>
                <span>•</span>
                <Link to="/catalog?brand=HERA" className="hover:text-gold transition-colors">HERA</Link>
              </div>
            </div>
          </div>

          {/* Col 3: Customer Service */}
          <div className="space-y-3">
            <h5 className="font-serif text-sm sm:text-base font-bold text-paper uppercase tracking-wider">Покупателям</h5>
            <ul className="space-y-2 text-[#E6D9CE]/80">
              <li><Link to="/delivery" className="hover:text-gold transition-colors">Условия доставки и оплаты</Link></li>
              <li><Link to="/about" className="hover:text-gold transition-colors">О компании</Link></li>
              <li><Link to="/contacts" className="hover:text-gold transition-colors">Контакты</Link></li>
            </ul>
          </div>

          {/* Col 4: Contacts & Address */}
          <div id="footer-contacts" className="space-y-3">
            <h5 className="font-serif text-sm sm:text-base font-bold text-paper uppercase tracking-wider">Контакты в Корее</h5>
            <div className="space-y-2 text-[#E6D9CE]/80">
              <p>
                <span className="text-paper block font-semibold">Телефон / WhatsApp:</span>
                <a href={`tel:${BRAND_CONFIG.phone}`} className="text-gold font-mono hover:underline">
                  {BRAND_CONFIG.phoneDisplay}
                </a>
              </p>
              <p>
                <span className="text-paper block font-semibold">Telegram канал:</span>
                <a href={BRAND_CONFIG.telegramChannelUrl} target="_blank" rel="noopener noreferrer" className="hover:text-gold underline">
                  {BRAND_CONFIG.telegramChannel}
                </a>
              </p>
              <p>
                <span className="text-paper block font-semibold">Instagram:</span>
                <a href={BRAND_CONFIG.instagramUrl} target="_blank" rel="noopener noreferrer" className="hover:text-gold underline">
                  {BRAND_CONFIG.instagramHandle}
                </a>
              </p>
              <p className="text-xs text-muted/80 pt-1">
                Южная Корея (Republic of Korea)
              </p>
            </div>
          </div>
        </div>

        {/* Bottom Copyright */}
        <div className="pt-8 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs sm:text-sm text-[#E6D9CE]/75">
          <p>© {new Date().getFullYear()} MK KOREA COSMETIC. Все права защищены.</p>
          <p className="text-[#E6D9CE]/60">
            Кванджу, Республика Корея
          </p>
        </div>
      </div>
    </footer>
  );
};
