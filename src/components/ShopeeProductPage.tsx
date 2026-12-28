import React, { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowLeft,
  ArrowSquareOut as ExternalLink,
  CaretLeft as ChevronLeft,
  CaretRight as ChevronRight,
  Check,
  Copy,
  Heart,
  Lightning as Zap,
  MagnifyingGlassPlus,
  MapPin,
  Minus,
  Play,
  Plus,
  Ruler,
  ShareNetwork as Share2,
  ShieldCheck,
  ShoppingCart,
  Star,
  Storefront as Store,
  Truck,
  UploadSimple,
  VideoCamera,
  WhatsappLogo,
  X,
} from "@phosphor-icons/react";
import {
  ACHADINHOS_PRODUCTS,
  type AchadinhoProduct,
  type CategoryId,
  formatBRL,
  formatProductNumber,
  formatProductPrice,
} from "../data/achadinhosCatalog";
import type { ClickSource } from "../firebase";
import { parseProductVideo, type ParsedProductVideo } from "../utils/videoEmbed";

interface ShopeeProductPageProps {
  product: AchadinhoProduct;
  catalogProducts?: AchadinhoProduct[];
  isSaved: boolean;
  onBackHome: () => void;
  onOpenCategory: (category: CategoryId) => void;
  onOpenStore: (storeSlug: string) => void;
  onSelectProduct: (product: AchadinhoProduct) => void;
  onAddToBag: (product: AchadinhoProduct, variant: string, quantity: number) => void;
  onCopyCoupon: (code: string) => void;
  onShowToast: (message: string) => void;
  onTrackBuyClick?: (product: AchadinhoProduct, source: ClickSource) => void;
  onLivePriceSynced?: (
    product: AchadinhoProduct,
    price: number,
    originalPrice: number | null,
    meta?: { storeName?: string | null; rating?: number | null }
  ) => void;
  copiedCode: string | null;
}

export function ShopeeProductPage({
  product,
  catalogProducts = ACHADINHOS_PRODUCTS,
  isSaved,
  onBackHome,
  onOpenCategory,
  onOpenStore,
  onSelectProduct,
  onAddToBag,
  onCopyCoupon,
  onShowToast,
  onTrackBuyClick,
  onLivePriceSynced,
  copiedCode,
}: ShopeeProductPageProps) {
  const [activeMediaIdx, setActiveMediaIdx] = useState(0);
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);
  const [extraImages, setExtraImages] = useState<string[]>([]);
  const [uploadedVideoUrl, setUploadedVideoUrl] = useState<string | null>(null);
  const [selectedVariant, setSelectedVariant] = useState(product.variants[0] ?? "Padrão");
  const [selectedSize, setSelectedSize] = useState(product.sizes?.[1] ?? product.sizes?.[0] ?? "");
  const [quantity, setQuantity] = useState(1);
  const [favorited, setFavorited] = useState(isSaved);
  const [reviewStarFilter, setReviewStarFilter] = useState<number | null>(null);
  const [showSizeFinder, setShowSizeFinder] = useState(false);
  const [finderBusto, setFinderBusto] = useState("94");
  const [finderCintura, setFinderCintura] = useState("74");
  const sizeGuideRef = useRef<HTMLDivElement>(null);
  const thumbsStripRef = useRef<HTMLDivElement>(null);
  const blobUrlsRef = useRef<string[]>([]);

  const [liveSyncedPrice, setLiveSyncedPrice] = useState<{
    price: number;
    originalPrice: number | null;
    source: string | null;
  } | null>(null);
  const [isCheckingLivePrice, setIsCheckingLivePrice] = useState(false);

  useEffect(() => {
    setActiveMediaIdx(0);
    setLightboxIdx(null);
    setExtraImages([]);
    setUploadedVideoUrl(null);
    setSelectedVariant(product.variants[0] ?? "Padrão");
    setSelectedSize(product.sizes?.[1] ?? product.sizes?.[0] ?? "");
    setQuantity(1);
    setFavorited(isSaved);
    setReviewStarFilter(null);
    setShowSizeFinder(false);
    setLiveSyncedPrice(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, [product.id, isSaved]);

  // Automatic live price sync against Shopee/Mercado Livre when viewing product
  useEffect(() => {
    if (!/^https:\/\/[^/]*(shopee\.com\.br|s\.shopee\.com\.br|shope\.ee|shp\.ee|mercadolivre\.com|meli\.la)/i.test(product.affiliateUrl)) {
      return;
    }

    const controller = new AbortController();
    setIsCheckingLivePrice(true);
    fetch("/api/sync-price", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: controller.signal,
      body: JSON.stringify({
        url: product.affiliateUrl,
        title: product.title,
      }),
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.synced && typeof data.price === "number" && data.price > 0) {
          const nextOrig =
            typeof data.originalPrice === "number" && data.originalPrice > data.price
              ? data.originalPrice
              : null;
          setLiveSyncedPrice({
            price: data.price,
            originalPrice: nextOrig,
            source: data.priceSource || "anúncio oficial",
          });
          // Do not overwrite a lower Pix+cupom price saved by admin with a slightly higher standard Shopee API price
          const isLowerPixOverride =
            product.platform === "Shopee" &&
            product.price > 0 &&
            data.price > product.price &&
            (data.price - product.price) / data.price <= 0.22;
          if (!isLowerPixOverride) {
            onLivePriceSynced?.(product, data.price, nextOrig, {
              storeName: data.storeName,
              rating: data.rating,
            });
          }
        }
      })
      .catch(() => {
        // Keep stored price gracefully on network error
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setIsCheckingLivePrice(false);
        }
      });

    return () => controller.abort();
  }, [product.id, product.affiliateUrl]);

  useEffect(() => {
    return () => {
      for (const url of blobUrlsRef.current) {
        URL.revokeObjectURL(url);
      }
      blobUrlsRef.current = [];
    };
  }, []);

  const baseGallery = product.gallery.length > 0 ? product.gallery : [product.image];
  const combinedPhotos = [...baseGallery, ...extraImages];
  const activeVideoRaw = uploadedVideoUrl || product.videoUrl || null;
  const parsedVideo: ParsedProductVideo | null = parseProductVideo(activeVideoRaw);

  type GalleryMediaItem =
    | { id: string; kind: "image"; src: string; photoIndex: number }
    | { id: string; kind: "video"; video: ParsedProductVideo; poster: string }
    | { id: string; kind: "external-video"; poster: string };

  const mediaItems: GalleryMediaItem[] = [
    ...combinedPhotos.map((src, idx) => ({
      id: `img-${idx}-${src.slice(-12)}`,
      kind: "image" as const,
      src,
      photoIndex: idx,
    })),
    ...(parsedVideo
      ? [
          {
            id: "video-inline",
            kind: "video" as const,
            video: parsedVideo,
            poster: combinedPhotos[0] ?? product.image,
          },
        ]
      : product.hasMarketplaceVideo
      ? [
          {
            id: "video-marketplace",
            kind: "external-video" as const,
            poster: combinedPhotos[0] ?? product.image,
          },
        ]
      : []),
  ];

  const videoItemIndex = mediaItems.findIndex((m) => m.kind !== "image");

  useEffect(() => {
    if (lightboxIdx === null) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setLightboxIdx(null);
      else if (e.key === "ArrowRight") {
        setLightboxIdx((prev) =>
          prev === null ? null : (prev + 1) % combinedPhotos.length
        );
      } else if (e.key === "ArrowLeft") {
        setLightboxIdx((prev) =>
          prev === null
            ? null
            : (prev - 1 + combinedPhotos.length) % combinedPhotos.length
        );
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [lightboxIdx, combinedPhotos.length]);

  const safeIdx = Math.min(activeMediaIdx, Math.max(0, mediaItems.length - 1));
  const currentMedia = mediaItems[safeIdx] ?? {
    id: "fallback",
    kind: "image" as const,
    src: product.image,
    photoIndex: 0,
  };

  const stepMedia = (delta: number) => {
    if (mediaItems.length <= 1) return;
    setActiveMediaIdx((prev) => (prev + delta + mediaItems.length) % mediaItems.length);
  };

  const scrollThumbs = (dir: -1 | 1) => {
    thumbsStripRef.current?.scrollBy({ left: dir * 180, behavior: "smooth" });
  };

  const handleAttachLocalMedia = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files: File[] = e.target.files ? Array.from(e.target.files) : [];
    if (files.length === 0) return;
    const addedPhotos: string[] = [];
    let addedVideo: string | null = null;

    for (const file of files) {
      if (file.type.startsWith("image/")) {
        const objUrl = URL.createObjectURL(file);
        blobUrlsRef.current.push(objUrl);
        addedPhotos.push(objUrl);
      } else if (file.type.startsWith("video/")) {
        const objUrl = URL.createObjectURL(file);
        blobUrlsRef.current.push(objUrl);
        addedVideo = objUrl;
      }
    }

    if (addedPhotos.length > 0) {
      setExtraImages((prev) => [...prev, ...addedPhotos]);
    }
    if (addedVideo) {
      setUploadedVideoUrl(addedVideo);
    }

    if (addedPhotos.length > 0 || addedVideo) {
      onShowToast(
        addedPhotos.length > 0 && addedVideo
          ? `${addedPhotos.length} foto(s) e vídeo adicionados à galeria`
          : addedVideo
          ? "Vídeo do produto adicionado à galeria"
          : `${addedPhotos.length} foto(s) adicionada(s) à galeria`
      );
    }
    e.target.value = "";
  };

  const safeAffiliateUrl = /^https:\/\//i.test(product.affiliateUrl)
    ? product.affiliateUrl
    : "https://shopee.com.br";
  const isMercadoLivre = product.platform === "Mercado Livre";
  const platformPreposition = isMercadoLivre ? "no Mercado Livre" : "na Shopee";
  const isLowerPixPrice =
    !isMercadoLivre &&
    liveSyncedPrice !== null &&
    product.price > 0 &&
    liveSyncedPrice.price > product.price &&
    (liveSyncedPrice.price - product.price) / liveSyncedPrice.price <= 0.22;
  const standardNonPixPrice = isLowerPixPrice ? liveSyncedPrice.price : null;
  const displayPrice = isLowerPixPrice
    ? product.price
    : liveSyncedPrice?.price ?? product.price;
  const displayOriginalPrice =
    isLowerPixPrice
      ? Math.max(
          product.originalPrice,
          liveSyncedPrice?.originalPrice ?? liveSyncedPrice?.price ?? displayPrice
        )
      : liveSyncedPrice !== null
      ? liveSyncedPrice.originalPrice ?? displayPrice
      : product.originalPrice;
  const displayDiscountPercent =
    displayOriginalPrice > displayPrice
      ? Math.max(1, Math.round(((displayOriginalPrice - displayPrice) / displayOriginalPrice) * 100))
      : 0;
  const installmentVal = displayPrice / product.installmentsCount;
  const fullVariantLabel = selectedSize
    ? `${selectedVariant} · Tam. ${selectedSize}`
    : selectedVariant;

  const relatedProducts = catalogProducts.filter((p) => p.id !== product.id)
    .sort((a, b) => (a.category === product.category ? -1 : 1) - (b.category === product.category ? -1 : 1))
    .slice(0, 4);

  const filteredReviews = reviewStarFilter
    ? product.reviews.filter((r) => r.rating === reviewStarFilter)
    : product.reviews;

  const recommendedSize = (() => {
    if (!product.sizeGuide) return null;
    const b = Number(finderBusto) || 94;
    const c = Number(finderCintura) || 74;
    const match = product.sizeGuide.find((row) => b <= row.busto && c <= row.cintura);
    return match ? match.size : product.sizeGuide[product.sizeGuide.length - 1].size;
  })();

  const savingsAmount = Math.max(0, displayOriginalPrice - displayPrice);
  const productDeepLink =
    typeof window !== "undefined"
      ? `${window.location.origin}${window.location.pathname}?produto=${encodeURIComponent(
          product.slug
        )}`
      : safeAffiliateUrl;

  const whatsappShareHref = `https://wa.me/?text=${encodeURIComponent(
    `Olha esse achadinho que encontrei: ${product.title}${
      displayPrice > 0
        ? `\nPor ${formatBRL(displayPrice)}${
            savingsAmount >= 1 ? ` (economia de ${formatBRL(savingsAmount)})` : ""
          }!`
        : `\nConfira o valor atualizado ${platformPreposition}!`
    }\nVeja fotos e link oficial aqui: ${productDeepLink}`
  )}`;

  const handleShare = () => {
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(productDeepLink).catch(() => {});
    }
    onShowToast("Link direto do produto copiado para divulgar");
  };

  return (
    <motion.div
      key={product.id}
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
      className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 pt-4 pb-28 lg:pb-16 space-y-4"
    >
      {/* Breadcrumb Bar (Exact Shopee Hierarchy) */}
      <nav
        aria-label="Navegação estrutural"
        className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-secondary"
      >
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={onBackHome}
            className="text-berry hover:underline font-semibold cursor-pointer"
          >
            Clube de Achadinhos
          </button>
          <ChevronRight className="w-3.5 h-3.5 text-ink-muted" />
          <button
            type="button"
            onClick={() => onOpenCategory(product.category)}
            className="text-berry hover:underline font-semibold cursor-pointer"
          >
            {product.categoryLabel}
          </button>
          <ChevronRight className="w-3.5 h-3.5 text-ink-muted" />
          <span className="text-ink-muted">{product.subcategoryLabel}</span>
          <ChevronRight className="w-3.5 h-3.5 text-ink-muted" />
          <span className="text-ink font-medium truncate max-w-[260px] sm:max-w-md">
            {product.shortTitle}
          </span>
        </div>

        <button
          type="button"
          onClick={onBackHome}
          className="inline-flex items-center gap-1 text-xs font-bold text-ink hover:text-berry transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Voltar para vitrine</span>
        </button>
      </nav>

      {/* MAIN PRODUCT CARD (Shopee 2-Column Split) */}
      <section className="rounded-2xl bg-white border border-line p-4 sm:p-6 lg:p-7 shadow-xs">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 lg:gap-9">
          {/* Left Gallery Column (Photos + Video Carousel) */}
          <div className="lg:col-span-5 space-y-3">
            <div className="relative aspect-square w-full rounded-xl overflow-hidden bg-surface-subtle border border-line group">
              {currentMedia.kind === "image" && (
                <a
                  href={safeAffiliateUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => onTrackBuyClick?.(product, "product_photo")}
                  title={`Abrir anúncio oficial ${platformPreposition}`}
                  className="block w-full h-full cursor-pointer"
                >
                  <AnimatePresence mode="wait">
                    <motion.img
                      key={currentMedia.id}
                      src={currentMedia.src}
                      alt={product.title}
                      initial={{ opacity: 0.45, scale: 1.02 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0.45 }}
                      transition={{ duration: 0.22 }}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                    />
                  </AnimatePresence>

                  <div className="absolute inset-x-0 bottom-0 p-3 bg-gradient-to-t from-ink/80 via-ink/35 to-transparent flex items-end justify-between gap-2 pointer-events-none">
                    <span className="text-[11px] font-semibold text-white/95 drop-shadow-xs">
                      Clique na foto para finalizar {platformPreposition}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-extrabold shadow-sm shrink-0 transition-transform duration-200 group-hover:scale-105 ${
                        isMercadoLivre
                          ? "bg-[#FFE600] text-[#1A2138]"
                          : "bg-[#EE4D2D] text-white"
                      }`}
                    >
                      <span>Ir para anúncio</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </span>
                  </div>
                </a>
              )}

              {currentMedia.kind === "video" && (
                <div className="relative w-full h-full bg-[#0F131D] flex items-center justify-center">
                  {currentMedia.video.kind === "native" ? (
                    <video
                      key={currentMedia.video.src}
                      src={currentMedia.video.src}
                      poster={currentMedia.poster}
                      controls
                      autoPlay
                      muted
                      playsInline
                      loop
                      className="w-full h-full object-contain"
                    />
                  ) : (
                    <iframe
                      key={currentMedia.video.embedUrl}
                      src={currentMedia.video.embedUrl}
                      title={currentMedia.video.label}
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      allowFullScreen
                      referrerPolicy="strict-origin-when-cross-origin"
                      className="w-full h-full border-0"
                    />
                  )}
                </div>
              )}

              {currentMedia.kind === "external-video" && (
                <a
                  href={safeAffiliateUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="relative block w-full h-full cursor-pointer group/vid"
                >
                  <img
                    src={currentMedia.poster}
                    alt={`Vídeo oficial de ${product.shortTitle}`}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover brightness-75 group-hover/vid:scale-105 transition-transform duration-500"
                  />
                  <div className="absolute inset-0 bg-ink/45 flex flex-col items-center justify-center text-center p-6 gap-3">
                    <div
                      className={`w-16 h-16 rounded-full flex items-center justify-center shadow-xl transition-transform duration-200 group-hover/vid:scale-110 ${
                        isMercadoLivre
                          ? "bg-[#FFE600] text-[#1A2138]"
                          : "bg-[#EE4D2D] text-white"
                      }`}
                    >
                      <Play weight="fill" className="w-7 h-7 ml-0.5" />
                    </div>
                    <div className="space-y-1 max-w-xs">
                      <p className="text-sm font-extrabold text-white drop-shadow-xs">
                        Vídeo oficial disponível {platformPreposition}
                      </p>
                      <p className="text-xs text-white/85">
                        Clique para assistir o vídeo completo e ver todas as fotos direto no anúncio
                      </p>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-extrabold shadow-md ${
                        isMercadoLivre
                          ? "bg-[#FFE600] text-[#1A2138]"
                          : "bg-[#EE4D2D] text-white"
                      }`}
                    >
                      <VideoCamera weight="fill" className="w-4 h-4" />
                      <span>Assistir vídeo {platformPreposition}</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </span>
                  </div>
                </a>
              )}

              {/* Platform Badge */}
              <span
                className={`pointer-events-none absolute top-3 left-3 px-2.5 py-1 rounded-md text-xs font-bold shadow-xs ${
                  product.platform === "Shopee"
                    ? "bg-[#EE4D2D] text-white"
                    : "bg-[#FFE600] text-[#1A2138]"
                }`}
              >
                {product.platform} · {product.storeBadge}
              </span>

              {/* Media Index Counter + Zoom Trigger */}
              <div className="absolute top-3 right-3 z-10 flex items-center gap-1.5">
                {currentMedia.kind === "image" && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      setLightboxIdx(currentMedia.photoIndex);
                    }}
                    title="Ampliar foto em tela cheia"
                    aria-label="Ampliar foto em tela cheia"
                    className="w-8 h-8 rounded-md bg-ink/75 hover:bg-ink text-white flex items-center justify-center backdrop-blur-xs transition-colors cursor-pointer"
                  >
                    <MagnifyingGlassPlus weight="bold" className="w-4 h-4" />
                  </button>
                )}
                {mediaItems.length > 1 && (
                  <span className="pointer-events-none px-2 py-1 rounded-md bg-ink/70 text-white text-[11px] font-bold tabular-nums backdrop-blur-xs">
                    {currentMedia.kind === "image" ? "Foto" : "Vídeo"} {safeIdx + 1}/{mediaItems.length}
                  </span>
                )}
              </div>

              {/* Prev / Next Stage Arrows */}
              {mediaItems.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      stepMedia(-1);
                    }}
                    aria-label="Mídia anterior"
                    className="absolute left-2.5 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-white/90 hover:bg-white text-ink shadow-md flex items-center justify-center transition-all cursor-pointer z-10"
                  >
                    <ChevronLeft weight="bold" className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      stepMedia(1);
                    }}
                    aria-label="Próxima mídia"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-white/90 hover:bg-white text-ink shadow-md flex items-center justify-center transition-all cursor-pointer z-10"
                  >
                    <ChevronRight weight="bold" className="w-4 h-4" />
                  </button>
                </>
              )}
            </div>

            {/* Scrollable Shopee-Style Thumbnail Strip (Photos + Video) */}
            <div className="relative flex items-center gap-1.5">
              {mediaItems.length > 4 && (
                <button
                  type="button"
                  onClick={() => scrollThumbs(-1)}
                  aria-label="Rolar miniaturas para a esquerda"
                  className="w-7 h-16 rounded-lg bg-surface-subtle hover:bg-line border border-line flex items-center justify-center text-ink shrink-0 cursor-pointer"
                >
                  <ChevronLeft weight="bold" className="w-3.5 h-3.5" />
                </button>
              )}

              <div
                ref={thumbsStripRef}
                className="flex-1 flex items-center gap-2 overflow-x-auto no-scrollbar py-0.5"
              >
                {mediaItems.map((item, idx) => {
                  const isActive = safeIdx === idx;
                  const thumbSrc = item.kind === "image" ? item.src : item.poster;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setActiveMediaIdx(idx)}
                      onMouseEnter={() => {
                        if (item.kind === "image") setActiveMediaIdx(idx);
                      }}
                      className={`relative w-[74px] h-[74px] sm:w-[82px] sm:h-[82px] rounded-lg overflow-hidden border-2 transition-all cursor-pointer shrink-0 ${
                        isActive
                          ? "border-berry ring-2 ring-berry/20"
                          : "border-line hover:border-line-strong opacity-80 hover:opacity-100"
                      }`}
                    >
                      <img
                        src={thumbSrc}
                        alt={
                          item.kind === "image"
                            ? `${product.shortTitle} foto ${idx + 1}`
                            : `Vídeo de ${product.shortTitle}`
                        }
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                      {item.kind !== "image" && (
                        <div className="absolute inset-0 bg-ink/45 flex flex-col items-center justify-center gap-0.5 text-white">
                          <span className="w-7 h-7 rounded-full bg-ink/75 border border-white/60 flex items-center justify-center">
                            <Play weight="fill" className="w-3.5 h-3.5 ml-0.5" />
                          </span>
                          <span className="text-[9px] font-extrabold uppercase tracking-wide">
                            Vídeo
                          </span>
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>

              {mediaItems.length > 4 && (
                <button
                  type="button"
                  onClick={() => scrollThumbs(1)}
                  aria-label="Rolar miniaturas para a direita"
                  className="w-7 h-16 rounded-lg bg-surface-subtle hover:bg-line border border-line flex items-center justify-center text-ink shrink-0 cursor-pointer"
                >
                  <ChevronRight weight="bold" className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Quick Photos / Video Switcher + Local Media Attachment */}
            <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg bg-surface-subtle border border-line text-[11.5px]">
              <div className="flex items-center gap-2 flex-wrap">
                {videoItemIndex >= 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      setActiveMediaIdx(safeIdx === videoItemIndex ? 0 : videoItemIndex)
                    }
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md font-extrabold transition-colors cursor-pointer ${
                      safeIdx === videoItemIndex
                        ? "bg-ink text-[#FFE600]"
                        : "bg-berry text-white hover:bg-berry-dark"
                    }`}
                  >
                    <VideoCamera weight="fill" className="w-3.5 h-3.5" />
                    <span>
                      {safeIdx === videoItemIndex
                        ? `Ver fotos (${combinedPhotos.length})`
                        : parsedVideo
                        ? "Assistir vídeo aqui"
                        : "Ver vídeo do anúncio"}
                    </span>
                  </button>
                )}

                <label className="inline-flex items-center gap-1.5 font-bold text-ink hover:text-berry transition-colors cursor-pointer">
                  <UploadSimple weight="bold" className="w-3.5 h-3.5 text-berry" />
                  <span>+ Fotos ou vídeo</span>
                  <input
                    type="file"
                    accept="image/*,video/mp4,video/webm,video/quicktime"
                    multiple
                    onChange={handleAttachLocalMedia}
                    className="hidden"
                  />
                </label>
              </div>

              <a
                href={safeAffiliateUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-bold text-berry hover:underline"
              >
                <span>Ver anúncio {platformPreposition}</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>

            {/* Share, WhatsApp Divulgar & Favorite Bar */}
            <div className="pt-2 flex flex-wrap items-center justify-between gap-2.5 border-t border-line text-xs text-ink-secondary">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={handleShare}
                  className="inline-flex items-center gap-1.5 hover:text-berry font-semibold transition-colors cursor-pointer"
                >
                  <Copy className="w-4 h-4 text-berry" />
                  <span>Copiar link</span>
                </button>

                <span aria-hidden="true" className="h-3.5 w-px bg-line" />

                <a
                  href={whatsappShareHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-deal-green hover:underline font-bold transition-colors"
                >
                  <WhatsappLogo weight="fill" className="w-4 h-4" />
                  <span>Divulgar no WhatsApp</span>
                </a>
              </div>

              <button
                type="button"
                onClick={() => {
                  setFavorited((v) => !v);
                  onShowToast(
                    favorited
                      ? "Removido dos seus favoritos"
                      : "Adicionado aos seus favoritos"
                  );
                }}
                className="inline-flex items-center gap-1.5 hover:text-berry font-semibold transition-colors cursor-pointer tabular-nums"
              >
                <Heart
                  className={`w-4 h-4 ${
                    favorited ? "fill-berry text-berry" : "text-berry"
                  }`}
                />
                <span>
                  Favoritar ({((product.favoritesCount + (favorited ? 1 : 0)) / 1000).toFixed(1).replace(".", ",")} mil)
                </span>
              </button>
            </div>
          </div>

          {/* Right Purchase Column (Exact Shopee Alignment) */}
          <div className="lg:col-span-7 flex flex-col justify-between gap-5">
            <div className="space-y-4">
              {/* Title with inline badge */}
              <div className="space-y-2">
                <h1 className="font-display text-2xl sm:text-[1.75rem] font-extrabold leading-snug text-ink">
                  <span className="inline-block align-middle mr-1.5 px-2 py-0.5 rounded bg-ink text-[#FFE600] font-promo text-[12px] font-black tracking-wide tabular-nums">
                    {formatProductNumber(product.productNumber)}
                  </span>
                  <span className="inline-block align-middle mr-2 px-2 py-0.5 rounded bg-berry text-white font-sans text-[11px] font-bold tracking-wide">
                    {product.storeBadge}
                  </span>
                  {product.title}
                </h1>

                {/* Rating | Reviews | Sold Row */}
                <div className="flex flex-wrap items-center gap-3 text-xs sm:text-sm tabular-nums">
                  <span className="inline-flex items-center gap-1 font-bold text-berry border-b border-berry">
                    {product.rating.toFixed(1).replace(".", ",")}
                    <span className="inline-flex items-center ml-0.5">
                      {[1, 2, 3, 4, 5].map((n) => (
                        <Star
                          key={n}
                          className="w-3.5 h-3.5 fill-gold text-gold"
                        />
                      ))}
                    </span>
                  </span>
                  <span aria-hidden="true" className="text-line-strong">|</span>
                  <span className="text-ink">
                    <strong className="border-b border-ink-muted/60">
                      {product.reviewCountLabel}
                    </strong>{" "}
                    <span className="text-ink-muted">Avaliações</span>
                  </span>
                  <span aria-hidden="true" className="text-line-strong">|</span>
                  <span className="text-ink">
                    <strong>{product.soldLabel}</strong>
                  </span>
                </div>
              </div>

              {/* Shopee Signature Tinted Price Strip + Pix/Cupom Smart Pricing */}
              <div className="rounded-xl bg-surface-subtle border border-line px-4 sm:px-5 py-4 space-y-2 tabular-nums">
                {displayPrice > 0 ? (
                  <>
                    <div className="flex flex-wrap items-baseline gap-2.5">
                      <span className="font-display text-3xl sm:text-[2.15rem] font-extrabold text-berry leading-none">
                        {formatBRL(displayPrice)}
                        {product.priceMax && !liveSyncedPrice ? ` - ${formatBRL(product.priceMax)}` : ""}
                      </span>
                      {!isMercadoLivre && (
                        <a
                          href={safeAffiliateUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() => onTrackBuyClick?.(product, "product_page")}
                          className="inline-flex items-center gap-0.5 text-xs sm:text-sm font-extrabold text-berry hover:underline"
                        >
                          <span>
                            {isLowerPixPrice
                              ? "no Pix com cupom"
                              : "ou menos no Pix com cupom"}
                          </span>
                          <ChevronRight weight="bold" className="w-3.5 h-3.5" />
                        </a>
                      )}
                      {displayOriginalPrice > displayPrice && (
                        <span className="text-sm text-ink-muted line-through">
                          {formatBRL(displayOriginalPrice)}
                        </span>
                      )}
                      {displayDiscountPercent > 0 && (
                        <span className="px-2 py-0.5 rounded bg-berry text-white font-promo text-xs font-bold tracking-wide">
                          -{displayDiscountPercent}% OFF
                        </span>
                      )}
                    </div>

                    {standardNonPixPrice && standardNonPixPrice > displayPrice && (
                      <p className="text-xs font-medium text-ink-secondary">
                        ou {formatBRL(standardNonPixPrice)} sem cupom em outros métodos de pagamento
                      </p>
                    )}

                    {savingsAmount >= 1 && (
                      <p className="text-xs font-bold text-deal-green">
                        Você economiza {formatBRL(savingsAmount)} em relação ao preço anterior
                      </p>
                    )}

                    {!isMercadoLivre && (
                      <div className="pt-1.5 flex flex-wrap items-center justify-between gap-2 border-t border-line/70 text-xs">
                        <span className="text-ink-secondary font-medium">
                          Cupons de loja e desconto extra no Pix aplicados direto no checkout da Shopee
                        </span>
                        <a
                          href={safeAffiliateUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() => onTrackBuyClick?.(product, "product_page")}
                          className="px-3 py-1 rounded-md bg-[#EE4D2D] hover:bg-[#D63516] text-white text-[11px] font-extrabold inline-flex items-center gap-1 shrink-0 transition-colors"
                        >
                          <span>Ativar cupons na Shopee</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>
                    )}

                    <p className="text-[11px] font-semibold text-ink-muted flex items-center gap-1.5">
                      {liveSyncedPrice ? (
                        <span className="text-deal-green font-bold">
                          Preço sincronizado com o anúncio ({liveSyncedPrice.source})
                        </span>
                      ) : isCheckingLivePrice ? (
                        <span>Verificando preço atualizado {platformPreposition}...</span>
                      ) : (
                        <span>
                          Valor sujeito a alteração {platformPreposition} · confirme no botão de compra
                        </span>
                      )}
                    </p>
                  </>
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="space-y-1">
                      <p className="font-display text-lg sm:text-xl font-extrabold text-berry leading-tight">
                        Preço atualizado em tempo real {platformPreposition}
                      </p>
                      <p className="text-xs font-medium text-ink-secondary">
                        {isCheckingLivePrice
                          ? `Consultando valor oficial ${platformPreposition}...`
                          : `O valor e os descontos no Pix acompanham direto o anúncio oficial.`}
                      </p>
                    </div>
                    <a
                      href={safeAffiliateUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => onTrackBuyClick?.(product, "product_page")}
                      className="px-4 py-2 rounded-lg bg-berry hover:bg-berry-dark text-white text-xs font-extrabold inline-flex items-center gap-1.5 shrink-0 transition-colors"
                    >
                      <span>Ver preço agora</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                )}
              </div>

              {/* Shopee 2-Column Spec Grid */}
              <div className="space-y-4 pt-1 text-sm">
                {/* Credit Card / Installments */}
                {displayPrice > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-1.5 sm:gap-3 items-baseline">
                    <span className="sm:col-span-3 text-xs sm:text-sm text-ink-muted">
                      Parcelamento
                    </span>
                    <div className="sm:col-span-9 text-ink font-medium tabular-nums">
                      <span>
                        Até {product.installmentsCount}x de{" "}
                        <strong className="text-deal-green">
                          {formatBRL(installmentVal)}
                        </strong>{" "}
                        · consulte condições {platformPreposition}
                      </span>
                    </div>
                  </div>
                )}

                {/* Shipping (Connected / Honest Marketplace Calculation) */}
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-1.5 sm:gap-3 items-start">
                  <span className="sm:col-span-3 text-xs sm:text-sm text-ink-muted">
                    Envio & Frete
                  </span>
                  <div className="sm:col-span-9 space-y-1.5">
                    <p className="inline-flex items-center gap-1.5 font-semibold text-ink">
                      <Truck className="w-4 h-4 text-ink-secondary shrink-0" />
                      <span>Enviado de {product.shippingOrigin}</span>
                    </p>

                    {product.shippingVerified && product.freeShipping ? (
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="inline-flex items-center gap-1 font-bold text-deal-green">
                          {product.isFullDelivery && (
                            <Zap weight="fill" className="w-3.5 h-3.5 text-deal-green" />
                          )}
                          <span>
                            {product.isFullDelivery
                              ? `Frete grátis FULL confirmado (${product.platform})`
                              : `Frete grátis confirmado (${product.platform})`}
                          </span>
                        </span>
                        <a
                          href={safeAffiliateUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-bold text-berry hover:underline"
                        >
                          <span>Conferir prazo para seu CEP</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>
                    ) : (
                      <div className="rounded-lg bg-surface-subtle border border-line px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="text-ink-secondary font-medium">
                          Frete, prazo e disponibilidade de frete grátis dependem do seu CEP {platformPreposition}.
                        </span>
                        <a
                          href={safeAffiliateUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-bold text-berry hover:underline shrink-0"
                        >
                          <span>Consultar frete {platformPreposition}</span>
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      </div>
                    )}
                  </div>
                </div>

                {/* Variants / Estampa */}
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 sm:gap-3 items-start">
                  <span className="sm:col-span-3 text-xs sm:text-sm text-ink-muted pt-1.5">
                    Opção / Cor
                  </span>
                  <div className="sm:col-span-9 flex flex-wrap gap-2">
                    {product.variants.map((variant) => {
                      const active = selectedVariant === variant;
                      return (
                        <button
                          key={variant}
                          type="button"
                          onClick={() => setSelectedVariant(variant)}
                          className={`px-3 py-2 rounded-lg border text-xs font-semibold transition-all cursor-pointer ${
                            active
                              ? "border-berry bg-berry-soft text-berry"
                              : "border-line-strong bg-white text-ink hover:border-berry/60"
                          }`}
                        >
                          {variant}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Sizes (When Applicable — exact Screenshot 4!) */}
                {product.sizes && product.sizes.length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 sm:gap-3 items-start">
                    <span className="sm:col-span-3 text-xs sm:text-sm text-ink-muted pt-1.5">
                      Tamanho
                    </span>
                    <div className="sm:col-span-9 space-y-2">
                      <div className="flex flex-wrap gap-2">
                        {product.sizes.map((size) => {
                          const active = selectedSize === size;
                          return (
                            <button
                              key={size}
                              type="button"
                              onClick={() => setSelectedSize(size)}
                              className={`min-w-[52px] px-3 py-2 rounded-lg border text-xs font-bold transition-all cursor-pointer ${
                                active
                                  ? "border-berry bg-berry-soft text-berry"
                                  : "border-line-strong bg-white text-ink hover:border-berry/60"
                              }`}
                            >
                              {size}
                            </button>
                          );
                        })}
                      </div>
                      {product.sizeGuide && (
                        <button
                          type="button"
                          onClick={() =>
                            sizeGuideRef.current?.scrollIntoView({
                              behavior: "smooth",
                              block: "center",
                            })
                          }
                          className="inline-flex items-center gap-1 text-xs font-semibold text-[#1d4ed8] hover:underline cursor-pointer"
                        >
                          <Ruler className="w-3.5 h-3.5" />
                          <span>Guia de Tamanhos</span>
                          <ChevronRight className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {/* Quantity Stepper */}
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 sm:gap-3 items-center">
                  <span className="sm:col-span-3 text-xs sm:text-sm text-ink-muted">
                    Quantidade
                  </span>
                  <div className="sm:col-span-9 flex items-center gap-4">
                    <div className="inline-flex items-center border border-line-strong rounded-lg bg-white">
                      <button
                        type="button"
                        onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                        aria-label="Diminuir quantidade"
                        className="w-9 h-9 flex items-center justify-center text-ink hover:bg-surface-subtle cursor-pointer"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="w-10 text-center font-mono text-sm font-bold text-ink tabular-nums">
                        {quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => setQuantity((q) => Math.min(20, q + 1))}
                        aria-label="Aumentar quantidade"
                        className="w-9 h-9 flex items-center justify-center text-ink hover:bg-surface-subtle cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <span className="text-xs text-ink-muted">
                      Estoque disponível na loja oficial
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Iconic Dual Shopee / ML Action Buttons */}
            <div className="pt-4 border-t border-line flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
              <button
                type="button"
                onClick={() => onAddToBag(product, fullVariantLabel, quantity)}
                className="flex-1 inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-xl bg-berry-soft hover:bg-[#ffe1d8] border-2 border-berry text-berry text-sm font-extrabold transition-all active:scale-[0.985] cursor-pointer whitespace-nowrap"
              >
                <ShoppingCart className="w-4 h-4" />
                <span>Adicionar à Sacola</span>
              </button>

              <a
                href={safeAffiliateUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => onTrackBuyClick?.(product, "product_page")}
                className={`flex-1 clube-sheen-btn inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-xl text-sm font-extrabold shadow-md transition-all active:scale-[0.985] whitespace-nowrap ${
                  isMercadoLivre
                    ? "bg-[#FFE600] hover:bg-[#F2DA00] text-[#1A2138]"
                    : "bg-[#EE4D2D] hover:bg-[#D63516] text-white"
                }`}
              >
                <span>Comprar {platformPreposition}</span>
                <ExternalLink className="w-4 h-4" />
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* SELLER / STORE INFO STRIP (Exact Screenshot 4 Bottom!) */}
      <section className="rounded-2xl bg-white border border-line p-5 shadow-xs">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="flex items-center gap-4 lg:pr-8 lg:border-r border-line">
            <div className="w-16 h-16 rounded-full bg-ink text-gold-bright font-display text-lg font-extrabold flex items-center justify-center shrink-0 border-2 border-gold/40">
              {product.storeName.slice(0, 2).toUpperCase()}
            </div>
            <div className="space-y-1.5">
              <div>
                <h2 className="font-display text-lg font-extrabold text-ink leading-tight">
                  {product.storeName}
                </h2>
                <p className="text-xs text-deal-green font-semibold inline-flex items-center gap-1">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  Vendedor verificado na curadoria Clube de Achadinhos
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => onOpenStore(product.storeSlug)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-berry-soft border border-berry/40 text-berry text-xs font-bold hover:bg-berry hover:text-white transition-colors cursor-pointer"
                >
                  <Store className="w-3.5 h-3.5" />
                  <span>Ver Página Da Loja</span>
                </button>
                <a
                  href={safeAffiliateUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-line-strong text-ink text-xs font-semibold hover:border-berry hover:text-berry transition-colors"
                >
                  <span>Abrir {platformPreposition}</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            </div>
          </div>

          <div className="flex-1 grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs tabular-nums">
            <div className="space-y-0.5">
              <p className="text-ink-muted">Avaliações</p>
              <p className="font-bold text-berry text-sm">
                {product.storeMetrics.reviews}
              </p>
            </div>
            <div className="space-y-0.5">
              <p className="text-ink-muted">Taxa de Resposta</p>
              <p className="font-bold text-berry text-sm">
                {product.storeMetrics.responseRate}
              </p>
            </div>
            <div className="space-y-0.5">
              <p className="text-ink-muted">Produtos Ativos</p>
              <p className="font-bold text-berry text-sm">
                {product.storeMetrics.products}
              </p>
            </div>
            <div className="space-y-0.5">
              <p className="text-ink-muted">Seguidores</p>
              <p className="font-bold text-berry text-sm">
                {product.storeMetrics.followers}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* BOTTOM 2-COLUMN SPLIT: Details + Size Guide + Description + Reviews (Left 9 cols) | Principais Escolhas (Right 3 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <div className="lg:col-span-9 space-y-4">
          {/* Detalhes + Guia de Tamanhos + Descrição */}
          <section className="rounded-2xl bg-white border border-line p-5 sm:p-7 shadow-xs space-y-7">
            {/* Detalhes do Produto */}
            <div className="space-y-4">
              <h2 className="px-3.5 py-2.5 rounded-lg bg-surface-subtle font-display text-base sm:text-lg font-extrabold text-ink">
                Detalhes Do Produto
              </h2>
              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-3 px-2 text-xs sm:text-sm">
                <div className="flex justify-between sm:justify-start gap-4">
                  <dt className="text-ink-muted w-32 shrink-0">Categoria</dt>
                  <dd className="text-ink font-medium">
                    {product.categoryLabel} &gt; {product.subcategoryLabel}
                  </dd>
                </div>
                <div className="flex justify-between sm:justify-start gap-4">
                  <dt className="text-ink-muted w-32 shrink-0">Plataforma</dt>
                  <dd className="text-ink font-semibold">{product.platform}</dd>
                </div>
                <div className="flex justify-between sm:justify-start gap-4">
                  <dt className="text-ink-muted w-32 shrink-0">Estoque</dt>
                  <dd className="text-deal-green font-semibold">
                    Estoque disponível
                  </dd>
                </div>
                <div className="flex justify-between sm:justify-start gap-4">
                  <dt className="text-ink-muted w-32 shrink-0">Envio de</dt>
                  <dd className="text-ink font-medium inline-flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-berry" />
                    {product.shippingOrigin}
                  </dd>
                </div>
              </dl>
            </div>

            {/* Interactive Guia de Tamanhos (Exact Screenshot 5!) */}
            {product.sizeGuide && (
              <div ref={sizeGuideRef} className="space-y-4">
                <h2 className="px-3.5 py-2.5 rounded-lg bg-surface-subtle font-display text-base sm:text-lg font-extrabold text-ink">
                  Guia De Tamanhos
                </h2>

                <div className="space-y-3 px-1">
                  <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 rounded-xl border border-berry/30 bg-berry-soft/60">
                    <span className="inline-flex items-center gap-2 text-xs sm:text-sm font-semibold text-ink">
                      <Ruler className="w-4 h-4 text-berry" />
                      Descubra seu tamanho ideal em segundos
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowSizeFinder((v) => !v)}
                      className="text-xs font-bold text-berry hover:underline cursor-pointer"
                    >
                      {showSizeFinder ? "Fechar calculadora" : "Inserir Medidas ▸"}
                    </button>
                  </div>

                  <AnimatePresence>
                    {showSizeFinder && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: "auto" }}
                        exit={{ opacity: 0, height: 0 }}
                        className="overflow-hidden"
                      >
                        <div className="p-4 rounded-xl bg-surface-subtle border border-line flex flex-wrap items-end gap-4">
                          <div>
                            <label className="block text-[11px] font-semibold text-ink-muted mb-1">
                              Busto (cm)
                            </label>
                            <input
                              type="number"
                              value={finderBusto}
                              onChange={(e) => setFinderBusto(e.target.value)}
                              className="w-24 px-3 py-1.5 rounded-lg bg-white border border-line-strong text-sm font-mono text-ink"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-ink-muted mb-1">
                              Cintura (cm)
                            </label>
                            <input
                              type="number"
                              value={finderCintura}
                              onChange={(e) => setFinderCintura(e.target.value)}
                              className="w-24 px-3 py-1.5 rounded-lg bg-white border border-line-strong text-sm font-mono text-ink"
                            />
                          </div>
                          {recommendedSize && (
                            <div className="px-3.5 py-2 rounded-lg bg-deal-green-soft text-deal-green text-xs font-bold">
                              Tamanho sugerido: {recommendedSize}
                            </div>
                          )}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>

                  <div className="overflow-x-auto rounded-xl border border-line">
                    <table className="w-full text-center text-xs sm:text-sm tabular-nums">
                      <thead className="bg-surface-subtle text-ink font-bold border-b border-line">
                        <tr>
                          <th className="py-3 px-4">Tamanho (INT)</th>
                          <th className="py-3 px-4">Busto (cm)</th>
                          <th className="py-3 px-4">Cintura (cm)</th>
                          <th className="py-3 px-4">Quadril (cm)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-line text-ink-secondary">
                        {product.sizeGuide.map((row) => (
                          <tr
                            key={row.size}
                            className="hover:bg-surface-subtle/60"
                          >
                            <td className="py-2.5 px-4 font-bold text-ink">
                              {row.size}
                            </td>
                            <td className="py-2.5 px-4 font-mono">{row.busto}</td>
                            <td className="py-2.5 px-4 font-mono">{row.cintura}</td>
                            <td className="py-2.5 px-4 font-mono">{row.quadril}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

            {/* Descrição do Produto + Nota da Curadoria */}
            <div className="space-y-4">
              <h2 className="px-3.5 py-2.5 rounded-lg bg-surface-subtle font-display text-base sm:text-lg font-extrabold text-ink">
                Descrição Do Produto
              </h2>

              <div className="px-2 space-y-3 text-sm text-ink-secondary leading-relaxed">
                <div className="p-4 rounded-xl bg-berry-soft/65 border border-berry/20 space-y-1">
                  <p className="text-xs font-bold text-berry">
                    Análise da Curadoria Clube de Achadinhos
                  </p>
                  <p className="text-ink font-medium">“{product.curatorNote}”</p>
                </div>

                {product.descriptionLines.map((line) => (
                  <p key={line}>{line}</p>
                ))}

                <ul className="space-y-1.5 pt-2">
                  {product.highlights.map((item) => (
                    <li
                      key={item}
                      className="flex items-start gap-2 text-ink font-medium"
                    >
                      <Check className="w-4 h-4 text-deal-green shrink-0 mt-0.5" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>

                {/* Visual Editorial Lookbook (Real Product Photos + Video Showcase inside Description) */}
                {(combinedPhotos.length > 0 || parsedVideo) && (
                  <div className="pt-4 space-y-4">
                    <div className="flex items-center justify-between gap-2 border-t border-line pt-4">
                      <h3 className="font-display text-sm sm:text-base font-extrabold text-ink">
                        Galeria Visual do Anúncio ({combinedPhotos.length}{" "}
                        {combinedPhotos.length === 1 ? "foto" : "fotos"}
                        {parsedVideo ? " + vídeo" : ""})
                      </h3>
                      <a
                        href={safeAffiliateUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => onTrackBuyClick?.(product, "product_photo")}
                        className="text-xs font-bold text-berry hover:underline inline-flex items-center gap-1"
                      >
                        <span>Comprar {platformPreposition}</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    </div>

                    {parsedVideo && (
                      <div className="rounded-xl overflow-hidden border border-line bg-[#0F131D] aspect-video shadow-xs">
                        {parsedVideo.kind === "native" ? (
                          <video
                            src={parsedVideo.src}
                            poster={combinedPhotos[0] ?? product.image}
                            controls
                            playsInline
                            className="w-full h-full object-contain"
                          />
                        ) : (
                          <iframe
                            src={parsedVideo.embedUrl}
                            title={parsedVideo.label}
                            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                            allowFullScreen
                            referrerPolicy="strict-origin-when-cross-origin"
                            className="w-full h-full border-0"
                          />
                        )}
                      </div>
                    )}

                    <div
                      className={`grid gap-3 ${
                        combinedPhotos.length === 1
                          ? "grid-cols-1 max-w-md"
                          : combinedPhotos.length === 2
                          ? "grid-cols-1 sm:grid-cols-2"
                          : "grid-cols-2 sm:grid-cols-3"
                      }`}
                    >
                      {combinedPhotos.map((photoSrc, idx) => (
                        <button
                          key={`lookbook-${idx}-${photoSrc.slice(-12)}`}
                          type="button"
                          onClick={() => setLightboxIdx(idx)}
                          className="group relative aspect-square rounded-xl overflow-hidden bg-surface-subtle border border-line hover:border-berry transition-all cursor-pointer text-left"
                        >
                          <img
                            src={photoSrc}
                            alt={`${product.shortTitle} — detalhe ${idx + 1}`}
                            loading="lazy"
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover group-hover:scale-104 transition-transform duration-400"
                          />
                          <span className="absolute bottom-2 right-2 w-8 h-8 rounded-full bg-ink/75 text-white opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                            <MagnifyingGlassPlus weight="bold" className="w-4 h-4" />
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </section>

          {/* Avaliações Do Produto (Exact Screenshot 5 Bottom!) */}
          <section className="rounded-2xl bg-white border border-line p-5 sm:p-7 shadow-xs space-y-5">
            <h2 className="font-display text-lg sm:text-xl font-extrabold text-ink">
              Avaliações Do Produto
            </h2>

            <div className="rounded-xl bg-berry-soft/60 border border-berry/15 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center gap-5">
              <div className="text-center sm:text-left shrink-0 tabular-nums">
                <p className="font-display text-3xl font-extrabold text-berry leading-none">
                  {product.rating.toFixed(1).replace(".", ",")}{" "}
                  <span className="text-base font-semibold">de 5</span>
                </p>
                <div className="mt-1.5 flex items-center justify-center sm:justify-start gap-0.5">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <Star key={n} className="w-4 h-4 fill-gold text-gold" />
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setReviewStarFilter(null)}
                  className={`px-3.5 py-1.5 rounded-lg border text-xs font-bold cursor-pointer transition-colors ${
                    reviewStarFilter === null
                      ? "bg-white border-berry text-berry"
                      : "bg-white border-line text-ink-secondary hover:border-berry/50"
                  }`}
                >
                  Tudo ({product.reviews.length})
                </button>
                {[5, 4].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() =>
                      setReviewStarFilter(reviewStarFilter === star ? null : star)
                    }
                    className={`px-3.5 py-1.5 rounded-lg border text-xs font-bold cursor-pointer transition-colors ${
                      reviewStarFilter === star
                        ? "bg-white border-berry text-berry"
                        : "bg-white border-line text-ink-secondary hover:border-berry/50"
                    }`}
                  >
                    {star} Estrelas
                  </button>
                ))}
              </div>
            </div>

            <div className="divide-y divide-line">
              {filteredReviews.map((rev) => (
                <article key={rev.id} className="py-4 first:pt-1 space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-bold text-ink">{rev.author}</span>
                    <span className="text-ink-muted">{rev.date}</span>
                  </div>
                  <div className="flex items-center gap-1">
                    {Array.from({ length: rev.rating }).map((_, idx) => (
                      <Star
                        key={idx}
                        className="w-3.5 h-3.5 fill-gold text-gold"
                      />
                    ))}
                    <span className="ml-2 text-[11px] text-ink-muted">
                      Variação: {rev.variant}
                    </span>
                  </div>
                  <p className="text-sm text-ink-secondary leading-relaxed pt-0.5">
                    {rev.comment}
                  </p>
                </article>
              ))}
            </div>
          </section>
        </div>

        {/* Right Sidebar: Principais Escolhas Da Loja (Exact Screenshot 5!) */}
        <aside className="lg:col-span-3 rounded-2xl bg-white border border-line p-4 shadow-xs space-y-3">
          <h3 className="font-display text-sm font-extrabold text-ink-secondary">
            Principais Escolhas Do Clube
          </h3>

          <div className="grid grid-cols-2 lg:grid-cols-1 gap-3">
            {relatedProducts.map((rel) => (
              <button
                key={rel.id}
                type="button"
                onClick={() => onSelectProduct(rel)}
                className="group text-left rounded-xl border border-line hover:border-berry p-2.5 transition-all cursor-pointer space-y-2 bg-white"
              >
                <div className="aspect-square rounded-lg overflow-hidden bg-surface-subtle">
                  <img
                    src={rel.image}
                    alt={rel.shortTitle}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                </div>
                <p className="text-xs font-semibold text-ink group-hover:text-berry line-clamp-2 leading-snug">
                  {rel.shortTitle}
                </p>
                <div className="flex items-baseline gap-1.5 tabular-nums">
                  <span className="font-display text-sm font-extrabold text-berry">
                    {formatProductPrice(rel.price, rel.platform)}
                  </span>
                  {rel.price > 0 && rel.discountPercent > 0 && (
                    <span className="text-[10px] font-bold text-deal-green">
                      -{rel.discountPercent}%
                    </span>
                  )}
                </div>
              </button>
            ))}
          </div>
        </aside>
      </div>
      {/* STICKY MOBILE PURCHASE CTA BAR (Always visible while scrolling on mobile) */}
      <div className="lg:hidden fixed inset-x-0 bottom-0 z-40 bg-white/95 backdrop-blur-md border-t border-line shadow-[0_-6px_24px_rgba(26,33,56,0.12)] px-3.5 pt-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <div className="max-w-xl mx-auto flex items-center gap-2.5">
          <div className="min-w-0 shrink-0 tabular-nums">
            <p className="font-display text-base sm:text-lg font-black text-berry leading-none">
              {formatProductPrice(displayPrice, product.platform)}
            </p>
            {displayPrice > 0 && savingsAmount >= 1 ? (
              <p className="text-[10.5px] font-bold text-deal-green mt-0.5">
                -{formatBRL(savingsAmount)}
              </p>
            ) : (
              <p className="text-[10.5px] text-ink-muted mt-0.5">
                {product.platform}
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={() => onAddToBag(product, fullVariantLabel, quantity)}
            className="px-3.5 py-2.5 rounded-xl bg-berry-soft border border-berry text-berry text-xs font-extrabold inline-flex items-center justify-center gap-1.5 shrink-0 active:scale-[0.97] cursor-pointer"
          >
            <ShoppingCart className="w-4 h-4" />
            <span>Sacola</span>
          </button>

          <a
            href={safeAffiliateUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => onTrackBuyClick?.(product, "product_page")}
            className={`flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-extrabold shadow-md active:scale-[0.97] whitespace-nowrap ${
              isMercadoLivre
                ? "bg-[#FFE600] text-[#1A2138]"
                : "bg-[#EE4D2D] text-white"
            }`}
          >
            <span>Comprar {isMercadoLivre ? "no ML" : "na Shopee"}</span>
            <ExternalLink className="w-4 h-4 shrink-0" />
          </a>
        </div>
      </div>

      {/* FULLSCREEN PHOTO LIGHTBOX */}
      <AnimatePresence>
        {lightboxIdx !== null && combinedPhotos[lightboxIdx] && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setLightboxIdx(null)}
            className="fixed inset-0 z-50 bg-black/90 backdrop-blur-sm flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-label="Visualizador ampliado de fotos do produto"
          >
            <button
              type="button"
              onClick={() => setLightboxIdx(null)}
              aria-label="Fechar ampliação"
              className="absolute top-4 right-4 w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer"
            >
              <X weight="bold" className="w-5 h-5" />
            </button>

            {combinedPhotos.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setLightboxIdx(
                      (lightboxIdx - 1 + combinedPhotos.length) %
                        combinedPhotos.length
                    );
                  }}
                  aria-label="Foto anterior"
                  className="absolute left-3 sm:left-6 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer"
                >
                  <ChevronLeft weight="bold" className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setLightboxIdx((lightboxIdx + 1) % combinedPhotos.length);
                  }}
                  aria-label="Próxima foto"
                  className="absolute right-3 sm:right-6 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer"
                >
                  <ChevronRight weight="bold" className="w-5 h-5" />
                </button>
              </>
            )}

            <div
              onClick={(e) => e.stopPropagation()}
              className="max-w-3xl w-full flex flex-col items-center gap-3"
            >
              <img
                src={combinedPhotos[lightboxIdx]}
                alt={`${product.title} — foto ampliada ${lightboxIdx + 1}`}
                referrerPolicy="no-referrer"
                className="max-h-[78dvh] w-auto rounded-xl object-contain bg-white shadow-2xl"
              />
              <div className="flex items-center justify-between gap-4 w-full max-w-xl text-white text-xs">
                <span className="font-bold tabular-nums">
                  Foto {lightboxIdx + 1} de {combinedPhotos.length} ·{" "}
                  {product.shortTitle}
                </span>
                <a
                  href={safeAffiliateUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => onTrackBuyClick?.(product, "product_photo")}
                  className={`px-3.5 py-1.5 rounded-lg font-extrabold inline-flex items-center gap-1.5 shrink-0 ${
                    isMercadoLivre
                      ? "bg-[#FFE600] text-[#1A2138]"
                      : "bg-[#EE4D2D] text-white"
                  }`}
                >
                  <span>Comprar {platformPreposition}</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
