import React, { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  Check,
  Copy,
  ExternalLink,
  Heart,
  ShieldCheck,
  ShoppingBag,
  Star,
  Truck,
  X,
  Zap,
} from "lucide-react";
import {
  type AchadinhoProduct,
  formatBRL,
} from "../data/achadinhosCatalog";

interface ProductDetailModalProps {
  product: AchadinhoProduct | null;
  onClose: () => void;
  isSaved: boolean;
  onToggleSave: (product: AchadinhoProduct, variant?: string) => void;
  onCopyCoupon: (code: string) => void;
  copiedCode: string | null;
}

export function ProductDetailModal({
  product,
  onClose,
  isSaved,
  onToggleSave,
  onCopyCoupon,
  copiedCode,
}: ProductDetailModalProps) {
  const [selectedVariant, setSelectedVariant] = useState<string>("");
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    if (product) {
      setSelectedVariant(product.variants[0] ?? "");
      setImgFailed(false);
    }
  }, [product]);

  useEffect(() => {
    if (!product) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = "";
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [product, onClose]);

  const installmentValue = product
    ? product.price / product.installmentsCount
    : 0;

  return (
    <AnimatePresence>
      {product && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          onClick={onClose}
          role="dialog"
          aria-modal="true"
          aria-label={product.title}
          className="fixed inset-0 z-50 bg-ink/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
        >
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.97 }}
            transition={{ type: "spring", stiffness: 320, damping: 28 }}
            onClick={(e) => e.stopPropagation()}
            data-lenis-prevent
            className="relative w-full max-w-4xl max-h-[92dvh] overflow-y-auto overscroll-contain rounded-3xl bg-white shadow-2xl border border-line text-ink my-auto"
          >
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar detalhes do produto"
              className="absolute top-4 right-4 z-20 w-10 h-10 rounded-full bg-surface-subtle hover:bg-line/60 border border-line flex items-center justify-center text-ink transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="grid grid-cols-1 lg:grid-cols-12">
              {/* Left Gallery & Curator Review */}
              <div className="lg:col-span-6 p-5 sm:p-7 bg-surface-subtle border-b lg:border-b-0 lg:border-r border-line flex flex-col justify-between gap-5">
                <div className="relative aspect-square w-full overflow-hidden rounded-2xl bg-white border border-line">
                  {!imgFailed ? (
                    <img
                      src={product.image}
                      alt={product.title}
                      referrerPolicy="no-referrer"
                      onError={() => setImgFailed(true)}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center p-6 text-center text-ink font-display text-2xl font-bold">
                      {product.shortTitle}
                    </div>
                  )}
                  <span className="absolute top-3 left-3 px-2.5 py-1 rounded-lg bg-berry text-white font-mono text-xs font-bold tabular-nums">
                    -{product.discountPercent}% OFF
                  </span>
                </div>

                <div className="rounded-2xl bg-white border border-line p-4 space-y-1.5">
                  <p className="text-xs font-bold text-berry">
                    Por que entrou no Clube de Achadinhos
                  </p>
                  <p className="text-sm text-ink-secondary leading-relaxed">
                    “{product.curatorNote}”
                  </p>
                </div>
              </div>

              {/* Right Contiguous Mercado Livre / Shopee Style Purchase Column */}
              <div className="lg:col-span-6 p-5 sm:p-7 flex flex-col justify-between gap-5">
                <div className="space-y-4">
                  {/* Quiet Metadata */}
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink-muted pr-10">
                    <span className="font-semibold text-berry">
                      {product.platform}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{product.storeName}</span>
                    <span aria-hidden="true">·</span>
                    <span>{product.storeBadge}</span>
                  </div>

                  <h2 className="font-display text-2xl sm:text-[1.75rem] font-extrabold leading-[1.12] text-ink">
                    {product.title}
                  </h2>

                  {/* Rating & Sold */}
                  <div className="flex flex-wrap items-center gap-2.5 text-xs text-ink-secondary tabular-nums">
                    <span className="inline-flex items-center gap-1 font-bold text-ink">
                      <Star className="w-3.5 h-3.5 fill-gold text-gold" />
                      {product.rating.toFixed(1).replace(".", ",")}
                    </span>
                    <span aria-hidden="true" className="text-ink-muted">·</span>
                    <span>
                      {product.reviewCount.toLocaleString("pt-BR")} avaliações
                    </span>
                    <span aria-hidden="true" className="text-ink-muted">·</span>
                    <span>{product.soldLabel}</span>
                  </div>

                  {/* Contiguous Retail Price Stack */}
                  <div className="py-4 border-y border-line space-y-1">
                    <div className="flex items-center gap-2 tabular-nums">
                      <span className="font-mono text-sm text-ink-muted line-through">
                        {formatBRL(product.originalPrice)}
                      </span>
                      <span className="text-xs font-bold text-deal-green">
                        Economize {formatBRL(product.originalPrice - product.price)}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-baseline gap-2.5 tabular-nums">
                      <span className="font-display text-4xl font-extrabold tracking-tight text-ink">
                        {formatBRL(product.price)}
                      </span>
                      <span className="text-sm font-bold text-deal-green">
                        {product.discountPercent}% OFF
                      </span>
                    </div>

                    <p className="text-xs text-ink-secondary tabular-nums">
                      em{" "}
                      <span className="font-semibold text-deal-green">
                        {product.installmentsCount}x de {formatBRL(installmentValue)} sem juros
                      </span>{" "}
                      ou {product.pixNote}
                    </p>
                  </div>

                  {/* Variant Selector */}
                  {product.variants.length > 0 && (
                    <div className="space-y-2">
                      <p className="text-xs text-ink-muted">
                        Opção:{" "}
                        <span className="font-semibold text-ink">
                          {selectedVariant}
                        </span>
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {product.variants.map((variant) => {
                          const active = selectedVariant === variant;
                          return (
                            <button
                              key={variant}
                              type="button"
                              onClick={() => setSelectedVariant(variant)}
                              className={`px-3 py-2 text-xs font-semibold rounded-xl border transition-colors cursor-pointer whitespace-nowrap ${
                                active
                                  ? "bg-berry-soft border-berry text-berry"
                                  : "bg-white border-line-strong text-ink-secondary hover:border-berry/50 hover:text-ink"
                              }`}
                            >
                              {variant}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Copyable Coupon Ticket */}
                  {product.couponCode && (
                    <div className="coupon-ticket rounded-xl p-3.5 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-[11px] font-medium text-ink-secondary">
                          Cupom ativo para aplicar no carrinho
                        </p>
                        <p className="font-mono text-sm font-bold text-berry tracking-wider">
                          {product.couponCode}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onCopyCoupon(product.couponCode!)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-berry hover:bg-berry-dark text-white text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0"
                      >
                        {copiedCode === product.couponCode ? (
                          <>
                            <Check className="w-3.5 h-3.5" />
                            <span>Copiado</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            <span>Copiar</span>
                          </>
                        )}
                      </button>
                    </div>
                  )}

                  {/* Highlights */}
                  <ul className="space-y-1.5">
                    {product.highlights.map((item) => (
                      <li
                        key={item}
                        className="flex items-start gap-2 text-xs sm:text-sm text-ink-secondary"
                      >
                        <Check className="w-4 h-4 text-deal-green shrink-0 mt-0.5" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Shipping + Primary CTA */}
                <div className="space-y-3 pt-4 border-t border-line">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-deal-green">
                      {product.isFullDelivery ? (
                        <Zap className="w-3.5 h-3.5 fill-deal-green" />
                      ) : (
                        <Truck className="w-3.5 h-3.5" />
                      )}
                      {product.freeShipping ? "Frete grátis" : "Envio rápido"}
                      {product.isFullDelivery ? " FULL" : ""} ·{" "}
                      <span className="font-normal text-ink-muted">
                        {product.shippingOrigin}
                      </span>
                    </span>
                    <span className="inline-flex items-center gap-1 text-ink-muted">
                      <ShieldCheck className="w-3.5 h-3.5 text-berry" />
                      Link verificado
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                    <a
                      href={product.affiliateUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="sm:col-span-7 clube-sheen-btn inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-xl bg-berry hover:bg-berry-dark text-white text-sm font-bold shadow-md transition-all active:scale-[0.985] whitespace-nowrap"
                    >
                      <span>Ir para oferta ({product.platform})</span>
                      <ExternalLink className="w-4 h-4" />
                    </a>
                    <button
                      type="button"
                      onClick={() => onToggleSave(product, selectedVariant)}
                      className={`sm:col-span-5 inline-flex items-center justify-center gap-2 px-4 py-3.5 rounded-xl border text-sm font-bold transition-colors cursor-pointer whitespace-nowrap ${
                        isSaved
                          ? "bg-berry-soft border-berry text-berry"
                          : "bg-white border-line-strong text-ink hover:border-berry"
                      }`}
                    >
                      {isSaved ? (
                        <>
                          <Heart className="w-4 h-4 fill-berry text-berry" />
                          <span>Salvo na sacola</span>
                        </>
                      ) : (
                        <>
                          <ShoppingBag className="w-4 h-4" />
                          <span>Salvar achado</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
