import React, { useEffect, useMemo, useState } from "react";
import { motion } from "motion/react";
import {
  ArrowLeft,
  ArrowSquareOut,
  ArrowsClockwise,
  ChartBar,
  Check,
  CheckCircle,
  Coins,
  Copy,
  CursorClick,
  Eye,
  EyeSlash,
  GoogleLogo,
  Hash,
  Image as ImageIcon,
  Key,
  Lightning,
  LinkSimple,
  ListNumbers,
  Lock,
  MagnifyingGlass,
  Megaphone,
  PencilSimple,
  Plus,
  PlusCircle,
  ShieldCheck,
  ShoppingBag,
  SignOut,
  Sparkle,
  Tag,
  Trash,
  TrendUp,
  UploadSimple,
  User as UserIcon,
  VideoCamera,
  WarningCircle,
  X,
} from "@phosphor-icons/react";
import type { User } from "firebase/auth";
import {
  CATEGORY_TILES,
  type AchadinhoProduct,
  type CategoryId,
  type StorePlatform,
  formatBRL,
  formatProductNumber,
  formatProductPrice,
} from "../data/achadinhosCatalog";
import {
  ADMIN_EMAIL,
  deleteAdminProduct,
  isAuthorizedAdmin,
  saveAdminProduct,
  signInAdminWithGoogle,
  signOutAdmin,
  type FirestoreAdminProduct,
  type StoredClickEvent,
} from "../firebase";
import { PriceSyncCenter } from "./PriceSyncCenter";
import { AdminInventoryPanel } from "./AdminInventoryPanel";
import { AdminBatchConverter } from "./AdminBatchConverter";
import { parseProductVideo } from "../utils/videoEmbed";

interface AdminDashboardViewProps {
  user: User | null;
  authReady: boolean;
  adminSessionToken: string | null;
  adminSessionUser: string | null;
  onAdminSessionAuthenticated: (token: string, username: string) => void;
  onAdminSessionCleared: () => void;
  allProducts: AchadinhoProduct[];
  firestoreProducts: FirestoreAdminProduct[];
  clickEvents: StoredClickEvent[];
  onBackHome: () => void;
  onInspectProduct: (product: AchadinhoProduct) => void;
  onShowToast: (msg: string) => void;
}

type AdminTab = "overview" | "batch" | "add" | "analytics" | "catalog" | "sync";
type PeriodFilter = "today" | "7d" | "30d" | "all";

const SAMPLE_SHOPEE_LINK =
  "https://shopee.com.br/kit-3-Pijamas-Baby-Doll-Short-de-Dormir-i.409231751.23592568984?extraParams=%7B%22display_model_id%22%3A228760278778%2C%22model_selection_logic%22%3A3%7D&image_ids=br-11134207-7r98o-ln303e3a8on8b0";

const SOURCE_LABELS: Record<string, string> = {
  home_card: "Vitrine Home",
  product_page: "Botão Comprar",
  product_photo: "Foto do Produto",
  bag_drawer: "Sacola de Links",
  category_grid: "Página Categoria",
  hero_banner: "Carrossel Destaque",
  search_number: "Busca por Número",
};

const EVENT_LABELS: Record<string, { label: string; badgeClass: string }> = {
  buy_click: {
    label: "Clique p/ Comprar",
    badgeClass: "bg-[#EE4D2D] text-white",
  },
  view: {
    label: "Abriu Produto",
    badgeClass: "bg-[#EBF3FF] text-[#2968C8]",
  },
  bag_add: {
    label: "Adicionou Sacola",
    badgeClass: "bg-[#FFF9CC] text-[#1A2138]",
  },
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

/** Compress uploaded local image via canvas so it fits well inside Firestore limits */
async function compressImageFileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Falha ao ler imagem."));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Imagem inválida."));
      img.onload = () => {
        const maxSide = 540;
        let width = img.width;
        let height = img.height;
        if (width > maxSide || height > maxSide) {
          if (width >= height) {
            height = Math.round((height * maxSide) / width);
            width = maxSide;
          } else {
            width = Math.round((width * maxSide) / height);
            height = maxSide;
          }
        }
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("Canvas indisponível."));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const compressed = canvas.toDataURL("image/jpeg", 0.78);
        resolve(compressed);
      };
      img.src = String(reader.result || "");
    };
    reader.readAsDataURL(file);
  });
}

function formatRelativeTime(ms: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (diffSec < 60) return "agora";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `há ${diffMin} min`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `há ${diffHr}h`;
  const diffDay = Math.floor(diffHr / 24);
  return `há ${diffDay}d`;
}

export function AdminDashboardView({
  user,
  authReady,
  adminSessionToken,
  adminSessionUser,
  onAdminSessionAuthenticated,
  onAdminSessionCleared,
  allProducts,
  firestoreProducts,
  clickEvents,
  onBackHome,
  onInspectProduct,
  onShowToast,
}: AdminDashboardViewProps) {
  const isAdmin = isAuthorizedAdmin(user);

  const [activeTab, setActiveTab] = useState<AdminTab>("overview");
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Server-verified Login + Password gate state (token stays strictly in parent React memory)
  const [credStatusLoading, setCredStatusLoading] = useState(true);
  const [credNeedsSetup, setCredNeedsSetup] = useState(false);
  const [credEnvConfigured, setCredEnvConfigured] = useState(false);
  const [loginUsername, setLoginUsername] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [credSubmitting, setCredSubmitting] = useState(false);
  const [credError, setCredError] = useState<string | null>(null);

  const onAdminSessionClearedRef = React.useRef(onAdminSessionCleared);
  onAdminSessionClearedRef.current = onAdminSessionCleared;

  useEffect(() => {
    let active = true;
    const controller = new AbortController();

    async function checkAdminAuthStatus() {
      setCredStatusLoading(true);
      try {
        const headers: Record<string, string> = {};
        if (adminSessionToken) {
          headers.Authorization = `Bearer ${adminSessionToken}`;
        }
        const res = await fetch("/api/admin-auth/status", {
          headers,
          signal: controller.signal,
        });
        if (!res.ok) throw new Error("Falha ao consultar autenticação");
        const data = (await res.json()) as {
          authenticated?: boolean;
          username?: string | null;
          needsSetup?: boolean;
          envConfigured?: boolean;
        };
        if (!active) return;
        setCredNeedsSetup(Boolean(data.needsSetup));
        setCredEnvConfigured(Boolean(data.envConfigured));
        if (adminSessionToken && !data.authenticated) {
          onAdminSessionClearedRef.current();
        }
      } catch (err) {
        if (!active || (err instanceof DOMException && err.name === "AbortError")) return;
        setCredError("Não foi possível verificar o servidor de autenticação. Tente novamente.");
      } finally {
        if (active) setCredStatusLoading(false);
      }
    }

    void checkAdminAuthStatus();
    return () => {
      active = false;
      controller.abort();
    };
  }, [adminSessionToken]);

  const handleCredentialLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedUser = loginUsername.trim();
    if (!trimmedUser || !loginPassword) {
      setCredError("Preencha o login e a senha para acessar a Área ADM.");
      return;
    }

    setCredSubmitting(true);
    setCredError(null);
    try {
      const res = await fetch("/api/admin-auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: trimmedUser,
          password: loginPassword,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        authenticated?: boolean;
        token?: string;
        username?: string;
        needsSetup?: boolean;
        error?: string;
      };

      if (res.status === 409 && data.needsSetup) {
        setCredNeedsSetup(true);
        setCredError(data.error || "Defina o login e a senha de primeiro acesso.");
        return;
      }

      if (!res.ok || !data.authenticated || !data.token) {
        setCredError(data.error || "Login ou senha incorretos.");
        return;
      }

      setLoginPassword("");
      setConfirmPassword("");
      onAdminSessionAuthenticated(data.token, data.username || trimmedUser);
      onShowToast("Login ADM verificado com sucesso.");
    } catch {
      setCredError("Falha de conexão ao validar login e senha. Tente novamente.");
    } finally {
      setCredSubmitting(false);
    }
  };

  const handleCredentialSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedUser = loginUsername.trim();
    if (trimmedUser.length < 2) {
      setCredError("Informe um login com pelo menos 2 caracteres.");
      return;
    }
    if (loginPassword.length < 6) {
      setCredError("A senha deve ter pelo menos 6 caracteres.");
      return;
    }
    if (loginPassword !== confirmPassword) {
      setCredError("As senhas digitadas não conferem.");
      return;
    }

    setCredSubmitting(true);
    setCredError(null);
    try {
      const res = await fetch("/api/admin-auth/setup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: trimmedUser,
          password: loginPassword,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        authenticated?: boolean;
        token?: string;
        username?: string;
        error?: string;
      };

      if (!res.ok || !data.authenticated || !data.token) {
        setCredError(data.error || "Não foi possível salvar o acesso inicial.");
        if (res.status === 403) {
          setCredNeedsSetup(false);
        }
        return;
      }

      setCredNeedsSetup(false);
      setLoginPassword("");
      setConfirmPassword("");
      onAdminSessionAuthenticated(data.token, data.username || trimmedUser);
      onShowToast("Login e senha do ADM definidos com sucesso.");
    } catch {
      setCredError("Falha de conexão ao salvar as credenciais. Tente novamente.");
    } finally {
      setCredSubmitting(false);
    }
  };

  const handleFullAdminLogout = async () => {
    const tokenToRevoke = adminSessionToken;
    onAdminSessionCleared();
    setLoginPassword("");
    setConfirmPassword("");
    setCredError(null);
    try {
      if (tokenToRevoke) {
        await fetch("/api/admin-auth/logout", {
          method: "POST",
          headers: { Authorization: `Bearer ${tokenToRevoke}` },
        });
      }
    } catch {
      // Best-effort server token revocation
    }
    await signOutAdmin();
    onShowToast("Sessão de ADM encerrada.");
  };

  // Next available sequential product number
  const nextAvailableNumber = useMemo(() => {
    const used = new Set<number>();
    allProducts.forEach((p) => used.add(p.productNumber));
    firestoreProducts.forEach((p) => used.add(p.productNumber));
    let candidate = 1;
    while (used.has(candidate)) candidate += 1;
    return candidate;
  }, [allProducts, firestoreProducts]);

  // Form state (Add / Edit Product)
  const [editingId, setEditingId] = useState<string | null>(null);
  const [linkInput, setLinkInput] = useState("");
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [analysisBanner, setAnalysisBanner] = useState<string | null>(null);
  const [autoCategoryHint, setAutoCategoryHint] = useState<string | null>(null);

  const [productNumberStr, setProductNumberStr] = useState<string>("");
  const [platform, setPlatform] = useState<StorePlatform>("Shopee");
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<Exclude<CategoryId, "todos">>("roupas");
  const [subcategoryLabel, setSubcategoryLabel] = useState("Pijamas & Baby Doll");
  const [priceStr, setPriceStr] = useState("");
  const [originalPriceStr, setOriginalPriceStr] = useState("");
  const [priceVerifiedAuto, setPriceVerifiedAuto] = useState<boolean | null>(null);
  const [priceSourceLabel, setPriceSourceLabel] = useState<string | null>(null);
  const [storeName, setStoreName] = useState("");
  const [affiliateUrl, setAffiliateUrl] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [gallery, setGallery] = useState<string[]>([]);
  const [extraPhotoInput, setExtraPhotoInput] = useState("");
  const [videoUrl, setVideoUrl] = useState("");
  const [hasMarketplaceVideo, setHasMarketplaceVideo] = useState(false);
  const [freeShipping, setFreeShipping] = useState(false);
  const [isFullDelivery, setIsFullDelivery] = useState(false);
  const [shippingVerified, setShippingVerified] = useState(false);
  const [rotateAsAd, setRotateAsAd] = useState(false);
  const [isFlashDeal, setIsFlashDeal] = useState(true);
  const [adHeadline, setAdHeadline] = useState("Oferta Destaque Hoje");
  const [curatorNote, setCuratorNote] = useState("");
  const [imageLoadFailed, setImageLoadFailed] = useState(false);
  const [imageExtractedAuto, setImageExtractedAuto] = useState(true);
  const [hasLoadedForm, setHasLoadedForm] = useState(false);
  const [isSyncingAllPrices, setIsSyncingAllPrices] = useState(false);
  const [syncingPriceId, setSyncingPriceId] = useState<string | null>(null);
  const [syncProgressNote, setSyncProgressNote] = useState<string | null>(null);

  // Analytics filters
  const [periodFilter, setPeriodFilter] = useState<PeriodFilter>("all");
  const [analyticsPlatform, setAnalyticsPlatform] = useState<"Todas" | StorePlatform>("Todas");
  const [analyticsCategory, setAnalyticsCategory] = useState<CategoryId>("todos");
  const [analyticsSearch, setAnalyticsSearch] = useState("");

  // Catalog filters & inline confirmation
  const [catalogSearch, setCatalogSearch] = useState("");
  const [catalogCategory, setCatalogCategory] = useState<CategoryId>("todos");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [busyProductId, setBusyProductId] = useState<string | null>(null);
  const [inlinePriceDrafts, setInlinePriceDrafts] = useState<Record<string, string>>({});
  const [savingInlinePriceId, setSavingInlinePriceId] = useState<string | null>(null);

  const effectiveNumber = useMemo(() => {
    const parsed = Number(productNumberStr.replace(/[^\d]/g, ""));
    if (Number.isInteger(parsed) && parsed >= 1) return parsed;
    return nextAvailableNumber;
  }, [productNumberStr, nextAvailableNumber]);

  const duplicateOwner = useMemo(() => {
    return allProducts.find(
      (p) => p.productNumber === effectiveNumber && p.id !== editingId
    );
  }, [allProducts, effectiveNumber, editingId]);

  const firestoreById = useMemo(() => {
    const map = new Map<string, FirestoreAdminProduct>();
    firestoreProducts.forEach((p) => map.set(p.id, p));
    return map;
  }, [firestoreProducts]);

  // ==================== HANDLERS ====================

  const handleGoogleLogin = async () => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      const signedUser = await signInAdminWithGoogle();
      if (!isAuthorizedAdmin(signedUser)) {
        setAuthError(
          `A conta ${signedUser.email || "informada"} não tem permissão de administrador. Entre com ${ADMIN_EMAIL}.`
        );
      } else {
        onShowToast("Bem-vindo à Área de ADM!");
      }
    } catch (err) {
      setAuthError(
        err instanceof Error && err.message.includes("popup-closed")
          ? "Janela de login fechada antes da conclusão."
          : "Não foi possível entrar com o Google. Tente novamente."
      );
    } finally {
      setAuthLoading(false);
    }
  };

  const resetForm = () => {
    setEditingId(null);
    setLinkInput("");
    setFormError(null);
    setAnalysisBanner(null);
    setAutoCategoryHint(null);
    setProductNumberStr("");
    setPlatform("Shopee");
    setTitle("");
    setCategory("roupas");
    setSubcategoryLabel("Destaque");
    setPriceStr("");
    setOriginalPriceStr("");
    setPriceVerifiedAuto(null);
    setPriceSourceLabel(null);
    setStoreName("");
    setAffiliateUrl("");
    setImageUrl("");
    setGallery([]);
    setExtraPhotoInput("");
    setVideoUrl("");
    setHasMarketplaceVideo(false);
    setFreeShipping(false);
    setIsFullDelivery(false);
    setShippingVerified(false);
    setRotateAsAd(false);
    setIsFlashDeal(true);
    setAdHeadline("Oferta Destaque Hoje");
    setCuratorNote("");
    setImageLoadFailed(false);
    setImageExtractedAuto(true);
    setHasLoadedForm(false);
  };

  const handleAnalyzeLink = async (overrideUrl?: string) => {
    const targetUrl = (overrideUrl ?? linkInput).trim();
    if (!targetUrl) {
      setFormError("Cole o link da Shopee ou Mercado Livre para identificar o produto.");
      return;
    }

    setIsAnalyzing(true);
    setFormError(null);
    setAnalysisBanner(null);
    setAutoCategoryHint(null);

    try {
      const response = await fetch("/api/import-link", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: targetUrl }),
      });

      const data = await response.json();
      if (!response.ok) {
        setFormError(data.error || "Não foi possível ler este link.");
        setIsAnalyzing(false);
        return;
      }

      const detectedCat = (data.suggestedCategory || "casa") as Exclude<
        CategoryId,
        "todos"
      >;
      const catMeta = CATEGORY_TILES.find((c) => c.id === detectedCat);

      setPlatform(data.platform === "Mercado Livre" ? "Mercado Livre" : "Shopee");
      setTitle(data.title || "Achadinho Selecionado");
      setCategory(detectedCat);
      setSubcategoryLabel(
        data.suggestedSubcategory || catMeta?.subcategories?.[0] || "Destaque"
      );
      setAutoCategoryHint(
        data.matchedCategoryKeyword
          ? `Organizado automaticamente em "${catMeta?.label || detectedCat}" · ${
              data.suggestedSubcategory || ""
            } (identificado por "${data.matchedCategoryKeyword}")`
          : `Categoria sugerida: "${catMeta?.label || detectedCat}" (você pode ajustar se quiser)`
      );

      const realGallery: string[] = Array.isArray(data.gallery)
        ? data.gallery.filter((u: unknown): u is string => typeof u === "string" && u.length > 0)
        : [];
      const extractedCover = realGallery[0] || data.imageUrl || "";
      setGallery(realGallery.slice(0, 6));
      setImageUrl(extractedCover);
      setImageLoadFailed(false);
      setImageExtractedAuto(Boolean(extractedCover));
      setVideoUrl(typeof data.videoUrl === "string" ? data.videoUrl : "");
      setHasMarketplaceVideo(Boolean(data.hasMarketplaceVideo || data.videoUrl));
      setFreeShipping(Boolean(data.freeShipping));
      setIsFullDelivery(Boolean(data.isFullDelivery));
      setShippingVerified(Boolean(data.shippingVerified));
      setAffiliateUrl(data.affiliateUrl || targetUrl);

      if (typeof data.description === "string" && data.description.trim()) {
        setCuratorNote(data.description.trim());
      }

      if (typeof data.price === "number" && data.price > 0) {
        setPriceStr(data.price.toFixed(2).replace(".", ","));
        setPriceVerifiedAuto(true);
        setPriceSourceLabel(data.priceSource || "Anúncio oficial");
      } else {
        setPriceStr("");
        setPriceVerifiedAuto(false);
        setPriceSourceLabel(null);
      }

      if (
        typeof data.originalPrice === "number" &&
        typeof data.price === "number" &&
        data.originalPrice > data.price
      ) {
        setOriginalPriceStr(data.originalPrice.toFixed(2).replace(".", ","));
      } else {
        setOriginalPriceStr("");
      }

      setStoreName(
        data.storeName ||
          (data.platform === "Mercado Livre"
            ? "Loja Oficial ML"
            : data.shopId
            ? `Loja Shopee #${data.shopId.slice(-4)}`
            : "Vendedor Indicado Shopee")
      );
      setAdHeadline(
        data.platform === "Mercado Livre"
          ? "Destaque Mercado Livre"
          : "Achadinho Shopee"
      );

      if (!editingId && !productNumberStr) {
        setProductNumberStr(String(nextAvailableNumber));
      }

      const commSummary =
        typeof data.commissionPercent === "number"
          ? ` · Comissão Shopee: ${data.commissionPercent.toFixed(1).replace(".", ",")}%${
              typeof data.commissionValue === "number"
                ? ` (${formatBRL(data.commissionValue)})`
                : ""
            }`
          : "";
      const convertedTag = data.affiliateConverted
        ? " · Link convertido automaticamente na API de Afiliados Shopee"
        : "";
      setAnalysisBanner(
        `${data.sourceNote || "Produto identificado e organizado com sucesso."}${convertedTag}${commSummary}`
      );
      setHasLoadedForm(true);
    } catch {
      setFormError("Erro de conexão ao ler o link. Tente novamente.");
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleUploadLocalPhotos = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files: File[] = e.target.files ? Array.from(e.target.files) : [];
    const imgFiles = files.filter((f) => f.type.startsWith("image/")).slice(0, 5);
    if (imgFiles.length === 0) return;

    try {
      const compressedList: string[] = [];
      for (const file of imgFiles) {
        const dataUrl = await compressImageFileToDataUrl(file);
        if (dataUrl.length <= 195000) {
          compressedList.push(dataUrl);
        }
      }
      if (compressedList.length > 0) {
        setGallery((prev) => {
          const merged = [...prev, ...compressedList.filter((u) => !prev.includes(u))];
          return merged.slice(0, 6);
        });
        if (!imageUrl || imageLoadFailed) {
          setImageUrl(compressedList[0]);
          setImageLoadFailed(false);
          setImageExtractedAuto(true);
        }
        onShowToast(`${compressedList.length} foto(s) otimizada(s) para o banco.`);
      }
    } catch {
      setFormError("Não foi possível processar uma das imagens selecionadas.");
    }
    e.target.value = "";
  };

  const handlePasteClipboardImage = async (e: React.ClipboardEvent) => {
    const items: DataTransferItem[] = e.clipboardData?.items
      ? Array.from(e.clipboardData.items)
      : [];
    const imgItem = items.find((item) => item.type.startsWith("image/"));
    if (!imgItem) return;
    const file = imgItem.getAsFile();
    if (!file) return;

    e.preventDefault();
    try {
      const dataUrl = await compressImageFileToDataUrl(file);
      if (dataUrl.length <= 195000) {
        setGallery((prev) =>
          prev.includes(dataUrl) ? prev : [dataUrl, ...prev].slice(0, 6)
        );
        setImageUrl(dataUrl);
        setImageLoadFailed(false);
        setImageExtractedAuto(true);
        setFormError(null);
        onShowToast("Foto real do produto colada com Ctrl+V!");
      } else {
        setFormError("A imagem colada ficou muito grande. Tente recortar ou enviar um arquivo menor.");
      }
    } catch {
      setFormError("Não foi possível ler a imagem da área de transferência.");
    }
  };

  const handleAddExtraPhotoUrl = () => {
    const raw = extraPhotoInput.trim();
    if (!raw) return;
    let resolved = raw;
    if (/^(?:br|sg|cn|id|my|ph|th|vn)-[a-zA-Z0-9_-]{8,96}$/i.test(raw)) {
      resolved = `/api/image-proxy?url=${encodeURIComponent(
        `https://down-br.img.susercontent.com/file/${raw}`
      )}`;
    } else if (/^https:\/\/[^/]*(?:susercontent\.com|shopee\.com\.br|mlstatic\.com)\//i.test(raw)) {
      resolved = `/api/image-proxy?url=${encodeURIComponent(raw)}`;
    }
    if (!isSafeImageSrc(resolved)) return;
    setGallery((prev) =>
      prev.includes(resolved) ? prev : [...prev, resolved].slice(0, 6)
    );
    if (!imageUrl || imageLoadFailed) {
      setImageUrl(resolved);
      setImageLoadFailed(false);
      setImageExtractedAuto(true);
    }
    setExtraPhotoInput("");
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const cleanTitle = title.trim();
    const cleanUrl = (affiliateUrl || linkInput).trim();
    if (cleanTitle.length < 2) {
      setFormError("Informe o título do produto.");
      return;
    }
    if (!isSafeHttpsUrl(cleanUrl)) {
      setFormError("Informe um link HTTPS válido da Shopee ou do Mercado Livre.");
      return;
    }
    if (!isSafeImageSrc(imageUrl) || imageLoadFailed) {
      setFormError(
        "Adicione a foto real do anúncio antes de publicar (clique em Subir fotos, cole a URL da imagem ou aperte Ctrl+V com a foto copiada)."
      );
      return;
    }
    if (duplicateOwner) {
      setFormError(
        `O número ${formatProductNumber(effectiveNumber)} já está em uso por "${duplicateOwner.shortTitle}". Escolha outro número.`
      );
      return;
    }

    const trimmedPrice = priceStr.trim();
    const parsedPrice = trimmedPrice
      ? Number(trimmedPrice.replace(/[^\d.,]/g, "").replace(",", "."))
      : NaN;
    if (!Number.isFinite(parsedPrice) || parsedPrice <= 0) {
      setFormError(
        "Informe o preço atual do anúncio (ex: 643,08) para exibir o valor real no seu site. Para puxar automático da Shopee, adicione SHOPEE_APP_ID e SHOPEE_APP_SECRET em Settings > Secrets."
      );
      return;
    }
    const rawOriginal = originalPriceStr.trim()
      ? Number(originalPriceStr.replace(/[^\d.,]/g, "").replace(",", "."))
      : NaN;
    const parsedOriginal =
      parsedPrice > 0 && Number.isFinite(rawOriginal) && rawOriginal > parsedPrice
        ? rawOriginal
        : parsedPrice;
    const catMeta = CATEGORY_TILES.find((c) => c.id === category);
    const coverImg = imageUrl;
    const validGallery = gallery.filter((u) => isSafeImageSrc(u));
    const finalGallery =
      validGallery.length > 0
        ? [coverImg, ...validGallery.filter((u) => u !== coverImg)].slice(0, 6)
        : [coverImg];

    setIsSaving(true);
    try {
      await saveAdminProduct({
        id: editingId || undefined,
        productNumber: effectiveNumber,
        title: cleanTitle,
        category,
        subcategoryLabel: subcategoryLabel.trim() || catMeta?.subcategories?.[0] || "Destaque",
        platform,
        affiliateUrl: cleanUrl,
        image: coverImg,
        gallery: finalGallery,
        videoUrl: isSafeHttpsUrl(videoUrl.trim()) ? videoUrl.trim() : "",
        hasMarketplaceVideo,
        price: parsedPrice,
        originalPrice: parsedOriginal,
        storeName:
          storeName.trim() ||
          (platform === "Mercado Livre" ? "Loja Oficial ML" : "Vendedor Indicado Shopee"),
        storeBadge: platform === "Mercado Livre" ? "Loja Oficial" : "Indicado",
        freeShipping,
        isFullDelivery,
        shippingVerified,
        rotateAsAd,
        isFlashDeal,
        adHeadline: adHeadline.trim() || "Oferta Destaque Hoje",
        curatorNote: curatorNote.trim(),
        active: true,
      });

      onShowToast(
        editingId
          ? `Produto ${formatProductNumber(effectiveNumber)} atualizado com sucesso.`
          : `Produto ${formatProductNumber(effectiveNumber)} publicado e já pesquisável pelo número!`
      );
      resetForm();
      setActiveTab("catalog");
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : "Erro ao salvar produto no banco de dados."
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleStartEdit = (prod: AchadinhoProduct) => {
    const fsDoc = firestoreById.get(prod.id);
    setEditingId(prod.id);
    setLinkInput(prod.affiliateUrl);
    setAffiliateUrl(prod.affiliateUrl);
    setProductNumberStr(String(prod.productNumber));
    setPlatform(prod.platform);
    setTitle(prod.title);
    setCategory(prod.category);
    setSubcategoryLabel(prod.subcategoryLabel);
    setPriceStr(prod.price > 0 ? prod.price.toFixed(2).replace(".", ",") : "");
    setOriginalPriceStr(
      prod.price > 0 && prod.originalPrice > prod.price
        ? prod.originalPrice.toFixed(2).replace(".", ",")
        : ""
    );
    setPriceVerifiedAuto(null);
    setPriceSourceLabel(null);
    setStoreName(prod.storeName);
    setImageUrl(prod.image);
    setGallery(prod.gallery.slice(0, 6));
    setVideoUrl(prod.videoUrl || "");
    setHasMarketplaceVideo(Boolean(prod.hasMarketplaceVideo));
    setFreeShipping(prod.freeShipping);
    setIsFullDelivery(prod.isFullDelivery);
    setShippingVerified(Boolean(prod.shippingVerified));
    setRotateAsAd(Boolean(fsDoc?.rotateAsAd));
    setIsFlashDeal(prod.isFlashDeal);
    setAdHeadline(fsDoc?.adHeadline || "Oferta Destaque Hoje");
    setCuratorNote(prod.curatorNote || "");
    setAnalysisBanner(`Editando produto ${formatProductNumber(prod.productNumber)}.`);
    setAutoCategoryHint(null);
    setFormError(null);
    setHasLoadedForm(true);
    setActiveTab("add");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleSaveInlinePrice = async (prod: AchadinhoProduct) => {
    const raw = (inlinePriceDrafts[prod.id] ?? "").trim();
    const nextPrice = Number(raw.replace(/[^\d.,]/g, "").replace(",", "."));
    if (!Number.isFinite(nextPrice) || nextPrice <= 0 || nextPrice >= 500000) {
      onShowToast("Digite um valor válido em R$ (ex: 643,08).");
      return;
    }

    setSavingInlinePriceId(prod.id);
    const fsDoc = firestoreById.get(prod.id);
    const nextOriginal =
      prod.originalPrice > nextPrice ? prod.originalPrice : nextPrice;
    try {
      await saveAdminProduct({
        id: prod.id,
        productNumber: prod.productNumber,
        title: prod.title,
        category: prod.category,
        subcategoryLabel: prod.subcategoryLabel,
        platform: prod.platform,
        affiliateUrl: prod.affiliateUrl,
        image: prod.image,
        gallery: prod.gallery.slice(0, 6),
        videoUrl: prod.videoUrl,
        hasMarketplaceVideo: Boolean(prod.hasMarketplaceVideo),
        price: Number(nextPrice.toFixed(2)),
        originalPrice: Number(nextOriginal.toFixed(2)),
        storeName: prod.storeName,
        storeBadge: prod.storeBadge,
        freeShipping: prod.freeShipping,
        isFullDelivery: prod.isFullDelivery,
        shippingVerified: Boolean(prod.shippingVerified),
        rotateAsAd: Boolean(fsDoc?.rotateAsAd),
        isFlashDeal: prod.isFlashDeal,
        adHeadline: fsDoc?.adHeadline || "Oferta Destaque Hoje",
        curatorNote: prod.curatorNote,
        active: true,
      });
      setInlinePriceDrafts((prev) => {
        const copy = { ...prev };
        delete copy[prod.id];
        return copy;
      });
      onShowToast(
        `Preço de ${formatProductNumber(prod.productNumber)} atualizado para ${formatBRL(nextPrice)} na vitrine!`
      );
    } catch {
      onShowToast("Não foi possível salvar o novo preço.");
    } finally {
      setSavingInlinePriceId(null);
    }
  };

  const handleQuickToggleBanner = async (prod: AchadinhoProduct) => {
    setBusyProductId(prod.id);
    const fsDoc = firestoreById.get(prod.id);
    try {
      await saveAdminProduct({
        id: prod.id,
        productNumber: prod.productNumber,
        title: prod.title,
        category: prod.category,
        subcategoryLabel: prod.subcategoryLabel,
        platform: prod.platform,
        affiliateUrl: prod.affiliateUrl,
        image: prod.image,
        gallery: prod.gallery.slice(0, 6),
        videoUrl: prod.videoUrl,
        hasMarketplaceVideo: Boolean(prod.hasMarketplaceVideo),
        price: prod.price,
        originalPrice: prod.originalPrice,
        storeName: prod.storeName,
        storeBadge: prod.storeBadge,
        freeShipping: prod.freeShipping,
        isFullDelivery: prod.isFullDelivery,
        shippingVerified: Boolean(prod.shippingVerified),
        rotateAsAd: !(fsDoc?.rotateAsAd ?? false),
        isFlashDeal: prod.isFlashDeal,
        adHeadline: fsDoc?.adHeadline || "Oferta Destaque Hoje",
        curatorNote: prod.curatorNote,
        active: true,
      });
      onShowToast(
        !(fsDoc?.rotateAsAd ?? false)
          ? `${formatProductNumber(prod.productNumber)} ativado no carrossel principal.`
          : `${formatProductNumber(prod.productNumber)} removido do carrossel principal.`
      );
    } catch {
      onShowToast("Não foi possível atualizar o status do banner.");
    } finally {
      setBusyProductId(null);
    }
  };

  const handleDeleteOrArchive = async (prod: AchadinhoProduct) => {
    setBusyProductId(prod.id);
    const isCustomFirestoreOnly = !prod.id.startsWith("ach-");
    try {
      if (isCustomFirestoreOnly && firestoreById.has(prod.id)) {
        await deleteAdminProduct(prod.id);
        onShowToast(`Produto ${formatProductNumber(prod.productNumber)} removido.`);
      } else {
        // Hide built-in catalog item via active: false override
        await saveAdminProduct({
          id: prod.id,
          productNumber: prod.productNumber,
          title: prod.title,
          category: prod.category,
          subcategoryLabel: prod.subcategoryLabel,
          platform: prod.platform,
          affiliateUrl: prod.affiliateUrl,
          image: prod.image,
          gallery: prod.gallery.slice(0, 6),
          videoUrl: prod.videoUrl,
          hasMarketplaceVideo: Boolean(prod.hasMarketplaceVideo),
          price: prod.price,
          originalPrice: prod.originalPrice,
          storeName: prod.storeName,
          storeBadge: prod.storeBadge,
          freeShipping: prod.freeShipping,
          isFullDelivery: prod.isFullDelivery,
          shippingVerified: Boolean(prod.shippingVerified),
          rotateAsAd: false,
          isFlashDeal: false,
          adHeadline: "",
          curatorNote: prod.curatorNote,
          active: false,
        });
        onShowToast(`Produto ${formatProductNumber(prod.productNumber)} ocultado da vitrine.`);
      }
      setConfirmDeleteId(null);
    } catch {
      onShowToast("Erro ao remover produto.");
    } finally {
      setBusyProductId(null);
    }
  };

  const handleSyncSinglePrice = async (prod: AchadinhoProduct) => {
    setSyncingPriceId(prod.id);
    const fsDoc = firestoreById.get(prod.id);
    try {
      const res = await fetch("/api/sync-price", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          url: prod.affiliateUrl,
          title: prod.title,
          forceRefresh: true,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.synced || typeof data.price !== "number" || data.price <= 0) {
        onShowToast(
          `Não foi possível ler o preço aberto do ${formatProductNumber(prod.productNumber)} agora.`
        );
        return;
      }

      const nextPrice = Number(data.price.toFixed(2));
      const nextOriginal =
        typeof data.originalPrice === "number" && data.originalPrice > nextPrice
          ? Number(data.originalPrice.toFixed(2))
          : nextPrice;

      if (Math.abs(nextPrice - prod.price) < 0.01 && Math.abs(nextOriginal - prod.originalPrice) < 0.01) {
        onShowToast(
          `${formatProductNumber(prod.productNumber)} já está com o valor atualizado (${formatBRL(nextPrice)}).`
        );
        return;
      }

      await saveAdminProduct({
        id: prod.id,
        productNumber: prod.productNumber,
        title: prod.title,
        category: prod.category,
        subcategoryLabel: prod.subcategoryLabel,
        platform: prod.platform,
        affiliateUrl: prod.affiliateUrl,
        image: prod.image,
        gallery: prod.gallery.slice(0, 6),
        videoUrl: prod.videoUrl,
        hasMarketplaceVideo: Boolean(prod.hasMarketplaceVideo),
        price: nextPrice,
        originalPrice: nextOriginal,
        storeName: data.storeName || prod.storeName,
        storeBadge: prod.storeBadge,
        freeShipping: prod.freeShipping,
        isFullDelivery: prod.isFullDelivery,
        shippingVerified: Boolean(prod.shippingVerified),
        rotateAsAd: Boolean(fsDoc?.rotateAsAd),
        isFlashDeal: prod.isFlashDeal,
        adHeadline: fsDoc?.adHeadline || "Oferta Destaque Hoje",
        curatorNote: prod.curatorNote,
        active: true,
      });

      onShowToast(
        `${formatProductNumber(prod.productNumber)} atualizado para ${formatBRL(nextPrice)} (${data.priceSource || "anúncio"}).`
      );
    } catch {
      onShowToast("Falha ao consultar o preço atualizado do anúncio.");
    } finally {
      setSyncingPriceId(null);
    }
  };

  const handleSyncAllCatalogPrices = async () => {
    if (isSyncingAllPrices || filteredCatalog.length === 0) return;
    setIsSyncingAllPrices(true);
    let updatedCount = 0;
    let checkedCount = 0;

    try {
      for (const prod of filteredCatalog) {
        checkedCount += 1;
        setSyncProgressNote(
          `Verificando ${checkedCount}/${filteredCatalog.length}: ${formatProductNumber(prod.productNumber)}...`
        );
        try {
          const res = await fetch("/api/sync-price", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              url: prod.affiliateUrl,
              title: prod.title,
              forceRefresh: true,
            }),
          });
          const data = await res.json();
          if (res.ok && data?.synced && typeof data.price === "number" && data.price > 0) {
            const nextPrice = Number(data.price.toFixed(2));
            const nextOriginal =
              typeof data.originalPrice === "number" && data.originalPrice > nextPrice
                ? Number(data.originalPrice.toFixed(2))
                : nextPrice;

            if (Math.abs(nextPrice - prod.price) >= 0.01 || Math.abs(nextOriginal - prod.originalPrice) >= 0.01) {
              const fsDoc = firestoreById.get(prod.id);
              await saveAdminProduct({
                id: prod.id,
                productNumber: prod.productNumber,
                title: prod.title,
                category: prod.category,
                subcategoryLabel: prod.subcategoryLabel,
                platform: prod.platform,
                affiliateUrl: prod.affiliateUrl,
                image: prod.image,
                gallery: prod.gallery.slice(0, 6),
                videoUrl: prod.videoUrl,
                hasMarketplaceVideo: Boolean(prod.hasMarketplaceVideo),
                price: nextPrice,
                originalPrice: nextOriginal,
                storeName: data.storeName || prod.storeName,
                storeBadge: prod.storeBadge,
                freeShipping: prod.freeShipping,
                isFullDelivery: prod.isFullDelivery,
                shippingVerified: Boolean(prod.shippingVerified),
                rotateAsAd: Boolean(fsDoc?.rotateAsAd),
                isFlashDeal: prod.isFlashDeal,
                adHeadline: fsDoc?.adHeadline || "Oferta Destaque Hoje",
                curatorNote: prod.curatorNote,
                active: true,
              });
              updatedCount += 1;
            }
          }
        } catch {
          // continue next product
        }
      }

      onShowToast(
        updatedCount > 0
          ? `${updatedCount} produto(s) atualizados com o preço real do anúncio!`
          : `Verificação concluída (${checkedCount} anúncios conferidos).`
      );
    } finally {
      setIsSyncingAllPrices(false);
      setSyncProgressNote(null);
    }
  };

  const handleCopyReelsCallout = (prod: AchadinhoProduct) => {
    const code = formatProductNumber(prod.productNumber);
    const link = `${window.location.origin}${window.location.pathname}?produto=${encodeURIComponent(
      prod.slug
    )}`;
    const pricePart =
      prod.price > 0 ? ` por ${formatBRL(prod.price)}` : " com oferta ativa";
    const text = `Achadinho ${code}: ${prod.shortTitle}${pricePart} (${prod.platform})! Procure pelo número ${prod.productNumber} no site ou acesse direto: ${link}`;
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(text).catch(() => {});
    }
    onShowToast(`Texto de divulgação do ${code} copiado!`);
  };

  // ==================== ANALYTICS AGGREGATION ====================

  const filteredEvents = useMemo(() => {
    const now = Date.now();
    const cutoff =
      periodFilter === "today"
        ? now - 24 * 60 * 60 * 1000
        : periodFilter === "7d"
        ? now - 7 * 24 * 60 * 60 * 1000
        : periodFilter === "30d"
        ? now - 30 * 24 * 60 * 60 * 1000
        : 0;

    const q = analyticsSearch.trim().toLowerCase();

    return clickEvents.filter((evt) => {
      if (cutoff > 0 && evt.createdAtMs < cutoff) return false;
      if (analyticsPlatform !== "Todas" && evt.platform !== analyticsPlatform) return false;
      if (analyticsCategory !== "todos" && evt.category !== analyticsCategory) return false;
      if (q) {
        const hay = `${formatProductNumber(evt.productNumber)} ${evt.productNumber} ${evt.productTitle}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [clickEvents, periodFilter, analyticsPlatform, analyticsCategory, analyticsSearch]);

  const analyticsSummary = useMemo(() => {
    let buyClicks = 0;
    let views = 0;
    let bagAdds = 0;
    let shopeeClicks = 0;
    let mlClicks = 0;

    const byProduct = new Map<
      string,
      {
        productId: string;
        productNumber: number;
        productTitle: string;
        platform: StorePlatform;
        category: Exclude<CategoryId, "todos">;
        views: number;
        buyClicks: number;
        bagAdds: number;
        total: number;
        lastClickMs: number;
        catalogProduct?: AchadinhoProduct;
      }
    >();

    const byCategory = new Map<string, number>();

    const catalogMap = new Map<string, AchadinhoProduct>();
    allProducts.forEach((p) => catalogMap.set(p.id, p));

    for (const evt of filteredEvents) {
      if (evt.eventType === "buy_click") {
        buyClicks += 1;
        if (evt.platform === "Mercado Livre") mlClicks += 1;
        else shopeeClicks += 1;
      } else if (evt.eventType === "view") {
        views += 1;
      } else if (evt.eventType === "bag_add") {
        bagAdds += 1;
      }

      byCategory.set(evt.category, (byCategory.get(evt.category) || 0) + 1);

      const existing = byProduct.get(evt.productId);
      const catalogProd = catalogMap.get(evt.productId);
      if (existing) {
        if (evt.eventType === "buy_click") existing.buyClicks += 1;
        else if (evt.eventType === "view") existing.views += 1;
        else if (evt.eventType === "bag_add") existing.bagAdds += 1;
        existing.total += 1;
        if (evt.createdAtMs > existing.lastClickMs) {
          existing.lastClickMs = evt.createdAtMs;
        }
      } else {
        byProduct.set(evt.productId, {
          productId: evt.productId,
          productNumber: catalogProd?.productNumber ?? evt.productNumber,
          productTitle: catalogProd?.title ?? evt.productTitle,
          platform: catalogProd?.platform ?? evt.platform,
          category: catalogProd?.category ?? evt.category,
          views: evt.eventType === "view" ? 1 : 0,
          buyClicks: evt.eventType === "buy_click" ? 1 : 0,
          bagAdds: evt.eventType === "bag_add" ? 1 : 0,
          total: 1,
          lastClickMs: evt.createdAtMs,
          catalogProduct: catalogProd,
        });
      }
    }

    const ranking = Array.from(byProduct.values()).sort(
      (a, b) => b.buyClicks - a.buyClicks || b.views - a.views || b.total - a.total
    );

    const ctr =
      views > 0 ? Math.min(100, Math.round((buyClicks / views) * 100)) : buyClicks > 0 ? 100 : 0;

    const categoryRanking = Array.from(byCategory.entries())
      .map(([catId, count]) => ({
        catId,
        label: CATEGORY_TILES.find((c) => c.id === catId)?.label || catId,
        count,
      }))
      .sort((a, b) => b.count - a.count);

    return {
      buyClicks,
      views,
      bagAdds,
      totalInteractions: filteredEvents.length,
      ctr,
      shopeeClicks,
      mlClicks,
      ranking,
      categoryRanking,
    };
  }, [filteredEvents, allProducts]);

  // Catalog search
  const filteredCatalog = useMemo(() => {
    const q = catalogSearch.trim().toLowerCase();
    return [...allProducts]
      .filter((p) => {
        if (catalogCategory !== "todos" && p.category !== catalogCategory) return false;
        if (!q) return true;
        const hay = `${formatProductNumber(p.productNumber)} ${p.productNumber} ${p.title} ${p.categoryLabel} ${p.platform}`.toLowerCase();
        return hay.includes(q);
      })
      .sort((a, b) => a.productNumber - b.productNumber);
  }, [allProducts, catalogSearch, catalogCategory]);

  // ==================== AUTH GATE ====================

  if (credStatusLoading) {
    return (
      <div className="max-w-[1240px] mx-auto px-4 py-20 text-center">
        <div className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white border border-line text-sm font-bold text-ink-secondary">
          Verificando acesso administrativo...
        </div>
      </div>
    );
  }

  // STEP 1: Server-verified Login + Password Gate (always required before opening Admin Panel)
  if (!adminSessionToken) {
    return (
      <div className="max-w-[500px] mx-auto px-4 py-12 sm:py-16">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          className="rounded-2xl bg-white border border-line shadow-lg overflow-hidden"
        >
          <div className="px-6 py-5 clube-header-bg text-white flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-gold-bright text-gold-ink flex items-center justify-center shadow-sm shrink-0">
              <Lock weight="fill" className="w-6 h-6" />
            </div>
            <div>
              <h1 className="font-display text-xl font-black leading-tight">
                {credNeedsSetup
                  ? "Primeiro Acesso · Configurar ADM"
                  : "Área de ADM · Login Restrito"}
              </h1>
              <p className="text-xs text-white/85">
                {credNeedsSetup
                  ? "Defina o login e a senha do administrador para proteger o painel"
                  : "Informe seu login e senha de administrador para continuar"}
              </p>
            </div>
          </div>

          <form
            onSubmit={credNeedsSetup ? handleCredentialSetup : handleCredentialLogin}
            className="p-6 space-y-4"
            noValidate
          >
            {credError && (
              <div className="p-3.5 rounded-xl bg-berry-soft border border-berry/25 text-berry text-xs font-semibold flex items-start gap-2">
                <WarningCircle weight="fill" className="w-4.5 h-4.5 shrink-0 mt-0.5" />
                <span>{credError}</span>
              </div>
            )}

            {credNeedsSetup && !credEnvConfigured && (
              <div className="p-3.5 rounded-xl bg-[#FFFBEB] border border-[#F59E0B]/35 text-[#92400E] text-xs leading-relaxed">
                <p className="font-bold text-[#78350F]">Configuração inicial segura</p>
                <p className="mt-1">
                  Defina seu login e senha agora para testar no preview. Para deixar fixo em produção
                  (Hostinger e AI Studio), cadastre as variáveis{" "}
                  <strong className="font-mono">ADMIN_USERNAME</strong> e{" "}
                  <strong className="font-mono">ADMIN_PASSWORD</strong> nos Secrets / Variáveis de
                  Ambiente.
                </p>
              </div>
            )}

            <div>
              <label
                htmlFor="admin-login-username"
                className="block text-xs font-bold text-ink mb-1.5"
              >
                Login do ADM
              </label>
              <div className="relative">
                <UserIcon
                  weight="duotone"
                  className="w-4.5 h-4.5 text-ink-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                />
                <input
                  id="admin-login-username"
                  type="text"
                  autoComplete="username"
                  value={loginUsername}
                  onChange={(e) => {
                    setLoginUsername(e.target.value);
                    if (credError) setCredError(null);
                  }}
                  placeholder="Digite o login do administrador"
                  maxLength={64}
                  required
                  className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-line-strong bg-surface-subtle focus:bg-white focus:outline-none focus:ring-2 focus:ring-berry/30 focus:border-berry text-sm font-semibold text-ink transition-colors"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="admin-login-password"
                className="block text-xs font-bold text-ink mb-1.5"
              >
                Senha
              </label>
              <div className="relative">
                <Key
                  weight="duotone"
                  className="w-4.5 h-4.5 text-ink-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                />
                <input
                  id="admin-login-password"
                  type={showPassword ? "text" : "password"}
                  autoComplete={credNeedsSetup ? "new-password" : "current-password"}
                  value={loginPassword}
                  onChange={(e) => {
                    setLoginPassword(e.target.value);
                    if (credError) setCredError(null);
                  }}
                  placeholder="Digite sua senha"
                  maxLength={128}
                  required
                  className="w-full pl-10 pr-11 py-2.5 rounded-xl border border-line-strong bg-surface-subtle focus:bg-white focus:outline-none focus:ring-2 focus:ring-berry/30 focus:border-berry text-sm font-semibold text-ink transition-colors"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-ink-muted hover:text-ink cursor-pointer"
                  aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"}
                >
                  {showPassword ? (
                    <EyeSlash weight="bold" className="w-4 h-4" />
                  ) : (
                    <Eye weight="bold" className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>

            {credNeedsSetup && (
              <div>
                <label
                  htmlFor="admin-login-confirm"
                  className="block text-xs font-bold text-ink mb-1.5"
                >
                  Confirmar senha
                </label>
                <div className="relative">
                  <Key
                    weight="duotone"
                    className="w-4.5 h-4.5 text-ink-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  />
                  <input
                    id="admin-login-confirm"
                    type={showPassword ? "text" : "password"}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => {
                      setConfirmPassword(e.target.value);
                      if (credError) setCredError(null);
                    }}
                    placeholder="Repita a senha escolhida"
                    maxLength={128}
                    required
                    className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-line-strong bg-surface-subtle focus:bg-white focus:outline-none focus:ring-2 focus:ring-berry/30 focus:border-berry text-sm font-semibold text-ink transition-colors"
                  />
                </div>
              </div>
            )}

            <div className="flex flex-col gap-2.5 pt-2">
              <button
                type="submit"
                disabled={credSubmitting}
                className="w-full py-3.5 px-5 rounded-xl bg-berry hover:bg-berry-dark text-white text-sm font-extrabold inline-flex items-center justify-center gap-2 shadow-md transition-colors cursor-pointer disabled:opacity-60"
              >
                <ShieldCheck weight="fill" className="w-5 h-5 text-gold-bright" />
                <span>
                  {credSubmitting
                    ? "Validando acesso..."
                    : credNeedsSetup
                    ? "Salvar e entrar na Área ADM"
                    : "Entrar na Área ADM"}
                </span>
              </button>

              <button
                type="button"
                onClick={onBackHome}
                className="w-full py-2.5 px-4 rounded-xl bg-surface-subtle hover:bg-line/70 text-xs font-bold text-ink inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <ArrowLeft weight="bold" className="w-3.5 h-3.5" />
                <span>Voltar para a Vitrine</span>
              </button>
            </div>
          </form>
        </motion.div>
      </div>
    );
  }

  if (!authReady) {
    return (
      <div className="max-w-[1240px] mx-auto px-4 py-20 text-center">
        <div className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white border border-line text-sm font-bold text-ink-secondary">
          Carregando painel administrativo...
        </div>
      </div>
    );
  }

  // STEP 2: Authorized Firebase Google session required to write to Firestore safely
  if (!isAdmin) {
    return (
      <div className="max-w-[540px] mx-auto px-4 py-12 sm:py-16">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          className="rounded-2xl bg-white border border-line shadow-lg overflow-hidden"
        >
          <div className="px-6 py-5 clube-header-bg text-white flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-gold-bright text-gold-ink flex items-center justify-center shadow-sm">
                <ShieldCheck weight="fill" className="w-6 h-6" />
              </div>
              <div>
                <h1 className="font-display text-xl font-black leading-tight">
                  Etapa 2 · Conectar Banco de Dados
                </h1>
                <p className="text-xs text-white/85">
                  Confirme sua conta Google autorizada para liberar gravação de produtos
                </p>
              </div>
            </div>
          </div>

          <div className="p-6 space-y-5">
            <div className="p-3 rounded-xl bg-[#ECFDF5] border border-deal-green/30 text-deal-green text-xs font-bold flex items-center gap-2">
              <CheckCircle weight="fill" className="w-4.5 h-4.5 shrink-0" />
              <span>
                Login ADM ({adminSessionUser || "ADM"}) verificado. Agora conecte o banco abaixo.
              </span>
            </div>

            {user && !isAdmin && (
              <div className="p-3.5 rounded-xl bg-berry-soft border border-berry/25 text-berry text-xs font-semibold flex items-start gap-2.5">
                <WarningCircle weight="fill" className="w-4.5 h-4.5 shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold">Conta não autorizada ({user.email})</p>
                  <p className="mt-0.5 text-berry/90">
                    Apenas o administrador autorizado ({ADMIN_EMAIL}) pode salvar alterações no banco.
                  </p>
                </div>
              </div>
            )}

            {authError && (
              <div className="p-3.5 rounded-xl bg-berry-soft border border-berry/25 text-berry text-xs font-semibold flex items-center gap-2">
                <WarningCircle weight="fill" className="w-4.5 h-4.5 shrink-0" />
                <span>{authError}</span>
              </div>
            )}

            <div className="space-y-2 text-sm text-ink-secondary">
              <p className="font-semibold text-ink">O que você gerencia aqui:</p>
              <ul className="space-y-1.5 text-xs">
                <li className="flex items-center gap-2">
                  <CheckCircle weight="fill" className="w-4 h-4 text-deal-green shrink-0" />
                  <span>Cola o link da Shopee ou Mercado Livre e o site identifica e organiza na categoria automaticamente</span>
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle weight="fill" className="w-4 h-4 text-deal-green shrink-0" />
                  <span>Numera cada produto (#001, #002...) para seus seguidores buscarem pelo número</span>
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle weight="fill" className="w-4 h-4 text-deal-green shrink-0" />
                  <span>Acompanha em tempo real os produtos mais clicados e taxa de conversão</span>
                </li>
              </ul>
            </div>

            <div className="flex flex-col gap-2.5 pt-1">
              <button
                type="button"
                disabled={authLoading}
                onClick={handleGoogleLogin}
                className="w-full py-3.5 px-5 rounded-xl bg-ink hover:bg-berry text-white text-sm font-extrabold inline-flex items-center justify-center gap-2.5 shadow-md transition-colors cursor-pointer disabled:opacity-60"
              >
                <GoogleLogo weight="bold" className="w-5 h-5 text-gold-bright" />
                <span>
                  {authLoading ? "Conectando..." : "Conectar conta Google ADM"}
                </span>
              </button>

              <button
                type="button"
                onClick={() => void handleFullAdminLogout()}
                className="w-full py-2.5 px-4 rounded-xl border border-line-strong text-xs font-bold text-ink-secondary hover:text-berry cursor-pointer"
              >
                Sair do Login ADM
              </button>

              <button
                type="button"
                onClick={onBackHome}
                className="w-full py-2.5 px-4 rounded-xl bg-surface-subtle hover:bg-line/70 text-xs font-bold text-ink inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <ArrowLeft weight="bold" className="w-3.5 h-3.5" />
                <span>Voltar para a Vitrine</span>
              </button>
            </div>
          </div>
        </motion.div>
      </div>
    );
  }

  // ==================== AUTHORIZED ADMIN WORKSPACE ====================

  return (
    <div className="max-w-[1240px] mx-auto px-3 sm:px-4 pt-5 pb-16 space-y-5">
      {/* Top Admin Command Bar */}
      <div className="rounded-2xl bg-ink text-white p-4 sm:p-5 shadow-md flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-[#FFE600] text-[#1A2138] flex items-center justify-center font-promo text-lg font-black shrink-0">
            ADM
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="font-display text-lg sm:text-xl font-black leading-tight">
                Painel Administrativo · Clube de Achadinhos
              </h1>
              <span className="px-2 py-0.5 rounded bg-deal-green text-white text-[10px] font-extrabold uppercase">
                Banco Conectado
              </span>
            </div>
            <p className="text-xs text-white/75 mt-0.5">
              Acesso <strong className="text-white">{adminSessionUser || "ADM"}</strong> · Conta{" "}
              <strong className="text-[#FFE600]">{user?.email}</strong> ·{" "}
              {allProducts.length} produtos ativos · {clickEvents.length} cliques registrados
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab("batch")}
            className="px-3.5 py-2 rounded-lg bg-[#FFE600] hover:bg-[#F2DA00] text-[#1A2138] text-xs font-black inline-flex items-center gap-1.5 cursor-pointer transition-colors shadow-xs"
          >
            <Sparkle weight="fill" className="w-3.5 h-3.5" />
            <span>Converter Vários Links</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("overview")}
            className="px-3.5 py-2 rounded-lg bg-white/12 hover:bg-white/20 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <Coins weight="fill" className="w-3.5 h-3.5 text-[#FFE600]" />
            <span>Comissões & Planilha</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("sync")}
            className="px-3.5 py-2 rounded-lg bg-white/12 hover:bg-white/20 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <ArrowsClockwise weight="bold" className="w-3.5 h-3.5" />
            <span>Preços</span>
          </button>
          <button
            type="button"
            onClick={onBackHome}
            className="px-3.5 py-2 rounded-lg bg-white/12 hover:bg-white/20 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <ArrowLeft weight="bold" className="w-3.5 h-3.5" />
            <span>Ver Vitrine</span>
          </button>
          <button
            type="button"
            onClick={() => void handleFullAdminLogout()}
            className="px-3.5 py-2 rounded-lg bg-[#EE4D2D] hover:bg-[#D63516] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <SignOut weight="bold" className="w-3.5 h-3.5" />
            <span>Sair</span>
          </button>
        </div>
      </div>

      {/* Quick KPI Overview Ribbon */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <button
          type="button"
          onClick={() => setActiveTab("overview")}
          className="text-left rounded-xl bg-white border border-line hover:border-berry/50 p-4 shadow-xs transition-all cursor-pointer"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
              Produtos & Categorias
            </span>
            <ListNumbers weight="duotone" className="w-5 h-5 text-deal-green" />
          </div>
          <p className="mt-2 font-display text-2xl sm:text-3xl font-black text-ink tabular-nums">
            {allProducts.length}
          </p>
          <p className="mt-0.5 text-[11px] font-semibold text-ink-muted">
            Próximo livre:{" "}
            <strong className="text-berry">{formatProductNumber(nextAvailableNumber)}</strong>
          </p>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("analytics")}
          className="text-left rounded-xl bg-white border border-line hover:border-berry/50 p-4 shadow-xs transition-all cursor-pointer"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
              Cliques p/ Compra
            </span>
            <CursorClick weight="duotone" className="w-5 h-5 text-[#EE4D2D]" />
          </div>
          <p className="mt-2 font-display text-2xl sm:text-3xl font-black text-ink tabular-nums">
            {analyticsSummary.buyClicks}
          </p>
          <p className="mt-0.5 text-[11px] font-semibold text-deal-green">
            Saídas diretas Shopee & ML
          </p>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("analytics")}
          className="text-left rounded-xl bg-white border border-line hover:border-berry/50 p-4 shadow-xs transition-all cursor-pointer"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
              Produtos Abertos
            </span>
            <Eye weight="duotone" className="w-5 h-5 text-[#2968C8]" />
          </div>
          <p className="mt-2 font-display text-2xl sm:text-3xl font-black text-ink tabular-nums">
            {analyticsSummary.views}
          </p>
          <p className="mt-0.5 text-[11px] font-semibold text-ink-muted">
            CTR de compra: <strong className="text-ink">{analyticsSummary.ctr}%</strong>
          </p>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("batch")}
          className="text-left rounded-xl bg-white border border-line hover:border-berry/50 p-4 shadow-xs transition-all cursor-pointer"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
              Conversor em Lote
            </span>
            <Sparkle weight="fill" className="w-5 h-5 text-berry" />
          </div>
          <p className="mt-2 font-display text-lg sm:text-xl font-black text-ink leading-tight">
            Converter Links
          </p>
          <p className="mt-1 text-[11px] font-semibold text-deal-green">
            Vários links Shopee na API →
          </p>
        </button>
      </div>

      {/* Main Workspace Tabs */}
      <div className="rounded-2xl bg-white border border-line shadow-xs overflow-hidden">
        <div className="px-4 sm:px-6 pt-3 border-b border-line bg-surface-subtle flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          <button
            type="button"
            onClick={() => setActiveTab("overview")}
            className={`px-3.5 py-3 text-xs sm:text-sm font-extrabold border-b-2 transition-colors cursor-pointer inline-flex items-center gap-2 whitespace-nowrap ${
              activeTab === "overview"
                ? "border-berry text-berry"
                : "border-transparent text-ink-secondary hover:text-ink"
            }`}
          >
            <Coins weight="duotone" className="w-4.5 h-4.5" />
            <span>Resumo, Comissões & Planilha</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("batch")}
            className={`px-3.5 py-3 text-xs sm:text-sm font-extrabold border-b-2 transition-colors cursor-pointer inline-flex items-center gap-2 whitespace-nowrap ${
              activeTab === "batch"
                ? "border-berry text-berry"
                : "border-transparent text-ink-secondary hover:text-ink"
            }`}
          >
            <Sparkle weight="fill" className="w-4.5 h-4.5" />
            <span>Converter Vários Links</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("add")}
            className={`px-3.5 py-3 text-xs sm:text-sm font-extrabold border-b-2 transition-colors cursor-pointer inline-flex items-center gap-2 whitespace-nowrap ${
              activeTab === "add"
                ? "border-berry text-berry"
                : "border-transparent text-ink-secondary hover:text-ink"
            }`}
          >
            <PlusCircle weight="fill" className="w-4.5 h-4.5" />
            <span>
              {editingId ? `Editando ${formatProductNumber(effectiveNumber)}` : "Cadastrar 1 Link"}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("catalog")}
            className={`px-3.5 py-3 text-xs sm:text-sm font-extrabold border-b-2 transition-colors cursor-pointer inline-flex items-center gap-2 whitespace-nowrap ${
              activeTab === "catalog"
                ? "border-berry text-berry"
                : "border-transparent text-ink-secondary hover:text-ink"
            }`}
          >
            <ListNumbers weight="duotone" className="w-4.5 h-4.5" />
            <span>Catálogo ({allProducts.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("analytics")}
            className={`px-3.5 py-3 text-xs sm:text-sm font-extrabold border-b-2 transition-colors cursor-pointer inline-flex items-center gap-2 whitespace-nowrap ${
              activeTab === "analytics"
                ? "border-berry text-berry"
                : "border-transparent text-ink-secondary hover:text-ink"
            }`}
          >
            <ChartBar weight="duotone" className="w-4.5 h-4.5" />
            <span>Cliques ({clickEvents.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("sync")}
            className={`px-3.5 py-3 text-xs sm:text-sm font-extrabold border-b-2 transition-colors cursor-pointer inline-flex items-center gap-2 whitespace-nowrap ${
              activeTab === "sync"
                ? "border-berry text-berry"
                : "border-transparent text-ink-secondary hover:text-ink"
            }`}
          >
            <ArrowsClockwise weight="bold" className="w-4.5 h-4.5" />
            <span>Atualizar Preços</span>
            {allProducts.some((p) => p.price <= 0) && (
              <span className="px-1.5 py-0.5 rounded bg-[#EE4D2D] text-white text-[10px] font-black leading-none">
                {allProducts.filter((p) => p.price <= 0).length}
              </span>
            )}
          </button>
        </div>

        {/* ==================== TAB 0: RESUMO, CATEGORIAS, COMISSÕES & PLANILHA ==================== */}
        {activeTab === "overview" && (
          <AdminInventoryPanel
            allProducts={allProducts}
            clickEvents={clickEvents}
            adminSessionToken={adminSessionToken}
            onInspectProduct={onInspectProduct}
            onShowToast={onShowToast}
          />
        )}

        {/* ==================== TAB 0B: CONVERSOR EM LOTE DE LINKS SHOPEE ==================== */}
        {activeTab === "batch" && (
          <AdminBatchConverter
            adminSessionToken={adminSessionToken}
            nextAvailableNumber={nextAvailableNumber}
            onShowToast={onShowToast}
          />
        )}

        {/* ==================== TAB 1: CADASTRAR POR LINK + NUMERAÇÃO ==================== */}
        {activeTab === "add" && (
          <div className="p-5 sm:p-6 space-y-6">
            {/* Step 1: Paste Shopee or Mercado Livre Link */}
            <div className="rounded-xl bg-surface-subtle border border-line p-4 sm:p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label
                  htmlFor="admin-link-input"
                  className="text-sm font-extrabold text-ink flex items-center gap-2"
                >
                  <span className="w-6 h-6 rounded-md bg-berry text-white text-xs font-black inline-flex items-center justify-center">
                    1
                  </span>
                  <span>Cole o link do produto (Shopee ou Mercado Livre)</span>
                </label>

                <div className="flex items-center gap-3">
                  {editingId && (
                    <button
                      type="button"
                      onClick={resetForm}
                      className="text-xs font-bold text-ink-secondary hover:text-berry cursor-pointer"
                    >
                      Cancelar edição e criar novo
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setLinkInput(SAMPLE_SHOPEE_LINK);
                      handleAnalyzeLink(SAMPLE_SHOPEE_LINK);
                    }}
                    className="text-xs font-bold text-berry hover:underline inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Sparkle weight="fill" className="w-3.5 h-3.5" />
                    <span>Testar com link Shopee</span>
                  </button>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-2.5">
                <div className="relative flex-1">
                  <LinkSimple
                    weight="bold"
                    className="w-4.5 h-4.5 text-ink-muted absolute left-3.5 top-1/2 -translate-y-1/2"
                  />
                  <input
                    id="admin-link-input"
                    type="url"
                    value={linkInput}
                    onChange={(e) => setLinkInput(e.target.value)}
                    placeholder="https://shopee.com.br/... ou https://mercadolivre.com.br/..."
                    className="w-full pl-10 pr-3 py-3 rounded-xl border border-line-strong bg-white text-sm text-ink focus:outline-none focus:border-berry"
                  />
                </div>
                <button
                  type="button"
                  disabled={isAnalyzing}
                  onClick={() => handleAnalyzeLink()}
                  className="px-6 py-3 rounded-xl bg-berry hover:bg-berry-dark disabled:opacity-60 text-white text-sm font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer shrink-0 shadow-sm transition-colors"
                >
                  <Lightning weight="fill" className="w-4 h-4 text-[#FFE600]" />
                  <span>{isAnalyzing ? "Identificando..." : "Identificar & Categorizar"}</span>
                </button>
              </div>

              {formError && (
                <div className="p-3 rounded-xl bg-berry-soft border border-berry/30 text-berry text-xs font-bold flex items-center gap-2">
                  <WarningCircle weight="fill" className="w-4.5 h-4.5 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              {analysisBanner && (
                <div
                  className={`p-3 rounded-xl text-xs font-semibold flex items-center gap-2 border ${
                    imageExtractedAuto
                      ? "bg-deal-green-soft border-deal-green/30 text-deal-green"
                      : "bg-[#FFF4E5] border-[#EE4D2D]/35 text-[#9A3412]"
                  }`}
                >
                  {imageExtractedAuto ? (
                    <CheckCircle weight="fill" className="w-4.5 h-4.5 shrink-0" />
                  ) : (
                    <WarningCircle weight="fill" className="w-4.5 h-4.5 shrink-0 text-[#EE4D2D]" />
                  )}
                  <span>{analysisBanner}</span>
                </div>
              )}

              {autoCategoryHint && (
                <div className="p-3 rounded-xl bg-[#FFF9CC] border border-[#E5C100]/50 text-[#1A2138] text-xs font-bold flex items-center gap-2">
                  <Tag weight="fill" className="w-4 h-4 text-[#EE4D2D] shrink-0" />
                  <span>{autoCategoryHint}</span>
                </div>
              )}
            </div>

            {/* Step 2: Product Numbering + Auto-Detected Details */}
            {(hasLoadedForm || title) && (
              <form
                onSubmit={handleSaveProduct}
                onPaste={handlePasteClipboardImage}
                className="space-y-5"
              >
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                  {/* Left: Product Cover & Gallery */}
                  <div className="lg:col-span-4 space-y-3">
                    <div className="relative aspect-square rounded-2xl overflow-hidden bg-surface-subtle border border-line shadow-xs">
                      {imageUrl && !imageLoadFailed ? (
                        <img
                          src={imageUrl}
                          alt={title || "Prévia do produto"}
                          referrerPolicy="no-referrer"
                          onError={() => setImageLoadFailed(true)}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex flex-col items-center justify-center p-5 text-center gap-2.5 bg-[#F8F9FB]">
                          <div className="w-12 h-12 rounded-2xl bg-berry-soft text-berry flex items-center justify-center">
                            <ImageIcon weight="duotone" className="w-6 h-6" />
                          </div>
                          <p className="text-xs font-extrabold text-ink">
                            Adicione a foto real do anúncio
                          </p>
                          <p className="text-[11px] text-ink-secondary leading-relaxed max-w-[210px]">
                            Clique em <strong>Subir fotos</strong> abaixo ou copie a foto do anúncio e aperte{" "}
                            <kbd className="px-1.5 py-0.5 rounded bg-white border border-line-strong text-[10px] font-bold">
                              Ctrl+V
                            </kbd>
                          </p>
                          {isSafeHttpsUrl(affiliateUrl || linkInput) && (
                            <a
                              href={affiliateUrl || linkInput}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="mt-1 inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white border border-line-strong hover:border-berry text-[11px] font-bold text-berry"
                            >
                              <span>Abrir anúncio original</span>
                              <ArrowSquareOut weight="bold" className="w-3.5 h-3.5" />
                            </a>
                          )}
                        </div>
                      )}
                      <span className="absolute top-2.5 left-2.5 px-2.5 py-1 rounded-md bg-ink text-[#FFE600] font-promo text-sm font-black shadow-md tabular-nums">
                        {formatProductNumber(effectiveNumber)}
                      </span>
                      <span
                        className={`absolute top-2.5 right-2.5 px-2 py-1 rounded-md text-[10px] font-extrabold uppercase ${
                          platform === "Mercado Livre"
                            ? "bg-[#FFE600] text-[#1A2138]"
                            : "bg-[#EE4D2D] text-white"
                        }`}
                      >
                        {platform}
                      </span>
                    </div>

                    {/* Mini thumbnails */}
                    {gallery.length > 0 && (
                      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
                        {gallery.map((src, idx) => (
                          <div
                            key={`${src.slice(-12)}-${idx}`}
                            className={`relative w-14 h-14 rounded-lg overflow-hidden border-2 shrink-0 ${
                              src === imageUrl ? "border-berry" : "border-line"
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => setImageUrl(src)}
                              className="w-full h-full block cursor-pointer"
                              title="Definir como capa"
                            >
                              <img
                                src={src}
                                alt={`Foto ${idx + 1}`}
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover"
                              />
                            </button>
                            {gallery.length > 1 && (
                              <button
                                type="button"
                                onClick={() => {
                                  const next = gallery.filter((g) => g !== src);
                                  setGallery(next);
                                  if (imageUrl === src) setImageUrl(next[0] || "");
                                }}
                                aria-label="Remover foto"
                                className="absolute top-0.5 right-0.5 w-4 h-4 rounded-full bg-ink/80 text-white flex items-center justify-center cursor-pointer"
                              >
                                <X weight="bold" className="w-2.5 h-2.5" />
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Upload + URL photo add */}
                    <div className="space-y-2">
                      <label className="w-full py-2.5 px-3 rounded-xl border border-line-strong hover:border-berry bg-surface-subtle text-xs font-bold text-ink flex items-center justify-center gap-2 cursor-pointer transition-colors">
                        <UploadSimple weight="bold" className="w-4 h-4 text-berry" />
                        <span>Subir fotos do produto (até 6)</span>
                        <input
                          type="file"
                          accept="image/*"
                          multiple
                          onChange={handleUploadLocalPhotos}
                          className="hidden"
                        />
                      </label>

                      <div className="flex gap-1.5">
                        <div className="relative flex-1">
                          <ImageIcon
                            weight="duotone"
                            className="w-3.5 h-3.5 text-ink-muted absolute left-2.5 top-1/2 -translate-y-1/2"
                          />
                          <input
                            type="text"
                            value={extraPhotoInput}
                            onChange={(e) => setExtraPhotoInput(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                e.preventDefault();
                                handleAddExtraPhotoUrl();
                              }
                            }}
                            placeholder="Colar URL ou ID da foto..."
                            className="w-full pl-8 pr-2 py-2 rounded-lg border border-line text-xs text-ink bg-white"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={handleAddExtraPhotoUrl}
                          className="px-3 py-2 rounded-lg bg-ink hover:bg-berry text-white text-xs font-bold cursor-pointer"
                          aria-label="Adicionar foto"
                        >
                          <Plus weight="bold" className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      {/* Product Video URL (Shopee MP4, YouTube, Shorts, Vimeo) */}
                      <div className="pt-2 border-t border-line space-y-1.5">
                        <label className="flex items-center gap-1.5 text-[11px] font-bold text-ink">
                          <VideoCamera weight="fill" className="w-3.5 h-3.5 text-berry" />
                          <span>Vídeo do Produto (Shopee MP4, YouTube, Shorts ou Vimeo)</span>
                        </label>
                        <input
                          type="url"
                          value={videoUrl}
                          onChange={(e) => setVideoUrl(e.target.value)}
                          placeholder="https://youtube.com/shorts/... ou link .mp4"
                          className="w-full px-3 py-2 rounded-lg border border-line text-xs text-ink bg-white focus:outline-none focus:border-berry"
                        />
                        {videoUrl.trim() && (
                          <p
                            className={`text-[11px] font-bold ${
                              parseProductVideo(videoUrl)
                                ? "text-deal-green"
                                : "text-[#EE4D2D]"
                            }`}
                          >
                            {parseProductVideo(videoUrl)
                              ? `Pronto: ${parseProductVideo(videoUrl)?.label} vai tocar direto na página do produto!`
                              : "Cole um link HTTPS de vídeo MP4, YouTube, Shorts ou Vimeo."}
                          </p>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Right: Product Number Highlight + Editable Fields */}
                  <div className="lg:col-span-8 space-y-4">
                    {/* NUMBERING CARD (Core User Feature!) */}
                    <div className="rounded-xl bg-[#1A2138] text-white p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div className="space-y-1">
                        <label
                          htmlFor="product-number-input"
                          className="text-xs font-extrabold uppercase tracking-wider text-[#FFE600] flex items-center gap-1.5"
                        >
                          <Hash weight="bold" className="w-4 h-4" />
                          <span>Número do Produto para Busca Rápida</span>
                        </label>
                        <p className="text-xs text-white/80">
                          Seus seguidores encontram este item digitando{" "}
                          <strong className="text-[#FFE600]">{effectiveNumber}</strong> ou{" "}
                          <strong className="text-[#FFE600]">
                            {formatProductNumber(effectiveNumber)}
                          </strong>{" "}
                          na barra de busca.
                        </p>
                        {duplicateOwner && (
                          <p className="text-xs font-bold text-[#FF8A75]">
                            Atenção: o número {formatProductNumber(effectiveNumber)} já pertence a "
                            {duplicateOwner.shortTitle}".
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-lg font-black text-[#FFE600]">#</span>
                        <input
                          id="product-number-input"
                          type="number"
                          min={1}
                          max={999999}
                          required
                          value={productNumberStr || effectiveNumber}
                          onChange={(e) => setProductNumberStr(e.target.value)}
                          className="w-28 px-3 py-2.5 rounded-xl bg-white text-ink font-promo text-2xl font-black text-center tabular-nums focus:outline-none focus:ring-2 focus:ring-[#FFE600]"
                        />
                      </div>
                    </div>

                    {/* Title */}
                    <div>
                      <label className="block text-xs font-bold text-ink-secondary mb-1">
                        Título do Produto
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={240}
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-line-strong text-sm font-semibold text-ink focus:outline-none focus:border-berry"
                      />
                    </div>

                    {/* Category + Subcategory + Platform */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-xs font-bold text-ink-secondary mb-1">
                          Categoria (Auto-Organizada)
                        </label>
                        <select
                          value={category}
                          onChange={(e) => {
                            const nextCat = e.target.value as Exclude<CategoryId, "todos">;
                            setCategory(nextCat);
                            const meta = CATEGORY_TILES.find((c) => c.id === nextCat);
                            if (meta?.subcategories?.[0]) {
                              setSubcategoryLabel(meta.subcategories[0]);
                            }
                          }}
                          className="w-full px-3 py-2.5 rounded-xl border border-line-strong text-xs sm:text-sm font-bold text-ink bg-white"
                        >
                          {CATEGORY_TILES.filter((c) => c.id !== "todos").map((cat) => (
                            <option key={cat.id} value={cat.id}>
                              {cat.label}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-ink-secondary mb-1">
                          Subcategoria
                        </label>
                        <input
                          type="text"
                          maxLength={80}
                          value={subcategoryLabel}
                          onChange={(e) => setSubcategoryLabel(e.target.value)}
                          className="w-full px-3 py-2.5 rounded-xl border border-line-strong text-xs sm:text-sm text-ink bg-white"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-ink-secondary mb-1">
                          Plataforma
                        </label>
                        <select
                          value={platform}
                          onChange={(e) => setPlatform(e.target.value as StorePlatform)}
                          className="w-full px-3 py-2.5 rounded-xl border border-line-strong text-xs sm:text-sm font-bold text-ink bg-white"
                        >
                          <option value="Shopee">Shopee</option>
                          <option value="Mercado Livre">Mercado Livre</option>
                        </select>
                      </div>
                    </div>

                    {/* Price + Original Price + Store */}
                    <div className="space-y-2">
                      {priceVerifiedAuto === true && (
                        <div className="px-3 py-2 rounded-lg bg-deal-green-soft border border-deal-green/30 text-deal-green text-[11.5px] font-bold space-y-0.5">
                          <div className="flex items-center gap-1.5">
                            <CheckCircle weight="fill" className="w-4 h-4 shrink-0" />
                            <span>
                              Preço real puxado do anúncio ({priceSourceLabel || "sincronizado"}).
                            </span>
                          </div>
                          {platform === "Shopee" && (
                            <p className="text-[11px] font-medium text-ink-secondary pl-5.5">
                              Dica: se na Shopee aparecer um valor menor no Pix com cupom, você pode digitar esse menor valor abaixo — o site mantém o preço do Pix em destaque e não sobrescreve!
                            </p>
                          )}
                        </div>
                      )}
                      {priceVerifiedAuto === false && (
                        <div className="px-3.5 py-2.5 rounded-lg bg-[#FFF4E5] border border-[#EE4D2D]/35 text-[#7C2D12] text-[11.5px] font-semibold space-y-1">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5">
                              <WarningCircle weight="fill" className="w-4 h-4 text-[#EE4D2D] shrink-0" />
                              <span>
                                <strong>Preço não liberado no link aberto da {platform}:</strong> digite o valor exato abaixo para exibir no seu site.
                              </span>
                            </span>
                            {isSafeHttpsUrl(affiliateUrl || linkInput) && (
                              <a
                                href={affiliateUrl || linkInput}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 font-extrabold text-[#EE4D2D] hover:underline"
                              >
                                <span>Ver preço no anúncio</span>
                                <ArrowSquareOut weight="bold" className="w-3.5 h-3.5" />
                              </a>
                            )}
                          </div>
                          <p className="text-[11px] text-[#7C2D12]/85 pl-5.5">
                            Para puxar e atualizar os valores da Shopee 100% no automático, adicione suas chaves gratuitas da API de Afiliados Shopee (<strong>SHOPEE_APP_ID</strong> e <strong>SHOPEE_APP_SECRET</strong>) em <strong>Settings &gt; Secrets</strong>.
                          </p>
                        </div>
                      )}

                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                        <div>
                          <label className="block text-xs font-bold text-ink-secondary mb-1">
                            Preço Real na {platform} (R$) *
                          </label>
                          <input
                            type="text"
                            required
                            value={priceStr}
                            onChange={(e) => setPriceStr(e.target.value)}
                            placeholder="Ex: 643,08"
                            className={`w-full px-3 py-2.5 rounded-xl border bg-white text-sm font-extrabold text-berry tabular-nums ${
                              priceVerifiedAuto === false && !priceStr.trim()
                                ? "border-[#EE4D2D] ring-2 ring-[#EE4D2D]/20"
                                : "border-line-strong"
                            }`}
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-bold text-ink-secondary mb-1">
                            Preço Anterior (Opcional)
                          </label>
                          <input
                            type="text"
                            value={originalPriceStr}
                            onChange={(e) => setOriginalPriceStr(e.target.value)}
                            placeholder="Deixe vazio se não houver"
                            className="w-full px-3 py-2.5 rounded-xl border border-line-strong text-sm text-ink-secondary tabular-nums bg-white"
                          />
                        </div>
                        <div className="col-span-2 sm:col-span-1">
                          <label className="block text-xs font-bold text-ink-secondary mb-1">
                            Nome da Loja
                          </label>
                          <input
                            type="text"
                            maxLength={120}
                            value={storeName}
                            onChange={(e) => setStoreName(e.target.value)}
                            placeholder="Ex: Loja Oficial"
                            className="w-full px-3 py-2.5 rounded-xl border border-line-strong text-sm text-ink"
                          />
                        </div>
                      </div>
                    </div>

                    {/* Placement Options */}
                    <div className="rounded-xl bg-surface-subtle border border-line p-3.5 space-y-2.5">
                      <label className="flex items-center gap-2.5 text-xs sm:text-sm font-bold text-ink cursor-pointer">
                        <input
                          type="checkbox"
                          checked={rotateAsAd}
                          onChange={(e) => setRotateAsAd(e.target.checked)}
                          className="w-4 h-4 accent-berry rounded"
                        />
                        <span>Rodar como propaganda destaque no Carrossel Principal da Home</span>
                      </label>
                      {rotateAsAd && (
                        <div className="pl-6">
                          <input
                            type="text"
                            maxLength={120}
                            value={adHeadline}
                            onChange={(e) => setAdHeadline(e.target.value)}
                            placeholder="Frase da propaganda (ex: Oferta Relâmpago no Pix!)"
                            className="w-full px-3 py-2 rounded-lg border border-line-strong bg-white text-xs font-semibold text-ink focus:outline-none focus:border-berry"
                          />
                        </div>
                      )}
                      <label className="flex items-center gap-2.5 text-xs sm:text-sm font-semibold text-ink-secondary cursor-pointer">
                        <input
                          type="checkbox"
                          checked={isFlashDeal}
                          onChange={(e) => setIsFlashDeal(e.target.checked)}
                          className="w-4 h-4 accent-berry rounded"
                        />
                        <span>Exibir nas Ofertas Relâmpago</span>
                      </label>
                    </div>

                    {/* Submit */}
                    <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
                      <button
                        type="button"
                        onClick={resetForm}
                        className="px-4 py-2.5 rounded-xl border border-line-strong text-xs sm:text-sm font-bold text-ink-secondary hover:text-ink cursor-pointer"
                      >
                        Limpar
                      </button>
                      <button
                        type="submit"
                        disabled={isSaving || Boolean(duplicateOwner)}
                        className="clube-sheen-btn px-6 py-3 rounded-xl text-sm font-extrabold inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
                      >
                        <Check weight="bold" className="w-4 h-4" />
                        <span>
                          {isSaving
                            ? "Salvando..."
                            : editingId
                            ? `Salvar Produto ${formatProductNumber(effectiveNumber)}`
                            : `Publicar Produto ${formatProductNumber(effectiveNumber)} na Vitrine`}
                        </span>
                      </button>
                    </div>
                  </div>
                </div>
              </form>
            )}
          </div>
        )}

        {/* ==================== TAB 2: PRODUTOS CLICADOS & ANALYTICS ==================== */}
        {activeTab === "analytics" && (
          <div className="p-5 sm:p-6 space-y-6">
            {/* Filters Row */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: "today", label: "Últimas 24h" },
                    { id: "7d", label: "7 dias" },
                    { id: "30d", label: "30 dias" },
                    { id: "all", label: "Todo período" },
                  ] as const
                ).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setPeriodFilter(p.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                      periodFilter === p.id
                        ? "bg-ink text-[#FFE600]"
                        : "bg-surface-subtle text-ink-secondary hover:text-ink border border-line"
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <MagnifyingGlass className="w-3.5 h-3.5 text-ink-muted absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="search"
                    value={analyticsSearch}
                    onChange={(e) => setAnalyticsSearch(e.target.value)}
                    placeholder="Filtrar nº ou nome..."
                    className="pl-8 pr-3 py-1.5 rounded-lg border border-line-strong text-xs text-ink bg-white w-44"
                  />
                </div>
                <select
                  value={analyticsPlatform}
                  onChange={(e) =>
                    setAnalyticsPlatform(e.target.value as "Todas" | StorePlatform)
                  }
                  className="px-2.5 py-1.5 rounded-lg border border-line-strong text-xs font-bold text-ink bg-white"
                >
                  <option value="Todas">Shopee + ML</option>
                  <option value="Shopee">Só Shopee</option>
                  <option value="Mercado Livre">Só Mercado Livre</option>
                </select>
                <select
                  value={analyticsCategory}
                  onChange={(e) => setAnalyticsCategory(e.target.value as CategoryId)}
                  className="px-2.5 py-1.5 rounded-lg border border-line-strong text-xs font-bold text-ink bg-white"
                >
                  <option value="todos">Todas categorias</option>
                  {CATEGORY_TILES.filter((c) => c.id !== "todos").map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Platform Split & Category Breakdown */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              <div className="lg:col-span-6 rounded-xl bg-surface-subtle border border-line p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-ink">
                    Cliques de Compra por Plataforma
                  </h3>
                  <span className="text-xs font-bold text-ink-muted tabular-nums">
                    {analyticsSummary.buyClicks} total
                  </span>
                </div>
                {(() => {
                  const totalOut = Math.max(1, analyticsSummary.buyClicks);
                  const shopeePct = Math.round(
                    (analyticsSummary.shopeeClicks / totalOut) * 100
                  );
                  const mlPct =
                    analyticsSummary.buyClicks > 0 ? 100 - shopeePct : 0;
                  return (
                    <div className="space-y-2.5 tabular-nums">
                      <div className="h-3.5 rounded-full bg-line overflow-hidden flex">
                        <div
                          className="h-full bg-[#EE4D2D] transition-all"
                          style={{ width: `${shopeePct}%` }}
                        />
                        <div
                          className="h-full bg-[#FFE600] transition-all"
                          style={{ width: `${mlPct}%` }}
                        />
                      </div>
                      <div className="flex items-center justify-between text-xs font-bold">
                        <span className="inline-flex items-center gap-1.5 text-[#EE4D2D]">
                          <span className="w-2.5 h-2.5 rounded-full bg-[#EE4D2D]" />
                          Shopee: {analyticsSummary.shopeeClicks} ({shopeePct}%)
                        </span>
                        <span className="inline-flex items-center gap-1.5 text-ink">
                          <span className="w-2.5 h-2.5 rounded-full bg-[#FFE600] border border-ink/20" />
                          Mercado Livre: {analyticsSummary.mlClicks} ({mlPct}%)
                        </span>
                      </div>
                    </div>
                  );
                })()}
              </div>

              <div className="lg:col-span-6 rounded-xl bg-surface-subtle border border-line p-4 space-y-2.5">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-ink flex items-center gap-1.5">
                  <TrendUp weight="bold" className="w-4 h-4 text-deal-green" />
                  <span>Categorias Mais Clicadas</span>
                </h3>
                {analyticsSummary.categoryRanking.length === 0 ? (
                  <p className="text-xs text-ink-muted">
                    Ainda não há cliques registrados neste período.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {analyticsSummary.categoryRanking.slice(0, 6).map((row) => (
                      <span
                        key={row.catId}
                        className="px-2.5 py-1 rounded-lg bg-white border border-line text-xs font-bold text-ink tabular-nums"
                      >
                        {row.label}:{" "}
                        <strong className="text-berry">{row.count}</strong>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Ranked Clicked Products Table */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-base sm:text-lg font-extrabold text-ink">
                  Ranking de Produtos Mais Clicados
                </h2>
                <span className="text-xs font-semibold text-ink-muted tabular-nums">
                  {analyticsSummary.ranking.length} produtos com cliques
                </span>
              </div>

              {analyticsSummary.ranking.length === 0 ? (
                <div className="rounded-xl border border-line bg-surface-subtle p-10 text-center space-y-2">
                  <CursorClick weight="duotone" className="w-9 h-9 text-ink-muted mx-auto" />
                  <p className="font-display text-base font-bold text-ink">
                    Nenhum clique registrado ainda
                  </p>
                  <p className="text-xs text-ink-secondary max-w-md mx-auto">
                    Assim que alguém abrir um produto, salvar na sacola ou clicar para comprar na Shopee/Mercado Livre, o ranking atualiza automaticamente aqui em tempo real.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-line">
                  <table className="w-full text-left border-collapse text-xs sm:text-sm">
                    <thead>
                      <tr className="bg-surface-subtle border-b border-line text-[11px] font-extrabold uppercase tracking-wider text-ink-muted">
                        <th className="py-3 px-3">Nº</th>
                        <th className="py-3 px-3">Produto</th>
                        <th className="py-3 px-3 text-center">Aberturas</th>
                        <th className="py-3 px-3 text-center">Cliques Loja</th>
                        <th className="py-3 px-3 text-center">Sacola</th>
                        <th className="py-3 px-3 text-center">CTR</th>
                        <th className="py-3 px-3 text-right">Último Clique</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line tabular-nums">
                      {analyticsSummary.ranking.map((row) => {
                        const rowCtr =
                          row.views > 0
                            ? Math.min(100, Math.round((row.buyClicks / row.views) * 100))
                            : row.buyClicks > 0
                            ? 100
                            : 0;
                        const catName =
                          CATEGORY_TILES.find((c) => c.id === row.category)?.label ||
                          row.category;

                        return (
                          <tr
                            key={row.productId}
                            className="hover:bg-surface-subtle/60 transition-colors"
                          >
                            <td className="py-3 px-3">
                              <span className="px-2 py-0.5 rounded bg-ink text-[#FFE600] font-promo text-xs font-black">
                                {formatProductNumber(row.productNumber)}
                              </span>
                            </td>
                            <td className="py-3 px-3">
                              <div className="flex items-center gap-2.5 min-w-[200px]">
                                {row.catalogProduct?.image && (
                                  <img
                                    src={row.catalogProduct.image}
                                    alt={row.productTitle}
                                    referrerPolicy="no-referrer"
                                    className="w-10 h-10 rounded-lg object-cover border border-line shrink-0"
                                  />
                                )}
                                <div className="min-w-0">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (row.catalogProduct) {
                                        onInspectProduct(row.catalogProduct);
                                      }
                                    }}
                                    className="text-left font-bold text-ink hover:text-berry line-clamp-1 cursor-pointer"
                                  >
                                    {row.productTitle}
                                  </button>
                                  <div className="flex items-center gap-1.5 mt-0.5 text-[10.5px]">
                                    <span
                                      className={`px-1.5 py-0.2 rounded font-extrabold ${
                                        row.platform === "Mercado Livre"
                                          ? "bg-[#FFE600] text-[#1A2138]"
                                          : "bg-[#EE4D2D] text-white"
                                      }`}
                                    >
                                      {row.platform}
                                    </span>
                                    <span className="text-ink-muted">{catName}</span>
                                  </div>
                                </div>
                              </div>
                            </td>
                            <td className="py-3 px-3 text-center font-bold text-ink">
                              {row.views}
                            </td>
                            <td className="py-3 px-3 text-center">
                              <span className="inline-flex items-center justify-center min-w-[30px] px-2 py-0.5 rounded-md bg-berry-soft text-berry font-black">
                                {row.buyClicks}
                              </span>
                            </td>
                            <td className="py-3 px-3 text-center font-semibold text-ink-secondary">
                              {row.bagAdds}
                            </td>
                            <td className="py-3 px-3 text-center font-bold text-deal-green">
                              {rowCtr}%
                            </td>
                            <td className="py-3 px-3 text-right text-xs text-ink-muted whitespace-nowrap">
                              {formatRelativeTime(row.lastClickMs)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Live Click Activity Feed */}
            {filteredEvents.length > 0 && (
              <div className="space-y-2.5">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-ink-muted">
                  Últimos cliques em tempo real
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                  {filteredEvents.slice(0, 12).map((evt) => {
                    const meta = EVENT_LABELS[evt.eventType] || EVENT_LABELS.view;
                    return (
                      <div
                        key={evt.id}
                        className="px-3.5 py-2.5 rounded-xl bg-surface-subtle border border-line flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="px-1.5 py-0.5 rounded bg-ink text-[#FFE600] font-promo text-[11px] font-black shrink-0">
                            {formatProductNumber(evt.productNumber)}
                          </span>
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-extrabold shrink-0 ${meta.badgeClass}`}
                          >
                            {meta.label}
                          </span>
                          <span className="font-semibold text-ink truncate">
                            {evt.productTitle}
                          </span>
                        </div>
                        <span className="text-[10.5px] text-ink-muted whitespace-nowrap shrink-0">
                          {SOURCE_LABELS[evt.source] || evt.source} ·{" "}
                          {formatRelativeTime(evt.createdAtMs)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {/* ==================== TAB 3: CATÁLOGO & NUMERAÇÃO ==================== */}
        {activeTab === "catalog" && (
          <div className="p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2 flex-1">
                <div className="relative flex-1 min-w-[200px] max-w-md">
                  <MagnifyingGlass className="w-4 h-4 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="search"
                    value={catalogSearch}
                    onChange={(e) => setCatalogSearch(e.target.value)}
                    placeholder="Buscar por número (ex: 1, #013) ou nome..."
                    className="w-full pl-9 pr-3 py-2 rounded-xl border border-line-strong text-xs sm:text-sm text-ink bg-white"
                  />
                </div>
                <select
                  value={catalogCategory}
                  onChange={(e) => setCatalogCategory(e.target.value as CategoryId)}
                  className="px-3 py-2 rounded-xl border border-line-strong text-xs font-bold text-ink bg-white"
                >
                  <option value="todos">Todas as categorias</option>
                  {CATEGORY_TILES.filter((c) => c.id !== "todos").map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={isSyncingAllPrices}
                  onClick={handleSyncAllCatalogPrices}
                  className="px-3.5 py-2 rounded-xl bg-ink hover:bg-[#2968C8] disabled:opacity-60 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <ArrowsClockwise
                    weight="bold"
                    className={`w-3.5 h-3.5 text-[#FFE600] ${
                      isSyncingAllPrices ? "animate-spin" : ""
                    }`}
                  />
                  <span>
                    {isSyncingAllPrices
                      ? syncProgressNote || "Sincronizando..."
                      : "Atualizar Preços dos Anúncios"}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    resetForm();
                    setActiveTab("add");
                  }}
                  className="px-4 py-2 rounded-xl bg-berry hover:bg-berry-dark text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus weight="bold" className="w-3.5 h-3.5" />
                  <span>Novo Produto ({formatProductNumber(nextAvailableNumber)})</span>
                </button>
              </div>
            </div>

            <div className="space-y-2.5">
              {filteredCatalog.map((prod) => {
                const fsDoc = firestoreById.get(prod.id);
                const isBannerOn = Boolean(fsDoc?.rotateAsAd);
                const prodStat = analyticsSummary.ranking.find(
                  (r) => r.productId === prod.id
                );

                return (
                  <div
                    key={prod.id}
                    className={`p-3.5 rounded-xl border bg-white transition-colors flex flex-col md:flex-row md:items-center justify-between gap-3.5 ${
                      prod.price <= 0
                        ? "border-[#EE4D2D]/60 bg-[#FFF8F5]"
                        : "border-line hover:border-berry/40"
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-12 h-12 rounded-xl bg-ink text-[#FFE600] font-promo text-base font-black flex items-center justify-center shrink-0 tabular-nums">
                        {formatProductNumber(prod.productNumber)}
                      </span>
                      <img
                        src={prod.image}
                        alt={prod.title}
                        referrerPolicy="no-referrer"
                        className="w-14 h-14 rounded-xl object-cover border border-line bg-surface-subtle shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-extrabold uppercase ${
                              prod.platform === "Mercado Livre"
                                ? "bg-[#FFE600] text-[#1A2138]"
                                : "bg-[#EE4D2D] text-white"
                            }`}
                          >
                            {prod.platform}
                          </span>
                          <span className="px-1.5 py-0.5 rounded bg-surface-subtle border border-line text-[10px] font-bold text-ink-secondary">
                            {prod.categoryLabel}
                          </span>
                          {prod.price <= 0 && (
                            <span className="px-1.5 py-0.5 rounded bg-[#EE4D2D] text-white text-[10px] font-extrabold">
                              Sem R$ na vitrine
                            </span>
                          )}
                          {prodStat && prodStat.buyClicks > 0 && (
                            <span className="px-1.5 py-0.5 rounded bg-deal-green-soft text-deal-green text-[10px] font-extrabold tabular-nums">
                              {prodStat.buyClicks} cliques loja
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => onInspectProduct(prod)}
                          className="mt-1 block text-left text-sm font-bold text-ink hover:text-berry line-clamp-1 cursor-pointer"
                        >
                          {prod.title}
                        </button>
                        {prod.price > 0 && inlinePriceDrafts[prod.id] === undefined ? (
                          <div className="mt-0.5 flex items-center gap-2 flex-wrap">
                            <p className="text-xs font-extrabold text-berry tabular-nums">
                              {formatBRL(prod.price)}
                              {prod.originalPrice > prod.price && (
                                <span className="text-ink-muted line-through font-normal ml-1.5">
                                  {formatBRL(prod.originalPrice)}
                                </span>
                              )}
                            </p>
                            <button
                              type="button"
                              onClick={() =>
                                setInlinePriceDrafts((prev) => ({
                                  ...prev,
                                  [prod.id]: prod.price.toFixed(2).replace(".", ","),
                                }))
                              }
                              className="text-[10.5px] font-bold text-[#2968C8] hover:underline cursor-pointer"
                            >
                              Alterar R$
                            </button>
                          </div>
                        ) : (
                          <div className="mt-1.5 flex items-center gap-1.5 flex-wrap">
                            <span className="text-[11px] font-bold text-ink-secondary">R$</span>
                            <input
                              type="text"
                              value={inlinePriceDrafts[prod.id] ?? ""}
                              onChange={(e) =>
                                setInlinePriceDrafts((prev) => ({
                                  ...prev,
                                  [prod.id]: e.target.value,
                                }))
                              }
                              onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                  e.preventDefault();
                                  handleSaveInlinePrice(prod);
                                }
                              }}
                              placeholder="Ex: 643,08"
                              className="w-24 px-2 py-1 rounded-lg border border-[#EE4D2D] bg-white text-xs font-extrabold text-berry tabular-nums focus:outline-none"
                            />
                            <button
                              type="button"
                              disabled={savingInlinePriceId === prod.id}
                              onClick={() => handleSaveInlinePrice(prod)}
                              className="px-2.5 py-1 rounded-lg bg-[#EE4D2D] hover:bg-[#D63516] text-white text-[11px] font-extrabold cursor-pointer disabled:opacity-60"
                            >
                              {savingInlinePriceId === prod.id ? "Salvando..." : "Salvar R$"}
                            </button>
                            {prod.price > 0 && (
                              <button
                                type="button"
                                onClick={() =>
                                  setInlinePriceDrafts((prev) => {
                                    const copy = { ...prev };
                                    delete copy[prod.id];
                                    return copy;
                                  })
                                }
                                className="text-[10.5px] font-bold text-ink-muted hover:text-ink cursor-pointer"
                              >
                                Cancelar
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0 self-end md:self-center">
                      <button
                        type="button"
                        disabled={syncingPriceId === prod.id || isSyncingAllPrices}
                        onClick={() => handleSyncSinglePrice(prod)}
                        title="Buscar preço atualizado direto do anúncio"
                        className="px-2.5 py-1.5 rounded-lg bg-deal-green-soft hover:bg-deal-green hover:text-white border border-deal-green/30 text-[11px] font-bold text-deal-green inline-flex items-center gap-1 cursor-pointer transition-colors disabled:opacity-60"
                      >
                        <ArrowsClockwise
                          weight="bold"
                          className={`w-3.5 h-3.5 ${
                            syncingPriceId === prod.id ? "animate-spin" : ""
                          }`}
                        />
                        <span>Preço</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleCopyReelsCallout(prod)}
                        title="Copiar divulgação com número do produto"
                        className="px-2.5 py-1.5 rounded-lg bg-surface-subtle hover:bg-berry-soft border border-line text-[11px] font-bold text-ink hover:text-berry inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Copy weight="bold" className="w-3.5 h-3.5" />
                        <span>Copiar Nº</span>
                      </button>

                      <button
                        type="button"
                        disabled={busyProductId === prod.id}
                        onClick={() => handleQuickToggleBanner(prod)}
                        className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer inline-flex items-center gap-1 ${
                          isBannerOn
                            ? "bg-[#FFE600] text-[#1A2138] border-[#E5C100]"
                            : "bg-white text-ink-secondary border-line-strong hover:text-berry"
                        }`}
                      >
                        <Megaphone weight="fill" className="w-3.5 h-3.5" />
                        <span>{isBannerOn ? "Banner ON" : "Banner"}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleStartEdit(prod)}
                        className="px-2.5 py-1.5 rounded-lg bg-white border border-line-strong hover:border-berry text-[11px] font-bold text-ink hover:text-berry inline-flex items-center gap-1 cursor-pointer"
                      >
                        <PencilSimple weight="bold" className="w-3.5 h-3.5" />
                        <span>Editar</span>
                      </button>

                      <a
                        href={
                          /^https:\/\//i.test(prod.affiliateUrl)
                            ? prod.affiliateUrl
                            : "https://shopee.com.br"
                        }
                        target="_blank"
                        rel="noopener noreferrer"
                        className="p-2 rounded-lg bg-white border border-line-strong text-ink hover:text-berry"
                        title="Abrir link oficial"
                      >
                        <ArrowSquareOut weight="bold" className="w-3.5 h-3.5" />
                      </a>

                      {confirmDeleteId === prod.id ? (
                        <div className="inline-flex items-center gap-1 bg-berry-soft border border-berry/30 rounded-lg px-2 py-1">
                          <button
                            type="button"
                            disabled={busyProductId === prod.id}
                            onClick={() => handleDeleteOrArchive(prod)}
                            className="text-[11px] font-extrabold text-berry hover:underline cursor-pointer"
                          >
                            Confirmar
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="text-[11px] font-bold text-ink-muted hover:text-ink cursor-pointer ml-1"
                          >
                            Não
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(prod.id)}
                          className="p-2 rounded-lg bg-white border border-line-strong text-ink-muted hover:text-berry cursor-pointer"
                          title="Remover da vitrine"
                        >
                          <Trash weight="duotone" className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ==================== TAB 4: SINCRONIZADOR DE PREÇOS ==================== */}
        {activeTab === "sync" && (
          <PriceSyncCenter
            allProducts={allProducts}
            firestoreById={firestoreById}
            onInspectProduct={onInspectProduct}
            onShowToast={onShowToast}
          />
        )}
      </div>
    </div>
  );
}
