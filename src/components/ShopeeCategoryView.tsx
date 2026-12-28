import React, { useMemo, useState } from "react";
import { motion } from "motion/react";
import {
  ArrowLeft,
  ArrowSquareOut,
  CaretRight as ChevronRight,
  Funnel as Filter,
  Heart,
  Lightning as Zap,
  MapPin,
  Play,
  Star,
  Storefront as Store,
} from "@phosphor-icons/react";
import {
  ACHADINHOS_PRODUCTS,
  CATEGORY_TILES,
  OFFICIAL_STORES,
  type AchadinhoProduct,
  type CategoryId,
  type StorePlatform,
  formatBRL,
  formatProductNumber,
  formatProductPrice,
  matchesProductSearch,
} from "../data/achadinhosCatalog";
import type { ClickSource } from "../firebase";

type CategorySort = "popular" | "recent" | "featured" | "price_asc" | "price_desc";

interface ShopeeCategoryViewProps {
  catalogProducts?: AchadinhoProduct[];
  initialCategory: CategoryId;
  initialStoreSlug: string | null;
  searchQuery: string;
  savedIds: Set<string>;
  onBackHome: () => void;
  onChangeCategory: (cat: CategoryId) => void;
  onSelectStore: (slug: string | null) => void;
  onSelectProduct: (product: AchadinhoProduct) => void;
  onToggleSave: (product: AchadinhoProduct) => void;
  onTrackBuyClick?: (product: AchadinhoProduct, source: ClickSource) => void;
}

const SHIPPING_STATES = ["São Paulo", "Bahia", "Minas Gerais", "Paraná", "Santa Catarina"];

export function ShopeeCategoryView({
  catalogProducts = ACHADINHOS_PRODUCTS,
  initialCategory,
  initialStoreSlug,
  searchQuery,
  savedIds,
  onBackHome,
  onChangeCategory,
  onSelectStore,
  onSelectProduct,
  onToggleSave,
  onTrackBuyClick,
}: ShopeeCategoryViewProps) {
  const [sortBy, setSortBy] = useState<CategorySort>("popular");
  const [selectedStates, setSelectedStates] = useState<string[]>([]);
  const [selectedPlatform, setSelectedPlatform] = useState<StorePlatform | null>(null);
  const [onlyFull, setOnlyFull] = useState(false);
  const [onlyOfficial, setOnlyOfficial] = useState(false);
  const [minInput, setMinInput] = useState("");
  const [maxInput, setMaxInput] = useState("");
  const [appliedMin, setAppliedMin] = useState<number | null>(null);
  const [appliedMax, setAppliedMax] = useState<number | null>(null);

  const activeCategoryMeta = CATEGORY_TILES.find((c) => c.id === initialCategory);
  const activeStoreMeta = OFFICIAL_STORES.find((s) => s.slug === initialStoreSlug);

  const toggleState = (st: string) => {
    setSelectedStates((prev) =>
      prev.includes(st) ? prev.filter((item) => item !== st) : [...prev, st]
    );
  };

  const applyPriceRange = (e: React.FormEvent) => {
    e.preventDefault();
    const minVal = minInput.trim() !== "" ? Number(minInput.replace(",", ".")) : null;
    const maxVal = maxInput.trim() !== "" ? Number(maxInput.replace(",", ".")) : null;
    setAppliedMin(Number.isFinite(minVal) ? minVal : null);
    setAppliedMax(Number.isFinite(maxVal) ? maxVal : null);
  };

  const resetFilters = () => {
    onChangeCategory("todos");
    onSelectStore(null);
    setSelectedStates([]);
    setSelectedPlatform(null);
    setOnlyFull(false);
    setOnlyOfficial(false);
    setMinInput("");
    setMaxInput("");
    setAppliedMin(null);
    setAppliedMax(null);
    setSortBy("popular");
  };

  const products = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    const filtered = catalogProducts.filter((p) => {
      if (initialCategory !== "todos" && p.category !== initialCategory) return false;
      if (initialStoreSlug && p.storeSlug !== initialStoreSlug) return false;
      if (selectedPlatform && p.platform !== selectedPlatform) return false;
      if (selectedStates.length > 0 && !selectedStates.includes(p.shippingState)) return false;
      if (onlyFull && !p.isFullDelivery) return false;
      if (onlyOfficial && p.storeBadge !== "Loja Oficial") return false;
      if ((appliedMin !== null || appliedMax !== null) && p.price <= 0) return false;
      if (appliedMin !== null && p.price < appliedMin) return false;
      if (appliedMax !== null && p.price > appliedMax) return false;
      if (q && !matchesProductSearch(p, q)) {
        return false;
      }
      return true;
    });

    const list = [...filtered];
    if (sortBy === "popular") {
      list.sort((a, b) => b.soldCount - a.soldCount);
    } else if (sortBy === "featured") {
      list.sort((a, b) => b.discountPercent - a.discountPercent);
    } else if (sortBy === "price_asc") {
      list.sort((a, b) => {
        const pa = a.price > 0 ? a.price : Number.POSITIVE_INFINITY;
        const pb = b.price > 0 ? b.price : Number.POSITIVE_INFINITY;
        return pa - pb;
      });
    } else if (sortBy === "price_desc") {
      list.sort((a, b) => b.price - a.price);
    }
    return list;
  }, [
    catalogProducts,
    initialCategory,
    initialStoreSlug,
    searchQuery,
    selectedPlatform,
    selectedStates,
    onlyFull,
    onlyOfficial,
    appliedMin,
    appliedMax,
    sortBy,
  ]);

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28 }}
      className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 pt-4 pb-16 space-y-5"
    >
      {/* Top Breadcrumb + Back */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-secondary">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onBackHome}
            className="text-berry font-semibold hover:underline cursor-pointer"
          >
            Início
          </button>
          <ChevronRight className="w-3.5 h-3.5 text-ink-muted" />
          <span className="font-bold text-ink">
            {activeStoreMeta
              ? `Loja: ${activeStoreMeta.name}`
              : activeCategoryMeta
                ? activeCategoryMeta.label
                : "Todas as Categorias"}
          </span>
        </div>

        <button
          type="button"
          onClick={onBackHome}
          className="inline-flex items-center gap-1 font-bold text-ink hover:text-berry cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Voltar para a Home</span>
        </button>
      </div>

      {/* LOJAS OFICIAIS 2-Row Logo Grid (Exact Screenshot 3 Top!) */}
      <section className="rounded-2xl bg-white border border-line p-4 sm:p-5 shadow-xs">
        <div className="flex items-center justify-between gap-3 pb-3.5 border-b border-line">
          <span className="text-xs sm:text-sm font-extrabold uppercase tracking-wider text-berry">
            Lojas Oficiais & Verificadas
          </span>
          {initialStoreSlug && (
            <button
              type="button"
              onClick={() => onSelectStore(null)}
              className="text-xs font-bold text-berry hover:underline cursor-pointer"
            >
              Ver todas as lojas
            </button>
          )}
        </div>

        <div className="mt-3.5 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2.5">
          {OFFICIAL_STORES.map((store) => {
            const active = initialStoreSlug === store.slug;
            return (
              <button
                key={store.slug}
                type="button"
                onClick={() => onSelectStore(active ? null : store.slug)}
                className={`p-3 rounded-xl border text-left transition-all cursor-pointer flex items-center gap-2.5 ${
                  active
                    ? "bg-berry-soft border-berry shadow-xs"
                    : "bg-surface-subtle/60 border-line hover:bg-white hover:border-berry/40"
                }`}
              >
                <span
                  className="w-8 h-8 rounded-lg text-white font-display text-xs font-extrabold flex items-center justify-center shrink-0"
                  style={{ backgroundColor: store.accent }}
                >
                  {store.name.slice(0, 2).toUpperCase()}
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-extrabold text-ink truncate">
                    {store.name}
                  </p>
                  <p className="text-[10px] text-ink-muted truncate">
                    {store.tagline}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Main 2-Column Shopee Category Layout: Left Sidebar Filters + Right Sort & 5-Col Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* LEFT SIDEBAR (Exact Screenshot 3!) */}
        <aside className="lg:col-span-3 xl:col-span-2 rounded-2xl bg-white border border-line p-4 shadow-xs space-y-5">
          {/* Todas As Categorias */}
          <div className="space-y-2.5">
            <h2 className="font-display text-sm font-extrabold text-ink pb-2 border-b border-line flex items-center gap-1.5">
              <Store className="w-4 h-4 text-berry" />
              <span>Todas As Categorias</span>
            </h2>
            <ul className="space-y-1 text-xs">
              <li>
                <button
                  type="button"
                  onClick={() => onChangeCategory("todos")}
                  className={`w-full text-left py-1.5 px-2 rounded-lg transition-colors cursor-pointer ${
                    initialCategory === "todos"
                      ? "font-extrabold text-berry bg-berry-soft"
                      : "text-ink-secondary hover:text-ink"
                  }`}
                >
                  {initialCategory === "todos" ? "▸ " : ""}Todas as ofertas
                </button>
              </li>
              {CATEGORY_TILES.map((cat) => {
                const active = initialCategory === cat.id;
                return (
                  <li key={cat.id}>
                    <button
                      type="button"
                      onClick={() => onChangeCategory(cat.id)}
                      className={`w-full text-left py-1.5 px-2 rounded-lg transition-colors cursor-pointer ${
                        active
                          ? "font-extrabold text-berry bg-berry-soft"
                          : "text-ink-secondary hover:text-ink"
                      }`}
                    >
                      {active ? "▸ " : ""}
                      {cat.label}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>

          {/* FILTROS */}
          <div className="space-y-4 pt-3 border-t border-line">
            <h3 className="font-display text-xs font-extrabold uppercase tracking-wider text-ink flex items-center gap-1.5">
              <Filter className="w-3.5 h-3.5 text-berry" />
              <span>Filtros</span>
            </h3>

            {/* Enviado De */}
            <div className="space-y-2">
              <p className="text-xs font-bold text-ink">Enviado De</p>
              <div className="space-y-1.5">
                {SHIPPING_STATES.map((st) => (
                  <label
                    key={st}
                    className="flex items-center gap-2 text-xs text-ink-secondary cursor-pointer hover:text-ink"
                  >
                    <input
                      type="checkbox"
                      checked={selectedStates.includes(st)}
                      onChange={() => toggleState(st)}
                      className="rounded border-line-strong accent-berry cursor-pointer"
                    />
                    <span>{st}</span>
                  </label>
                ))}
              </div>
            </div>

            {/* Plataforma */}
            <div className="space-y-2 pt-3 border-t border-line">
              <p className="text-xs font-bold text-ink">Marketplace</p>
              <div className="space-y-1.5">
                {(["Shopee", "Mercado Livre"] as StorePlatform[]).map((plat) => (
                  <label
                    key={plat}
                    className="flex items-center gap-2 text-xs text-ink-secondary cursor-pointer hover:text-ink"
                  >
                    <input
                      type="checkbox"
                      checked={selectedPlatform === plat}
                      onChange={() =>
                        setSelectedPlatform(selectedPlatform === plat ? null : plat)
                      }
                      className="rounded border-line-strong accent-berry cursor-pointer"
                    />
                    <span>{plat}</span>
                  </label>
                ))}
              </div>
            </div>

            {/* Condições */}
            <div className="space-y-2 pt-3 border-t border-line">
              <p className="text-xs font-bold text-ink">Benefícios</p>
              <label className="flex items-center gap-2 text-xs text-ink-secondary cursor-pointer hover:text-ink">
                <input
                  type="checkbox"
                  checked={onlyFull}
                  onChange={() => setOnlyFull((v) => !v)}
                  className="rounded border-line-strong accent-berry cursor-pointer"
                />
                <span>Envio FULL</span>
              </label>
              <label className="flex items-center gap-2 text-xs text-ink-secondary cursor-pointer hover:text-ink">
                <input
                  type="checkbox"
                  checked={onlyOfficial}
                  onChange={() => setOnlyOfficial((v) => !v)}
                  className="rounded border-line-strong accent-berry cursor-pointer"
                />
                <span>Loja Oficial</span>
              </label>
            </div>

            {/* Faixa De Preço (Exact Screenshot 3!) */}
            <form
              onSubmit={applyPriceRange}
              className="space-y-2.5 pt-3 border-t border-line"
            >
              <p className="text-xs font-bold text-ink">Faixa De Preço</p>
              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  min={0}
                  placeholder="R$ mín."
                  value={minInput}
                  onChange={(e) => setMinInput(e.target.value)}
                  className="w-full px-2 py-1.5 rounded-lg border border-line-strong text-xs font-mono text-ink bg-white"
                />
                <span className="text-ink-muted">—</span>
                <input
                  type="number"
                  min={0}
                  placeholder="R$ máx."
                  value={maxInput}
                  onChange={(e) => setMaxInput(e.target.value)}
                  className="w-full px-2 py-1.5 rounded-lg border border-line-strong text-xs font-mono text-ink bg-white"
                />
              </div>
              <button
                type="submit"
                className="w-full py-2 rounded-lg bg-berry hover:bg-berry-dark text-white text-xs font-extrabold tracking-wide transition-colors cursor-pointer"
              >
                CONFIRMAR
              </button>
            </form>

            <button
              type="button"
              onClick={resetFilters}
              className="w-full py-2 rounded-lg bg-surface-subtle hover:bg-line/70 border border-line text-xs font-bold text-ink-secondary transition-colors cursor-pointer"
            >
              Limpar tudo
            </button>
          </div>
        </aside>

        {/* RIGHT CATALOG COLUMN */}
        <div className="lg:col-span-9 xl:col-span-10 space-y-4">
          {/* Shopee Iconic Gray Sort Bar */}
          <div className="rounded-xl bg-canvas-muted/85 border border-line px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="text-ink-secondary font-medium mr-1">
                Classificar por
              </span>
              {(
                [
                  { id: "popular", label: "Popular" },
                  { id: "recent", label: "Mais Recente" },
                  { id: "featured", label: "Em Destaque" },
                ] as Array<{ id: CategorySort; label: string }>
              ).map((tab) => {
                const active = sortBy === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setSortBy(tab.id)}
                    className={`relative px-3.5 py-2 rounded-lg font-bold transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? "text-white"
                        : "bg-white text-ink hover:text-berry border border-line"
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="categorySortPill"
                        transition={{ type: "spring", stiffness: 380, damping: 28 }}
                        className="absolute inset-0 rounded-lg bg-berry shadow-xs"
                      />
                    )}
                    <span className="relative z-10">{tab.label}</span>
                  </button>
                );
              })}

              <select
                value={
                  sortBy === "price_asc" || sortBy === "price_desc"
                    ? sortBy
                    : ""
                }
                onChange={(e) => {
                  const val = e.target.value as CategorySort;
                  if (val) setSortBy(val);
                }}
                aria-label="Ordenar por preço"
                className="px-3 py-2 rounded-lg bg-white border border-line text-xs font-bold text-ink cursor-pointer"
              >
                <option value="">Preço</option>
                <option value="price_asc">Preço: Menor para Maior</option>
                <option value="price_desc">Preço: Maior para Menor</option>
              </select>
            </div>

            <span className="text-xs font-semibold text-ink-secondary tabular-nums">
              {products.length}{" "}
              {products.length === 1 ? "item encontrado" : "itens encontrados"}
            </span>
          </div>

          {/* 5-Column Category Product Grid */}
          {products.length === 0 ? (
            <div className="rounded-2xl bg-white border border-line p-12 text-center space-y-3">
              <p className="font-display text-xl font-extrabold text-ink">
                Nenhum achadinho com esses filtros
              </p>
              <p className="text-sm text-ink-secondary">
                Experimente limpar a faixa de preço ou selecionar outra região de envio.
              </p>
              <button
                type="button"
                onClick={resetFilters}
                className="px-5 py-2.5 rounded-xl bg-berry text-white text-xs font-bold cursor-pointer"
              >
                Limpar filtros
              </button>
            </div>
          ) : (
            <motion.div layout className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-3">
              {products.map((product, idx) => {
                const saved = savedIds.has(product.id);
                return (
                  <motion.article
                    layout
                    key={product.id}
                    initial={{ opacity: 0, y: 16 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{
                      delay: Math.min(idx * 0.035, 0.25),
                      duration: 0.34,
                      ease: [0.16, 1, 0.3, 1],
                    }}
                    whileHover={{ y: -4 }}
                    className="market-card rounded-xl overflow-hidden flex flex-col group"
                  >
                    <div className="relative aspect-square bg-surface-subtle overflow-hidden">
                      <button
                        type="button"
                        onClick={() => onSelectProduct(product)}
                        className="block w-full h-full cursor-pointer relative"
                        aria-label={`Abrir ${product.title}`}
                      >
                        <img
                          src={product.image}
                          alt={product.title}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover group-hover:scale-106 transition-transform duration-400"
                        />
                        {product.gallery.length > 1 && product.gallery[1] && (
                          <img
                            src={product.gallery[1]}
                            alt={`${product.shortTitle} — segunda foto`}
                            loading="lazy"
                            referrerPolicy="no-referrer"
                            className="absolute inset-0 w-full h-full object-cover opacity-0 group-hover:opacity-100 transition-opacity duration-300"
                          />
                        )}
                      </button>

                      {product.price > 0 && product.discountPercent > 0 && (
                        <span className="absolute top-2 right-2 px-1.5 py-0.5 rounded bg-berry-soft text-berry font-promo text-[13px] font-extrabold tabular-nums">
                          -{product.discountPercent}%
                        </span>
                      )}

                      {product.videoUrl && (
                        <span className="pointer-events-none absolute bottom-2 right-2 px-1.5 py-0.5 rounded bg-ink/85 text-white text-[10px] font-extrabold inline-flex items-center gap-0.5 shadow-xs">
                          <Play weight="fill" className="w-2.5 h-2.5 text-[#FFE600]" />
                          Vídeo
                        </span>
                      )}

                      <motion.button
                        type="button"
                        whileTap={{ scale: 0.82 }}
                        onClick={() => onToggleSave(product)}
                        aria-label="Salvar na sacola"
                        className={`absolute top-2 left-2 w-7 h-7 rounded-full border flex items-center justify-center transition-colors cursor-pointer ${
                          saved
                            ? "bg-berry border-berry text-white"
                            : "bg-white/90 border-line text-ink hover:text-berry"
                        }`}
                      >
                        <Heart
                          weight={saved ? "fill" : "bold"}
                          className="w-3.5 h-3.5"
                        />
                      </motion.button>
                      <span className="absolute bottom-2 left-2 px-1.5 py-0.5 rounded bg-ink/90 text-[#FFE600] font-promo text-[11px] font-black tabular-nums shadow-xs">
                        {formatProductNumber(product.productNumber)}
                      </span>
                    </div>

                    <div className="p-3 flex-1 flex flex-col justify-between gap-2">
                      <div className="space-y-1.5">
                        <button
                          type="button"
                          onClick={() => onSelectProduct(product)}
                          className="text-left text-xs font-semibold text-ink hover:text-berry line-clamp-2 leading-snug cursor-pointer"
                        >
                          <span className="inline-block mr-1 px-1.5 py-0.2 rounded bg-berry text-white text-[9.5px] font-bold align-middle">
                            {product.storeBadge === "Loja Oficial" ? "Oficial" : "Indicado"}
                          </span>
                          {product.title}
                        </button>

                        <div className="flex items-center gap-1.5">
                          <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-[#fff8e1] border border-gold/40 text-[10px] font-bold text-ink tabular-nums">
                            <Star weight="fill" className="w-2.5 h-2.5 text-gold" />
                            {product.rating.toFixed(1).replace(".", ",")}
                          </span>
                          {product.shippingVerified && product.isFullDelivery && (
                            <span className="inline-flex items-center gap-0.5 text-[10px] font-extrabold italic text-deal-green">
                              <Zap weight="fill" className="w-2.5 h-2.5" />
                              FULL
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="space-y-1.5 pt-1 tabular-nums">
                        <div>
                          <div className="flex items-baseline gap-1.5 flex-wrap">
                            <p
                              className={`font-display font-extrabold text-berry leading-none ${
                                product.price > 0 ? "text-base" : "text-xs"
                              }`}
                            >
                              {formatProductPrice(product.price, product.platform)}
                            </p>
                            {product.price > 0 && product.originalPrice > product.price && (
                              <span className="text-[10px] text-ink-muted line-through">
                                {formatBRL(product.originalPrice)}
                              </span>
                            )}
                          </div>
                          {product.platform === "Shopee" && product.price > 0 && (
                            <p className="text-[10px] font-bold text-deal-green mt-0.5">
                              + desconto Pix e cupom na Shopee
                            </p>
                          )}
                          {product.platform !== "Shopee" &&
                            product.price > 0 &&
                            product.originalPrice > product.price && (
                              <p className="text-[10px] font-bold text-deal-green mt-0.5">
                                Economize {formatBRL(product.originalPrice - product.price)}
                              </p>
                            )}
                        </div>
                        <div className="flex items-center justify-between text-[10.5px] text-ink-muted">
                          <span>{product.soldLabel}</span>
                          <span className="inline-flex items-center gap-0.5 truncate max-w-[76px]">
                            <MapPin weight="fill" className="w-2.5 h-2.5 shrink-0" />
                            {product.shippingState}
                          </span>
                        </div>
                        <a
                          href={
                            /^https:\/\//i.test(product.affiliateUrl)
                              ? product.affiliateUrl
                              : product.platform === "Mercado Livre"
                              ? "https://www.mercadolivre.com.br"
                              : "https://shopee.com.br"
                          }
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() => onTrackBuyClick?.(product, "category_grid")}
                          className={`mt-1 w-full py-1.5 px-2 rounded-md text-[11px] font-extrabold inline-flex items-center justify-center gap-1 transition-colors ${
                            product.platform === "Mercado Livre"
                              ? "bg-[#FFE600] hover:bg-[#F2DA00] text-[#1A2138]"
                              : "bg-[#EE4D2D] hover:bg-[#D63516] text-white"
                          }`}
                        >
                          <span>
                            {product.platform === "Mercado Livre"
                              ? "Comprar no ML"
                              : "Comprar na Shopee"}
                          </span>
                          <ArrowSquareOut weight="bold" className="w-3 h-3 shrink-0" />
                        </a>
                      </div>
                    </div>
                  </motion.article>
                );
              })}
            </motion.div>
          )}
        </div>
      </div>
    </motion.div>
  );
}
