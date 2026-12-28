import React, { useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowCounterClockwise,
  ArrowUpRight,
  CaretLeft,
  CaretRight,
  SealCheck,
  Star,
} from "@phosphor-icons/react";
import {
  type AchadinhoProduct,
  type CategoryId,
  formatBRL,
  formatProductNumber,
  formatProductPrice,
} from "../data/achadinhosCatalog";

interface AmazonMotionShowcaseProps {
  products: AchadinhoProduct[];
  onSelectProduct: (product: AchadinhoProduct) => void;
  onOpenCategory: (category: CategoryId) => void;
}

const EASE_EDITORIAL = [0.22, 1, 0.36, 1] as const;
const SPRING_CARD = { type: "spring" as const, stiffness: 320, damping: 26 };

function splitBRL(value: number): { reais: string; centavos: string } {
  const fixed = Math.max(0, value).toFixed(2);
  const [reaisRaw, centavos] = fixed.split(".");
  return {
    reais: Number(reaisRaw).toLocaleString("pt-BR"),
    centavos,
  };
}

export function AmazonMotionShowcase({
  products,
  onSelectProduct,
  onOpenCategory,
}: AmazonMotionShowcaseProps) {
  const posterTrackRef = useRef<HTMLDivElement>(null);
  const stripTrackRef = useRef<HTMLDivElement>(null);

  const [spotlightStepA, setSpotlightStepA] = useState(0);
  const [spotlightStepB, setSpotlightStepB] = useState(0);
  const [spotlightStepC, setSpotlightStepC] = useState(0);

  // Curate real registered product buckets for each Amazon-inspired editorial motion card
  const curated = useMemo(() => {
    const valid = products.filter((p) => Boolean(p.image));
    const byDiscount = [...valid].sort(
      (a, b) => (b.discountPercent || 0) - (a.discountPercent || 0)
    );
    const bySales = [...valid].sort((a, b) => (b.soldCount || 0) - (a.soldCount || 0));
    const under65 = valid
      .filter((p) => p.price > 0 && p.price <= 65)
      .sort((a, b) => a.price - b.price);

    const casaItems = valid.filter((p) => p.category === "casa");
    const techItems = valid.filter(
      (p) => p.category === "tech" || p.category === "beleza"
    );

    const poolA = byDiscount.slice(0, 6);
    const quadA = bySales.slice(0, 4);
    const poolB = (casaItems.length >= 2 ? casaItems : byDiscount).slice(0, 5);
    const quadB = (
      casaItems.length >= 4
        ? casaItems.slice(0, 4)
        : techItems.length >= 4
        ? techItems.slice(0, 4)
        : valid.slice(4, 8)
    );
    const poolC = (under65.length >= 2 ? under65 : byDiscount.slice(2)).slice(0, 6);
    const bestSellersStrip = bySales.slice(0, 12);

    return {
      poolA: poolA.length > 0 ? poolA : valid.slice(0, 3),
      quadA: quadA.length > 0 ? quadA : valid.slice(0, 4),
      poolB: poolB.length > 0 ? poolB : valid.slice(0, 3),
      quadB: quadB.length > 0 ? quadB : valid.slice(0, 4),
      poolC: poolC.length > 0 ? poolC : valid.slice(0, 3),
      bestSellersStrip,
    };
  }, [products]);

  if (products.length === 0) return null;

  const activeA =
    curated.poolA[spotlightStepA % Math.max(1, curated.poolA.length)] ?? products[0];
  const activeB =
    curated.poolB[spotlightStepB % Math.max(1, curated.poolB.length)] ?? products[0];
  const activeC =
    curated.poolC[spotlightStepC % Math.max(1, curated.poolC.length)] ?? products[0];

  const scrollTrack = (
    ref: React.RefObject<HTMLDivElement | null>,
    direction: -1 | 1
  ) => {
    const el = ref.current;
    if (!el) return;
    const distance = Math.max(280, Math.round(el.clientWidth * 0.72));
    el.scrollBy({ left: direction * distance, behavior: "smooth" });
  };

  return (
    <section
      aria-label="Vitrine Editorial em Movimento"
      className="space-y-5"
    >
      {/* PART 1: AMAZON-INSPIRED TALL VERTICAL MOTION EDITORIAL CARDS */}
      <div className="relative">
        <div className="flex items-end justify-between gap-3 mb-3 px-0.5">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-berry">
              Curadoria Editorial
            </p>
            <h2 className="font-display text-[20px] sm:text-[23px] font-bold text-ink tracking-tight leading-tight mt-0.5">
              Destaques selecionados para você
            </h2>
          </div>

          <div className="hidden sm:flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => scrollTrack(posterTrackRef, -1)}
              aria-label="Voltar cartões editoriais"
              className="w-9 h-9 rounded-full bg-white border border-line hover:border-ink/30 shadow-xs flex items-center justify-center text-ink hover:text-berry transition-colors cursor-pointer"
            >
              <CaretLeft weight="bold" className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => scrollTrack(posterTrackRef, 1)}
              aria-label="Avançar cartões editoriais"
              className="w-9 h-9 rounded-full bg-white border border-line hover:border-ink/30 shadow-xs flex items-center justify-center text-ink hover:text-berry transition-colors cursor-pointer"
            >
              <CaretRight weight="bold" className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Horizontal Snap Carousel of 5 Tall Motion Poster Cards */}
        <div className="relative group/track">
          <div
            ref={posterTrackRef}
            className="flex gap-3 sm:gap-3.5 overflow-x-auto snap-x snap-mandatory no-scrollbar pb-2 -mx-1 px-1"
          >
            {/* CARD 1 — Tall Sun-Citrus Spotlight Poster (with interactive flip/cycle) */}
            <motion.article
              initial={{ opacity: 0, y: 24 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ duration: 0.45, ease: EASE_EDITORIAL }}
              whileHover={{ y: -6, transition: SPRING_CARD }}
              className="snap-start shrink-0 w-[256px] sm:w-[272px] h-[412px] sm:h-[432px] rounded-[22px] overflow-hidden relative flex flex-col justify-between p-4.5 shadow-[0_14px_34px_-16px_rgba(26,33,56,0.28)] border border-black/5"
              style={{
                background:
                  "linear-gradient(165deg, #F6E65C 0%, #E7DC4A 54%, #F2C97D 100%)",
              }}
            >
              <div className="relative z-10">
                <p className="text-[12px] font-bold tracking-tight text-[#1A2138]/80">
                  Festival de Ofertas
                </p>
                <h3 className="mt-1 font-display text-[25px] sm:text-[27px] font-extrabold text-[#1A2138] leading-[1.06] tracking-[-0.03em]">
                  Até {Math.max(40, activeA.discountPercent || 65)}% off em achados
                </h3>
                <div className="mt-2.5 flex items-center gap-1.5 flex-wrap">
                  <span className="px-2.5 py-1 rounded-md bg-[#1A2138] text-[#FFE600] text-[11px] font-bold">
                    Link oficial
                  </span>
                  <span className="px-2.5 py-1 rounded-md bg-white/90 text-[#1A2138] text-[11px] font-bold">
                    {formatProductNumber(activeA.productNumber)}
                  </span>
                </div>
              </div>

              {/* Animated Floating Product Visual */}
              <div className="relative flex-1 flex items-center justify-center my-2">
                <AnimatePresence mode="wait">
                  <motion.button
                    key={activeA.id}
                    type="button"
                    onClick={() => onSelectProduct(activeA)}
                    initial={{ opacity: 0, scale: 0.88, y: 14, rotate: -3 }}
                    animate={{ opacity: 1, scale: 1, y: 0, rotate: 0 }}
                    exit={{ opacity: 0, scale: 0.9, y: -12, rotate: 3 }}
                    transition={{ type: "spring", stiffness: 300, damping: 24 }}
                    whileHover={{ scale: 1.05, y: -4 }}
                    whileTap={{ scale: 0.97 }}
                    className="relative w-44 h-44 sm:w-48 sm:h-48 rounded-[20px] bg-white p-2 shadow-[0_18px_36px_-10px_rgba(26,33,56,0.3)] cursor-pointer group"
                  >
                    <img
                      src={activeA.image}
                      alt={activeA.shortTitle}
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover rounded-[14px]"
                    />
                    {activeA.price > 0 && (
                      <span className="absolute -bottom-2.5 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full bg-[#1A2138] text-white text-[12px] font-extrabold whitespace-nowrap shadow-md tabular-nums">
                        {formatBRL(activeA.price)}
                      </span>
                    )}
                  </motion.button>
                </AnimatePresence>
              </div>

              {/* Bottom Bar: Interactive Cycle Button (Amazon-style corner icon) + Product Name */}
              <div className="relative z-10 flex items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setSpotlightStepA((s) => s + 1)}
                  aria-label="Trocar produto em destaque"
                  title="Ver outra oferta neste card"
                  className="w-8 h-8 rounded-full bg-[#1A2138] hover:bg-berry text-white flex items-center justify-center shadow-sm transition-colors cursor-pointer shrink-0"
                >
                  <ArrowCounterClockwise weight="bold" className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onSelectProduct(activeA)}
                  className="flex-1 min-w-0 text-right inline-flex items-center justify-end gap-1 text-[12px] font-bold text-[#1A2138] hover:text-berry transition-colors cursor-pointer"
                >
                  <span className="truncate">{activeA.shortTitle}</span>
                  <ArrowUpRight weight="bold" className="w-3.5 h-3.5 shrink-0" />
                </button>
              </div>
            </motion.article>

            {/* CARD 2 — Amazon 2x2 Mini-Grid Editorial Card (Sage Botanical Surface) */}
            <motion.article
              initial={{ opacity: 0, y: 24 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ duration: 0.45, delay: 0.06, ease: EASE_EDITORIAL }}
              whileHover={{ y: -6, transition: SPRING_CARD }}
              className="snap-start shrink-0 w-[264px] sm:w-[280px] h-[412px] sm:h-[432px] rounded-[22px] overflow-hidden relative flex flex-col justify-between p-4.5 shadow-[0_14px_34px_-16px_rgba(26,33,56,0.24)] border border-black/5"
              style={{
                background:
                  "linear-gradient(175deg, #D5E2CF 0%, #B8CCA8 48%, #9EB893 100%)",
              }}
            >
              <div>
                <button
                  type="button"
                  onClick={() => onOpenCategory("todos")}
                  className="text-left group cursor-pointer"
                >
                  <h3 className="font-display text-[23px] sm:text-[25px] font-extrabold text-[#162119] leading-[1.08] tracking-[-0.03em] group-hover:text-berry transition-colors">
                    Achadinhos em alta hoje
                  </h3>
                  <p className="mt-1 text-[12.5px] font-medium text-[#162119]/75">
                    Os 4 produtos mais buscados da vitrine
                  </p>
                </button>
              </div>

              {/* 2x2 Crisp White Product Tiles (Iconic Amazon Quad Layout) */}
              <div className="grid grid-cols-2 gap-2.5 my-2">
                {curated.quadA.map((item) => (
                  <motion.button
                    key={item.id}
                    type="button"
                    whileHover={{ scale: 1.04, y: -2 }}
                    whileTap={{ scale: 0.96 }}
                    transition={SPRING_CARD}
                    onClick={() => onSelectProduct(item)}
                    className="group relative rounded-[16px] bg-white p-2 shadow-sm hover:shadow-md transition-shadow flex flex-col items-center text-left cursor-pointer"
                  >
                    <div className="relative w-full aspect-square rounded-[11px] overflow-hidden bg-[#F6F6F6]">
                      <img
                        src={item.image}
                        alt={item.shortTitle}
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover group-hover:scale-106 transition-transform duration-300"
                      />
                      {item.price > 0 && item.discountPercent > 0 && (
                        <span className="absolute top-1 right-1 px-1.5 py-0.5 rounded bg-[#FFE600] text-[#1A2138] text-[9.5px] font-extrabold leading-none">
                          -{item.discountPercent}%
                        </span>
                      )}
                    </div>
                    <div className="w-full mt-1.5 px-0.5 flex items-baseline justify-between gap-1 tabular-nums">
                      <span className="text-[11px] font-extrabold text-ink truncate">
                        {item.price > 0 ? formatBRL(item.price) : "Ver oferta"}
                      </span>
                      <span className="text-[9.5px] font-bold text-ink-muted shrink-0">
                        {formatProductNumber(item.productNumber)}
                      </span>
                    </div>
                  </motion.button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => onOpenCategory("todos")}
                className="inline-flex items-center justify-between px-3 py-1.5 rounded-xl bg-white/75 hover:bg-white text-[12px] font-bold text-[#162119] transition-colors cursor-pointer"
              >
                <span>Explorar todos os achados</span>
                <CaretRight weight="bold" className="w-3.5 h-3.5" />
              </button>
            </motion.article>

            {/* CARD 3 — Tall Warm Sand / Champagne Minimalist Showcase (Amazon Kindle-inspired) */}
            <motion.article
              initial={{ opacity: 0, y: 24 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ duration: 0.45, delay: 0.12, ease: EASE_EDITORIAL }}
              whileHover={{ y: -6, transition: SPRING_CARD }}
              className="snap-start shrink-0 w-[256px] sm:w-[272px] h-[412px] sm:h-[432px] rounded-[22px] overflow-hidden relative flex flex-col justify-between p-4.5 shadow-[0_14px_34px_-16px_rgba(26,33,56,0.24)] border border-black/5"
              style={{
                background:
                  "linear-gradient(170deg, #E8E3DB 0%, #D9D2C7 58%, #C9BFB2 100%)",
              }}
            >
              <div>
                <h3 className="font-display text-[25px] sm:text-[27px] font-extrabold text-[#1E1C1A] leading-[1.06] tracking-[-0.03em]">
                  Escolha da curadoria
                </h3>
                <div className="mt-2 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#1E1C1A] text-white text-[11px] font-bold">
                  <SealCheck weight="fill" className="w-3.5 h-3.5 text-[#FFE600]" />
                  <span>Preço conferido na loja</span>
                </div>
              </div>

              <div className="relative flex-1 flex items-center justify-center my-2">
                <AnimatePresence mode="wait">
                  <motion.button
                    key={activeB.id}
                    type="button"
                    onClick={() => onSelectProduct(activeB)}
                    initial={{ opacity: 0, scale: 0.9, y: 12 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.9, y: -12 }}
                    transition={{ type: "spring", stiffness: 290, damping: 24 }}
                    whileHover={{ scale: 1.04, y: -4 }}
                    whileTap={{ scale: 0.97 }}
                    className="relative w-44 h-52 sm:w-48 sm:h-56 rounded-[20px] bg-white p-2.5 shadow-[0_22px_38px_-14px_rgba(30,28,26,0.34)] flex flex-col justify-between cursor-pointer"
                  >
                    <div className="w-full h-36 sm:h-40 rounded-[13px] overflow-hidden bg-[#F7F6F4]">
                      <img
                        src={activeB.image}
                        alt={activeB.shortTitle}
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="pt-1.5 text-left">
                      <p className="text-[11px] font-bold text-ink line-clamp-1">
                        {activeB.shortTitle}
                      </p>
                      <div className="flex items-baseline justify-between gap-1 tabular-nums">
                        <span className="text-[14px] font-extrabold text-berry">
                          {formatProductPrice(activeB.price, activeB.platform)}
                        </span>
                        {activeB.discountPercent > 0 && (
                          <span className="text-[10.5px] font-bold text-deal-green">
                            -{activeB.discountPercent}%
                          </span>
                        )}
                      </div>
                    </div>
                  </motion.button>
                </AnimatePresence>
              </div>

              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setSpotlightStepB((s) => s + 1)}
                  aria-label="Alternar destaque da curadoria"
                  className="w-8 h-8 rounded-full bg-[#1E1C1A] hover:bg-berry text-white flex items-center justify-center shadow-sm transition-colors cursor-pointer shrink-0"
                >
                  <ArrowCounterClockwise weight="bold" className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onSelectProduct(activeB)}
                  className="inline-flex items-center gap-1 text-[12px] font-bold text-[#1E1C1A] hover:text-berry transition-colors cursor-pointer"
                >
                  <span>Abrir detalhes</span>
                  <ArrowUpRight weight="bold" className="w-3.5 h-3.5" />
                </button>
              </div>
            </motion.article>

            {/* CARD 4 — Amazon 2x2 Mini-Grid Editorial Card (Warm Ember Peach Surface) */}
            <motion.article
              initial={{ opacity: 0, y: 24 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ duration: 0.45, delay: 0.18, ease: EASE_EDITORIAL }}
              whileHover={{ y: -6, transition: SPRING_CARD }}
              className="snap-start shrink-0 w-[264px] sm:w-[280px] h-[412px] sm:h-[432px] rounded-[22px] overflow-hidden relative flex flex-col justify-between p-4.5 shadow-[0_14px_34px_-16px_rgba(238,77,45,0.28)] border border-black/5"
              style={{
                background:
                  "linear-gradient(170deg, #FFE4D9 0%, #FFCBB7 55%, #F8AD93 100%)",
              }}
            >
              <div>
                <button
                  type="button"
                  onClick={() => onOpenCategory("casa")}
                  className="text-left group cursor-pointer"
                >
                  <h3 className="font-display text-[23px] sm:text-[25px] font-extrabold text-[#2B1610] leading-[1.08] tracking-[-0.03em] group-hover:text-berry transition-colors">
                    Casa & Utilidades
                  </h3>
                  <p className="mt-1 text-[12.5px] font-medium text-[#2B1610]/75">
                    Itens práticos com desconto real hoje
                  </p>
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2.5 my-2">
                {curated.quadB.map((item) => (
                  <motion.button
                    key={item.id}
                    type="button"
                    whileHover={{ scale: 1.04, y: -2 }}
                    whileTap={{ scale: 0.96 }}
                    transition={SPRING_CARD}
                    onClick={() => onSelectProduct(item)}
                    className="group relative rounded-[16px] bg-white p-2 shadow-sm hover:shadow-md transition-shadow flex flex-col items-center text-left cursor-pointer"
                  >
                    <div className="relative w-full aspect-square rounded-[11px] overflow-hidden bg-[#F7F6F5]">
                      <img
                        src={item.image}
                        alt={item.shortTitle}
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover group-hover:scale-106 transition-transform duration-300"
                      />
                      <span className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-ink/85 text-[#FFE600] text-[9px] font-extrabold leading-none tabular-nums">
                        {formatProductNumber(item.productNumber)}
                      </span>
                    </div>
                    <p className="w-full mt-1.5 px-0.5 text-[11px] font-extrabold text-berry truncate tabular-nums">
                      {item.price > 0 ? formatBRL(item.price) : "Ver oferta"}
                    </p>
                  </motion.button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => onOpenCategory("casa")}
                className="inline-flex items-center justify-between px-3 py-1.5 rounded-xl bg-white/80 hover:bg-white text-[12px] font-bold text-[#2B1610] transition-colors cursor-pointer"
              >
                <span>Ver toda linha Casa</span>
                <CaretRight weight="bold" className="w-3.5 h-3.5" />
              </button>
            </motion.article>

            {/* CARD 5 — Tall Midnight Obsidian & Gold Budget Spotlight */}
            <motion.article
              initial={{ opacity: 0, y: 24 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ duration: 0.45, delay: 0.24, ease: EASE_EDITORIAL }}
              whileHover={{ y: -6, transition: SPRING_CARD }}
              className="snap-start shrink-0 w-[256px] sm:w-[272px] h-[412px] sm:h-[432px] rounded-[22px] overflow-hidden relative flex flex-col justify-between p-4.5 shadow-[0_14px_34px_-16px_rgba(15,18,28,0.45)] border border-white/10 text-white"
              style={{
                background:
                  "linear-gradient(168deg, #1B2032 0%, #121624 58%, #281B18 100%)",
              }}
            >
              <div>
                <p className="text-[11.5px] font-bold uppercase tracking-[0.12em] text-[#FFE600]">
                  Economia Inteligente
                </p>
                <h3 className="mt-1 font-display text-[25px] sm:text-[27px] font-extrabold text-white leading-[1.06] tracking-[-0.03em]">
                  Baratinhos de arrasar
                </h3>
                <p className="mt-1.5 text-[12px] text-white/70">
                  Achadinhos selecionados que cabem no bolso
                </p>
              </div>

              <div className="relative flex-1 flex items-center justify-center my-2">
                <AnimatePresence mode="wait">
                  <motion.button
                    key={activeC.id}
                    type="button"
                    onClick={() => onSelectProduct(activeC)}
                    initial={{ opacity: 0, scale: 0.88, y: 12 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.9, y: -12 }}
                    transition={{ type: "spring", stiffness: 310, damping: 24 }}
                    whileHover={{ scale: 1.05, y: -4 }}
                    whileTap={{ scale: 0.97 }}
                    className="relative w-44 h-44 sm:w-48 sm:h-48 rounded-[20px] bg-white p-2 shadow-[0_20px_40px_rgba(0,0,0,0.45)] cursor-pointer"
                  >
                    <img
                      src={activeC.image}
                      alt={activeC.shortTitle}
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover rounded-[14px]"
                    />
                    {activeC.price > 0 && (
                      <span className="absolute -bottom-2.5 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full bg-[#FFE600] text-[#1A2138] text-[12.5px] font-black whitespace-nowrap shadow-lg tabular-nums">
                        {formatBRL(activeC.price)}
                      </span>
                    )}
                  </motion.button>
                </AnimatePresence>
              </div>

              <div className="flex items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setSpotlightStepC((s) => s + 1)}
                  aria-label="Ver próximo baratinho"
                  className="w-8 h-8 rounded-full bg-white/15 hover:bg-[#FFE600] hover:text-[#1A2138] text-white flex items-center justify-center transition-colors cursor-pointer shrink-0"
                >
                  <ArrowCounterClockwise weight="bold" className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onSelectProduct(activeC)}
                  className="flex-1 min-w-0 text-right inline-flex items-center justify-end gap-1 text-[12px] font-bold text-[#FFE600] hover:text-white transition-colors cursor-pointer"
                >
                  <span className="truncate">{activeC.shortTitle}</span>
                  <ArrowUpRight weight="bold" className="w-3.5 h-3.5 shrink-0" />
                </button>
              </div>
            </motion.article>
          </div>
        </div>
      </div>

      {/* PART 2: AMAZON-STYLE HORIZONTAL BEST-SELLERS STRIP WITH SUPERSCRIPT PRICES */}
      {curated.bestSellersStrip.length > 0 && (
        <div className="bg-white rounded-2xl border border-line/80 shadow-xs p-4 sm:p-5">
          <div className="flex items-center justify-between gap-3 mb-3.5">
            <button
              type="button"
              onClick={() => onOpenCategory("todos")}
              className="inline-flex items-center gap-1.5 group cursor-pointer text-left"
            >
              <h3 className="font-display text-[17px] sm:text-[20px] font-bold text-ink group-hover:text-berry transition-colors">
                Mais vendidos no Clube
              </h3>
              <CaretRight
                weight="bold"
                className="w-4 h-4 text-ink-muted group-hover:text-berry group-hover:translate-x-0.5 transition-all"
              />
            </button>

            <div className="hidden sm:flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => scrollTrack(stripTrackRef, -1)}
                aria-label="Voltar mais vendidos"
                className="w-8 h-8 rounded-full bg-canvas hover:bg-berry hover:text-white flex items-center justify-center text-ink transition-colors cursor-pointer"
              >
                <CaretLeft weight="bold" className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => scrollTrack(stripTrackRef, 1)}
                aria-label="Avançar mais vendidos"
                className="w-8 h-8 rounded-full bg-canvas hover:bg-berry hover:text-white flex items-center justify-center text-ink transition-colors cursor-pointer"
              >
                <CaretRight weight="bold" className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div
            ref={stripTrackRef}
            className="flex gap-3 overflow-x-auto snap-x snap-mandatory no-scrollbar pb-1"
          >
            {curated.bestSellersStrip.map((item, idx) => {
              const split = splitBRL(item.price);
              return (
                <motion.button
                  key={item.id}
                  type="button"
                  initial={{ opacity: 0, y: 12 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ delay: Math.min(idx * 0.035, 0.25), duration: 0.35 }}
                  whileHover={{ y: -4, transition: SPRING_CARD }}
                  whileTap={{ scale: 0.98 }}
                  onClick={() => onSelectProduct(item)}
                  className="snap-start shrink-0 w-[150px] sm:w-[168px] text-left group cursor-pointer flex flex-col"
                >
                  <div className="relative w-full aspect-square rounded-2xl bg-[#F6F6F7] border border-line/60 overflow-hidden p-2 group-hover:border-berry/45 transition-colors">
                    <img
                      src={item.image}
                      alt={item.shortTitle}
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover rounded-xl group-hover:scale-105 transition-transform duration-300"
                    />
                    <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded bg-ink/85 text-[#FFE600] font-promo text-[10px] font-bold leading-none tabular-nums">
                      {formatProductNumber(item.productNumber)}
                    </span>
                  </div>

                  <p className="mt-2 text-[12.5px] font-semibold text-ink group-hover:text-berry line-clamp-1 leading-snug transition-colors">
                    {item.shortTitle}
                  </p>

                  {/* Amazon-style compact rating row */}
                  <div className="mt-0.5 flex items-center gap-1 text-[11px] text-ink-muted tabular-nums">
                    <span className="font-semibold text-ink">
                      {item.rating.toFixed(1).replace(".", ",")}
                    </span>
                    <div className="flex items-center text-[#F59E0B]">
                      {Array.from({ length: 5 }).map((_, i) => (
                        <Star key={i} weight="fill" className="w-2.5 h-2.5" />
                      ))}
                    </div>
                    <span className="text-[10.5px] truncate">
                      ({item.reviewCountLabel})
                    </span>
                  </div>

                  {/* Signature Amazon Split Superscript Price */}
                  {item.price > 0 ? (
                    <div className="mt-1 flex items-baseline gap-1.5 flex-wrap tabular-nums">
                      <span className="font-promo text-[17px] font-bold text-ink leading-none">
                        <span className="text-[11px] font-semibold mr-0.5">R$</span>
                        {split.reais}
                        <sup className="text-[10.5px] font-bold ml-0.5">
                          {split.centavos}
                        </sup>
                      </span>
                      {item.originalPrice > item.price && (
                        <span className="text-[11px] text-ink-muted line-through">
                          {formatBRL(item.originalPrice)}
                        </span>
                      )}
                    </div>
                  ) : (
                    <p className="mt-1 text-[12px] font-bold text-berry">
                      {formatProductPrice(0, item.platform)}
                    </p>
                  )}

                  <p className="mt-0.5 text-[10.5px] font-medium text-ink-muted line-clamp-1">
                    Link oficial · {item.platform}
                  </p>
                </motion.button>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
