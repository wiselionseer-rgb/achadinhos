import React, { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowSquareOut as ExternalLink,
  CheckCircle,
  Minus,
  Plus,
  ShoppingBag,
  Trash as Trash2,
  X,
} from "@phosphor-icons/react";
import {
  type AchadinhoProduct,
  type ClubCoupon,
  formatBRL,
  formatProductNumber,
  formatProductPrice,
} from "../data/achadinhosCatalog";
import type { ClickSource } from "../firebase";

export interface SavedBagItem {
  product: AchadinhoProduct;
  quantity: number;
  variant: string;
}

interface SavedBagDrawerProps {
  open: boolean;
  onClose: () => void;
  items: SavedBagItem[];
  onUpdateQty: (productId: string, delta: number) => void;
  onRemoveItem: (productId: string) => void;
  activeCoupon?: ClubCoupon | null;
  onSelectCoupon?: (coupon: ClubCoupon | null) => void;
  onInspectProduct: (product: AchadinhoProduct) => void;
  onTrackBuyClick?: (product: AchadinhoProduct, source: ClickSource) => void;
}

type BagPlatformFilter = "all" | "Shopee" | "Mercado Livre";

function getSafeAffiliateUrl(url: string, platform: AchadinhoProduct["platform"]): string {
  if (/^https:\/\//i.test(url)) return url;
  return platform === "Mercado Livre"
    ? "https://www.mercadolivre.com.br"
    : "https://shopee.com.br";
}

export function SavedBagDrawer({
  open,
  onClose,
  items,
  onUpdateQty,
  onRemoveItem,
  onInspectProduct,
  onTrackBuyClick,
}: SavedBagDrawerProps) {
  const [platformFilter, setPlatformFilter] = useState<BagPlatformFilter>("all");
  const [openedIds, setOpenedIds] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = "";
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, onClose]);

  const shopeeCount = items.filter((i) => i.product.platform === "Shopee").length;
  const mlCount = items.filter((i) => i.product.platform === "Mercado Livre").length;

  useEffect(() => {
    if (platformFilter === "Shopee" && shopeeCount === 0) setPlatformFilter("all");
    if (platformFilter === "Mercado Livre" && mlCount === 0) setPlatformFilter("all");
  }, [platformFilter, shopeeCount, mlCount]);

  const visibleItems =
    platformFilter === "all"
      ? items
      : items.filter((i) => i.product.platform === platformFilter);

  const handleMarkOpened = (product: AchadinhoProduct) => {
    setOpenedIds((prev) => ({ ...prev, [product.id]: true }));
    onTrackBuyClick?.(product, "bag_drawer");
  };

  const hasDynamicItems = items.some((i) => i.product.price <= 0);
  const subtotal = items.reduce(
    (sum, item) =>
      sum + (item.product.price > 0 ? item.product.price * item.quantity : 0),
    0
  );
  const originalSubtotal = items.reduce((sum, item) => {
    if (item.product.price <= 0) return sum;
    const orig =
      item.product.originalPrice > item.product.price
        ? item.product.originalPrice
        : item.product.price;
    return sum + orig * item.quantity;
  }, 0);

  const totalEconomy = Math.max(0, originalSubtotal - subtotal);
  const totalCount = items.reduce((acc, i) => acc + i.quantity, 0);

  const openedCount = items.filter((i) => openedIds[i.product.id]).length;
  const nextPendingItem =
    items.find((i) => !openedIds[i.product.id]) ?? items[0] ?? null;

  const whatsappSummaryText = encodeURIComponent(
    `Meus achadinhos salvos no Clube de Achadinhos:\n` +
      items
        .map(
          (i) =>
            `- ${i.quantity}x ${i.product.shortTitle} (${formatProductPrice(i.product.price, i.product.platform)} · ${i.product.platform})\n  Link: ${getSafeAffiliateUrl(i.product.affiliateUrl, i.product.platform)}`
        )
        .join("\n") +
      (subtotal > 0
        ? `\nTotal estimado dos itens com preço fixo: ${formatBRL(subtotal)}`
        : `\nPreços atualizados diretamente nos links oficiais.`)
  );

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          onClick={onClose}
          role="dialog"
          aria-modal="true"
          aria-label="Minha sacola de achadinhos"
          className="fixed inset-0 z-50 bg-ink/55 backdrop-blur-sm flex justify-end"
        >
          <motion.aside
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ type: "spring", stiffness: 330, damping: 32 }}
            onClick={(e) => e.stopPropagation()}
            data-lenis-prevent
            className="w-full max-w-xl h-full bg-white shadow-2xl flex flex-col border-l border-line text-ink"
          >
            {/* Header */}
            <div className="px-5 sm:px-6 py-4 border-b border-line shrink-0 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-2xl font-extrabold text-ink leading-none">
                    Minha Sacola de Links
                  </h2>
                  <p className="mt-1 text-xs text-ink-muted tabular-nums">
                    {totalCount === 0
                      ? "Nenhum achadinho salvo ainda"
                      : `${items.length} ${
                          items.length === 1 ? "produto" : "produtos"
                        } (${totalCount} ${
                          totalCount === 1 ? "unidade" : "unidades"
                        }) prontos para finalizar`}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Fechar sacola"
                  className="w-10 h-10 rounded-full bg-surface-subtle hover:bg-line/70 border border-line flex items-center justify-center text-ink transition-colors cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {items.length > 0 && (
                <>
                  <div className="rounded-xl bg-surface-subtle border border-line px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs">
                    <p className="text-ink-secondary leading-snug">
                      Clique no botão <strong className="text-ink">Comprar</strong> ao lado de cada produto para abrir o anúncio oficial e finalizar direto na loja.
                    </p>
                    <span className="shrink-0 px-2 py-1 rounded-md bg-white border border-line font-bold text-ink tabular-nums">
                      {openedCount}/{items.length} abertos
                    </span>
                  </div>

                  {/* Platform Filter Tabs */}
                  <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                    <button
                      type="button"
                      onClick={() => setPlatformFilter("all")}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                        platformFilter === "all"
                          ? "bg-ink text-white"
                          : "bg-surface-subtle text-ink-secondary hover:bg-line/70"
                      }`}
                    >
                      Todos ({items.length})
                    </button>
                    {shopeeCount > 0 && (
                      <button
                        type="button"
                        onClick={() => setPlatformFilter("Shopee")}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                          platformFilter === "Shopee"
                            ? "bg-[#EE4D2D] text-white"
                            : "bg-berry-soft text-[#EE4D2D] hover:bg-[#ffe1d8]"
                        }`}
                      >
                        Shopee ({shopeeCount})
                      </button>
                    )}
                    {mlCount > 0 && (
                      <button
                        type="button"
                        onClick={() => setPlatformFilter("Mercado Livre")}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                          platformFilter === "Mercado Livre"
                            ? "bg-[#FFE600] text-[#1A2138]"
                            : "bg-gold-soft text-[#1A2138] hover:bg-[#ffe600]/45"
                        }`}
                      >
                        Mercado Livre ({mlCount})
                      </button>
                    )}
                  </div>
                </>
              )}
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto overscroll-contain px-5 sm:px-6 py-4 space-y-5">
              {items.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center py-12 space-y-4">
                  <div className="w-14 h-14 rounded-2xl bg-berry-soft border border-berry/15 flex items-center justify-center text-berry">
                    <ShoppingBag className="w-6 h-6" />
                  </div>
                  <div className="space-y-1.5 max-w-xs">
                    <p className="font-display text-xl font-bold text-ink">
                      Sua sacola está vazia
                    </p>
                    <p className="text-sm text-ink-secondary">
                      Adicione produtos da Shopee e do Mercado Livre para acessar todos os links lado a lado e finalizar suas compras com calma.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-5 py-2.5 rounded-xl bg-berry hover:bg-berry-dark text-white text-sm font-bold transition-colors cursor-pointer"
                  >
                    Explorar ofertas
                  </button>
                </div>
              ) : (
                <ul className="space-y-3">
                  {visibleItems.map(({ product, quantity, variant }) => {
                    const isML = product.platform === "Mercado Livre";
                    const safeUrl = getSafeAffiliateUrl(
                      product.affiliateUrl,
                      product.platform
                    );
                    const isOpened = Boolean(openedIds[product.id]);

                    return (
                      <li
                        key={product.id}
                        className={`rounded-xl border p-3.5 transition-colors ${
                          isOpened
                            ? "bg-deal-green-soft/35 border-deal-green/35"
                            : "bg-white border-line hover:border-line-strong"
                        }`}
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center gap-3.5">
                          {/* Left: Photo + Info + Stepper */}
                          <div className="flex gap-3 flex-1 min-w-0">
                            <a
                              href={safeUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={() => handleMarkOpened(product)}
                              title={`Abrir anúncio na ${product.platform}`}
                              className="w-20 h-20 rounded-xl overflow-hidden bg-surface-subtle border border-line shrink-0 group relative"
                            >
                              <img
                                src={product.image}
                                alt={product.shortTitle}
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                              />
                              <span
                                className={`absolute bottom-1 left-1 px-1.5 py-0.5 rounded text-[9px] font-extrabold leading-none shadow-xs ${
                                  isML
                                    ? "bg-[#FFE600] text-[#1A2138]"
                                    : "bg-[#EE4D2D] text-white"
                                }`}
                              >
                                {isML ? "ML" : "Shopee"}
                              </span>
                            </a>

                            <div className="flex-1 min-w-0 flex flex-col justify-between">
                              <div>
                                <div className="flex items-start justify-between gap-2">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      onClose();
                                      onInspectProduct(product);
                                    }}
                                    className="text-left text-sm font-bold text-ink hover:text-berry transition-colors line-clamp-2 leading-snug cursor-pointer"
                                  >
                                    <span className="inline-block mr-1.5 px-1.5 py-0.5 rounded bg-ink text-[#FFE600] font-promo text-[10.5px] font-black align-middle">
                                      {formatProductNumber(product.productNumber)}
                                    </span>
                                    {product.shortTitle}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => onRemoveItem(product.id)}
                                    aria-label={`Remover ${product.shortTitle}`}
                                    className="p-1 text-ink-muted hover:text-berry transition-colors cursor-pointer shrink-0"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                </div>

                                <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-ink-muted">
                                  <span className="truncate max-w-[180px]">
                                    {variant}
                                  </span>
                                  {isOpened && (
                                    <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-deal-green-soft text-deal-green font-bold">
                                      <CheckCircle className="w-3 h-3" />
                                      Link aberto
                                    </span>
                                  )}
                                </div>
                              </div>

                              <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                                <div className="flex items-center gap-1 border border-line-strong rounded-lg p-0.5 bg-surface-subtle">
                                  <button
                                    type="button"
                                    onClick={() => onUpdateQty(product.id, -1)}
                                    aria-label="Diminuir quantidade"
                                    className="w-6 h-6 rounded-md hover:bg-white flex items-center justify-center text-ink cursor-pointer"
                                  >
                                    <Minus className="w-3 h-3" />
                                  </button>
                                  <span className="w-5 text-center text-xs font-bold text-ink tabular-nums">
                                    {quantity}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => onUpdateQty(product.id, 1)}
                                    aria-label="Aumentar quantidade"
                                    className="w-6 h-6 rounded-md hover:bg-white flex items-center justify-center text-ink cursor-pointer"
                                  >
                                    <Plus className="w-3 h-3" />
                                  </button>
                                </div>

                                <div className="text-right tabular-nums">
                                  {product.price > 0 ? (
                                    <>
                                      <p className="text-sm font-extrabold text-berry leading-tight">
                                        {formatBRL(product.price * quantity)}
                                      </p>
                                      {product.originalPrice > product.price && (
                                        <p className="text-[11px] text-ink-muted line-through leading-tight">
                                          {formatBRL(product.originalPrice * quantity)}
                                        </p>
                                      )}
                                    </>
                                  ) : (
                                    <p className="text-xs font-extrabold text-berry leading-tight">
                                      {formatProductPrice(0, product.platform)}
                                    </p>
                                  )}
                                </div>
                              </div>
                            </div>
                          </div>

                          {/* Right Side-by-Side Direct Buy Action */}
                          <div className="sm:w-[152px] sm:pl-3.5 sm:border-l border-line flex sm:flex-col items-stretch justify-between gap-2 shrink-0">
                            <a
                              href={safeUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={() => handleMarkOpened(product)}
                              className={`flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl text-xs font-extrabold shadow-xs transition-all active:scale-[0.98] whitespace-nowrap ${
                                isML
                                  ? "bg-[#FFE600] hover:bg-[#F2DA00] text-[#1A2138]"
                                  : "bg-[#EE4D2D] hover:bg-[#D63516] text-white"
                              }`}
                            >
                              <span>
                                {isML ? "Comprar no ML" : "Comprar na Shopee"}
                              </span>
                              <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                            </a>

                            <button
                              type="button"
                              onClick={() => {
                                onClose();
                                onInspectProduct(product);
                              }}
                              className="inline-flex items-center justify-center px-2.5 py-1.5 rounded-lg border border-line bg-surface-subtle hover:border-berry/40 text-[11px] font-semibold text-ink-secondary hover:text-berry transition-colors cursor-pointer"
                            >
                              Ver detalhes
                            </button>
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            {/* Footer Totals & Smart Next-Link Launch */}
            {items.length > 0 && (
              <div className="px-5 sm:px-6 py-4 border-t border-line bg-surface-subtle space-y-3 shrink-0">
                {openedCount > 0 && (
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px] font-bold text-ink-secondary tabular-nums">
                      <span>Progresso dos links finalizados</span>
                      <span className="text-deal-green">
                        {openedCount} de {items.length}
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-line overflow-hidden">
                      <div
                        className="h-full bg-deal-green rounded-full transition-all duration-300"
                        style={{
                          width: `${Math.round((openedCount / items.length) * 100)}%`,
                        }}
                      />
                    </div>
                  </div>
                )}

                <div className="space-y-1 text-sm tabular-nums">
                  {subtotal > 0 && originalSubtotal > subtotal && (
                    <div className="flex items-center justify-between text-ink-muted text-xs">
                      <span>Valor de referência sem desconto</span>
                      <span className="line-through">
                        {formatBRL(originalSubtotal)}
                      </span>
                    </div>
                  )}
                  <div className="flex items-center justify-between pt-0.5 gap-2">
                    <span className="text-ink font-bold">Total estimado</span>
                    {subtotal > 0 ? (
                      <div className="text-right">
                        <span className="font-display text-2xl font-extrabold text-ink leading-none">
                          {formatBRL(subtotal)}
                        </span>
                        {hasDynamicItems && (
                          <span className="block text-[10.5px] font-semibold text-berry mt-0.5">
                            + itens com preço atualizado no link
                          </span>
                        )}
                      </div>
                    ) : (
                      <span className="text-sm font-extrabold text-berry">
                        Confira valores nos links
                      </span>
                    )}
                  </div>
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="text-ink-muted">
                      Frete e cupons oficiais calculados no checkout da loja.
                    </span>
                    {totalEconomy > 0 && (
                      <span className="font-bold text-deal-green shrink-0">
                        -{formatBRL(totalEconomy)}
                      </span>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {nextPendingItem && (
                    <a
                      href={getSafeAffiliateUrl(
                        nextPendingItem.product.affiliateUrl,
                        nextPendingItem.product.platform
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => handleMarkOpened(nextPendingItem.product)}
                      className={`inline-flex items-center justify-center gap-1.5 px-4 py-3 rounded-xl text-xs font-extrabold shadow-sm transition-colors ${
                        nextPendingItem.product.platform === "Mercado Livre"
                          ? "bg-[#FFE600] hover:bg-[#F2DA00] text-[#1A2138]"
                          : "bg-[#EE4D2D] hover:bg-[#D63516] text-white"
                      }`}
                    >
                      <span className="truncate">
                        {openedCount < items.length
                          ? `Abrir próximo (${nextPendingItem.product.platform})`
                          : `Reabrir ${nextPendingItem.product.platform}`}
                      </span>
                      <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                    </a>
                  )}
                  <a
                    href={`https://wa.me/?text=${whatsappSummaryText}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-3 rounded-xl bg-white hover:bg-berry-soft border border-line-strong text-xs font-bold text-ink transition-colors"
                  >
                    <span>Enviar links no WhatsApp</span>
                  </a>
                </div>
              </div>
            )}
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
