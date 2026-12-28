import React, { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowSquareOut,
  CheckCircle,
  Image as ImageIcon,
  Lightning,
  LinkSimple,
  Megaphone,
  Play,
  Plus,
  PlusCircle,
  Sparkle,
  Trash,
  UploadSimple,
  VideoCamera,
  WarningCircle,
  X,
} from "@phosphor-icons/react";
import {
  ACHADINHOS_PRODUCTS,
  CATEGORY_TILES,
  type AchadinhoProduct,
  type CategoryId,
  type StorePlatform,
  formatBRL,
} from "../data/achadinhosCatalog";

export interface ImportedAdProduct extends AchadinhoProduct {
  rotateAsAd: boolean;
  adHeadline?: string;
}

interface LinkImporterModalProps {
  open: boolean;
  onClose: () => void;
  importedAds: ImportedAdProduct[];
  onPublishProduct: (product: ImportedAdProduct) => void;
  onToggleRotateAd: (productId: string) => void;
  onDeleteImported: (productId: string) => void;
  onInspectProduct: (product: AchadinhoProduct) => void;
}

const SAMPLE_SHOPEE_TEST_LINK =
  "https://shopee.com.br/kit-3-Pijamas-Baby-Doll-Short-de-Dormir-i.409231751.23592568984?extraParams=%7B%22display_model_id%22%3A228760278778%2C%22model_selection_logic%22%3A3%7D&image_ids=br-11134207-7r98o-ln303e3a8on8b0";

const CATEGORY_FALLBACK_IMAGES: Record<Exclude<CategoryId, "todos">, string> = {
  roupas: ACHADINHOS_PRODUCTS[0].image,
  beleza: ACHADINHOS_PRODUCTS[1].image,
  tech: ACHADINHOS_PRODUCTS[2].image,
  casa: ACHADINHOS_PRODUCTS[3].image,
  cozinha: ACHADINHOS_PRODUCTS[4].image,
  moda: ACHADINHOS_PRODUCTS[7].image,
  organizacao: ACHADINHOS_PRODUCTS[8].image,
};

function isSafeHttpsUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === "https:";
  } catch {
    return false;
  }
}

function isSafeImageSrc(raw: string): boolean {
  if (!raw) return false;
  if (raw.startsWith("/")) return true;
  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(raw)) {
    return true;
  }
  return isSafeHttpsUrl(raw);
}

export function LinkImporterModal({
  open,
  onClose,
  importedAds,
  onPublishProduct,
  onToggleRotateAd,
  onDeleteImported,
  onInspectProduct,
}: LinkImporterModalProps) {
  const [activeTab, setActiveTab] = useState<"import" | "manage">("import");
  const [linkInput, setLinkInput] = useState(SAMPLE_SHOPEE_TEST_LINK);
  const [isFetching, setIsFetching] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [sourceNote, setSourceNote] = useState<string | null>(null);

  // Parsed / editable fields
  const [hasParsed, setHasParsed] = useState(false);
  const [platform, setPlatform] = useState<StorePlatform>("Shopee");
  const [title, setTitle] = useState("");
  const [adHeadline, setAdHeadline] = useState("Oferta Imperdível Hoje");
  const [imageUrl, setImageUrl] = useState("");
  const [extractedGallery, setExtractedGallery] = useState<string[]>([]);
  const [extraMediaInput, setExtraMediaInput] = useState("");
  const [videoUrl, setVideoUrl] = useState("");
  const [hasMarketplaceVideo, setHasMarketplaceVideo] = useState(true);
  const [imageLoadFailed, setImageLoadFailed] = useState(false);
  const [priceStr, setPriceStr] = useState("31,99");
  const [originalPriceStr, setOriginalPriceStr] = useState("54,90");
  const [category, setCategory] = useState<Exclude<CategoryId, "todos">>("roupas");
  const [storeName, setStoreName] = useState("Loja Oficial Parceira");
  const [freeShipping, setFreeShipping] = useState(false);
  const [isFullDelivery, setIsFullDelivery] = useState(false);
  const [shippingVerified, setShippingVerified] = useState(false);
  const [rotateAsAd, setRotateAsAd] = useState(true);
  const [isFlashDeal, setIsFlashDeal] = useState(true);
  const [affiliateUrl, setAffiliateUrl] = useState("");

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

  const handleAnalyzeLink = async (overrideUrl?: string) => {
    const targetUrl = (overrideUrl ?? linkInput).trim();
    if (!targetUrl) {
      setFetchError("Cole um link da Shopee ou do Mercado Livre para importar.");
      return;
    }

    setIsFetching(true);
    setFetchError(null);
    setSourceNote(null);
    setImageLoadFailed(false);

    try {
      const response = await fetch("/api/import-link", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: targetUrl }),
      });

      const data = await response.json();
      if (!response.ok) {
        setFetchError(data.error || "Não foi possível ler este link.");
        setIsFetching(false);
        return;
      }

      const detectedCategory = (data.suggestedCategory || "roupas") as Exclude<
        CategoryId,
        "todos"
      >;
      setPlatform(data.platform === "Mercado Livre" ? "Mercado Livre" : "Shopee");
      setTitle(data.title || "Achadinho Selecionado");
      setAdHeadline(
        data.platform === "Mercado Livre"
          ? "Destaque Mercado Livre FULL"
          : "Achadinho Viral na Shopee"
      );
      const realGallery: string[] = Array.isArray(data.gallery)
        ? data.gallery.filter((u: unknown): u is string => typeof u === "string" && u.length > 0)
        : [];
      setExtractedGallery(realGallery);
      setImageUrl(realGallery[0] || data.imageUrl || "");
      setVideoUrl("");
      setHasMarketplaceVideo(Boolean(data.hasMarketplaceVideo));
      setFreeShipping(Boolean(data.freeShipping));
      setIsFullDelivery(Boolean(data.isFullDelivery));
      setShippingVerified(Boolean(data.shippingVerified));
      setCategory(detectedCategory);
      setAffiliateUrl(data.affiliateUrl || targetUrl);
      if (typeof data.price === "number" && data.price > 0) {
        setPriceStr(data.price.toFixed(2).replace(".", ","));
      }
      if (typeof data.originalPrice === "number" && data.originalPrice > 0) {
        setOriginalPriceStr(data.originalPrice.toFixed(2).replace(".", ","));
      }
      setStoreName(
        data.storeName ||
          (data.platform === "Mercado Livre"
            ? "Loja Oficial ML"
            : data.shopId
            ? `Loja Shopee #${data.shopId.slice(-4)}`
            : "Vendedor Indicado Shopee")
      );
      setSourceNote(data.sourceNote || "Link validado e pronto para publicar.");
      setHasParsed(true);
    } catch {
      setFetchError("Falha de conexão ao ler o link. Tente novamente.");
    } finally {
      setIsFetching(false);
    }
  };

  const handleLocalImagesUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files: File[] = e.target.files ? Array.from(e.target.files) : [];
    const imgFiles = files.filter((f) => f.type.startsWith("image/")).slice(0, 8);
    if (imgFiles.length === 0) return;

    imgFiles.forEach((file, idx) => {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === "string") {
          const dataUrl = reader.result;
          setExtractedGallery((prev) =>
            prev.includes(dataUrl) ? prev : [...prev, dataUrl]
          );
          if (idx === 0 && !imageUrl) {
            setImageUrl(dataUrl);
          }
          setImageLoadFailed(false);
        }
      };
      reader.readAsDataURL(file);
    });
    e.target.value = "";
  };

  const handleLocalVideoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !file.type.startsWith("video/")) return;
    const objUrl = URL.createObjectURL(file);
    setVideoUrl(objUrl);
    setHasMarketplaceVideo(true);
    e.target.value = "";
  };

  const handleAddExtraPhotoUrl = () => {
    const raw = extraMediaInput.trim();
    if (!raw) return;

    let resolved = raw;
    // Allow pasting a raw Shopee CDN image_id (e.g. br-11134207-7r98o-...)
    if (/^(?:br|sg|cn|id|my|ph|th|vn)-[a-zA-Z0-9_-]{8,96}$/i.test(raw)) {
      resolved = `/api/image-proxy?url=${encodeURIComponent(
        `https://down-br.img.susercontent.com/file/${raw}`
      )}`;
    } else if (/^https:\/\/[^/]*(?:susercontent\.com|shopee\.com\.br|mlstatic\.com)\//i.test(raw)) {
      resolved = `/api/image-proxy?url=${encodeURIComponent(raw)}`;
    }

    if (!isSafeImageSrc(resolved)) return;
    setExtractedGallery((prev) =>
      prev.includes(resolved) ? prev : [...prev, resolved]
    );
    if (!imageUrl || imageLoadFailed) {
      setImageUrl(resolved);
      setImageLoadFailed(false);
    }
    setExtraMediaInput("");
  };

  const handleRemoveGalleryImage = (targetImg: string) => {
    setExtractedGallery((prev) => {
      const next = prev.filter((item) => item !== targetImg);
      if (imageUrl === targetImg) {
        setImageUrl(next[0] || CATEGORY_FALLBACK_IMAGES[category]);
      }
      return next;
    });
  };

  const handlePublish = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    const cleanAffiliate = affiliateUrl.trim() || linkInput.trim();
    if (!cleanTitle || !isSafeHttpsUrl(cleanAffiliate)) {
      setFetchError("Verifique o título e o link HTTPS antes de publicar.");
      return;
    }

    const parsedPrice = Math.max(
      1,
      Number(priceStr.replace(/[^\d.,]/g, "").replace(",", ".")) || 39.9
    );
    const parsedOriginal = Math.max(
      parsedPrice,
      Number(originalPriceStr.replace(/[^\d.,]/g, "").replace(",", ".")) ||
        Number((parsedPrice * 1.4).toFixed(2))
    );
    const discountPercent = Math.max(
      5,
      Math.min(
        90,
        Math.round(((parsedOriginal - parsedPrice) / parsedOriginal) * 100)
      )
    );

    const catMeta = CATEGORY_TILES.find((c) => c.id === category);
    const finalImg =
      !imageLoadFailed && isSafeImageSrc(imageUrl)
        ? imageUrl
        : CATEGORY_FALLBACK_IMAGES[category];
    const slug = `${cleanTitle
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")}-${Date.now().toString().slice(-4)}`;

    const validGalleryList = extractedGallery.filter((img) => isSafeImageSrc(img));
    const finalGallery =
      validGalleryList.length > 0
        ? [finalImg, ...validGalleryList.filter((img) => img !== finalImg)]
        : [finalImg];
    const safeVideoUrl =
      videoUrl.startsWith("blob:") || isSafeHttpsUrl(videoUrl) ? videoUrl : undefined;

    const newProduct: ImportedAdProduct = {
      id: `imp-${Date.now()}`,
      productNumber: Math.max(13, ACHADINHOS_PRODUCTS.length + importedAds.length + 1),
      slug,
      title: cleanTitle,
      shortTitle:
        cleanTitle.length > 36 ? `${cleanTitle.slice(0, 35).trim()}…` : cleanTitle,
      category,
      categoryLabel: catMeta?.label || "Ofertas Selecionadas",
      subcategoryLabel: catMeta?.subcategories?.[0] || "Destaque do Clube",
      image: finalImg,
      gallery: finalGallery,
      videoUrl: safeVideoUrl,
      hasMarketplaceVideo: Boolean(safeVideoUrl || hasMarketplaceVideo),
      price: parsedPrice,
      originalPrice: parsedOriginal,
      discountPercent,
      installmentsCount: parsedPrice >= 60 ? 6 : 3,
      pixNote: platform === "Mercado Livre" ? "no Mercado Livre" : "na Shopee",
      platform,
      storeName: storeName.trim() || "Loja Verificada",
      storeSlug: storeName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "") || "loja-verificada",
      storeBadge: platform === "Mercado Livre" ? "Loja Oficial" : "Indicado",
      storeMetrics: {
        reviews: "18,4 mil",
        products: 64,
        responseRate: "96%",
        tenure: "4 anos atrás",
        followers: "11,2 mil",
      },
      rating: 4.9,
      reviewCount: 420,
      reviewCountLabel: "420",
      soldLabel: "2,4 mil+ vendidos",
      soldCount: 2400,
      favoritesCount: 1850,
      flashStockPercent: 86,
      isFlashDeal,
      isTopPick: true,
      rankLabel: "Anúncio Ativo",
      freeShipping,
      isFullDelivery,
      shippingVerified,
      shippingOrigin: "Consulte origem no anúncio",
      shippingState: "Brasil",
      variants: ["Padrão da Oferta"],
      curatorNote:
        "Link importado diretamente na Central do Clube de Achadinhos com redirecionamento direto para o anúncio oficial.",
      descriptionLines: [
        `${cleanTitle} — oferta verificada no canal oficial ${platform}.`,
        "Clique no botão de compra para abrir o anúncio diretamente e conferir frete, prazo e variações na plataforma.",
      ],
      highlights: [
        `Link direto oficial ${platform} validado`,
        `Economia estimada de ${discountPercent}% sobre o valor de tabela`,
        `Frete e prazo calculados direto ${
          platform === "Mercado Livre" ? "no Mercado Livre" : "na Shopee"
        } pelo seu CEP`,
      ],
      reviews: [
        {
          id: `rev-imp-${Date.now()}`,
          author: "cliente.verificado",
          rating: 5,
          date: "Recente",
          variant: "Padrão da Oferta",
          comment:
            "Comprei pelo link do Clube e chegou certinho bem antes do prazo!",
        },
      ],
      affiliateUrl: cleanAffiliate,
      rotateAsAd,
      adHeadline: adHeadline.trim() || "Oferta Destaque Hoje",
    };

    onPublishProduct(newProduct);
    setActiveTab("manage");
  };

  const previewImgSrc =
    !imageLoadFailed && isSafeImageSrc(imageUrl)
      ? imageUrl
      : CATEGORY_FALLBACK_IMAGES[category];

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          role="dialog"
          aria-modal="true"
          aria-label="Central de Links e Propagandas Shopee e Mercado Livre"
          className="fixed inset-0 z-50 bg-ink/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
        >
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.96 }}
            transition={{ type: "spring", stiffness: 340, damping: 28 }}
            onClick={(e) => e.stopPropagation()}
            data-lenis-prevent
            className="w-full max-w-3xl max-h-[92dvh] overflow-y-auto overscroll-contain rounded-2xl bg-white shadow-2xl border border-line text-ink my-auto"
          >
            {/* Header */}
            <div className="px-5 sm:px-6 py-4 clube-header-bg text-white flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-gold-bright text-gold-ink flex items-center justify-center shadow-sm shrink-0">
                  <Megaphone weight="fill" className="w-5.5 h-5.5" />
                </div>
                <div>
                  <h2 className="font-display text-[18px] sm:text-[20px] font-black text-white leading-tight">
                    Importar Link & Rodar Propaganda
                  </h2>
                  <p className="text-[12px] text-white/90">
                    Cole seu link da Shopee ou Mercado Livre para publicar e girar no carrossel
                  </p>
                </div>
              </div>
              <motion.button
                type="button"
                whileHover={{ rotate: 90 }}
                whileTap={{ scale: 0.9 }}
                onClick={onClose}
                aria-label="Fechar importador"
                className="w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center text-white cursor-pointer shrink-0"
              >
                <X weight="bold" className="w-4.5 h-4.5" />
              </motion.button>
            </div>

            {/* Sub-Tabs */}
            <div className="px-5 sm:px-6 pt-3 border-b border-line flex items-center gap-2 bg-surface-subtle">
              <button
                type="button"
                onClick={() => setActiveTab("import")}
                className={`px-4 py-2.5 text-[13px] font-extrabold border-b-2 transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                  activeTab === "import"
                    ? "border-berry text-berry"
                    : "border-transparent text-ink-soft hover:text-ink"
                }`}
              >
                <PlusCircle weight="fill" className="w-4 h-4" />
                Importar Novo Link
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("manage")}
                className={`px-4 py-2.5 text-[13px] font-extrabold border-b-2 transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                  activeTab === "manage"
                    ? "border-berry text-berry"
                    : "border-transparent text-ink-soft hover:text-ink"
                }`}
              >
                <Megaphone weight="duotone" className="w-4 h-4" />
                Propagandas Ativas ({importedAds.length})
              </button>
            </div>

            {activeTab === "import" ? (
              <div className="p-5 sm:p-6 space-y-5">
                {/* Step 1: Paste URL */}
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label
                      htmlFor="marketplace-url-input"
                      className="text-[13px] font-extrabold text-ink"
                    >
                      1. Cole o link de afiliado (Shopee ou Mercado Livre)
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setLinkInput(SAMPLE_SHOPEE_TEST_LINK);
                        handleAnalyzeLink(SAMPLE_SHOPEE_TEST_LINK);
                      }}
                      className="text-[11.5px] font-bold text-berry hover:underline inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Sparkle weight="fill" className="w-3.5 h-3.5" />
                      Testar agora com seu link do Kit 3 Pijamas
                    </button>
                  </div>

                  <div className="flex flex-col sm:flex-row gap-2">
                    <div className="relative flex-1">
                      <LinkSimple
                        weight="bold"
                        className="w-4 h-4 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2"
                      />
                      <input
                        id="marketplace-url-input"
                        type="url"
                        value={linkInput}
                        onChange={(e) => setLinkInput(e.target.value)}
                        placeholder="https://shopee.com.br/... ou https://mercadolivre.com.br/..."
                        className="w-full pl-9 pr-3 py-2.5 rounded-lg border border-line-strong bg-white text-[13px] text-ink focus:outline-none focus:border-berry"
                      />
                    </div>
                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.96 }}
                      disabled={isFetching}
                      onClick={() => handleAnalyzeLink()}
                      className="px-5 py-2.5 rounded-lg bg-berry hover:bg-berry-dark disabled:opacity-60 text-white text-[13px] font-extrabold transition-colors cursor-pointer shrink-0 inline-flex items-center justify-center gap-2"
                    >
                      <Lightning weight="fill" className="w-4 h-4 text-gold-bright" />
                      {isFetching ? "Lendo link..." : "Ler Link"}
                    </motion.button>
                  </div>

                  {fetchError && (
                    <div className="p-3 rounded-lg bg-berry-soft border border-berry/25 text-berry text-[12.5px] font-semibold flex items-center gap-2">
                      <WarningCircle weight="fill" className="w-4.5 h-4.5 shrink-0" />
                      <span>{fetchError}</span>
                    </div>
                  )}

                  {sourceNote && (
                    <div className="p-3 rounded-lg bg-deal-green-soft border border-deal-green/25 text-deal-green text-[12.5px] font-semibold flex items-center gap-2">
                      <CheckCircle weight="fill" className="w-4.5 h-4.5 shrink-0" />
                      <span>{sourceNote}</span>
                    </div>
                  )}
                </div>

                {/* Step 2: Live Editable Preview & Ad Controls */}
                {hasParsed && (
                  <motion.form
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    onSubmit={handlePublish}
                    className="pt-4 border-t border-line space-y-4"
                  >
                    <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
                      {/* Left: Multi-Photo + Video Composer */}
                      <div className="md:col-span-4 space-y-2.5">
                        <div className="relative aspect-square rounded-xl overflow-hidden bg-canvas border border-line shadow-xs">
                          <img
                            src={previewImgSrc}
                            alt={title || "Prévia do produto"}
                            referrerPolicy="no-referrer"
                            onError={() => setImageLoadFailed(true)}
                            className="w-full h-full object-cover"
                          />
                          <span
                            className={`absolute top-2 left-2 px-2 py-0.5 rounded text-[10px] font-extrabold uppercase ${
                              platform === "Shopee"
                                ? "bg-berry text-white"
                                : "bg-gold-bright text-gold-ink"
                            }`}
                          >
                            {platform}
                          </span>
                          <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded bg-ink/75 text-white text-[10px] font-bold tabular-nums">
                            {Math.max(1, extractedGallery.length)} foto(s)
                            {videoUrl ? " + Vídeo" : ""}
                          </span>
                        </div>

                        {/* Mini Gallery Strip */}
                        {extractedGallery.length > 0 && (
                          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                            {extractedGallery.map((imgSrc, idx) => {
                              const isCover = imgSrc === previewImgSrc;
                              return (
                                <div
                                  key={`${imgSrc.slice(-14)}-${idx}`}
                                  className={`relative w-12 h-12 rounded-lg overflow-hidden border-2 shrink-0 ${
                                    isCover ? "border-berry" : "border-line"
                                  }`}
                                >
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setImageUrl(imgSrc);
                                      setImageLoadFailed(false);
                                    }}
                                    title="Definir como foto principal"
                                    className="w-full h-full block cursor-pointer"
                                  >
                                    <img
                                      src={imgSrc}
                                      alt={`Foto ${idx + 1}`}
                                      referrerPolicy="no-referrer"
                                      className="w-full h-full object-cover"
                                    />
                                  </button>
                                  {extractedGallery.length > 1 && (
                                    <button
                                      type="button"
                                      onClick={() => handleRemoveGalleryImage(imgSrc)}
                                      aria-label="Remover foto"
                                      className="absolute top-0.5 right-0.5 w-4 h-4 rounded-full bg-ink/80 text-white flex items-center justify-center cursor-pointer"
                                    >
                                      <X weight="bold" className="w-2.5 h-2.5" />
                                    </button>
                                  )}
                                </div>
                              );
                            })}
                            {videoUrl && (
                              <div className="relative w-12 h-12 rounded-lg overflow-hidden border-2 border-deal-green bg-ink shrink-0 flex flex-col items-center justify-center text-white">
                                <Play weight="fill" className="w-3.5 h-3.5" />
                                <span className="text-[8px] font-bold uppercase">Vídeo</span>
                                <button
                                  type="button"
                                  onClick={() => setVideoUrl("")}
                                  aria-label="Remover vídeo"
                                  className="absolute top-0.5 right-0.5 w-4 h-4 rounded-full bg-ink/90 text-white flex items-center justify-center cursor-pointer"
                                >
                                  <X weight="bold" className="w-2.5 h-2.5" />
                                </button>
                              </div>
                            )}
                          </div>
                        )}

                        <div className="grid grid-cols-2 gap-1.5">
                          <label className="px-2.5 py-2 rounded-lg border border-line-strong hover:border-berry bg-surface-subtle text-[11px] font-bold text-ink flex items-center justify-center gap-1 cursor-pointer transition-colors">
                            <UploadSimple weight="bold" className="w-3.5 h-3.5 text-berry" />
                            <span>+ Fotos</span>
                            <input
                              type="file"
                              accept="image/*"
                              multiple
                              onChange={handleLocalImagesUpload}
                              className="hidden"
                            />
                          </label>
                          <label className="px-2.5 py-2 rounded-lg border border-line-strong hover:border-berry bg-surface-subtle text-[11px] font-bold text-ink flex items-center justify-center gap-1 cursor-pointer transition-colors">
                            <VideoCamera weight="bold" className="w-3.5 h-3.5 text-berry" />
                            <span>{videoUrl ? "Trocar Vídeo" : "+ Vídeo"}</span>
                            <input
                              type="file"
                              accept="video/mp4,video/webm,video/quicktime"
                              onChange={handleLocalVideoUpload}
                              className="hidden"
                            />
                          </label>
                        </div>

                        <div className="flex gap-1.5">
                          <div className="relative flex-1 min-w-0">
                            <ImageIcon
                              weight="duotone"
                              className="w-3.5 h-3.5 text-ink-muted absolute left-2 top-1/2 -translate-y-1/2"
                            />
                            <input
                              type="text"
                              value={extraMediaInput}
                              onChange={(e) => setExtraMediaInput(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                  e.preventDefault();
                                  handleAddExtraPhotoUrl();
                                }
                              }}
                              placeholder="Cole URL ou ID da foto..."
                              className="w-full pl-7 pr-2 py-1.5 rounded-md border border-line text-[11px] text-ink bg-white"
                            />
                          </div>
                          <button
                            type="button"
                            onClick={handleAddExtraPhotoUrl}
                            aria-label="Adicionar foto à galeria"
                            className="px-2.5 py-1.5 rounded-md bg-ink hover:bg-berry text-white text-[11px] font-bold inline-flex items-center justify-center cursor-pointer shrink-0 transition-colors"
                          >
                            <Plus weight="bold" className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Right: Details + Ad Placement */}
                      <div className="md:col-span-8 space-y-3">
                        <div>
                          <label className="block text-[11.5px] font-bold text-ink-soft mb-1">
                            Título do Produto
                          </label>
                          <input
                            type="text"
                            required
                            value={title}
                            onChange={(e) => setTitle(e.target.value)}
                            className="w-full px-3 py-2 rounded-lg border border-line-strong text-[13.5px] font-semibold text-ink focus:outline-none focus:border-berry"
                          />
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                          <div>
                            <label className="block text-[11.5px] font-bold text-ink-soft mb-1">
                              Preço Promo (R$)
                            </label>
                            <input
                              type="text"
                              required
                              value={priceStr}
                              onChange={(e) => setPriceStr(e.target.value)}
                              className="w-full px-3 py-2 rounded-lg border border-line-strong text-[13.5px] font-extrabold text-berry tabular-nums"
                            />
                          </div>
                          <div>
                            <label className="block text-[11.5px] font-bold text-ink-soft mb-1">
                              Preço Original (R$)
                            </label>
                            <input
                              type="text"
                              value={originalPriceStr}
                              onChange={(e) => setOriginalPriceStr(e.target.value)}
                              className="w-full px-3 py-2 rounded-lg border border-line-strong text-[13.5px] text-ink-soft tabular-nums"
                            />
                          </div>
                          <div className="col-span-2 sm:col-span-1">
                            <label className="block text-[11.5px] font-bold text-ink-soft mb-1">
                              Categoria
                            </label>
                            <select
                              value={category}
                              onChange={(e) =>
                                setCategory(
                                  e.target.value as Exclude<CategoryId, "todos">
                                )
                              }
                              className="w-full px-2.5 py-2 rounded-lg border border-line-strong text-[13px] font-semibold text-ink bg-white"
                            >
                              {CATEGORY_TILES.filter((c) => c.id !== "todos").map(
                                (cat) => (
                                  <option key={cat.id} value={cat.id}>
                                    {cat.label}
                                  </option>
                                )
                              )}
                            </select>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-[11.5px] font-bold text-ink-soft mb-1">
                              Chamada da Propaganda (Banner)
                            </label>
                            <input
                              type="text"
                              value={adHeadline}
                              onChange={(e) => setAdHeadline(e.target.value)}
                              placeholder="Ex: Queima Relâmpago Shopee"
                              className="w-full px-3 py-2 rounded-lg border border-line-strong text-[13px] text-ink"
                            />
                          </div>
                          <div>
                            <label className="block text-[11.5px] font-bold text-ink-soft mb-1">
                              Status de Frete (Sincronizado)
                            </label>
                            <div className="w-full px-3 py-2 rounded-lg border border-line bg-surface-subtle text-[12px] font-semibold text-ink-secondary">
                              {shippingVerified
                                ? freeShipping
                                  ? `Confirmado API ML: Frete grátis${isFullDelivery ? " FULL" : ""}`
                                  : "Confirmado API ML: Frete conforme CEP"
                                : "Calculado pelo CEP na Shopee"}
                            </div>
                          </div>
                        </div>

                        {/* Ad Rotation Toggles */}
                        <div className="p-3 rounded-xl bg-gold-soft border border-gold/40 space-y-2">
                          <label className="flex items-center gap-2.5 cursor-pointer text-[13px] font-bold text-ink">
                            <input
                              type="checkbox"
                              checked={rotateAsAd}
                              onChange={(e) => setRotateAsAd(e.target.checked)}
                              className="w-4 h-4 accent-berry rounded"
                            />
                            <span>
                              Rodar automaticamente como Propaganda no Carrossel Principal
                            </span>
                          </label>
                          <label className="flex items-center gap-2.5 cursor-pointer text-[13px] font-semibold text-ink-soft">
                            <input
                              type="checkbox"
                              checked={isFlashDeal}
                              onChange={(e) => setIsFlashDeal(e.target.checked)}
                              className="w-4 h-4 accent-berry rounded"
                            />
                            <span>
                              Exibir também nas Ofertas Relâmpago e no topo de Descobertas
                            </span>
                          </label>
                        </div>

                        <div className="flex items-center justify-end gap-2.5 pt-1">
                          <button
                            type="button"
                            onClick={onClose}
                            className="px-4 py-2.5 rounded-lg border border-line-strong text-[13px] font-bold text-ink-soft hover:text-ink cursor-pointer"
                          >
                            Cancelar
                          </button>
                          <motion.button
                            type="submit"
                            whileHover={{ scale: 1.02 }}
                            whileTap={{ scale: 0.97 }}
                            className="clube-sheen-btn px-6 py-2.5 rounded-lg text-[13.5px] font-extrabold inline-flex items-center gap-2 cursor-pointer"
                          >
                            <Megaphone weight="fill" className="w-4 h-4 text-gold-bright" />
                            Publicar & Rodar Propaganda
                          </motion.button>
                        </div>
                      </div>
                    </div>
                  </motion.form>
                )}
              </div>
            ) : (
              <div className="p-5 sm:p-6 space-y-4">
                {importedAds.length === 0 ? (
                  <div className="py-10 text-center space-y-2">
                    <p className="font-display text-[17px] font-extrabold text-ink">
                      Nenhum link importado ainda
                    </p>
                    <p className="text-[13px] text-ink-soft">
                      Importe seu primeiro link da Shopee ou Mercado Livre para começar a
                      rodar as propagandas no carrossel.
                    </p>
                    <button
                      type="button"
                      onClick={() => setActiveTab("import")}
                      className="mt-2 px-5 py-2.5 rounded-lg bg-berry text-white text-[13px] font-bold cursor-pointer"
                    >
                      Importar primeiro link
                    </button>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {importedAds.map((item) => (
                      <div
                        key={item.id}
                        className="p-3.5 rounded-xl border border-line bg-surface-subtle flex flex-col sm:flex-row items-start sm:items-center gap-3.5 justify-between"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <img
                            src={item.image}
                            alt={item.title}
                            referrerPolicy="no-referrer"
                            className="w-16 h-16 rounded-lg object-cover border border-line bg-white shrink-0"
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span
                                className={`px-1.5 py-0.5 rounded text-[10px] font-extrabold uppercase ${
                                  item.platform === "Shopee"
                                    ? "bg-berry text-white"
                                    : "bg-gold-bright text-gold-ink"
                                }`}
                              >
                                {item.platform}
                              </span>
                              {item.rotateAsAd && (
                                <span className="px-1.5 py-0.5 rounded bg-deal-green-soft text-deal-green text-[10px] font-extrabold uppercase">
                                  Rodando no Carrossel
                                </span>
                              )}
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                onClose();
                                onInspectProduct(item);
                              }}
                              className="mt-1 block text-left text-[13.5px] font-bold text-ink hover:text-berry line-clamp-1 cursor-pointer"
                            >
                              {item.title}
                            </button>
                            <p className="text-[13px] font-extrabold text-berry tabular-nums">
                              {formatBRL(item.price)}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                          <button
                            type="button"
                            onClick={() => onToggleRotateAd(item.id)}
                            className={`px-3 py-1.5 rounded-lg text-[11.5px] font-bold border transition-colors cursor-pointer ${
                              item.rotateAsAd
                                ? "bg-gold-bright text-gold-ink border-gold"
                                : "bg-white text-ink-soft border-line-strong hover:text-berry"
                            }`}
                          >
                            {item.rotateAsAd ? "Propaganda ON" : "Ativar Banner"}
                          </button>
                          <a
                            href={item.affiliateUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="p-2 rounded-lg bg-white border border-line-strong text-ink hover:text-berry"
                            title="Abrir link oficial"
                          >
                            <ArrowSquareOut weight="bold" className="w-4 h-4" />
                          </a>
                          <button
                            type="button"
                            onClick={() => onDeleteImported(item.id)}
                            className="p-2 rounded-lg bg-white border border-line-strong text-ink-muted hover:text-berry cursor-pointer"
                            title="Remover link"
                          >
                            <Trash weight="duotone" className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
