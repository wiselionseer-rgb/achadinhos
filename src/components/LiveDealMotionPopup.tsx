import React, { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  CaretRight,
  Fire,
  Lightning,
  Tag,
  X,
} from "@phosphor-icons/react";
import {
  type AchadinhoProduct,
  formatBRL,
  formatProductNumber,
  formatProductPrice,
} from "../data/achadinhosCatalog";

interface LiveDealMotionPopupProps {
  products: AchadinhoProduct[];
  enabled: boolean;
  liveTick: number;
  onOpenProduct: (product: AchadinhoProduct) => void;
}

const POPUP_VISIBLE_MS = 7200;
const POPUP_GAP_MS = 3800;
const INITIAL_DELAY_MS = 2600;

const DEAL_EYEBROWS = [
  { label: "Oferta no ar agora", accent: "orange" as const },
  { label: "Desconto verificado hoje", accent: "gold" as const },
  { label: "Achadinho em alta", accent: "orange" as const },
  { label: "Queda de preço ativa", accent: "green" as const },
];

export function computeLiveSoldPercent(
  product: AchadinhoProduct,
  slotIndex: number,
  liveTick: number
): number {
  const base =
    typeof product.flashStockPercent === "number" &&
    Number.isFinite(product.flashStockPercent)
      ? product.flashStockPercent
      : 56 + (((product.productNumber * 17 + slotIndex * 11 + 9) % 34));

  // Independent wave offsets so each card shifts smoothly at different moments
  const phase = (liveTick + slotIndex * 2 + product.productNumber) % 10;
  const waveOffsets = [0, 2, 4, 3, 6, 8, 5, 7, 9, 4];
  const delta = waveOffsets[phase] ?? 0;

  // Keep realistic band 52% - 95% without getting stuck on one number
  const raw = base + delta - (slotIndex % 3 === 1 ? 3 : 0);
  if (raw > 95) {
    return 62 + ((raw - 95) * 3) % 24;
  }
  return Math.max(52, Math.min(95, raw));
}

export function LiveDealMotionPopup({
  products,
  enabled,
  liveTick,
  onOpenProduct,
}: LiveDealMotionPopupProps) {
  const [dismissed, setDismissed] = useState(false);
  const [isVisible, setIsVisible] = useState(false);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [hovered, setHovered] = useState(false);
  const [cycleKey, setCycleKey] = useState(0);

  // Build curated rotation of real registered products with real discounts/prices
  const liveDeals = useMemo(() => {
    const withDiscount = products.filter(
      (p) => p.price > 0 && p.discountPercent >= 12
    );
    const pool =
      withDiscount.length >= 4
        ? withDiscount
        : products.filter((p) => p.price > 0);
    const source = pool.length > 0 ? pool : products;

    return [...source]
      .sort((a, b) => {
        const aScore =
          (a.isFlashDeal ? 30 : 0) +
          (a.discountPercent || 0) +
          (a.isTopPick ? 12 : 0);
        const bScore =
          (b.isFlashDeal ? 30 : 0) +
          (b.discountPercent || 0) +
          (b.isTopPick ? 12 : 0);
        return bScore - aScore;
      })
      .slice(0, 12);
  }, [products]);

  const safeIdx = liveDeals.length > 0 ? currentIdx % liveDeals.length : 0;
  const activeProduct = liveDeals[safeIdx] ?? null;

  // Initial reveal after short settle
  useEffect(() => {
    if (!enabled || dismissed || liveDeals.length === 0) {
      setIsVisible(false);
      return;
    }

    const startTimer = window.setTimeout(() => {
      setIsVisible(true);
      setCycleKey((k) => k + 1);
    }, INITIAL_DELAY_MS);

    return () => window.clearTimeout(startTimer);
  }, [enabled, dismissed, liveDeals.length]);

  // Smooth show -> brief pause -> next offer rotation (pauses while hovered)
  useEffect(() => {
    if (!enabled || dismissed || liveDeals.length === 0 || hovered) return;

    if (isVisible) {
      const hideTimer = window.setTimeout(() => {
        setIsVisible(false);
      }, POPUP_VISIBLE_MS);
      return () => window.clearTimeout(hideTimer);
    }

    const nextTimer = window.setTimeout(() => {
      setCurrentIdx((prev) => (prev + 1) % liveDeals.length);
      setIsVisible(true);
      setCycleKey((k) => k + 1);
    }, POPUP_GAP_MS);
    return () => window.clearTimeout(nextTimer);
  }, [enabled, dismissed, hovered, isVisible, liveDeals.length]);

  if (!enabled || dismissed || !activeProduct) {
    return null;
  }

  const eyebrow = DEAL_EYEBROWS[safeIdx % DEAL_EYEBROWS.length];
  const livePct = computeLiveSoldPercent(activeProduct, safeIdx, liveTick);
  const hasRealPrice = activeProduct.price > 0;
  const hasDiscount = hasRealPrice && activeProduct.discountPercent > 0;

  const handleNext = (e: React.MouseEvent) => {
    e.stopPropagation();
    setCurrentIdx((prev) => (prev + 1) % liveDeals.length);
    setIsVisible(true);
    setCycleKey((k) => k + 1);
  };

  const handleDismiss = (e: React.MouseEvent) => {
    e.stopPropagation();
    setDismissed(true);
    setIsVisible(false);
  };

  return (
    <div
      className="fixed bottom-3 left-3 right-3 sm:left-5 sm:right-auto sm:bottom-5 z-35 pointer-events-none flex justify-center sm:justify-start"
      aria-live="polite"
    >
      <AnimatePresence mode="wait">
        {isVisible && (
          <motion.aside
            key={`${activeProduct.id}-${cycleKey}`}
            initial={{ opacity: 0, y: 28, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 18, scale: 0.95 }}
            transition={{ type: "spring", stiffness: 360, damping: 28 }}
            onMouseEnter={() => setHovered(true)}
            onMouseLeave={() => setHovered(false)}
            aria-label={`Oferta em destaque: ${activeProduct.shortTitle}`}
            className="pointer-events-auto relative w-full max-w-[400px] sm:w-[354px] rounded-2xl bg-[#161925]/96 backdrop-blur-md text-white shadow-[0_18px_44px_rgba(15,17,26,0.38)] border border-white/15 overflow-hidden"
          >
            {/* Subtle top luminous orange/gold accent hairline */}
            <div
              aria-hidden="true"
              className="h-[2.5px] w-full bg-gradient-to-r from-[#EE4D2D] via-[#FFE600] to-[#EE4D2D]"
            />

            <div
              role="button"
              tabIndex={0}
              onClick={() => onOpenProduct(activeProduct)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onOpenProduct(activeProduct);
                }
              }}
              className="w-full p-2.5 sm:p-3 flex items-center gap-3 text-left cursor-pointer group hover:bg-white/[0.04] transition-colors"
            >
              {/* Crisp Product Thumbnail with Discount + Number */}
              <div className="relative w-14 h-14 sm:w-16 sm:h-16 rounded-xl overflow-hidden bg-white shrink-0 border border-white/15 shadow-sm">
                <img
                  src={activeProduct.image}
                  alt={activeProduct.shortTitle}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover group-hover:scale-106 transition-transform duration-300"
                />
                {hasDiscount && (
                  <span className="absolute top-0 right-0 px-1.5 py-0.5 bg-[#FFE600] text-[#1A2138] font-promo text-[11px] font-black leading-none">
                    -{activeProduct.discountPercent}%
                  </span>
                )}
                <span className="absolute bottom-0.5 left-0.5 px-1 py-0.5 rounded bg-[#161925]/88 text-[#FFE600] font-promo text-[9.5px] font-black leading-none tabular-nums">
                  {formatProductNumber(activeProduct.productNumber)}
                </span>
              </div>

              {/* Offer Copy + Price + Live Sold Indicator */}
              <div className="flex-1 min-w-0 pr-1">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span
                    className={`inline-flex items-center gap-1 text-[10px] font-black uppercase tracking-wider ${
                      eyebrow.accent === "gold"
                        ? "text-[#FFE600]"
                        : eyebrow.accent === "green"
                        ? "text-[#53F28B]"
                        : "text-[#FF785A]"
                    }`}
                  >
                    {eyebrow.accent === "gold" ? (
                      <Tag weight="fill" className="w-3 h-3" />
                    ) : eyebrow.accent === "green" ? (
                      <Lightning weight="fill" className="w-3 h-3" />
                    ) : (
                      <Fire weight="fill" className="w-3 h-3" />
                    )}
                    {eyebrow.label}
                  </span>
                  <span className="text-[10px] font-bold text-white/55 tabular-nums">
                    · {livePct >= 90 ? "Quase esgotando" : `${livePct}% vendido`}
                  </span>
                </div>

                <p className="mt-0.5 text-[12.5px] sm:text-[13px] font-bold text-white leading-snug line-clamp-1 group-hover:text-[#FFE600] transition-colors">
                  {activeProduct.shortTitle}
                </p>

                <div className="mt-1 flex items-center justify-between gap-2">
                  <div className="flex items-baseline gap-1.5 tabular-nums min-w-0">
                    <span className="text-[15px] sm:text-[16px] font-black text-[#FFE600] leading-none">
                      {formatProductPrice(
                        activeProduct.price,
                        activeProduct.platform
                      )}
                    </span>
                    {hasRealPrice &&
                      activeProduct.originalPrice > activeProduct.price && (
                        <span className="text-[10.5px] text-white/45 line-through leading-none truncate">
                          {formatBRL(activeProduct.originalPrice)}
                        </span>
                      )}
                  </div>

                  <span className="inline-flex items-center gap-0.5 text-[11px] font-extrabold text-white bg-[#EE4D2D] group-hover:bg-[#FF5B3A] px-2 py-1 rounded-md shrink-0 transition-colors">
                    Ver
                    <CaretRight weight="bold" className="w-3 h-3" />
                  </span>
                </div>
              </div>

              {/* Controls: Next & Dismiss */}
              <div className="flex flex-col items-center gap-1 shrink-0 border-l border-white/10 pl-1.5">
                <button
                  type="button"
                  onClick={handleDismiss}
                  aria-label="Fechar aviso de oferta"
                  className="w-7 h-7 rounded-lg flex items-center justify-center text-white/60 hover:text-white hover:bg-white/12 transition-colors cursor-pointer"
                >
                  <X weight="bold" className="w-3.5 h-3.5" />
                </button>
                {liveDeals.length > 1 && (
                  <button
                    type="button"
                    onClick={handleNext}
                    aria-label="Ver próxima oferta no ar"
                    className="w-7 h-7 rounded-lg flex items-center justify-center text-white/65 hover:text-[#FFE600] hover:bg-white/10 transition-colors cursor-pointer"
                  >
                    <CaretRight weight="bold" className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Smooth countdown bar showing active offer dwell time */}
            <div className="h-[2.5px] w-full bg-white/10 overflow-hidden">
              <motion.div
                key={`bar-${cycleKey}-${hovered ? "paused" : "run"}`}
                initial={{ scaleX: 1 }}
                animate={{ scaleX: hovered ? 1 : 0 }}
                transition={{
                  duration: hovered ? 0.2 : POPUP_VISIBLE_MS / 1000,
                  ease: "linear",
                }}
                style={{ transformOrigin: "0% 50%" }}
                className="h-full w-full bg-gradient-to-r from-[#FFE600] to-[#EE4D2D]"
              />
            </div>
          </motion.aside>
        )}
      </AnimatePresence>
    </div>
  );
}
