import React, { useEffect } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Check, Copy, Ticket, X } from "@phosphor-icons/react";
import {
  type ClubCoupon,
  CLUB_COUPONS,
  formatBRL,
} from "../data/achadinhosCatalog";

interface CouponsModalProps {
  open: boolean;
  onClose: () => void;
  copiedCode: string | null;
  onCopyCoupon: (code: string) => void;
  activeCoupon: ClubCoupon | null;
  onApplyCoupon: (coupon: ClubCoupon) => void;
}

export function CouponsModal({
  open,
  onClose,
  copiedCode,
  onCopyCoupon,
  activeCoupon,
  onApplyCoupon,
}: CouponsModalProps) {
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
          aria-label="Central de Cupons Clube de Achadinhos"
          className="fixed inset-0 z-50 bg-ink/55 backdrop-blur-sm flex items-center justify-center p-4 sm:p-6 overflow-y-auto"
        >
          <motion.div
            initial={{ opacity: 0, y: 22, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.96 }}
            transition={{ type: "spring", stiffness: 340, damping: 28 }}
            onClick={(e) => e.stopPropagation()}
            data-lenis-prevent
            className="w-full max-w-2xl max-h-[90dvh] overflow-y-auto overscroll-contain rounded-2xl bg-white shadow-2xl border border-line p-6 sm:p-8 text-ink my-auto"
          >
            <div className="flex items-start justify-between gap-4 pb-5 border-b border-line">
              <div className="space-y-1">
                <p className="text-xs font-extrabold uppercase tracking-wider text-berry">
                  Central de Cupons Verificados
                </p>
                <h2 className="font-display text-2xl sm:text-3xl font-black text-ink leading-tight">
                  Códigos ativos para economizar hoje
                </h2>
                <p className="text-sm text-ink-secondary">
                  Copie e cole na finalização da Shopee ou Mercado Livre, ou aplique direto na sua sacola.
                </p>
              </div>
              <motion.button
                type="button"
                whileHover={{ rotate: 90 }}
                whileTap={{ scale: 0.9 }}
                onClick={onClose}
                aria-label="Fechar central de cupons"
                className="w-10 h-10 rounded-full bg-surface-subtle hover:bg-line/70 border border-line flex items-center justify-center text-ink transition-colors cursor-pointer shrink-0"
              >
                <X weight="bold" className="w-4 h-4" />
              </motion.button>
            </div>

            <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
              {CLUB_COUPONS.map((coupon, idx) => {
                const isCopied = copiedCode === coupon.code;
                const isApplied = activeCoupon?.code === coupon.code;

                return (
                  <motion.div
                    key={coupon.code}
                    initial={{ opacity: 0, y: 14 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: idx * 0.055, type: "spring", stiffness: 320, damping: 24 }}
                    whileHover={{ y: -3 }}
                    className="coupon-ticket rounded-xl p-5 flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-ink-muted">
                        <span>{coupon.storeScope}</span>
                        <span>{coupon.expiresLabel}</span>
                      </div>

                      <div className="flex items-center gap-2">
                        <Ticket weight="duotone" className="w-5 h-5 text-berry shrink-0" />
                        <h3 className="font-display text-base font-extrabold text-ink">
                          {coupon.title}
                        </h3>
                      </div>

                      <p className="text-xs text-ink-secondary leading-relaxed">
                        {coupon.description}
                      </p>

                      <p className="text-[11px] font-medium text-ink-muted tabular-nums">
                        {coupon.minSpend > 0
                          ? `Pedido mínimo: ${formatBRL(coupon.minSpend)}`
                          : "Sem valor mínimo de pedido"}
                      </p>
                    </div>

                    <div className="pt-3 border-t border-berry/15 flex items-center justify-between gap-2">
                      <span className="font-promo text-lg font-extrabold tracking-wider text-berry">
                        {coupon.code}
                      </span>

                      <div className="flex items-center gap-1.5">
                        <motion.button
                          type="button"
                          whileTap={{ scale: 0.94 }}
                          onClick={() => onCopyCoupon(coupon.code)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white hover:bg-surface-subtle border border-line-strong text-xs font-bold text-ink transition-colors cursor-pointer whitespace-nowrap"
                        >
                          {isCopied ? (
                            <>
                              <Check weight="bold" className="w-3.5 h-3.5 text-deal-green" />
                              <span>Copiado</span>
                            </>
                          ) : (
                            <>
                              <Copy weight="duotone" className="w-3.5 h-3.5" />
                              <span>Copiar</span>
                            </>
                          )}
                        </motion.button>
                        <motion.button
                          type="button"
                          whileTap={{ scale: 0.94 }}
                          onClick={() => {
                            onApplyCoupon(coupon);
                            onCopyCoupon(coupon.code);
                          }}
                          className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                            isApplied
                              ? "bg-deal-green text-white"
                              : "bg-berry hover:bg-berry-dark text-white"
                          }`}
                        >
                          {isApplied ? "Aplicado" : "Aplicar"}
                        </motion.button>
                      </div>
                    </div>
                  </motion.div>
                );
              })}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
