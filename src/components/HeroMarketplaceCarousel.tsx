import React, { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowRight,
  ArrowSquareOut,
  CaretLeft,
  CaretRight,
  Coins,
  Fire,
  Megaphone,
  ShoppingBag,
  Storefront,
  Tag,
} from "@phosphor-icons/react";
import {
  ACHADINHOS_PRODUCTS,
  type AchadinhoProduct,
  formatBRL,
  formatProductNumber,
  formatProductPrice,
} from "../data/achadinhosCatalog";
import type { ImportedAdProduct } from "./LinkImporterModal";
import type { ClickSource } from "../firebase";

interface HeroMarketplaceCarouselProps {
  catalogProducts: AchadinhoProduct[];
  promotedAds?: ImportedAdProduct[];
  lastViewedProduct?: AchadinhoProduct;
  bagCount?: number;
  onExploreDeals: () => void;
  onFilterUnder50: () => void;
  onFilterShopee: () => void;
  onFilterMercadoLivre: () => void;
  onOpenBag: () => void;
  onOpenImporter?: () => void;
  onSelectProduct: (product: AchadinhoProduct) => void;
  onTrackBuyClick?: (product: AchadinhoProduct, source: ClickSource) => void;
}

const SLIDE_DURATION_MS = 6000;

export function HeroMarketplaceCarousel({
  catalogProducts,
  promotedAds = [],
  lastViewedProduct,
  bagCount = 0,
  onExploreDeals,
  onFilterUnder50,
  onFilterShopee,
  onFilterMercadoLivre,
  onOpenBag,
  onOpenImporter,
  onSelectProduct,
  onTrackBuyClick,
}: HeroMarketplaceCarouselProps) {
  const activeCatalog =
    catalogProducts.length > 0 ? catalogProducts : ACHADINHOS_PRODUCTS;
  const activePromotedAds = promotedAds.filter((item) => item.rotateAsAd);

  // Build hero slides exclusively from registered products:
  // 1) Admin-marked rotating ads first, then top featured registered products (up to 6 total slides)
  const promotedIds = new Set(activePromotedAds.map((p) => p.id));
  const featuredCatalogSlides = [...activeCatalog]
    .filter((p) => !promotedIds.has(p.id))
    .sort((a, b) => {
      const aScore =
        (a.isTopPick ? 40 : 0) +
        (a.isFlashDeal ? 20 : 0) +
        Math.min(40, a.discountPercent) +
        Math.min(20, Math.log10(Math.max(1, a.soldCount)) * 5);
      const bScore =
        (b.isTopPick ? 40 : 0) +
        (b.isFlashDeal ? 20 : 0) +
        Math.min(40, b.discountPercent) +
        Math.min(20, Math.log10(Math.max(1, b.soldCount)) * 5);
      return bScore - aScore;
    })
    .slice(0, Math.max(0, 6 - activePromotedAds.length));

  const heroProducts: Array<AchadinhoProduct & { adHeadline?: string }> = [
    ...activePromotedAds,
    ...featuredCatalogSlides,
  ];
  const showcaseTrio = activeCatalog.slice(0, 3);
  const totalSlides = heroProducts.length + (showcaseTrio.length >= 3 ? 1 : 0);

  const [[activeSlide, direction], setSlide] = useState<[number, number]>([0, 1]);
  const [paused, setPaused] = useState(false);

  // Jump immediately to newly published ad slide
  const prevAdCountRef = React.useRef(activePromotedAds.length);
  useEffect(() => {
    if (activePromotedAds.length > prevAdCountRef.current) {
      setSlide([0, 1]);
    } else if (activeSlide >= totalSlides && totalSlides > 0) {
      setSlide([0, 1]);
    }
    prevAdCountRef.current = activePromotedAds.length;
  }, [activePromotedAds.length, totalSlides, activeSlide]);

  const paginate = (newDirection: number) => {
    if (totalSlides <= 1) return;
    setSlide(([curr]) => [
      (curr + newDirection + totalSlides) % totalSlides,
      newDirection,
    ]);
  };

  const goToSlide = (idx: number) => {
    setSlide(([curr]) => [idx, idx >= curr ? 1 : -1]);
  };

  useEffect(() => {
    if (paused || totalSlides <= 1) return;
    const timer = window.setInterval(() => {
      paginate(1);
    }, SLIDE_DURATION_MS);
    return () => window.clearInterval(timer);
  }, [paused, activeSlide, totalSlides]);

  const recentItem = lastViewedProduct ?? activeCatalog[0];
  const currentHeroProduct =
    activeSlide < heroProducts.length ? heroProducts[activeSlide] : null;
  const isTrioShowcaseSlide = !currentHeroProduct && showcaseTrio.length >= 3;

  const slideVariants = {
    enter: (dir: number) => ({
      x: dir > 0 ? 54 : -54,
      opacity: 0,
    }),
    center: {
      x: 0,
      opacity: 1,
      transition: { duration: 0.44, ease: [0.16, 1, 0.3, 1] as const },
    },
    exit: (dir: number) => ({
      x: dir > 0 ? -54 : 54,
      opacity: 0,
      transition: { duration: 0.28, ease: [0.4, 0, 1, 1] as const },
    }),
  };

  const formatSplitPrice = (val: number) => {
    const fixed = val.toFixed(2);
    const [reais, centavos] = fixed.split(".");
    const formattedReais = Number(reais).toLocaleString("pt-BR");
    return { reais: formattedReais, centavos };
  };

  const recentPrice = formatSplitPrice(recentItem.price);

  return (
    <section aria-label="Destaques e atalhos principais" className="relative w-full">
      {/* FULL-BLEED EDGE-TO-EDGE REGISTERED PRODUCTS HERO STAGE */}
      <div
        onMouseEnter={() => setPaused(true)}
        onMouseLeave={() => setPaused(false)}
        className="relative w-full overflow-hidden bg-[#121622] min-h-[370px] sm:min-h-[430px] lg:min-h-[450px]"
      >
        <AnimatePresence initial={false} custom={direction} mode="wait">
          {/* REGISTERED PRODUCT HIGHLIGHT SLIDE */}
          {currentHeroProduct && (
            <motion.div
              key={`hero-prod-${currentHeroProduct.id}`}
              custom={direction}
              variants={slideVariants}
              initial="enter"
              animate="center"
              exit="exit"
              className="w-full min-h-[340px] sm:min-h-[430px] lg:min-h-[450px] text-white"
              style={{
                background:
                  currentHeroProduct.platform === "Mercado Livre"
                    ? "radial-gradient(circle at 72% 45%, rgba(255,230,0,0.34) 0%, rgba(26,33,56,0.96) 55%, #111520 100%)"
                    : "radial-gradient(circle at 72% 45%, rgba(238,77,45,0.45) 0%, rgba(22,24,36,0.96) 55%, #111520 100%)",
              }}
            >
              <div className="max-w-[1240px] mx-auto px-4 sm:px-10 pt-5 sm:pt-10 pb-24 sm:pb-32 grid grid-cols-1 md:grid-cols-12 gap-4 sm:gap-6 items-center">
                <div className="md:col-span-7 space-y-3.5 relative z-10">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-[11px] font-black uppercase tracking-wider ${
                        currentHeroProduct.platform === "Mercado Livre"
                          ? "bg-[#FFE600] text-[#1A2138]"
                          : "bg-[#EE4D2D] text-white"
                      }`}
                    >
                      <Fire weight="fill" className="w-3.5 h-3.5" />
                      Oferta {currentHeroProduct.platform}
                    </span>
                    <span className="px-2 py-1 rounded bg-white text-ink font-promo text-xs font-black tabular-nums">
                      {formatProductNumber(currentHeroProduct.productNumber)}
                    </span>
                    <span className="text-xs font-extrabold uppercase tracking-wider text-white/85">
                      {currentHeroProduct.adHeadline ||
                        currentHeroProduct.categoryLabel}
                    </span>
                  </div>

                  <h1 className="font-display text-2xl sm:text-4xl lg:text-[2.6rem] font-black leading-[1.06] text-white line-clamp-2">
                    {currentHeroProduct.title}
                  </h1>

                  <div className="flex items-center gap-3 flex-wrap pt-1">
                    {currentHeroProduct.price > 0 &&
                      currentHeroProduct.discountPercent > 0 && (
                        <span className="font-promo text-4xl sm:text-5xl font-extrabold text-[#FFE600] leading-none tracking-tight">
                          -{currentHeroProduct.discountPercent}% OFF
                        </span>
                      )}
                    <div className="bg-white text-ink px-3.5 py-1.5 rounded-lg shadow-lg tabular-nums">
                      {currentHeroProduct.price > 0 &&
                        currentHeroProduct.originalPrice >
                          currentHeroProduct.price && (
                          <span className="block text-[10.5px] text-ink-muted line-through leading-none">
                            {formatBRL(currentHeroProduct.originalPrice)}
                          </span>
                        )}
                      <span
                        className={`block font-black leading-tight ${
                          currentHeroProduct.price > 0
                            ? "text-xl text-ink"
                            : "text-sm text-[#EE4D2D]"
                        }`}
                      >
                        {formatProductPrice(
                          currentHeroProduct.price,
                          currentHeroProduct.platform
                        )}
                      </span>
                    </div>
                    {currentHeroProduct.storeName && (
                      <span className="text-xs font-semibold text-white/80">
                        Loja: <strong className="text-white">{currentHeroProduct.storeName}</strong>
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 pt-2">
                    <a
                      href={
                        /^https:\/\//i.test(currentHeroProduct.affiliateUrl)
                          ? currentHeroProduct.affiliateUrl
                          : "https://shopee.com.br"
                      }
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() =>
                        onTrackBuyClick?.(currentHeroProduct, "hero_banner")
                      }
                      className={`inline-flex items-center gap-2 px-5 py-3 rounded-lg text-sm font-black shadow-lg transition-transform hover:-translate-y-0.5 whitespace-nowrap ${
                        currentHeroProduct.platform === "Mercado Livre"
                          ? "bg-[#FFE600] hover:bg-[#F2DA00] text-[#1A2138]"
                          : "bg-[#EE4D2D] hover:bg-[#D63516] text-white"
                      }`}
                    >
                      <span>
                        Comprar{" "}
                        {currentHeroProduct.platform === "Mercado Livre"
                          ? "no Mercado Livre"
                          : "na Shopee"}
                      </span>
                      <ArrowSquareOut weight="bold" className="w-4 h-4" />
                    </a>
                    <button
                      type="button"
                      onClick={() => onSelectProduct(currentHeroProduct)}
                      className="inline-flex items-center gap-1.5 px-4 py-3 rounded-lg bg-white/12 hover:bg-white/20 text-white text-sm font-bold backdrop-blur-xs transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <span>Ver fotos e detalhes</span>
                      <ArrowRight weight="bold" className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="md:col-span-5 flex items-center justify-center relative">
                  <motion.button
                    type="button"
                    whileHover={{ scale: 1.03, y: -3 }}
                    onClick={() => onSelectProduct(currentHeroProduct)}
                    className="relative w-44 sm:w-64 aspect-square rounded-2xl overflow-hidden bg-white p-2 sm:p-2.5 shadow-2xl border-2 border-[#FFE600]/80 cursor-pointer"
                  >
                    <img
                      src={currentHeroProduct.image}
                      alt={currentHeroProduct.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover rounded-xl"
                    />
                  </motion.button>
                </div>
              </div>
            </motion.div>
          )}

          {/* TRIO SHOWCASE SLIDE — 100% REGISTERED PRODUCTS */}
          {isTrioShowcaseSlide && (
            <motion.div
              key="slide-catalog-trio"
              custom={direction}
              variants={slideVariants}
              initial="enter"
              animate="center"
              exit="exit"
              className="w-full min-h-[370px] sm:min-h-[430px] lg:min-h-[450px] text-white"
              style={{
                background:
                  "radial-gradient(circle at 68% 42%, rgba(255,230,0,0.38) 0%, rgba(238,77,45,0.22) 34%, #171A26 66%, #0F111A 100%)",
              }}
            >
              <div className="max-w-[1240px] mx-auto px-5 sm:px-10 pt-8 sm:pt-10 pb-28 sm:pb-32 grid grid-cols-1 lg:grid-cols-12 gap-7 items-center">
                <div className="lg:col-span-6 space-y-3 relative z-10">
                  <div className="inline-flex items-center gap-2 flex-wrap">
                    <span className="px-2.5 py-1 rounded bg-white/12 border border-white/20 text-white text-[11px] font-black uppercase tracking-widest">
                      VITRINE OFICIAL · {activeCatalog.length} ACHADINHOS
                    </span>
                  </div>

                  <div>
                    <span className="block text-sm sm:text-base font-black uppercase tracking-widest text-[#FFE600] leading-none">
                      SELEÇÃO DO CLUBE
                    </span>
                    <h2 className="font-promo text-[3.4rem] sm:text-[4.6rem] lg:text-[5rem] font-extrabold text-[#FFE600] leading-[0.88] tracking-tight drop-shadow-[0_6px_24px_rgba(255,230,0,0.22)]">
                      OFERTAS REAIS
                    </h2>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 pt-1">
                    <button
                      type="button"
                      onClick={onExploreDeals}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-white hover:bg-[#FFE600] text-[#1A2138] text-xs sm:text-sm font-black uppercase tracking-wide shadow-lg transition-colors cursor-pointer"
                    >
                      <span>VER TODOS OS PRODUTOS</span>
                      <ArrowRight weight="bold" className="w-4 h-4 text-[#EE4D2D]" />
                    </button>
                    {onOpenImporter && (
                      <button
                        type="button"
                        onClick={onOpenImporter}
                        className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#EE4D2D] hover:bg-[#D63516] text-white text-xs sm:text-sm font-extrabold shadow-md transition-colors cursor-pointer"
                      >
                        <Megaphone weight="fill" className="w-4 h-4 text-[#FFE600]" />
                        <span>Área ADM · + Link</span>
                      </button>
                    )}
                  </div>

                  <p className="text-[11px] sm:text-xs text-white/70 max-w-md pt-0.5">
                    Todos os produtos abaixo foram selecionados e verificados com link direto oficial na Shopee.
                  </p>
                </div>

                <div className="lg:col-span-6 grid grid-cols-3 gap-3 sm:gap-4 items-end relative z-10">
                  {showcaseTrio.map((item, idx) => (
                    <motion.button
                      key={item.id}
                      type="button"
                      onClick={() => onSelectProduct(item)}
                      initial={{ opacity: 0, y: 18 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{
                        delay: 0.08 + idx * 0.08,
                        type: "spring",
                        stiffness: 280,
                        damping: 22,
                      }}
                      whileHover={{ y: -6, scale: 1.03 }}
                      className={`group relative text-left cursor-pointer ${
                        idx === 1 ? "sm:-translate-y-4" : ""
                      }`}
                    >
                      <div className="mb-1.5 inline-block rounded-lg bg-white px-2.5 py-1.5 shadow-xl border border-black/5 tabular-nums">
                        <span className="block text-[9.5px] font-bold uppercase tracking-wide text-ink-muted leading-none">
                          {formatProductNumber(item.productNumber)} · {item.platform}
                        </span>
                        {item.price > 0 && item.originalPrice > item.price && (
                          <span className="block text-[10px] text-ink-muted line-through leading-tight mt-0.5">
                            {formatBRL(item.originalPrice)}
                          </span>
                        )}
                        <span
                          className={`block font-black leading-none mt-0.5 ${
                            item.price > 0
                              ? "text-sm sm:text-base text-ink"
                              : "text-[11px] text-[#EE4D2D]"
                          }`}
                        >
                          {formatProductPrice(item.price, item.platform)}
                        </span>
                      </div>

                      <div className="relative aspect-square rounded-xl overflow-hidden bg-white p-1.5 shadow-2xl border-b-4 border-[#FFE600]">
                        <img
                          src={item.image}
                          alt={item.shortTitle}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover rounded-lg group-hover:scale-107 transition-transform duration-350"
                        />
                        {item.price > 0 && item.discountPercent > 0 && (
                          <span className="absolute bottom-2 right-2 px-1.5 py-0.5 rounded bg-[#EE4D2D] text-white font-promo text-[11px] font-extrabold leading-none shadow-xs">
                            -{item.discountPercent}%
                          </span>
                        )}
                      </div>
                    </motion.button>
                  ))}
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Bottom Smooth Fade Into Page Canvas (Exact Mercado Livre Signature!) */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-[#F5F5F5] via-[#F5F5F5]/65 to-transparent z-10"
        />

        {/* Edge-to-Edge Semicircular White Navigation Arrows (Clean on Desktop/Tablet, unobtrusive on Mobile) */}
        <button
          type="button"
          onClick={() => paginate(-1)}
          aria-label="Banner anterior"
          className="hidden sm:flex absolute left-0 top-[42%] -translate-y-1/2 z-20 w-11 h-16 sm:w-12 sm:h-18 rounded-r-full bg-white/95 hover:bg-white text-[#3483FA] shadow-lg items-center justify-center pr-1 transition-all cursor-pointer"
        >
          <CaretLeft weight="bold" className="w-5 h-5" />
        </button>
        <button
          type="button"
          onClick={() => paginate(1)}
          aria-label="Próximo banner"
          className="hidden sm:flex absolute right-0 top-[42%] -translate-y-1/2 z-20 w-11 h-16 sm:w-12 sm:h-18 rounded-l-full bg-white/95 hover:bg-white text-[#3483FA] shadow-lg items-center justify-center pl-1 transition-all cursor-pointer"
        >
          <CaretRight weight="bold" className="w-5 h-5" />
        </button>

        {/* Centered Pagination Dots + Compact Mobile Prev/Next Above Floating Cards */}
        <div className="absolute bottom-20 sm:bottom-24 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2">
          <button
            type="button"
            onClick={() => paginate(-1)}
            aria-label="Banner anterior"
            className="sm:hidden w-7 h-7 rounded-full bg-white/20 hover:bg-white/30 text-white flex items-center justify-center backdrop-blur-xs cursor-pointer"
          >
            <CaretLeft weight="bold" className="w-3.5 h-3.5" />
          </button>
          <div className="flex items-center gap-1.5">
            {Array.from({ length: totalSlides }).map((_, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => goToSlide(idx)}
                aria-label={`Ir para slide ${idx + 1}`}
                className={`rounded-full transition-all duration-300 cursor-pointer ${
                  activeSlide === idx
                    ? "w-6 h-2 bg-white shadow-sm"
                    : "w-2 h-2 bg-white/50 hover:bg-white/85"
                }`}
              />
            ))}
          </div>
          <button
            type="button"
            onClick={() => paginate(1)}
            aria-label="Próximo banner"
            className="sm:hidden w-7 h-7 rounded-full bg-white/20 hover:bg-white/30 text-white flex items-center justify-center backdrop-blur-xs cursor-pointer"
          >
            <CaretRight weight="bold" className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* OVERLAPPING MERCADO LIVRE FLOATING WHITE QUICK CARDS (-mt-16 mobile / -mt-20 desktop) */}
      <div className="max-w-[1240px] mx-auto px-3 sm:px-4 -mt-16 sm:-mt-20 relative z-20">
        <div className="flex sm:grid sm:grid-cols-3 lg:grid-cols-5 gap-2.5 sm:gap-3.5 overflow-x-auto sm:overflow-visible snap-x snap-mandatory no-scrollbar pb-1 sm:pb-0">
          {/* Card 1: Visto recentemente (Live dynamic product!) */}
          <motion.div
            whileHover={{ y: -4 }}
            transition={{ type: "spring", stiffness: 320, damping: 24 }}
            className="min-w-[172px] w-[172px] sm:w-auto sm:min-w-0 snap-start shrink-0 rounded-xl bg-white border border-line/75 shadow-[0_6px_22px_rgba(26,33,56,0.08)] p-3.5 sm:p-4 flex flex-col justify-between gap-2.5 sm:gap-3"
          >
            <h2 className="text-[14px] font-bold text-ink leading-tight">
              Visto recentemente
            </h2>

            <button
              type="button"
              onClick={() => onSelectProduct(recentItem)}
              className="group flex flex-col items-center text-left gap-2 cursor-pointer"
            >
              <div className="w-24 h-24 rounded-lg overflow-hidden bg-surface-subtle border border-line/60">
                <img
                  src={recentItem.image}
                  alt={recentItem.shortTitle}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                />
              </div>
              <div className="w-full">
                <p className="text-[12px] text-ink-secondary line-clamp-2 leading-snug group-hover:text-berry transition-colors">
                  {recentItem.shortTitle}
                </p>
                {recentItem.price > 0 ? (
                  <>
                    {recentItem.originalPrice > recentItem.price && (
                      <p className="mt-1 text-[11px] text-ink-muted line-through tabular-nums">
                        {formatBRL(recentItem.originalPrice)}
                      </p>
                    )}
                    <div className="mt-0.5 flex items-baseline gap-1.5 tabular-nums">
                      <span className="text-[18px] font-bold text-ink leading-none">
                        R$ {recentPrice.reais}
                        <sup className="text-[11px] font-bold ml-0.5">
                          {recentPrice.centavos}
                        </sup>
                      </span>
                      {recentItem.discountPercent > 0 && (
                        <span className="text-[11.5px] font-bold text-deal-green">
                          {recentItem.discountPercent}% OFF
                        </span>
                      )}
                    </div>
                  </>
                ) : (
                  <p className="mt-1.5 text-[12px] font-extrabold text-berry leading-tight">
                    {formatProductPrice(0, recentItem.platform)}
                  </p>
                )}
              </div>
            </button>

            <button
              type="button"
              onClick={() => onSelectProduct(recentItem)}
              className="w-full py-2 px-3 rounded-md bg-[#EBF3FF] hover:bg-[#DCEBFF] text-[#2968C8] text-[12px] font-bold transition-colors cursor-pointer"
            >
              Continuar vendo
            </button>
          </motion.div>

          {/* Card 2: Menos de R$ 50 */}
          <motion.div
            whileHover={{ y: -4 }}
            transition={{ type: "spring", stiffness: 320, damping: 24 }}
            className="min-w-[166px] w-[166px] sm:w-auto sm:min-w-0 snap-start shrink-0 rounded-xl bg-white border border-line/75 shadow-[0_6px_22px_rgba(26,33,56,0.08)] p-3.5 sm:p-4 flex flex-col justify-between gap-2.5 sm:gap-3 text-center"
          >
            <h2 className="text-[14px] font-bold text-ink text-left leading-tight">
              Menos de R$ 50
            </h2>

            <div className="py-1.5 sm:py-2 flex flex-col items-center gap-2.5 sm:gap-3">
              <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-surface-subtle flex items-center justify-center relative">
                <Coins
                  weight="duotone"
                  className="w-10 h-10 sm:w-12 sm:h-12 text-[#1A2138]"
                  style={{ color: "#1A2138" }}
                />
                <span className="absolute -bottom-1 -right-1 px-1.5 py-0.5 rounded bg-[#FFE600] text-[#1A2138] text-[10px] font-black shadow-xs">
                  R$
                </span>
              </div>
              <p className="text-[12px] sm:text-[12.5px] text-ink-secondary leading-snug">
                Confira achadinhos selecionados com preços baixos.
              </p>
            </div>

            <button
              type="button"
              onClick={onFilterUnder50}
              className="w-full py-2 px-3 rounded-md bg-[#EBF3FF] hover:bg-[#DCEBFF] text-[#2968C8] text-[12px] font-bold transition-colors cursor-pointer"
            >
              Mostrar produtos
            </button>
          </motion.div>

          {/* Card 3: Mais vendidos */}
          <motion.div
            whileHover={{ y: -4 }}
            transition={{ type: "spring", stiffness: 320, damping: 24 }}
            className="min-w-[166px] w-[166px] sm:w-auto sm:min-w-0 snap-start shrink-0 rounded-xl bg-white border border-line/75 shadow-[0_6px_22px_rgba(26,33,56,0.08)] p-3.5 sm:p-4 flex flex-col justify-between gap-2.5 sm:gap-3 text-center"
          >
            <h2 className="text-[14px] font-bold text-ink text-left leading-tight">
              Mais vendidos
            </h2>

            <div className="py-1.5 sm:py-2 flex flex-col items-center gap-2.5 sm:gap-3">
              <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-surface-subtle flex items-center justify-center relative">
                <Tag weight="duotone" className="w-10 h-10 sm:w-12 sm:h-12 text-[#EE4D2D]" />
                <span className="absolute -top-0.5 -right-0.5 px-1.5 py-0.5 rounded bg-[#FFE600] text-[#1A2138] text-[9.5px] font-black shadow-xs">
                  TOP
                </span>
              </div>
              <p className="text-[12px] sm:text-[12.5px] text-ink-secondary leading-snug">
                Explore os produtos que são tendência hoje.
              </p>
            </div>

            <button
              type="button"
              onClick={onExploreDeals}
              className="w-full py-2 px-3 rounded-md bg-[#EBF3FF] hover:bg-[#DCEBFF] text-[#2968C8] text-[12px] font-bold transition-colors cursor-pointer"
            >
              Ir para Mais vendidos
            </button>
          </motion.div>

          {/* Card 4: Ofertas Shopee & ML */}
          <motion.div
            whileHover={{ y: -4 }}
            transition={{ type: "spring", stiffness: 320, damping: 24 }}
            className="min-w-[166px] w-[166px] sm:w-auto sm:min-w-0 snap-start shrink-0 rounded-xl bg-white border border-line/75 shadow-[0_6px_22px_rgba(26,33,56,0.08)] p-3.5 sm:p-4 flex flex-col justify-between gap-2.5 sm:gap-3 text-center"
          >
            <h2 className="text-[14px] font-bold text-ink text-left leading-tight">
              Shopee & Mercado Livre
            </h2>

            <div className="py-1.5 sm:py-2 flex flex-col items-center gap-2.5 sm:gap-3">
              <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-surface-subtle flex items-center justify-center relative">
                <Storefront weight="duotone" className="w-10 h-10 sm:w-12 sm:h-12 text-[#1A2138]" />
                <span className="absolute -bottom-1 -right-1 px-1.5 py-0.5 rounded bg-[#EE4D2D] text-white text-[9.5px] font-black shadow-xs">
                  2 LOJAS
                </span>
              </div>
              <p className="text-[12px] sm:text-[12.5px] text-ink-secondary leading-snug">
                Links diretos verificados para finalizar com segurança.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={onFilterShopee}
                className="py-2 px-2 rounded-md bg-[#FFF1EC] hover:bg-[#FFE1D8] text-[#EE4D2D] text-[11.5px] font-extrabold transition-colors cursor-pointer"
              >
                Shopee
              </button>
              <button
                type="button"
                onClick={onFilterMercadoLivre}
                className="py-2 px-2 rounded-md bg-[#FFF9CC] hover:bg-[#FFE600] text-[#1A2138] text-[11.5px] font-extrabold transition-colors cursor-pointer"
              >
                ML
              </button>
            </div>
          </motion.div>

          {/* Card 5: Minha Sacola de Links */}
          <motion.div
            whileHover={{ y: -4 }}
            transition={{ type: "spring", stiffness: 320, damping: 24 }}
            className="min-w-[166px] w-[166px] sm:w-auto sm:min-w-0 snap-start shrink-0 rounded-xl bg-white border border-line/75 shadow-[0_6px_22px_rgba(26,33,56,0.08)] p-3.5 sm:p-4 flex flex-col justify-between gap-2.5 sm:gap-3 text-center"
          >
            <h2 className="text-[14px] font-bold text-ink text-left leading-tight">
              Sacola de links
            </h2>

            <div className="py-2 flex flex-col items-center gap-3">
              <div className="w-20 h-20 rounded-full bg-surface-subtle flex items-center justify-center relative">
                <ShoppingBag weight="duotone" className="w-12 h-12 text-[#2968C8]" />
                {bagCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 min-w-[22px] h-[22px] px-1 rounded-full bg-[#EE4D2D] text-white text-[11px] font-black flex items-center justify-center shadow-xs tabular-nums">
                    {bagCount}
                  </span>
                )}
              </div>
              <p className="text-[12.5px] text-ink-secondary leading-snug">
                {bagCount > 0
                  ? `${bagCount} ${bagCount === 1 ? "item salvo" : "itens salvos"} com botão direto de compra.`
                  : "Salve vários produtos e compre cada link ao lado."}
              </p>
            </div>

            <button
              type="button"
              onClick={onOpenBag}
              className="w-full py-2 px-3 rounded-md bg-[#EBF3FF] hover:bg-[#DCEBFF] text-[#2968C8] text-[12px] font-bold transition-colors cursor-pointer"
            >
              {bagCount > 0 ? "Acessar meus links" : "Abrir sacola"}
            </button>
          </motion.div>
        </div>
      </div>
    </section>
  );
}
