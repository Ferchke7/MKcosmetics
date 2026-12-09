import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';

interface ProductDescriptionProps {
  description: string;
  excerpt?: string;
  brand?: string;
}

export interface ExtractedSpecs {
  volume?: string;
  weight?: string;
}

export function extractProductSpecs(rawText: string): ExtractedSpecs {
  if (!rawText) return {};
  const specs: ExtractedSpecs = {};

  const volMatch = rawText.match(/(?:объ[её]м)\s*[:\-–]\s*([^\n.;]{2,32})/i);
  if (volMatch?.[1]) {
    specs.volume = volMatch[1].trim();
  }

  const weightMatch = rawText.match(/(?:вес)\s*[:\-–]\s*([^\n.;]{2,28})/i);
  if (weightMatch?.[1]) {
    specs.weight = weightMatch[1].trim();
  }

  return specs;
}

const KEY_PREFIXES = [
  'способ применения:',
  'применение:',
  'как использовать:',
  'состав:',
  'содержит:',
  'активные ингредиенты:',
  'активные компоненты:',
  'линия основана на:',
  'особенности:',
  'действие:',
  'преимущества:',
  'эффект:',
  'подходит для:',
  'объем:',
  'объём:',
  'вес:',
  'производство:',
];

export const ProductDescription: React.FC<ProductDescriptionProps> = ({
  description,
  excerpt,
}) => {
  const [expanded, setExpanded] = useState(false);

  const { blocks, isLong } = useMemo(() => {
    const rawContent = description || excerpt || '';
    if (!rawContent.trim()) {
      return { blocks: [] as string[], isLong: false };
    }

    // Normalize HTML entities, line breaks, and strip raw HTML tags
    let cleaned = rawContent
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/p>/gi, '\n\n')
      .replace(/<[^>]*>/g, '')
      .replace(/\u00A0/g, ' ')
      .replace(/^\s*описание\s*:\s*/i, '')
      .trim();

    const paragraphs = cleaned
      .split(/\n{2,}|\r\n\r\n/)
      .map((p) => p.replace(/[ \t]+/g, ' ').trim())
      .filter(Boolean);

    const parsed =
      paragraphs.length > 1
        ? paragraphs
        : cleaned
            .split('\n')
            .map((l) => l.replace(/[ \t]+/g, ' ').trim())
            .filter(Boolean);

    return {
      blocks: parsed,
      isLong: cleaned.length > 680 || parsed.length > 7,
    };
  }, [description, excerpt]);

  if (blocks.length === 0) {
    return null;
  }

  const visibleBlocks = isLong && !expanded ? blocks.slice(0, 5) : blocks;

  return (
    <div className="bg-paper rounded-2xl border border-line/90 p-5 sm:p-6 shadow-2xs min-w-0">
      <div className="flex items-center justify-between pb-3 mb-4 border-b border-line/70">
        <h2 className="font-serif text-lg sm:text-xl font-semibold text-ink tracking-tight">
          О продукте
        </h2>
        <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-gold">
          Описание и состав
        </span>
      </div>

      <div className="relative">
        <div className="text-sm text-ink/80 leading-relaxed font-sans space-y-3 min-w-0 break-words [overflow-wrap:anywhere]">
          {visibleBlocks.map((block, idx) => {
            const lower = block.toLowerCase();

            // Bullet list item
            if (/^[•\-–*]\s*/.test(block)) {
              const content = block.replace(/^[•\-–*]\s*/, '').trim();
              if (!content) return null;
              return (
                <div key={idx} className="flex items-start gap-2.5 pl-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-gold/80 shrink-0 mt-2" />
                  <span className="text-sm text-ink/80 leading-relaxed min-w-0 flex-1">
                    {content}
                  </span>
                </div>
              );
            }

            // Structured key-value / sub-header block
            for (const prefix of KEY_PREFIXES) {
              if (lower.startsWith(prefix)) {
                const splitPos = block.indexOf(':') + 1;
                const header = block.slice(0, splitPos);
                const rest = block.slice(splitPos).trim();

                return (
                  <div
                    key={idx}
                    className="pt-2 mt-1 border-t border-line/40 first:border-t-0 first:pt-0 first:mt-0"
                  >
                    <span className="font-semibold text-ink text-xs sm:text-sm uppercase tracking-wider block mb-1">
                      {header}
                    </span>
                    {rest && (
                      <p className="text-sm text-ink/80 leading-relaxed whitespace-pre-line">
                        {rest}
                      </p>
                    )}
                  </div>
                );
              }
            }

            // Standard paragraph
            return (
              <p key={idx} className="text-sm text-ink/80 leading-relaxed whitespace-pre-line">
                {block}
              </p>
            );
          })}
        </div>

        {isLong && !expanded && (
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-paper via-paper/85 to-transparent" />
        )}
      </div>

      {isLong && (
        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          className="mt-4 inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-gold hover:text-ink transition-colors cursor-pointer"
        >
          {expanded ? (
            <>
              <span>Свернуть описание</span>
              <ChevronUp className="w-4 h-4" />
            </>
          ) : (
            <>
              <span>Читать полностью</span>
              <ChevronDown className="w-4 h-4" />
            </>
          )}
        </button>
      )}
    </div>
  );
};
