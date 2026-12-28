import React, { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowRight,
  ArrowSquareOut,
  CaretRight,
  InstagramLogo,
  Lock,
  MagnifyingGlass,
  Storefront,
  Tag,
  WhatsappLogo,
  X,
} from "@phosphor-icons/react";
import {
  CATEGORY_TILES,
  CLUB_BRAND,
  type AchadinhoProduct,
  type CategoryId,
  formatBRL,
  formatProductNumber,
  parseProductNumberQuery,
} from "../data/achadinhosCatalog";
import type { ClickSource } from "../firebase";
import { ClubeCrownEmblem } from "./RetailIcons";

interface ClubEntryPortalProps {
  products: AchadinhoProduct[];
  onEnterSite: () => void;
  onOpenProduct: (product: AchadinhoProduct, source: ClickSource) => void;
  onTrackBuyClick: (product: AchadinhoProduct, source: ClickSource) => void;
  onOpenAdmin: () => void;
}

const EASE_OUT = [0.16, 1, 0.3, 1] as const;

function ProductThumb({
  src,
  alt,
  numberLabel,
  className = "w-13 h-13",
}: {
  src: string;
  alt: string;
  numberLabel: string;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`${className} rounded-xl bg-gradient-to-br from-[#EE4D2D]/15 to-[#FFE600]/25 border border-line flex items-center justify-center shrink-0`}
      >
        <span className="font-promo text-xs font-black text-ink tabular-nums">
          {numberLabel}
        </span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`${className} rounded-xl object-cover border border-line/80 bg-surface-subtle shrink-0`}
    />
  );
}

const BackdropOfferCard: React.FC<{ product: AchadinhoProduct }> = ({ product }) => {
  const [failed, setFailed] = useState(false);

  return (
    <div className="w-[210px] sm:w-[235px] shrink-0 rounded-2xl bg-white/[0.06] border border-white/10 p-2.5 backdrop-blur-[2px] flex items-center gap-2.5 select-none">
      {product.image && !failed ? (
        <img
          src={product.image}
          alt=""
          aria-hidden="true"
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="w-14 h-14 rounded-xl object-cover shrink-0 bg-white/10"
        />
      ) : (
        <div className="w-14 h-14 rounded-xl bg-white/10 flex items-center justify-center shrink-0">
          <Tag weight="duotone" className="w-5 h-5 text-[#FFE600]/80" />
        </div>
      )}
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5 text-[10px] font-bold text-[#FFE600] tabular-nums">
          <span>{formatProductNumber(product.productNumber)}</span>
          {product.discountPercent > 0 && (
            <>
              <span aria-hidden="true">·</span>
              <span className="text-white/80">-{product.discountPercent}%</span>
            </>
          )}
        </div>
        <p className="text-[11px] font-semibold text-white/90 line-clamp-1 mt-0.5">
          {product.shortTitle}
        </p>
        {product.price > 0 && (
          <p className="text-xs font-extrabold text-white tabular-nums mt-0.5">
            {formatBRL(product.price)}
          </p>
        )}
      </div>
    </div>
  );
};

export function ClubEntryPortal({
  products,
  onEnterSite,
  onOpenProduct,
  onTrackBuyClick,
  onOpenAdmin,
}: ClubEntryPortalProps) {
  const [query, setQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<CategoryId>("todos");
  const [spotlightIndex, setSpotlightIndex] = useState(0);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const sortedProducts = useMemo(
    () => [...products].sort((a, b) => a.productNumber - b.productNumber),
    [products]
  );

  // Split catalog into 3 lively streams for the moving motion backdrop
  const backdropRows = useMemo<AchadinhoProduct[][]>(() => {
    const base = sortedProducts;
    if (base.length === 0) return [[], [], []];
    const row1 = [...base];
    const row2 = [...base.slice(Math.floor(base.length / 3)), ...base.slice(0, Math.floor(base.length / 3))];
    const row3 = [...base.slice(Math.floor((base.length * 2) / 3)), ...base.slice(0, Math.floor((base.length * 2) / 3))];
    return [row1, row2, row3];
  }, [sortedProducts]);

  // Featured products for the live desktop spotlight card
  const spotlightPool = useMemo(() => {
    const withPrice = sortedProducts.filter((p) => p.price > 0 && p.image);
    return withPrice.length > 0 ? withPrice : sortedProducts;
  }, [sortedProducts]);

  useEffect(() => {
    if (spotlightPool.length <= 1) return;
    const timer = window.setInterval(() => {
      setSpotlightIndex((prev) => (prev + 1) % spotlightPool.length);
    }, 4400);
    return () => window.clearInterval(timer);
  }, [spotlightPool.length]);

  const currentSpotlight = spotlightPool[spotlightIndex % Math.max(1, spotlightPool.length)] || null;

  // Categories that actually have registered products
  const activeCategories = useMemo(() => {
    const counts = new Map<CategoryId, number>();
    for (const p of sortedProducts) {
      counts.set(p.category, (counts.get(p.category) || 0) + 1);
    }
    return CATEGORY_TILES.filter(
      (c) => c.id === "todos" || (counts.get(c.id) || 0) > 0
    ).map((c) => ({
      id: c.id,
      label: c.id === "todos" ? "Todos" : c.label.split("&")[0].trim(),
      count: c.id === "todos" ? sortedProducts.length : counts.get(c.id) || 0,
    }));
  }, [sortedProducts]);

  // Instant filter by product number (#017, 17, 017) OR product name / category / store
  const filteredProducts = useMemo(() => {
    const trimmed = query.trim();
    const numericTarget = parseProductNumberQuery(trimmed);

    const byCategory =
      selectedCategory === "todos"
        ? sortedProducts
        : sortedProducts.filter((p) => p.category === selectedCategory);

    if (!trimmed) return byCategory;

    if (numericTarget !== null) {
      const exact = sortedProducts.filter((p) => p.productNumber === numericTarget);
      const partial = sortedProducts.filter(
        (p) =>
          p.productNumber !== numericTarget &&
          (String(p.productNumber).includes(String(numericTarget)) ||
            formatProductNumber(p.productNumber).includes(trimmed.replace("#", "")))
      );
      return [...exact, ...partial];
    }

    const q = trimmed
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "");

    return byCategory.filter((p) => {
      const hay = `${formatProductNumber(p.productNumber)} ${p.productNumber} ${p.title} ${
        p.categoryLabel
      } ${p.subcategoryLabel} ${p.storeName} ${p.platform}`
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "");
      return hay.includes(q);
    });
  }, [sortedProducts, query, selectedCategory]);

  const handleFocusSearch = () => {
    searchInputRef.current?.focus();
    searchInputRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  };

  return (
    <div className="relative min-h-[100dvh] w-full overflow-hidden bg-[#101423] text-white flex flex-col">
      {/* ==================== LIVE MOTION PRODUCT OFFERS BACKDROP ==================== */}
      <div
        aria-hidden="true"
        className="fixed inset-0 overflow-hidden pointer-events-none select-none z-0"
      >
        {/* Warm Brand Ambient Glow (Shopee Ember + ML Gold) */}
        <div
          className="absolute -top-32 -left-24 w-[540px] h-[540px] rounded-full opacity-35 blur-3xl"
          style={{
            background:
              "radial-gradient(circle, rgba(238,77,45,0.58) 0%, rgba(238,77,45,0) 70%)",
          }}
        />
        <div
          className="absolute -bottom-36 -right-24 w-[520px] h-[520px] rounded-full opacity-25 blur-3xl"
          style={{
            background:
              "radial-gradient(circle, rgba(255,230,0,0.45) 0%, rgba(255,230,0,0) 70%)",
          }}
        />

        {/* 3 Opposing Kinetic Product Streams */}
        <div className="absolute inset-0 flex flex-col justify-evenly py-6 opacity-[0.34] -rotate-2 scale-[1.06]">
          {backdropRows[0].length > 0 && (
            <div className="animate-portal-left flex gap-4">
              {[...backdropRows[0], ...backdropRows[0]].map((prod, i) => (
                <BackdropOfferCard key={`r1-${prod.id}-${i}`} product={prod} />
              ))}
            </div>
          )}
          {backdropRows[1].length > 0 && (
            <div className="animate-portal-right flex gap-4">
              {[...backdropRows[1], ...backdropRows[1]].map((prod, i) => (
                <BackdropOfferCard key={`r2-${prod.id}-${i}`} product={prod} />
              ))}
            </div>
          )}
          {backdropRows[2].length > 0 && (
            <div className="animate-portal-left-slow flex gap-4">
              {[...backdropRows[2], ...backdropRows[2]].map((prod, i) => (
                <BackdropOfferCard key={`r3-${prod.id}-${i}`} product={prod} />
              ))}
            </div>
          )}
        </div>

        {/* Contrast Readability Scrim */}
        <div className="absolute inset-0 bg-gradient-to-b from-[#101423]/78 via-[#101423]/72 to-[#101423]/92" />
      </div>

      {/* ==================== MINIMAL TOP UTILITY BAR ==================== */}
      <header className="relative z-10 w-full max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-10 pt-4 sm:pt-5 flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={onEnterSite}
          className="inline-flex items-center gap-2.5 text-left group cursor-pointer"
        >
          <ClubeCrownEmblem className="w-8 h-8 sm:w-9 sm:h-9 shrink-0 drop-shadow-sm" />
          <span className="font-display text-base sm:text-lg font-black tracking-tight text-white whitespace-nowrap">
            Clube de <span className="text-[#FFE600]">Achadinhos</span>
          </span>
        </button>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onOpenAdmin}
            className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/18 border border-white/15 text-xs font-bold text-white/90 hover:text-white inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Lock weight="fill" className="w-3.5 h-3.5 text-[#FFE600]" />
            <span>Área ADM</span>
          </button>
          <button
            type="button"
            onClick={onEnterSite}
            className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#FFE600] hover:bg-[#F2DA00] text-[#1A2138] text-xs font-black transition-colors cursor-pointer whitespace-nowrap"
          >
            <Storefront weight="fill" className="w-3.5 h-3.5" />
            <span>Ir para o Site</span>
          </button>
        </div>
      </header>

      {/* ==================== MAIN RESPONSIVE PORTAL STAGE ==================== */}
      <main className="relative z-10 flex-1 w-full max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-10 py-6 sm:py-8 lg:py-10 grid grid-cols-1 lg:grid-cols-12 gap-7 lg:gap-10 items-start">
        {/* LEFT COLUMN (Mobile Header + Dual Actions / Desktop Sticky Showcase) */}
        <motion.section
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.42, ease: EASE_OUT }}
          className="lg:col-span-5 lg:sticky lg:top-8 space-y-5 sm:space-y-6 text-center lg:text-left"
        >
          {/* Centered Mobile Emblem / Left-Aligned Desktop Lockup */}
          <div className="flex flex-col items-center lg:items-start gap-3">
            <motion.div
              whileHover={{ scale: 1.04, rotate: -2 }}
              transition={{ type: "spring", stiffness: 360, damping: 22 }}
              className="w-16 h-16 sm:w-18 sm:h-18 rounded-2xl bg-gradient-to-br from-[#EE4D2D] to-[#C93417] p-3 shadow-xl border border-white/20 flex items-center justify-center"
            >
              <ClubeCrownEmblem className="w-full h-full" />
            </motion.div>

            <div className="space-y-1.5 max-w-md">
              <p className="text-xs font-bold tracking-wide text-[#FFE600]">
                Links Oficiais Verificados · {sortedProducts.length} produtos ativos
              </p>
              <h1 className="font-display text-3xl sm:text-4xl lg:text-[42px] font-black leading-[1.08] tracking-tight text-white">
                Encontre seu achadinho em segundos
              </h1>
              <p className="text-sm sm:text-[15px] text-white/78 leading-relaxed">
                Busque direto pelo número do vídeo ou nome do produto, ou entre na nossa vitrine completa de ofertas.
              </p>
            </div>

            {/* Social Links Row (Just like bio hub) */}
            <div className="flex items-center justify-center lg:justify-start gap-2.5 pt-1">
              <a
                href={CLUB_BRAND.instagramUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Instagram Clube de Achadinhos"
                className="w-11 h-11 rounded-xl bg-white/10 hover:bg-[#EE4D2D] border border-white/15 flex items-center justify-center text-white transition-colors"
              >
                <InstagramLogo weight="fill" className="w-5 h-5" />
              </a>
              <a
                href={CLUB_BRAND.whatsappGroupUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Grupo VIP WhatsApp Clube de Achadinhos"
                className="w-11 h-11 rounded-xl bg-white/10 hover:bg-[#00A650] border border-white/15 flex items-center justify-center text-white transition-colors"
              >
                <WhatsappLogo weight="fill" className="w-5 h-5" />
              </a>
              <button
                type="button"
                onClick={onEnterSite}
                aria-label="Entrar na Vitrine Completa do Site"
                className="h-11 px-4 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 inline-flex items-center gap-2 text-xs font-bold text-white transition-colors cursor-pointer"
              >
                <Storefront weight="duotone" className="w-4.5 h-4.5 text-[#FFE600]" />
                <span>Vitrine Completa</span>
              </button>
            </div>
          </div>

          {/* THE TWO PRIMARY ENTRY OPTIONS */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-3 max-w-xl mx-auto lg:mx-0">
            {/* Option 1: Enter Full Storefront Site */}
            <motion.button
              type="button"
              whileHover={{ y: -2 }}
              whileTap={{ scale: 0.98 }}
              onClick={onEnterSite}
              className="clube-sheen-btn w-full min-h-[56px] px-5 py-3.5 rounded-2xl flex items-center justify-between gap-3 text-left cursor-pointer"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-white/18 flex items-center justify-center shrink-0">
                  <Storefront weight="fill" className="w-5.5 h-5.5 text-[#FFE600]" />
                </div>
                <div className="min-w-0">
                  <span className="block font-display text-sm sm:text-base font-black text-white leading-tight">
                    Entrar no Nosso Site
                  </span>
                  <span className="block text-[11.5px] font-medium text-white/85 truncate">
                    Ver vitrine completa, ofertas relâmpago e categorias
                  </span>
                </div>
              </div>
              <ArrowRight weight="bold" className="w-5 h-5 text-white shrink-0" />
            </motion.button>

            {/* Option 2: Jump directly to Number / Name Search */}
            <motion.button
              type="button"
              whileHover={{ y: -2 }}
              whileTap={{ scale: 0.98 }}
              onClick={handleFocusSearch}
              className="w-full min-h-[56px] px-5 py-3.5 rounded-2xl bg-white/10 hover:bg-white/16 border border-white/18 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-[#FFE600] text-[#1A2138] flex items-center justify-center shrink-0">
                  <MagnifyingGlass weight="bold" className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <span className="block font-display text-sm sm:text-base font-black text-white leading-tight">
                    Procurar por Número ou Nome
                  </span>
                  <span className="block text-[11.5px] font-medium text-white/75 truncate">
                    Digite ex: 01, #017 ou o nome do achadinho
                  </span>
                </div>
              </div>
              <CaretRight weight="bold" className="w-5 h-5 text-[#FFE600] shrink-0" />
            </motion.button>
          </div>

          {/* Desktop Live Rotating Deal Spotlight Card */}
          {currentSpotlight && (
            <div className="hidden lg:block pt-1">
              <div className="rounded-2xl bg-white/[0.07] border border-white/14 p-3.5 backdrop-blur-md">
                <div className="flex items-center justify-between text-[11px] font-bold text-white/70 mb-2.5">
                  <span>Oferta passando agora na vitrine</span>
                  <span className="tabular-nums text-[#FFE600]">
                    {formatProductNumber(currentSpotlight.productNumber)}
                  </span>
                </div>
                <AnimatePresence mode="wait">
                  <motion.button
                    key={currentSpotlight.id}
                    type="button"
                    initial={{ opacity: 0, x: 14 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -14 }}
                    transition={{ duration: 0.28, ease: EASE_OUT }}
                    onClick={() => onOpenProduct(currentSpotlight, "hero_banner")}
                    className="w-full flex items-center gap-3.5 text-left group cursor-pointer"
                  >
                    <ProductThumb
                      src={currentSpotlight.image}
                      alt={currentSpotlight.shortTitle}
                      numberLabel={formatProductNumber(currentSpotlight.productNumber)}
                      className="w-16 h-16"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-bold text-white group-hover:text-[#FFE600] transition-colors line-clamp-2 leading-snug">
                        {currentSpotlight.title}
                      </p>
                      <div className="mt-1 flex items-center gap-2 text-xs tabular-nums">
                        {currentSpotlight.price > 0 && (
                          <strong className="text-[#FFE600] text-sm font-black">
                            {formatBRL(currentSpotlight.price)}
                          </strong>
                        )}
                        <span className="text-white/60">·</span>
                        <span className="text-white/75">{currentSpotlight.categoryLabel}</span>
                      </div>
                    </div>
                    <ArrowRight
                      weight="bold"
                      className="w-4.5 h-4.5 text-white/60 group-hover:text-[#FFE600] group-hover:translate-x-0.5 transition-all shrink-0"
                    />
                  </motion.button>
                </AnimatePresence>
              </div>
            </div>
          )}
        </motion.section>

        {/* RIGHT COLUMN: BIO-STYLE INSTANT SEARCH & NUMBERED PRODUCT LINKS */}
        <motion.section
          initial={{ opacity: 0, y: 22 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.48, delay: 0.06, ease: EASE_OUT }}
          className="lg:col-span-7 w-full max-w-2xl mx-auto lg:max-w-none"
        >
          <div className="rounded-[24px] bg-white/[0.96] text-ink shadow-2xl border border-white/60 p-4 sm:p-6 space-y-4">
            {/* Search Input (Bio-style prominent bar) */}
            <div className="space-y-3">
              <div className="relative">
                <MagnifyingGlass
                  weight="bold"
                  className="w-5 h-5 text-ink-muted absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none"
                />
                <input
                  ref={searchInputRef}
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Pesquisar pelo número (ex: 01, #017) ou nome do produto..."
                  aria-label="Pesquisar produto pelo número ou nome"
                  className="w-full min-h-[52px] pl-12 pr-11 py-3 rounded-2xl bg-[#F3F4F8] border border-line-strong/80 focus:bg-white focus:border-berry focus:ring-2 focus:ring-berry/20 focus:outline-none text-sm sm:text-[15px] font-semibold text-ink placeholder:text-ink-muted transition-all"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => setQuery("")}
                    aria-label="Limpar busca"
                    className="absolute right-3 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg hover:bg-line/70 flex items-center justify-center text-ink-muted hover:text-ink cursor-pointer"
                  >
                    <X weight="bold" className="w-4 h-4" />
                  </button>
                )}
              </div>

              {/* Interactive Category Filter Buttons */}
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                {activeCategories.map((cat) => {
                  const active = selectedCategory === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setSelectedCategory(cat.id)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                        active
                          ? "bg-ink text-[#FFE600]"
                          : "bg-[#F3F4F8] text-ink-secondary hover:text-ink hover:bg-line/70"
                      }`}
                    >
                      {cat.label} ({cat.count})
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Result Counter + Quick Hint */}
            <div className="flex items-center justify-between text-xs text-ink-muted px-0.5 tabular-nums">
              <span>
                {filteredProducts.length}{" "}
                {filteredProducts.length === 1 ? "achadinho encontrado" : "achadinhos listados"}
              </span>
              <span className="hidden sm:inline">
                Toque no item para ver detalhes ou clique na seta para ir à loja
              </span>
            </div>

            {/* Numbered Product List (Inspired directly by the user's screenshot!) */}
            <div className="space-y-2.5 lg:max-h-[62dvh] lg:overflow-y-auto lg:pr-1">
              {filteredProducts.length === 0 ? (
                <div className="rounded-2xl bg-[#F7F8FB] border border-line p-8 text-center space-y-3">
                  <p className="font-display text-base font-extrabold text-ink">
                    Nenhum produto encontrado para &ldquo;{query}&rdquo;
                  </p>
                  <p className="text-xs text-ink-secondary">
                    Tente buscar apenas o número (ex: 07, 17) ou limpe o filtro para ver toda a lista.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setQuery("");
                      setSelectedCategory("todos");
                    }}
                    className="px-4 py-2 rounded-xl bg-berry text-white text-xs font-extrabold cursor-pointer"
                  >
                    Mostrar todos os produtos
                  </button>
                </div>
              ) : (
                filteredProducts.map((product, index) => {
                  const numLabel = formatProductNumber(product.productNumber);
                  const safeUrl = /^https:\/\//i.test(product.affiliateUrl)
                    ? product.affiliateUrl
                    : "https://shopee.com.br";

                  return (
                    <motion.div
                      key={product.id}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{
                        duration: 0.24,
                        delay: Math.min(index * 0.025, 0.25),
                        ease: EASE_OUT,
                      }}
                      className="group rounded-2xl bg-white border border-line hover:border-berry/60 hover:shadow-md transition-all flex items-center gap-3 p-2.5 sm:p-3"
                    >
                      {/* Main clickable product row */}
                      <button
                        type="button"
                        onClick={() => onOpenProduct(product, "search_number")}
                        className="flex-1 min-w-0 flex items-center gap-3 text-left cursor-pointer"
                      >
                        <ProductThumb
                          src={product.image}
                          alt={product.shortTitle}
                          numberLabel={numLabel}
                          className="w-13 h-13 sm:w-14 sm:h-14"
                        />

                        <div className="min-w-0 flex-1">
                          <p className="text-[13.5px] sm:text-[14.5px] font-extrabold text-ink group-hover:text-berry transition-colors line-clamp-2 leading-snug">
                            <span className="font-promo text-sm sm:text-[15px] font-black text-berry mr-1.5 tabular-nums">
                              {numLabel}
                            </span>
                            <span>{product.title}</span>
                          </p>

                          <div className="mt-1 flex items-center gap-2 text-xs text-ink-muted tabular-nums flex-wrap">
                            {product.price > 0 && (
                              <strong className="text-ink font-extrabold">
                                {formatBRL(product.price)}
                              </strong>
                            )}
                            {product.price > 0 && <span aria-hidden="true">·</span>}
                            <span>{product.categoryLabel}</span>
                            <span aria-hidden="true">·</span>
                            <span>{product.platform}</span>
                          </div>
                        </div>
                      </button>

                      {/* Direct External Affiliate Shortcut */}
                      <a
                        href={safeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => onTrackBuyClick(product, "search_number")}
                        title={`Abrir ${numLabel} direto na ${product.platform}`}
                        aria-label={`Abrir ${product.shortTitle} direto na ${product.platform}`}
                        className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-[#FFF1ED] hover:bg-berry text-berry hover:text-white flex items-center justify-center transition-colors shrink-0"
                      >
                        <ArrowSquareOut weight="bold" className="w-4.5 h-4.5" />
                      </a>
                    </motion.div>
                  );
                })
              )}
            </div>

            {/* Bottom Storefront CTA inside list footer */}
            <div className="pt-2 border-t border-line flex flex-col sm:flex-row items-center justify-between gap-2.5">
              <p className="text-xs text-ink-secondary font-medium">
                Quer ver cupons, ofertas relâmpago e vitrine completa?
              </p>
              <button
                type="button"
                onClick={onEnterSite}
                className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-ink hover:bg-berry text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Storefront weight="fill" className="w-4 h-4 text-[#FFE600]" />
                <span>Abrir Vitrine Completa</span>
                <ArrowRight weight="bold" className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </motion.section>
      </main>
    </div>
  );
}
