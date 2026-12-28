import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Lenis from "lenis";
import {
  AnimatePresence,
  MotionConfig,
  motion,
  useScroll,
  useSpring,
} from "motion/react";
import {
  ArrowRight,
  ArrowSquareOut,
  CaretRight,
  Check,
  CheckCircle,
  Heart,
  IconContext,
  InstagramLogo,
  Lightning,
  MagnifyingGlass,
  MapPin,
  Megaphone,
  Play,
  Plus,
  Question,
  SealCheck,
  ShieldCheck,
  ShoppingBag,
  Star,
  Storefront,
  Tag,
  Ticket,
  WhatsappLogo,
  X,
} from "@phosphor-icons/react";
import { onAuthStateChanged, type User } from "firebase/auth";
import {
  ACHADINHOS_PRODUCTS,
  CATEGORY_TILES,
  CLUB_BRAND,
  CLUB_COUPONS,
  EXTENDED_CATEGORY_CIRCLES,
  type AchadinhoProduct,
  type CategoryId,
  type ClubCoupon,
  type StorePlatform,
  formatBRL,
  formatProductNumber,
  formatProductPrice,
  parseProductNumberQuery,
} from "./data/achadinhosCatalog";
import {
  auth,
  deleteAdminProduct,
  fetchAdminServerWorkspace,
  fetchPublicServerCatalog,
  isAuthorizedAdmin,
  saveAdminProduct,
  setActiveAdminSessionToken,
  subscribeAllProductsForAdmin,
  subscribeClickEventsForAdmin,
  subscribePublicProducts,
  subscribeServerCatalogChanges,
  trackProductClick,
  type ClickSource,
  type FirestoreAdminProduct,
  type StoredClickEvent,
} from "./firebase";
import { HeroMarketplaceCarousel } from "./components/HeroMarketplaceCarousel";
import { ShopeeProductPage } from "./components/ShopeeProductPage";
import { ShopeeCategoryView } from "./components/ShopeeCategoryView";
import { AdminDashboardView } from "./components/AdminDashboardView";
import { ClubEntryPortal } from "./components/ClubEntryPortal";
import {
  LiveDealMotionPopup,
  computeLiveSoldPercent,
} from "./components/LiveDealMotionPopup";
import { AmazonMotionShowcase } from "./components/AmazonMotionShowcase";
import { SavedBagDrawer, type SavedBagItem } from "./components/SavedBagDrawer";
import { CouponsModal } from "./components/CouponsModal";
import {
  LinkImporterModal,
  type ImportedAdProduct,
} from "./components/LinkImporterModal";
import type {
  ShopeeOfficialCampaign,
  ShopeeOfficialShopOffer,
} from "./utils/videoEmbed";
import {
  ClubeCrownEmblem,
  ShortcutCouponIcon,
  ShortcutFlashIcon,
  ShortcutFullIcon,
  ShortcutMLIcon,
  ShortcutOfficialIcon,
  ShortcutShopeeIcon,
  ShortcutTopPicksIcon,
  ShortcutUnder60Icon,
} from "./components/RetailIcons";

type ActiveView =
  | { type: "portal" }
  | { type: "home" }
  | { type: "category"; category: CategoryId; storeSlug: string | null }
  | { type: "product"; productId: string }
  | { type: "admin" };

const BAG_STORAGE_KEY = "clube_achadinhos_bag_v2";
const IMPORTED_ADS_STORAGE_KEY = "clube_achadinhos_imported_ads_v2";
const LAST_VIEWED_STORAGE_KEY = "clube_achadinhos_last_viewed_v2";
const OFFICIAL_CATALOG_CUTOVER_MS = Date.parse("2026-12-26T15:50:00Z");

function isLegacyTestFirestoreDoc(docItem: FirestoreAdminProduct): boolean {
  return (
    !docItem.id.startsWith("oficial-") &&
    docItem.createdAtMs > 0 &&
    docItem.createdAtMs < OFFICIAL_CATALOG_CUTOVER_MS
  );
}

const TRENDING_TERMS: Array<{ label: string; productId?: string; category?: CategoryId }> = [
  { label: "Ventilador de Teto LED", productId: "oficial-017" },
  { label: "Travesseiro Abranuv", productId: "oficial-007" },
  { label: "Processador Gaabor 2L", productId: "oficial-002" },
  { label: "Airfryer WAP Barbecue", productId: "oficial-020" },
  { label: "Pistola Pintura 450W", productId: "oficial-023" },
  { label: "Película CrystalArmor", productId: "oficial-004" },
];

const MARQUEE_ITEMS = [
  "COMPRA DIRETA NA SHOPEE & MERCADO LIVRE",
  "LINKS OFICIAIS VERIFICADOS",
  "FRETE CALCULADO PELO SEU CEP NA LOJA",
  "LOJAS OFICIAIS E INDICADAS",
  "OFERTAS SELECIONADAS TODOS OS DIAS",
  "SALVE NA SACOLA E COMPRE QUANDO QUISER",
];

const SPRING_SNAPPY = { type: "spring" as const, stiffness: 380, damping: 28 };
const EASE_RETAIL = [0.16, 1, 0.3, 1] as const;

function AnimatedDigitBox({ value }: { value: string }) {
  return (
    <span className="relative inline-flex items-center justify-center w-8 h-7 rounded-[5px] bg-ink text-white font-promo text-[16px] font-extrabold overflow-hidden tabular-nums shadow-xs">
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={value}
          initial={{ y: -16, opacity: 0, scale: 0.9 }}
          animate={{ y: 0, opacity: 1, scale: 1 }}
          exit={{ y: 16, opacity: 0, scale: 0.9 }}
          transition={{ duration: 0.24, ease: EASE_RETAIL }}
          className="leading-none"
        >
          {value}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}

function useFlashCountdown() {
  const [secondsLeft, setSecondsLeft] = useState(3 * 3600 + 42 * 60 + 18);

  useEffect(() => {
    const interval = window.setInterval(() => {
      setSecondsLeft((prev) => (prev > 1 ? prev - 1 : 3 * 3600 + 59 * 60 + 59));
    }, 1000);
    return () => window.clearInterval(interval);
  }, []);

  const hours = String(Math.floor(secondsLeft / 3600)).padStart(2, "0");
  const minutes = String(Math.floor((secondsLeft % 3600) / 60)).padStart(2, "0");
  const seconds = String(secondsLeft % 60).padStart(2, "0");

  return { hours, minutes, seconds };
}

export default function App() {
  const [activeView, setActiveView] = useState<ActiveView>({ type: "portal" });
  const [searchInput, setSearchInput] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [homePlatformFilter, setHomePlatformFilter] = useState<"Todas" | StorePlatform>("Todas");
  const [bagItems, setBagItems] = useState<SavedBagItem[]>(() => {
    try {
      const raw = window.localStorage.getItem(BAG_STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw) as Array<{
        productId: string;
        quantity: number;
        variant: string;
      }>;
      return parsed
        .map((entry) => {
          const product = ACHADINHOS_PRODUCTS.find((p) => p.id === entry.productId);
          if (!product) return null;
          return {
            product,
            quantity: Math.max(1, entry.quantity || 1),
            variant: entry.variant || product.variants[0] || "Padrão",
          };
        })
        .filter((item): item is SavedBagItem => item !== null);
    } catch {
      return [];
    }
  });
  const [bagOpen, setBagOpen] = useState(false);
  const [bagPulseKey, setBagPulseKey] = useState(0);
  const [homeBudgetFilter, setHomeBudgetFilter] = useState<
    "all" | "under30" | "under50" | "under100" | "bestDiscount"
  >("all");
  const [couponsOpen, setCouponsOpen] = useState(false);
  const [importerOpen, setImporterOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [lastViewedId, setLastViewedId] = useState<string>(() => {
    try {
      return window.localStorage.getItem(LAST_VIEWED_STORAGE_KEY) || "oficial-017";
    } catch {
      return "oficial-017";
    }
  });
  const [importedAds, setImportedAds] = useState<ImportedAdProduct[]>(() => {
    try {
      const raw = window.localStorage.getItem(IMPORTED_ADS_STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as ImportedAdProduct[]) : [];
    } catch {
      return [];
    }
  });
  const [activeCoupon, setActiveCoupon] = useState<ClubCoupon | null>(CLUB_COUPONS[0]);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Firebase Auth + Firestore live state + server-verified ADM session (in-memory only)
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [adminSessionToken, setAdminSessionToken] = useState<string | null>(null);
  const [adminSessionUser, setAdminSessionUser] = useState<string | null>(null);
  const handleAdminSessionAuthenticated = useCallback((token: string, username: string) => {
    setActiveAdminSessionToken(token);
    setAdminSessionToken(token);
    setAdminSessionUser(username);
  }, []);
  const handleAdminSessionCleared = useCallback(() => {
    setActiveAdminSessionToken(null);
    setAdminSessionToken(null);
    setAdminSessionUser(null);
  }, []);
  const [firestorePublicProducts, setFirestorePublicProducts] = useState<
    FirestoreAdminProduct[]
  >([]);
  const [firestoreAdminProducts, setFirestoreAdminProducts] = useState<
    FirestoreAdminProduct[]
  >([]);
  const [clickEvents, setClickEvents] = useState<StoredClickEvent[]>([]);
  const [serverPublicProducts, setServerPublicProducts] = useState<
    FirestoreAdminProduct[]
  >([]);
  const [serverDeletedIds, setServerDeletedIds] = useState<string[]>([]);
  const [serverAdminProducts, setServerAdminProducts] = useState<
    FirestoreAdminProduct[]
  >([]);
  const [serverClickEvents, setServerClickEvents] = useState<StoredClickEvent[]>([]);
  const [shopeeCampaigns, setShopeeCampaigns] = useState<ShopeeOfficialCampaign[]>([]);
  const [shopeeShopOffers, setShopeeShopOffers] = useState<ShopeeOfficialShopOffer[]>([]);

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/shopee-campaigns", { signal: controller.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (Array.isArray(data?.campaigns)) {
          setShopeeCampaigns(data.campaigns);
        }
        if (Array.isArray(data?.shopOffers)) {
          setShopeeShopOffers(data.shopOffers);
        }
      })
      .catch(() => {});
    return () => controller.abort();
  }, []);

  const toastTimerRef = useRef<number | null>(null);
  const lenisRef = useRef<Lenis | null>(null);
  const flashSectionRef = useRef<HTMLElement>(null);
  const discoveriesRef = useRef<HTMLElement>(null);
  const { hours, minutes, seconds } = useFlashCountdown();
  const [liveSoldTick, setLiveSoldTick] = useState(0);

  useEffect(() => {
    const prefersReduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;
    if (prefersReduced) return;

    const timer = window.setInterval(() => {
      setLiveSoldTick((prev) => prev + 1);
    }, 5200);
    return () => window.clearInterval(timer);
  }, []);

  const { scrollYProgress } = useScroll();
  const smoothScrollProgress = useSpring(scrollYProgress, {
    stiffness: 180,
    damping: 26,
    restDelta: 0.001,
  });

  // Smooth inertial scrolling via Lenis
  useEffect(() => {
    const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (prefersReduced) return;

    const lenis = new Lenis({
      duration: 1.05,
      easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      smoothWheel: true,
    });
    lenisRef.current = lenis;

    let rafId = 0;
    const raf = (time: number) => {
      lenis.raf(time);
      rafId = window.requestAnimationFrame(raf);
    };
    rafId = window.requestAnimationFrame(raf);

    return () => {
      window.cancelAnimationFrame(rafId);
      lenis.destroy();
      lenisRef.current = null;
    };
  }, []);

  useEffect(() => {
    try {
      const compact = bagItems.map((item) => ({
        productId: item.product.id,
        quantity: item.quantity,
        variant: item.variant,
      }));
      window.localStorage.setItem(BAG_STORAGE_KEY, JSON.stringify(compact));
    } catch {
      // Ignore storage quota errors
    }
  }, [bagItems]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        IMPORTED_ADS_STORAGE_KEY,
        JSON.stringify(importedAds)
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [importedAds]);

  // Firebase Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setAuthUser(u);
      setAuthReady(true);
    });
    return () => unsub();
  }, []);

  // Subscribe to active Firestore products for all storefront visitors
  useEffect(() => {
    const unsub = subscribePublicProducts(
      (items) => setFirestorePublicProducts(items),
      () => {
        // Fallback gracefully to local catalog if offline
      }
    );
    return () => unsub();
  }, []);

  // Subscribe to full admin product list + live click analytics ONLY when verified admin is logged in
  useEffect(() => {
    if (!authReady || !isAuthorizedAdmin(authUser)) {
      setFirestoreAdminProducts([]);
      setClickEvents([]);
      return;
    }

    const unsubProducts = subscribeAllProductsForAdmin(
      (items) => setFirestoreAdminProducts(items),
      () => {}
    );
    const unsubClicks = subscribeClickEventsForAdmin(
      (events) => setClickEvents(events),
      () => {}
    );
    return () => {
      unsubProducts();
      unsubClicks();
    };
  }, [authReady, authUser]);

  // Keep in-memory ADM session token synced for firebase.ts mutations
  useEffect(() => {
    setActiveAdminSessionToken(adminSessionToken);
  }, [adminSessionToken]);

  // Load server-persisted public catalog overrides/additions on mount and on ADM updates
  useEffect(() => {
    let active = true;
    const refreshPublicServerCatalog = () => {
      fetchPublicServerCatalog()
        .then(({ products, deletedIds }) => {
          if (!active) return;
          setServerPublicProducts(products);
          setServerDeletedIds(deletedIds);
        })
        .catch(() => {});
    };
    refreshPublicServerCatalog();
    const unsub = subscribeServerCatalogChanges(refreshPublicServerCatalog);
    return () => {
      active = false;
      unsub();
    };
  }, []);

  // Load server-persisted admin catalog + click analytics whenever Login+Senha ADM session is active
  useEffect(() => {
    if (!adminSessionToken) {
      setServerAdminProducts([]);
      setServerClickEvents([]);
      return;
    }
    let active = true;
    const refreshAdminServerWorkspace = () => {
      fetchAdminServerWorkspace(adminSessionToken)
        .then(({ products, deletedIds, clickEvents: events }) => {
          if (!active) return;
          setServerAdminProducts(products);
          setServerDeletedIds(deletedIds);
          setServerClickEvents(events);
        })
        .catch(() => {});
    };
    refreshAdminServerWorkspace();
    const unsub = subscribeServerCatalogChanges(refreshAdminServerWorkspace);
    return () => {
      active = false;
      unsub();
    };
  }, [adminSessionToken]);

  const purgedLegacyIdsRef = useRef<Set<string>>(new Set());

  // Automatically purge old test Firestore docs once the verified admin is signed in
  useEffect(() => {
    if (!authReady || !isAuthorizedAdmin(authUser) || firestoreAdminProducts.length === 0) {
      return;
    }
    const legacyDocs = firestoreAdminProducts.filter(
      (docItem) =>
        isLegacyTestFirestoreDoc(docItem) && !purgedLegacyIdsRef.current.has(docItem.id)
    );
    if (legacyDocs.length === 0) return;

    legacyDocs.forEach((docItem) => purgedLegacyIdsRef.current.add(docItem.id));
    Promise.allSettled(legacyDocs.map((docItem) => deleteAdminProduct(docItem.id))).catch(
      () => {}
    );
  }, [authReady, authUser, firestoreAdminProducts]);

  const cleanFirestoreAdminProducts = useMemo(
    () => firestoreAdminProducts.filter((docItem) => !isLegacyTestFirestoreDoc(docItem)),
    [firestoreAdminProducts]
  );

  // Unified admin product list (server ADM store takes priority over Firestore if same ID)
  const mergedAdminProducts = useMemo<FirestoreAdminProduct[]>(() => {
    const deletedSet = new Set(serverDeletedIds);
    const byId = new Map<string, FirestoreAdminProduct>();
    cleanFirestoreAdminProducts.forEach((item) => {
      if (!deletedSet.has(item.id)) byId.set(item.id, item);
    });
    firestorePublicProducts
      .filter((docItem) => !isLegacyTestFirestoreDoc(docItem))
      .forEach((item) => {
        if (!deletedSet.has(item.id) && !byId.has(item.id)) {
          byId.set(item.id, item);
        }
      });
    serverAdminProducts.forEach((item) => {
      byId.set(item.id, item);
    });
    return Array.from(byId.values()).sort((a, b) => a.productNumber - b.productNumber);
  }, [cleanFirestoreAdminProducts, firestorePublicProducts, serverAdminProducts, serverDeletedIds]);

  const mergedClickEvents = useMemo<StoredClickEvent[]>(() => {
    const byId = new Map<string, StoredClickEvent>();
    clickEvents.forEach((ev) => byId.set(ev.id, ev));
    serverClickEvents.forEach((ev) => byId.set(ev.id, ev));
    return Array.from(byId.values()).sort((a, b) => b.createdAtMs - a.createdAtMs);
  }, [clickEvents, serverClickEvents]);

  const [livePriceOverrides, setLivePriceOverrides] = useState<
    Record<string, { price: number; originalPrice: number; discountPercent: number }>
  >({});

  // Merge server + Firestore products over built-in official catalog (supporting renumbering, recategorizing & hiding)
  const allProducts = useMemo<AchadinhoProduct[]>(() => {
    const deletedSet = new Set(serverDeletedIds);
    const sourceFs = (
      isAuthorizedAdmin(authUser) && cleanFirestoreAdminProducts.length > 0
        ? cleanFirestoreAdminProducts
        : firestorePublicProducts
    ).filter((docItem) => !isLegacyTestFirestoreDoc(docItem));

    const sourceServer = adminSessionToken ? serverAdminProducts : serverPublicProducts;

    const overrideMap = new Map<string, FirestoreAdminProduct>();
    sourceFs.forEach((docItem) => {
      if (!deletedSet.has(docItem.id)) overrideMap.set(docItem.id, docItem);
    });
    sourceServer.forEach((docItem) => {
      overrideMap.set(docItem.id, docItem);
    });

    const mergedDefaults: AchadinhoProduct[] = [];
    for (const base of ACHADINHOS_PRODUCTS) {
      const override = overrideMap.get(base.id);
      if (override) {
        if (override.active) {
          mergedDefaults.push(override);
        }
        overrideMap.delete(base.id);
      } else if (!deletedSet.has(base.id)) {
        mergedDefaults.push(base);
      }
    }

    const activeCustom = Array.from(overrideMap.values()).filter((p) => p.active);
    return [...activeCustom, ...importedAds, ...mergedDefaults]
      .map((item) => {
        const live = livePriceOverrides[item.id];
        if (!live) return item;
        return {
          ...item,
          price: live.price,
          originalPrice: live.originalPrice,
          discountPercent: live.discountPercent,
        };
      })
      .sort((a, b) => a.productNumber - b.productNumber);
  }, [
    adminSessionToken,
    authUser,
    cleanFirestoreAdminProducts,
    firestorePublicProducts,
    importedAds,
    livePriceOverrides,
    serverAdminProducts,
    serverDeletedIds,
    serverPublicProducts,
  ]);

  const handleLivePriceSynced = (
    prod: AchadinhoProduct,
    syncedPrice: number,
    syncedOriginal: number | null,
    meta?: { storeName?: string | null; rating?: number | null }
  ) => {
    const nextPrice = Number(syncedPrice.toFixed(2));
    const nextOriginal =
      syncedOriginal && syncedOriginal > nextPrice
        ? Number(syncedOriginal.toFixed(2))
        : nextPrice;
    const nextDiscount =
      nextOriginal > nextPrice
        ? Math.max(1, Math.round(((nextOriginal - nextPrice) / nextOriginal) * 100))
        : 0;

    setLivePriceOverrides((prev) => ({
      ...prev,
      [prod.id]: {
        price: nextPrice,
        originalPrice: nextOriginal,
        discountPercent: nextDiscount,
      },
    }));

    // If ADM session is active and the live listing price changed, auto-persist
    if (
      (Boolean(adminSessionToken) || isAuthorizedAdmin(authUser)) &&
      (Math.abs(nextPrice - prod.price) >= 0.01 ||
        Math.abs(nextOriginal - prod.originalPrice) >= 0.01)
    ) {
      const existingFs = mergedAdminProducts.find((p) => p.id === prod.id);
      saveAdminProduct({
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
        storeName: meta?.storeName || prod.storeName,
        storeBadge: prod.storeBadge,
        freeShipping: prod.freeShipping,
        isFullDelivery: prod.isFullDelivery,
        shippingVerified: Boolean(prod.shippingVerified),
        rotateAsAd: Boolean(existingFs?.rotateAsAd),
        isFlashDeal: prod.isFlashDeal,
        adHeadline: existingFs?.adHeadline || "Oferta Destaque Hoje",
        curatorNote: prod.curatorNote,
        active: true,
      }).catch(() => {});
    }
  };

  const activePromotedAds = useMemo<ImportedAdProduct[]>(() => {
    const deletedSet = new Set(serverDeletedIds);
    const adMap = new Map<string, ImportedAdProduct>();
    firestorePublicProducts
      .filter((p) => p.active && p.rotateAsAd && !deletedSet.has(p.id))
      .forEach((p) => {
        adMap.set(p.id, {
          ...p,
          rotateAsAd: p.rotateAsAd,
          adHeadline: p.adHeadline,
        });
      });
    serverPublicProducts
      .filter((p) => p.active && p.rotateAsAd)
      .forEach((p) => {
        adMap.set(p.id, {
          ...p,
          rotateAsAd: p.rotateAsAd,
          adHeadline: p.adHeadline,
        });
      });
    return [...Array.from(adMap.values()), ...importedAds.filter((a) => a.rotateAsAd)];
  }, [firestorePublicProducts, importedAds, serverDeletedIds, serverPublicProducts]);

  // Live instant number match when typing a number into the header search bar
  const instantNumberMatch = useMemo(() => {
    const num = parseProductNumberQuery(searchInput);
    if (num === null) return null;
    return allProducts.find((p) => p.productNumber === num) ?? null;
  }, [searchInput, allProducts]);

  // Deep-link support (?produto=<slug>) on initial load and browser back/forward
  useEffect(() => {
    const syncFromUrl = () => {
      const params = new URLSearchParams(window.location.search);
      const slugParam = params.get("produto") || params.get("p");
      if (!slugParam) return;
      const matched = allProducts.find(
        (item) => item.slug === slugParam || item.id === slugParam
      );
      if (matched) {
        setActiveView({ type: "product", productId: matched.id });
      }
    };
    syncFromUrl();
    const onPopState = () => {
      const params = new URLSearchParams(window.location.search);
      const slugParam = params.get("produto") || params.get("p");
      if (slugParam) {
        const matched = allProducts.find(
          (item) => item.slug === slugParam || item.id === slugParam
        );
        if (matched) {
          setActiveView({ type: "product", productId: matched.id });
          return;
        }
      }
      setActiveView({ type: "home" });
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [allProducts]);

  const handlePublishImported = (product: ImportedAdProduct) => {
    setImportedAds((prev) => [product, ...prev]);
    setActiveView({ type: "home" });
    scrollToTop();
    showToast(
      product.rotateAsAd
        ? `"${product.shortTitle}" publicado e rodando no Carrossel de Propagandas!`
        : `"${product.shortTitle}" adicionado à vitrine do Clube.`
    );
  };

  const handleToggleRotateAd = (productId: string) => {
    setImportedAds((prev) =>
      prev.map((item) =>
        item.id === productId
          ? { ...item, rotateAsAd: !item.rotateAsAd }
          : item
      )
    );
  };

  const handleDeleteImported = (productId: string) => {
    setImportedAds((prev) => prev.filter((item) => item.id !== productId));
    showToast("Link removido das propagandas ativas.");
  };

  const scrollToTop = () => {
    if (lenisRef.current) {
      lenisRef.current.scrollTo(0, { duration: 0.65 });
    } else {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const scrollToEl = (el: HTMLElement | null) => {
    if (!el) return;
    if (lenisRef.current) {
      lenisRef.current.scrollTo(el, { offset: -115, duration: 0.85 });
    } else {
      el.scrollIntoView({ behavior: "smooth" });
    }
  };

  const showToast = (message: string) => {
    setToastMessage(message);
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage(null);
    }, 2800);
  };

  const savedIds = useMemo(
    () => new Set(bagItems.map((item) => item.product.id)),
    [bagItems]
  );

  const totalBagQty = useMemo(
    () => bagItems.reduce((sum, item) => sum + item.quantity, 0),
    [bagItems]
  );

  const updateUrlParam = (productSlug: string | null) => {
    try {
      const url = new URL(window.location.href);
      if (productSlug) {
        url.searchParams.set("produto", productSlug);
      } else {
        url.searchParams.delete("produto");
        url.searchParams.delete("p");
      }
      window.history.pushState({}, "", url.toString());
    } catch {
      // Ignore history restrictions in sandboxed environments
    }
  };

  const openPortal = () => {
    setActiveView({ type: "portal" });
    updateUrlParam(null);
    scrollToTop();
  };

  const goHome = () => {
    setActiveView({ type: "home" });
    setAppliedSearch("");
    setSearchInput("");
    updateUrlParam(null);
    scrollToTop();
  };

  const openCategory = (category: CategoryId, storeSlug: string | null = null) => {
    setActiveView({ type: "category", category, storeSlug });
    updateUrlParam(null);
    scrollToTop();
  };

  const openAdmin = () => {
    setActiveView({ type: "admin" });
    updateUrlParam(null);
    scrollToTop();
  };

  const openProduct = (
    product: AchadinhoProduct,
    source: ClickSource = "home_card"
  ) => {
    setActiveView({ type: "product", productId: product.id });
    setLastViewedId(product.id);
    try {
      window.localStorage.setItem(LAST_VIEWED_STORAGE_KEY, product.id);
    } catch {
      // Ignore storage errors
    }
    updateUrlParam(product.slug);
    scrollToTop();
    void trackProductClick({ product, eventType: "view", source });
  };

  const handleTrackBuyClick = (
    product: AchadinhoProduct,
    source: ClickSource
  ) => {
    void trackProductClick({ product, eventType: "buy_click", source });
  };

  const handleCopyCoupon = (code: string) => {
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(code).catch(() => {});
    }
    setCopiedCode(code);
    showToast(`Cupom ${code} copiado para usar no checkout.`);
    window.setTimeout(() => {
      setCopiedCode((curr) => (curr === code ? null : curr));
    }, 2600);
  };

  const handleAddToBag = (
    product: AchadinhoProduct,
    variant: string,
    quantity = 1
  ) => {
    setBagItems((prev) => {
      const existing = prev.find((item) => item.product.id === product.id);
      if (existing) {
        return prev.map((item) =>
          item.product.id === product.id
            ? { ...item, quantity: item.quantity + quantity, variant }
            : item
        );
      }
      return [...prev, { product, quantity, variant }];
    });
    setBagPulseKey((k) => k + 1);
    showToast(`"${product.shortTitle}" adicionado à sua sacola.`);
    void trackProductClick({ product, eventType: "bag_add", source: "product_page" });
  };

  const handleToggleSave = (product: AchadinhoProduct) => {
    const exists = bagItems.some((item) => item.product.id === product.id);
    if (exists) {
      setBagItems((prev) => prev.filter((item) => item.product.id !== product.id));
      showToast(`"${product.shortTitle}" removido da sacola.`);
    } else {
      handleAddToBag(product, product.variants[0] ?? "Padrão", 1);
    }
  };

  const handleUpdateQty = (productId: string, delta: number) => {
    setBagItems((prev) =>
      prev
        .map((item) =>
          item.product.id === productId
            ? { ...item, quantity: item.quantity + delta }
            : item
        )
        .filter((item) => item.quantity > 0)
    );
  };

  const handleRemoveItem = (productId: string) => {
    setBagItems((prev) => prev.filter((item) => item.product.id !== productId));
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = searchInput.trim();
    const numQuery = parseProductNumberQuery(cleaned);
    if (numQuery !== null) {
      const exactMatch = allProducts.find((p) => p.productNumber === numQuery);
      if (exactMatch) {
        setSearchInput("");
        setAppliedSearch("");
        openProduct(exactMatch, "search_number");
        showToast(
          `Produto ${formatProductNumber(exactMatch.productNumber)} encontrado!`
        );
        return;
      }
    }
    setAppliedSearch(cleaned);
    if (activeView.type === "category") {
      return;
    }
    setActiveView({ type: "category", category: "todos", storeSlug: null });
    scrollToTop();
  };

  const flashProducts = useMemo(
    () => allProducts.filter((p) => p.isFlashDeal).slice(0, 6),
    [allProducts]
  );

  const topPickProducts = useMemo(
    () => allProducts.filter((p) => p.isTopPick).slice(0, 6),
    [allProducts]
  );

  const lastViewedProduct = useMemo(
    () => allProducts.find((p) => p.id === lastViewedId) ?? allProducts[0],
    [allProducts, lastViewedId]
  );

  const inspiredByLastViewed = useMemo(() => {
    const others = allProducts.filter((p) => p.id !== lastViewedProduct?.id);
    const sameCat = others.filter((p) => p.category === lastViewedProduct?.category);
    const rest = others.filter((p) => p.category !== lastViewedProduct?.category);
    return [...sameCat, ...rest].slice(0, 5);
  }, [allProducts, lastViewedProduct]);

  const discoveryProducts = useMemo(() => {
    let list =
      homePlatformFilter === "Todas"
        ? allProducts
        : allProducts.filter((p) => p.platform === homePlatformFilter);

    if (homeBudgetFilter === "under30") {
      list = list.filter((p) => p.price > 0 && p.price <= 30);
    } else if (homeBudgetFilter === "under50") {
      list = list.filter((p) => p.price > 0 && p.price <= 50);
    } else if (homeBudgetFilter === "under100") {
      list = list.filter((p) => p.price > 0 && p.price <= 100);
    } else if (homeBudgetFilter === "bestDiscount") {
      list = [...list].sort((a, b) => b.discountPercent - a.discountPercent);
    }

    return list;
  }, [homePlatformFilter, homeBudgetFilter, allProducts]);

  const activeProduct =
    activeView.type === "product"
      ? allProducts.find((p) => p.id === activeView.productId) ??
        allProducts[0]
      : null;

  const activeCategoryName =
    activeView.type === "category" && activeView.category !== "todos"
      ? CATEGORY_TILES.find((c) => c.id === activeView.category)?.label ?? null
      : null;

  const quickShortcuts = [
    {
      label: "Relâmpago",
      sub: "Até -58%",
      renderIcon: () => <ShortcutFlashIcon className="w-12 h-12" />,
      onClick: () => {
        if (activeView.type !== "home") {
          setActiveView({ type: "home" });
          window.setTimeout(() => scrollToEl(flashSectionRef.current), 140);
        } else {
          scrollToEl(flashSectionRef.current);
        }
      },
    },
    {
      label: "Minha Sacola",
      sub: "Links salvos",
      renderIcon: () => <ShortcutCouponIcon className="w-12 h-12" />,
      onClick: () => setBagOpen(true),
    },
    {
      label: "Até R$ 50",
      sub: "Baratinhos",
      renderIcon: () => <ShortcutUnder60Icon className="w-12 h-12" />,
      onClick: () => {
        setHomeBudgetFilter("under50");
        if (activeView.type !== "home") {
          setActiveView({ type: "home" });
          window.setTimeout(() => scrollToEl(discoveriesRef.current), 140);
        } else {
          scrollToEl(discoveriesRef.current);
        }
      },
    },
    {
      label: "Novidades",
      sub: "Links ativos",
      renderIcon: () => <ShortcutFullIcon className="w-12 h-12" />,
      onClick: () => setImporterOpen(true),
    },
    {
      label: "Shopee",
      sub: "Achados BR",
      renderIcon: () => <ShortcutShopeeIcon className="w-12 h-12" />,
      onClick: () => {
        setHomePlatformFilter("Shopee");
        scrollToEl(discoveriesRef.current);
      },
    },
    {
      label: "Mercado Livre",
      sub: "Frete FULL",
      renderIcon: () => <ShortcutMLIcon className="w-12 h-12" />,
      onClick: () => {
        setHomePlatformFilter("Mercado Livre");
        scrollToEl(discoveriesRef.current);
      },
    },
    {
      label: "Lojas Oficiais",
      sub: "12 parceiras",
      renderIcon: () => <ShortcutOfficialIcon className="w-12 h-12" />,
      onClick: () => openCategory("todos"),
    },
    {
      label: "Mais Vendidos",
      sub: "Top 12 hoje",
      renderIcon: () => <ShortcutTopPicksIcon className="w-12 h-12" />,
      onClick: () => openProduct(ACHADINHOS_PRODUCTS[0]),
    },
  ];

  if (activeView.type === "portal") {
    return (
      <IconContext.Provider value={{ weight: "duotone" }}>
        <MotionConfig reducedMotion="user">
          <ClubEntryPortal
            products={allProducts}
            onEnterSite={goHome}
            onOpenProduct={openProduct}
            onTrackBuyClick={handleTrackBuyClick}
            onOpenAdmin={openAdmin}
          />
        </MotionConfig>
      </IconContext.Provider>
    );
  }

  return (
    <IconContext.Provider value={{ weight: "duotone" }}>
      <MotionConfig reducedMotion="user">
      <div className="min-h-dvh flex flex-col bg-canvas text-ink overflow-x-clip">
        <a
          href="#conteudo-principal"
          className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:px-4 focus:py-2 focus:rounded-md focus:bg-white focus:text-berry focus:font-bold focus:shadow-lg"
        >
          Pular para o conteúdo principal
        </a>

        {/* STICKY SHOPEE-INSPIRED BRANDED HEADER */}
        <header className="sticky top-0 z-40 clube-header-bg text-white shadow-md">
          {/* Slim Top Utility Bar (Zero overlap on 360px mobile screens) */}
          <div className="border-b border-white/12">
            <div className="max-w-[1240px] mx-auto px-3 sm:px-4 h-8 flex items-center justify-between gap-2 text-[11px] sm:text-[12px] text-white/92">
              <div className="min-w-0 flex-1 flex items-center gap-2 sm:gap-3 overflow-hidden whitespace-nowrap">
                <button
                  type="button"
                  onClick={openPortal}
                  className="inline-flex items-center gap-1 hover:text-gold-bright transition-colors cursor-pointer font-bold shrink-0"
                >
                  <MagnifyingGlass weight="bold" className="w-3.5 h-3.5 text-gold-bright shrink-0" />
                  <span>Lista por Nº</span>
                </button>
                <span className="hidden md:inline text-white/25">|</span>
                <button
                  type="button"
                  onClick={goHome}
                  className="hidden md:inline-flex items-center gap-1 hover:text-gold-bright transition-colors cursor-pointer font-semibold shrink-0"
                >
                  <SealCheck weight="fill" className="w-3.5 h-3.5 text-gold-bright" />
                  Curadoria Verificada
                </button>
                <span className="text-white/25 shrink-0">|</span>
                <a
                  href={CLUB_BRAND.whatsappGroupUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 hover:text-gold-bright transition-colors font-medium min-w-0 truncate"
                >
                  <WhatsappLogo weight="fill" className="w-3.5 h-3.5 text-[#53F28B] shrink-0" />
                  <span className="sm:hidden truncate">Grupo VIP</span>
                  <span className="hidden sm:inline">Grupo VIP WhatsApp</span>
                </a>
                <span className="hidden lg:inline text-white/25">|</span>
                <a
                  href={CLUB_BRAND.instagramUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hidden lg:inline-flex items-center gap-1 hover:text-gold-bright transition-colors font-medium shrink-0"
                >
                  <InstagramLogo weight="fill" className="w-3.5 h-3.5" />
                  Siga {CLUB_BRAND.instagramHandle}
                </a>
              </div>

              <div className="flex items-center gap-2 sm:gap-3 shrink-0">
                <button
                  type="button"
                  onClick={openAdmin}
                  className={`inline-flex items-center gap-1 sm:gap-1.5 px-2 sm:px-2.5 py-0.5 rounded transition-colors cursor-pointer font-extrabold text-[10.5px] sm:text-[11px] shadow-xs ${
                    activeView.type === "admin"
                      ? "bg-white text-berry"
                      : "bg-gold-bright text-gold-ink hover:bg-white"
                  }`}
                >
                  <Megaphone weight="fill" className="w-3.5 h-3.5 text-berry shrink-0" />
                  <span className="sm:hidden">ADM</span>
                  <span className="hidden sm:inline">Área ADM</span>
                </button>
                <button
                  type="button"
                  onClick={() => openCategory("todos")}
                  className="hidden md:inline-flex items-center gap-1 hover:text-gold-bright transition-colors cursor-pointer font-medium"
                >
                  <Storefront weight="duotone" className="w-3.5 h-3.5" />
                  Lojas Oficiais
                </button>
                <button
                  type="button"
                  onClick={() => setHelpOpen(true)}
                  aria-label="Ajuda"
                  className="inline-flex items-center justify-center gap-1 p-1 sm:p-0 hover:text-gold-bright transition-colors cursor-pointer font-medium"
                >
                  <Question weight="bold" className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Ajuda</span>
                </button>
              </div>
            </div>
          </div>

          {/* Main Header Row: Mobile 2-row crisp layout / Desktop classic 3-part Marketplace bar */}
          <div className="max-w-[1240px] mx-auto px-3 sm:px-4 py-2 sm:py-3">
            <div className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 sm:gap-5">
              {/* Brand Wordmark */}
              <motion.button
                type="button"
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.97 }}
                onClick={goHome}
                className="order-1 flex items-center gap-2 sm:gap-2.5 shrink-0 group cursor-pointer text-left min-h-[40px]"
                aria-label="Voltar para a página inicial do Clube de Achadinhos"
              >
                <ClubeCrownEmblem className="w-8 h-8 sm:w-10 sm:h-10 shrink-0 drop-shadow-sm" />
                <div className="leading-none">
                  <span className="block font-display text-[17px] sm:text-[22px] font-black tracking-tight text-white">
                    Clube de{" "}
                    <span className="text-gold-bright">Achadinhos</span>
                  </span>
                  <span className="block text-[9.5px] sm:text-[10.5px] font-bold tracking-wide text-white/80 mt-0.5">
                    Shopee & Mercado Livre
                  </span>
                </div>
              </motion.button>

              {/* Crisp White Shopee-Style Search Bar (Full width on mobile Row 2, centered on sm+) */}
              <form
                onSubmit={handleSearchSubmit}
                className="order-3 sm:order-2 w-full sm:w-auto sm:flex-1 max-w-3xl relative"
                role="search"
              >
                <div className="flex items-center bg-white rounded-[6px] p-1 shadow-sm focus-within:ring-2 focus-within:ring-gold-bright transition-shadow">
                  <input
                    type="search"
                    value={searchInput}
                    onChange={(e) => {
                      setSearchInput(e.target.value);
                      if (activeView.type === "category") {
                        setAppliedSearch(e.target.value);
                      }
                    }}
                    placeholder={
                      activeCategoryName
                        ? `Buscar em ${activeCategoryName} ou nº (ex: 01)...`
                        : "Buscar nº (01, #17) ou nome do produto..."
                    }
                    className="flex-1 min-w-0 px-2.5 sm:px-3 py-1.5 text-[14px] font-medium text-ink placeholder:text-ink-muted bg-transparent focus:outline-none"
                    aria-label="Buscar produtos por nome ou número no Clube de Achadinhos"
                  />

                  {/* Category Scope Pill */}
                  {activeCategoryName && (
                    <button
                      type="button"
                      onClick={() => openCategory("todos")}
                      title="Limpar escopo da categoria"
                      className="hidden md:inline-flex items-center gap-1 px-2.5 py-1 mr-1 rounded-[4px] bg-canvas text-[12px] font-bold text-ink-soft hover:text-berry transition-colors cursor-pointer shrink-0 border border-line"
                    >
                      <span>em {activeCategoryName}</span>
                      <X weight="bold" className="w-3 h-3" />
                    </button>
                  )}

                  {searchInput && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchInput("");
                        setAppliedSearch("");
                      }}
                      className="p-1.5 text-ink-muted hover:text-ink cursor-pointer"
                      aria-label="Limpar busca"
                    >
                      <X weight="bold" className="w-4 h-4" />
                    </button>
                  )}

                  <motion.button
                    type="submit"
                    whileTap={{ scale: 0.94 }}
                    className="px-4 sm:px-5 py-1.5 rounded-[4px] bg-berry hover:bg-berry-dark text-white transition-colors cursor-pointer flex items-center justify-center shrink-0"
                    aria-label="Pesquisar"
                  >
                    <MagnifyingGlass weight="bold" className="w-4.5 h-4.5" />
                  </motion.button>
                </div>

                {/* Instant Number Match Quick-Jump Dropdown */}
                {instantNumberMatch && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchInput("");
                      setAppliedSearch("");
                      openProduct(instantNumberMatch, "search_number");
                    }}
                    className="absolute left-0 right-0 top-full mt-1.5 z-50 rounded-xl bg-white border-2 border-gold-bright shadow-2xl p-2.5 flex items-center justify-between gap-3 text-left hover:bg-surface-subtle transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <img
                        src={instantNumberMatch.image}
                        alt={instantNumberMatch.shortTitle}
                        referrerPolicy="no-referrer"
                        className="w-11 h-11 rounded-lg object-cover border border-line shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="px-1.5 py-0.5 rounded bg-ink text-[#FFE600] font-promo text-xs font-black tabular-nums">
                            {formatProductNumber(instantNumberMatch.productNumber)}
                          </span>
                          <span className="text-[11px] font-bold text-deal-green">
                            Produto encontrado pelo número
                          </span>
                        </div>
                        <p className="text-xs sm:text-sm font-bold text-ink truncate mt-0.5">
                          {instantNumberMatch.title}
                        </p>
                      </div>
                    </div>
                    <span className="px-3 py-1.5 rounded-lg bg-berry text-white text-xs font-extrabold shrink-0">
                      {instantNumberMatch.price > 0
                        ? `Abrir · ${formatBRL(instantNumberMatch.price)}`
                        : "Abrir oferta"}
                    </span>
                  </button>
                )}

                {/* Popular quick-search terms below input */}
                <div className="hidden lg:flex items-center gap-3.5 mt-1.5 text-[11.5px] font-medium text-white/88 overflow-x-auto no-scrollbar">
                  {TRENDING_TERMS.map((term) => (
                    <button
                      key={term.label}
                      type="button"
                      onClick={() => {
                        if (term.productId) {
                          const found = ACHADINHOS_PRODUCTS.find(
                            (p) => p.id === term.productId
                          );
                          if (found) {
                            openProduct(found);
                            return;
                          }
                        }
                        setSearchInput(term.label);
                        setAppliedSearch(term.label);
                        openCategory(term.category ?? "todos");
                      }}
                      className="hover:text-gold-bright transition-colors whitespace-nowrap cursor-pointer"
                    >
                      {term.label}
                    </button>
                  ))}
                </div>
              </form>

              {/* Bag / Cart Button with Spring Bounce on Add (Always visible on mobile Row 1) */}
              <motion.button
                key={bagPulseKey}
                type="button"
                initial={bagPulseKey > 0 ? { scale: 1.18, rotate: -6 } : false}
                animate={{ scale: 1, rotate: 0 }}
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.93 }}
                transition={SPRING_SNAPPY}
                onClick={() => setBagOpen(true)}
                className="order-2 sm:order-3 relative min-w-[44px] min-h-[44px] px-2.5 sm:px-3 py-2 rounded-md hover:bg-white/14 transition-colors flex items-center justify-center gap-2 shrink-0 cursor-pointer"
                aria-label={`Abrir sacola com ${totalBagQty} itens`}
              >
                <div className="relative">
                  <ShoppingBag weight="duotone" className="w-6.5 h-6.5 text-white" />
                  <AnimatePresence mode="popLayout">
                    <motion.span
                      key={totalBagQty}
                      initial={{ scale: 0.4, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      exit={{ scale: 0.4, opacity: 0 }}
                      transition={{ type: "spring", stiffness: 480, damping: 18 }}
                      className="absolute -top-2 -right-2.5 min-w-[20px] h-[19px] px-1 rounded-full bg-gold-bright text-gold-ink text-[11px] font-black flex items-center justify-center shadow-sm tabular-nums"
                    >
                      {totalBagQty}
                    </motion.span>
                  </AnimatePresence>
                </div>
                <span className="hidden md:inline text-[13px] font-bold text-white">
                  Sacola
                </span>
              </motion.button>
            </div>
          </div>

          {/* Scroll-linked Royal Gold Progress Hairline */}
          <div className="h-[2.5px] w-full bg-black/15 overflow-hidden">
            <motion.div
              style={{ scaleX: smoothScrollProgress, transformOrigin: "0% 50%" }}
              className="h-full bg-gradient-to-r from-gold-bright via-white to-gold-bright"
            />
          </div>
        </header>

        {/* MAIN ROUTED CONTENT */}
        <main id="conteudo-principal" className="flex-1">
          <AnimatePresence mode="wait">
            {/* ==================== ADMIN DASHBOARD VIEW ==================== */}
            {activeView.type === "admin" && (
              <motion.div
                key="admin-dashboard"
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.25, ease: EASE_RETAIL }}
              >
                <AdminDashboardView
                  user={authUser}
                  adminSessionToken={adminSessionToken}
                  adminSessionUser={adminSessionUser}
                  onAdminSessionAuthenticated={handleAdminSessionAuthenticated}
                  onAdminSessionCleared={handleAdminSessionCleared}
                  allProducts={allProducts}
                  firestoreProducts={mergedAdminProducts}
                  clickEvents={mergedClickEvents}
                  onBackHome={goHome}
                  onInspectProduct={(prod) => openProduct(prod, "home_card")}
                  onShowToast={showToast}
                />
              </motion.div>
            )}

            {/* ==================== PRODUCT DETAIL VIEW ==================== */}
            {activeView.type === "product" && activeProduct && (
              <motion.div
                key={`product-${activeProduct.id}`}
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -12 }}
                transition={{ duration: 0.28, ease: EASE_RETAIL }}
              >
                <ShopeeProductPage
                  product={activeProduct}
                  catalogProducts={allProducts}
                  isSaved={savedIds.has(activeProduct.id)}
                  onBackHome={goHome}
                  onOpenCategory={(cat) => openCategory(cat)}
                  onOpenStore={(slug) => openCategory("todos", slug)}
                  onSelectProduct={(prod) => openProduct(prod, "product_page")}
                  onAddToBag={handleAddToBag}
                  onCopyCoupon={handleCopyCoupon}
                  onShowToast={showToast}
                  onTrackBuyClick={handleTrackBuyClick}
                  onLivePriceSynced={handleLivePriceSynced}
                  copiedCode={copiedCode}
                />
              </motion.div>
            )}

            {/* ==================== CATEGORY + SIDEBAR FILTER VIEW ==================== */}
            {activeView.type === "category" && (
              <motion.div
                key={`category-${activeView.category}-${activeView.storeSlug ?? "all"}`}
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -12 }}
                transition={{ duration: 0.28, ease: EASE_RETAIL }}
              >
                <ShopeeCategoryView
                  catalogProducts={allProducts}
                  initialCategory={activeView.category}
                  initialStoreSlug={activeView.storeSlug}
                  searchQuery={appliedSearch}
                  savedIds={savedIds}
                  onBackHome={goHome}
                  onChangeCategory={(cat) =>
                    setActiveView((prev) =>
                      prev.type === "category"
                        ? { ...prev, category: cat }
                        : { type: "category", category: cat, storeSlug: null }
                    )
                  }
                  onSelectStore={(slug) =>
                    setActiveView((prev) =>
                      prev.type === "category"
                        ? { ...prev, storeSlug: slug }
                        : { type: "category", category: "todos", storeSlug: slug }
                    )
                  }
                  onSelectProduct={(prod) => openProduct(prod, "category_grid")}
                  onToggleSave={handleToggleSave}
                  onTrackBuyClick={handleTrackBuyClick}
                />
              </motion.div>
            )}

            {/* ==================== HOME MARKETPLACE VIEW ==================== */}
            {activeView.type === "home" && (
              <motion.div
                key="home-view"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.22 }}
                className="pb-20 sm:pb-8"
              >
                {/* 1. FULL-BLEED MERCADO LIVRE + SHOPEE HERO & FLOATING WHITE CARDS */}
                <HeroMarketplaceCarousel
                  catalogProducts={allProducts}
                  promotedAds={activePromotedAds}
                  lastViewedProduct={lastViewedProduct}
                  bagCount={totalBagQty}
                  onExploreDeals={() => scrollToEl(discoveriesRef.current)}
                  onFilterUnder50={() => {
                    setHomeBudgetFilter("under50");
                    scrollToEl(discoveriesRef.current);
                  }}
                  onFilterShopee={() => {
                    setHomePlatformFilter("Shopee");
                    setHomeBudgetFilter("all");
                    scrollToEl(discoveriesRef.current);
                  }}
                  onFilterMercadoLivre={() => {
                    setHomePlatformFilter("Mercado Livre");
                    setHomeBudgetFilter("all");
                    scrollToEl(discoveriesRef.current);
                  }}
                  onOpenBag={() => setBagOpen(true)}
                  onOpenImporter={openAdmin}
                  onSelectProduct={(prod) => openProduct(prod, "hero_banner")}
                  onTrackBuyClick={handleTrackBuyClick}
                />

                <div className="max-w-[1240px] mx-auto px-3 sm:px-4 mt-5 space-y-5">
                {/* 1.2 AMAZON-INSPIRED TALL EDITORIAL MOTION CARDS + BEST-SELLERS STRIP */}
                <AmazonMotionShowcase
                  products={allProducts}
                  onSelectProduct={(prod) => openProduct(prod, "home_card")}
                  onOpenCategory={(cat) => openCategory(cat)}
                />

                {/* 1.5 INSPIRADO NO ÚLTIMO VISTO (Signature Mercado Livre Conversion Shelf!) */}
                {inspiredByLastViewed.length > 0 && (
                  <motion.section
                    initial={{ opacity: 0, y: 18 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, amount: 0.15 }}
                    transition={{ duration: 0.44, ease: EASE_RETAIL }}
                    aria-label="Inspirado no último visto"
                    className="bg-white rounded-xl border border-line/80 shadow-xs p-4 sm:p-5"
                  >
                    <div className="flex items-center justify-between gap-3 mb-3.5">
                      <div className="flex items-baseline gap-2.5 flex-wrap">
                        <h2 className="font-display text-[18px] sm:text-[20px] font-extrabold text-ink">
                          Inspirado no último visto
                        </h2>
                        <button
                          type="button"
                          onClick={() => openCategory(lastViewedProduct.category)}
                          className="text-xs font-bold text-[#2968C8] hover:underline cursor-pointer"
                        >
                          Ver mais em {lastViewedProduct.categoryLabel}
                        </button>
                      </div>
                      <span className="hidden sm:inline-flex items-center gap-1 text-[11px] font-semibold text-ink-muted">
                        Baseado em: <strong className="text-ink">{lastViewedProduct.shortTitle}</strong>
                      </span>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                      {inspiredByLastViewed.map((item) => {
                        const isML = item.platform === "Mercado Livre";
                        return (
                          <motion.button
                            key={item.id}
                            type="button"
                            whileHover={{ y: -3 }}
                            transition={SPRING_SNAPPY}
                            onClick={() => openProduct(item)}
                            className="group text-left rounded-lg border border-line/80 hover:border-[#2968C8]/50 hover:shadow-md p-2.5 transition-all bg-white flex flex-col justify-between gap-2 cursor-pointer"
                          >
                            <div>
                              <div className="relative aspect-square rounded-md overflow-hidden bg-surface-subtle">
                                <img
                                  src={item.image}
                                  alt={item.shortTitle}
                                  loading="lazy"
                                  referrerPolicy="no-referrer"
                                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                                />
                                <span
                                  className={`absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded text-[9px] font-extrabold uppercase ${
                                    isML
                                      ? "bg-[#FFE600] text-[#1A2138]"
                                      : "bg-[#EE4D2D] text-white"
                                  }`}
                                >
                                  {isML ? "ML" : "Shopee"}
                                </span>
                                <span className="absolute bottom-1.5 right-1.5 px-1.5 py-0.5 rounded bg-ink/90 text-[#FFE600] font-promo text-[10.5px] font-black tabular-nums">
                                  {formatProductNumber(item.productNumber)}
                                </span>
                              </div>
                              <p className="mt-2 text-[12.5px] text-ink group-hover:text-[#2968C8] line-clamp-2 leading-snug">
                                {item.title}
                              </p>
                            </div>

                            <div className="tabular-nums pt-1">
                              {item.price > 0 && item.originalPrice > item.price && (
                                <p className="text-[11px] text-ink-muted line-through leading-none">
                                  {formatBRL(item.originalPrice)}
                                </p>
                              )}
                              <div className="mt-0.5 flex items-baseline gap-1.5 flex-wrap">
                                <span
                                  className={`font-extrabold leading-none ${
                                    item.price > 0
                                      ? "text-[17px] text-ink"
                                      : "text-[12.5px] text-berry"
                                  }`}
                                >
                                  {formatProductPrice(item.price, item.platform)}
                                </span>
                                {item.price > 0 && item.discountPercent > 0 && (
                                  <span className="text-[11px] font-bold text-deal-green">
                                    {item.discountPercent}% OFF
                                  </span>
                                )}
                              </div>
                            </div>
                          </motion.button>
                        );
                      })}
                    </div>
                  </motion.section>
                )}

                {/* 2. QUICK SHORTCUTS ROW — CUSTOM COLORFUL RETAIL ICONS + STAGGERED SPRING WAVE */}
                <motion.section
                  initial={{ opacity: 0, y: 18 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.2 }}
                  transition={{ duration: 0.45, ease: EASE_RETAIL }}
                  aria-label="Atalhos rápidos"
                  className="bg-white rounded-lg border border-line/80 shadow-xs p-2.5 sm:p-4"
                >
                  <div className="grid grid-cols-4 lg:grid-cols-8 gap-1.5 sm:gap-3">
                    {quickShortcuts.map((item, idx) => (
                      <motion.button
                        key={item.label}
                        type="button"
                        initial={{ opacity: 0, y: 14, scale: 0.92 }}
                        whileInView={{ opacity: 1, y: 0, scale: 1 }}
                        viewport={{ once: true }}
                        transition={{
                          delay: idx * 0.04,
                          type: "spring",
                          stiffness: 340,
                          damping: 24,
                        }}
                        whileHover={{ y: -5 }}
                        whileTap={{ scale: 0.95 }}
                        onClick={item.onClick}
                        className="group flex flex-col items-center text-center gap-1.5 sm:gap-2 p-1.5 sm:p-2 rounded-lg hover:bg-berry-soft/45 transition-colors cursor-pointer"
                      >
                        <motion.div
                          whileHover={{ rotate: [-3, 3, 0], scale: 1.08 }}
                          transition={{ duration: 0.35 }}
                          className="drop-shadow-xs scale-90 sm:scale-100"
                        >
                          {item.renderIcon()}
                        </motion.div>
                        <div>
                          <span className="block text-[11px] sm:text-[12.5px] font-bold text-ink leading-tight group-hover:text-berry transition-colors">
                            {item.label}
                          </span>
                          <span className="hidden sm:block text-[10.5px] font-medium text-ink-muted leading-tight mt-0.5">
                            {item.sub}
                          </span>
                        </div>
                      </motion.button>
                    ))}
                  </div>
                </motion.section>

                {/* 2.5 PROPAGANDAS & CAMPANHAS OFICIAIS SHOPEE (EXCLUSIVAMENTE COM LINK DE AFILIADO) */}
                {(shopeeCampaigns.some((c) => /^https:\/\/s\.shopee\.com\.br\//i.test(c.offerLink)) ||
                  shopeeShopOffers.some((s) => /^https:\/\/s\.shopee\.com\.br\//i.test(s.offerLink))) && (
                  <motion.section
                    initial={{ opacity: 0, y: 18 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, amount: 0.12 }}
                    transition={{ duration: 0.44, ease: EASE_RETAIL }}
                    aria-label="Propagandas e Campanhas Oficiais Shopee"
                    className="bg-white rounded-xl border border-line/80 shadow-xs p-4 sm:p-5 space-y-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Megaphone weight="fill" className="w-5 h-5 text-[#EE4D2D]" />
                        <h2 className="font-display text-[18px] sm:text-[20px] font-extrabold text-ink">
                          Propagandas & Campanhas Oficiais Shopee
                        </h2>
                      </div>
                      <span className="text-xs font-semibold text-deal-green">
                        Somente campanhas com nosso link oficial de afiliado Shopee
                      </span>
                    </div>

                    {shopeeCampaigns.length > 0 && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                        {shopeeCampaigns.slice(0, 4).map((camp) => (
                          <a
                            key={camp.id}
                            href={camp.offerLink}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="group relative rounded-xl overflow-hidden border border-line hover:border-[#EE4D2D] shadow-xs hover:shadow-md transition-all bg-surface-subtle flex flex-col"
                          >
                            <div className="relative aspect-[16/9] w-full overflow-hidden bg-surface-subtle">
                              <img
                                src={camp.imageUrl}
                                alt={camp.offerName}
                                loading="lazy"
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover group-hover:scale-104 transition-transform duration-400"
                              />
                            </div>
                            <div className="p-2.5 bg-white flex items-center justify-between gap-2">
                              <span className="text-xs font-bold text-ink group-hover:text-berry line-clamp-1">
                                {camp.offerName}
                              </span>
                              <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-[#EE4D2D] shrink-0">
                                <span>Abrir</span>
                                <ArrowSquareOut weight="bold" className="w-3.5 h-3.5" />
                              </span>
                            </div>
                          </a>
                        ))}
                      </div>
                    )}

                    {shopeeShopOffers.length > 0 && (
                      <div className="pt-2 border-t border-line/70">
                        <p className="text-[11px] font-extrabold uppercase tracking-wider text-ink-muted mb-2.5">
                          Lojas em Promoção na Shopee Hoje
                        </p>
                        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
                          {shopeeShopOffers.slice(0, 6).map((shop) => (
                            <a
                              key={shop.id}
                              href={shop.offerLink}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="group rounded-lg border border-line hover:border-berry p-2.5 bg-surface-subtle/40 hover:bg-white flex items-center gap-2.5 transition-all"
                            >
                              <img
                                src={shop.imageUrl}
                                alt={shop.shopName}
                                loading="lazy"
                                referrerPolicy="no-referrer"
                                className="w-10 h-10 rounded-lg object-cover border border-line bg-white shrink-0"
                              />
                              <div className="min-w-0">
                                <p className="text-xs font-bold text-ink group-hover:text-berry truncate">
                                  {shop.shopName}
                                </p>
                                <p className="text-[10.5px] font-semibold text-ink-muted inline-flex items-center gap-0.5 tabular-nums">
                                  <Star weight="fill" className="w-3 h-3 text-gold" />
                                  <span>{shop.ratingStar.toFixed(1).replace(".", ",")}</span>
                                </p>
                              </div>
                            </a>
                          ))}
                        </div>
                      </div>
                    )}
                  </motion.section>
                )}

                {/* 3. OFERTAS RELÂMPAGO (WITH FLIPPING COUNTDOWN + CASCADE SPRING + SHIMMER BAR) */}
                <motion.section
                  ref={flashSectionRef}
                  initial={{ opacity: 0, y: 24 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.12 }}
                  transition={{ duration: 0.5, ease: EASE_RETAIL }}
                  aria-label="Ofertas Relâmpago"
                  className="bg-white rounded-lg border border-line/80 shadow-xs overflow-hidden"
                >
                  <div className="px-4 sm:px-5 py-3.5 border-b border-line flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="flex items-center gap-1.5">
                        <motion.span
                          animate={{ scale: [1, 1.16, 1], rotate: [0, -8, 0] }}
                          transition={{ duration: 1.8, repeat: Infinity, ease: "easeInOut" }}
                          className="inline-flex"
                        >
                          <Lightning weight="fill" className="w-5.5 h-5.5 text-berry" />
                        </motion.span>
                        <h2 className="font-promo text-[23px] sm:text-[26px] font-extrabold tracking-wide text-berry uppercase leading-none">
                          Ofertas Relâmpago
                        </h2>
                      </div>
                      <div
                        className="flex items-center gap-1"
                        aria-label={`Termina em ${hours} horas, ${minutes} minutos e ${seconds} segundos`}
                      >
                        <AnimatedDigitBox value={hours} />
                        <span className="text-ink font-black text-xs">:</span>
                        <AnimatedDigitBox value={minutes} />
                        <span className="text-ink font-black text-xs">:</span>
                        <AnimatedDigitBox value={seconds} />
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => openCategory("todos")}
                      className="inline-flex items-center gap-0.5 text-[13px] font-bold text-berry hover:text-berry-dark transition-colors cursor-pointer group"
                    >
                      Ver Tudo
                      <CaretRight
                        weight="bold"
                        className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform"
                      />
                    </button>
                  </div>

                  <div className="p-2.5 sm:p-4 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 sm:gap-3">
                    {flashProducts.map((product, idx) => {
                      const pct = computeLiveSoldPercent(product, idx, liveSoldTick);
                      const isAlmostGone = pct >= 90;
                      return (
                        <motion.article
                          key={product.id}
                          initial={{ opacity: 0, y: 20 }}
                          whileInView={{ opacity: 1, y: 0 }}
                          viewport={{ once: true, amount: 0.15 }}
                          transition={{
                            delay: idx * 0.055,
                            duration: 0.42,
                            ease: EASE_RETAIL,
                          }}
                          whileHover={{ y: -5, transition: SPRING_SNAPPY }}
                          whileTap={{ scale: 0.98 }}
                          onClick={() => openProduct(product)}
                          className="group cursor-pointer bg-white rounded-[8px] border border-line/90 hover:border-berry hover:shadow-md transition-colors overflow-hidden flex flex-col"
                        >
                          <div className="relative aspect-square bg-canvas overflow-hidden">
                            <img
                              src={product.image}
                              alt={product.title}
                              loading="lazy"
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover group-hover:scale-108 transition-transform duration-400 ease-out"
                            />
                            <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-ink/85 text-gold-bright font-promo text-[10.5px] font-black leading-none tabular-nums">
                              {formatProductNumber(product.productNumber)}
                            </span>
                            {product.price > 0 && product.discountPercent > 0 && (
                              <span className="absolute top-0 right-0 px-2 py-0.5 bg-gold-bright text-gold-ink font-promo text-[14px] font-extrabold leading-tight">
                                -{product.discountPercent}%
                              </span>
                            )}
                            {product.shippingVerified && product.isFullDelivery && (
                              <span className="absolute bottom-1.5 left-1.5 px-1.5 py-0.5 rounded-[3px] bg-deal-green text-white text-[9.5px] font-extrabold uppercase tracking-wider inline-flex items-center gap-0.5 shadow-xs">
                                <Lightning weight="fill" className="w-2.5 h-2.5" />
                                FULL
                              </span>
                            )}
                          </div>

                          <div className="p-2 sm:p-2.5 flex-1 flex flex-col justify-between text-center">
                            <div>
                              <p
                                className={`font-extrabold text-berry tabular-nums leading-tight tracking-tight ${
                                  product.price > 0
                                    ? "text-[17px] sm:text-[19px]"
                                    : "text-[12.5px] sm:text-[13px]"
                                }`}
                              >
                                {formatProductPrice(product.price, product.platform)}
                              </p>
                              {product.price > 0 && product.originalPrice > product.price && (
                                <p className="text-[11px] sm:text-[11.5px] text-ink-muted line-through tabular-nums">
                                  {formatBRL(product.originalPrice)}
                                </p>
                              )}
                            </div>

                            {/* Live Dynamic Flash Sold Bar with smooth alternating percentage */}
                            <div className="mt-2 sm:mt-2.5">
                              <div className="relative h-4.5 rounded-full bg-berry-soft overflow-hidden flex items-center justify-center">
                                <motion.div
                                  initial={{ width: `${Math.max(24, pct - 14)}%` }}
                                  animate={{ width: `${pct}%` }}
                                  transition={{
                                    duration: 0.72,
                                    ease: EASE_RETAIL,
                                  }}
                                  className="flash-bar-shimmer absolute inset-y-0 left-0 bg-gradient-to-r from-berry to-berry-light rounded-full overflow-hidden"
                                />
                                <AnimatePresence mode="popLayout" initial={false}>
                                  <motion.span
                                    key={isAlmostGone ? "almost" : pct}
                                    initial={{ opacity: 0, y: 6 }}
                                    animate={{ opacity: 1, y: 0 }}
                                    exit={{ opacity: 0, y: -6 }}
                                    transition={{ duration: 0.24 }}
                                    className="relative z-10 text-[9px] sm:text-[9.5px] font-extrabold uppercase tracking-wider text-white drop-shadow-xs tabular-nums whitespace-nowrap px-1"
                                  >
                                    {isAlmostGone ? "QUASE ESGOTANDO" : `${pct}% VENDIDO`}
                                  </motion.span>
                                </AnimatePresence>
                              </div>
                            </div>
                          </div>
                        </motion.article>
                      );
                    })}
                  </div>
                </motion.section>

                {/* 4. FULL-WIDTH LIVE PROMO CAMPAIGN STRIP WITH CONTINUOUS MARQUEE */}
                <motion.section
                  initial={{ opacity: 0, y: 20 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.2 }}
                  transition={{ duration: 0.48, ease: EASE_RETAIL }}
                  aria-label="Campanha Especial Clube de Achadinhos"
                >
                  <div className="relative overflow-hidden rounded-lg bg-gradient-to-r from-berry-dark via-berry to-berry-light text-white shadow-md border border-gold-bright/35">
                    <div className="px-3.5 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-3 sm:gap-4 min-w-0">
                        <motion.div
                          animate={{ scale: [1, 1.05, 1] }}
                          transition={{ duration: 2.2, repeat: Infinity, ease: "easeInOut" }}
                          className="px-2.5 sm:px-3 py-1 rounded-md bg-white text-berry font-promo text-[14px] sm:text-[16px] font-extrabold uppercase tracking-wide leading-none text-center shadow-xs shrink-0"
                        >
                          HOJE
                          <span className="block text-[11px] sm:text-[12px] text-ink">ÀS 20H</span>
                        </motion.div>
                        <div className="min-w-0">
                          <p className="font-promo text-[21px] sm:text-[28px] font-extrabold tracking-wide leading-none uppercase">
                            FESTIVAL DE ACHADINHOS
                          </p>
                          <p className="text-[11.5px] sm:text-[13px] font-medium text-white/90 mt-0.5 leading-snug">
                            Descontos reais verificados na Shopee e no Mercado Livre
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                        <div className="hidden md:flex items-center gap-2">
                          <span className="px-3 py-1.5 rounded bg-ink/85 text-gold-bright text-[11.5px] font-extrabold uppercase tracking-wide">
                            Links Oficiais Verificados
                          </span>
                          <span className="px-3 py-1.5 rounded bg-gold-bright text-gold-ink text-[11.5px] font-black uppercase tracking-wide">
                            Shopee & Mercado Livre
                          </span>
                        </div>
                        <motion.button
                          type="button"
                          whileHover={{ scale: 1.05, x: 2 }}
                          whileTap={{ scale: 0.96 }}
                          onClick={() => scrollToEl(discoveriesRef.current)}
                          className="px-5 py-2 rounded-full bg-white text-berry text-[13.5px] font-black hover:bg-gold-bright hover:text-gold-ink transition-colors inline-flex items-center gap-1 cursor-pointer shadow-sm"
                        >
                          Confira
                          <CaretRight weight="bold" className="w-3.5 h-3.5" />
                        </motion.button>
                      </div>
                    </div>

                    {/* Live Smooth Ticker Strip */}
                    <div className="bg-ink/25 border-t border-white/15 py-1.5 overflow-hidden">
                      <div className="animate-promo-marquee flex items-center gap-8 text-[11px] font-bold tracking-wider uppercase text-gold-bright/95">
                        {[...MARQUEE_ITEMS, ...MARQUEE_ITEMS].map((text, i) => (
                          <span key={`${text}-${i}`} className="inline-flex items-center gap-2 whitespace-nowrap">
                            <Lightning weight="fill" className="w-3 h-3 text-gold-bright" />
                            {text}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>
                </motion.section>

                {/* 5. CATEGORIAS — 2-ROW CIRCULAR THUMBNAIL GRID WITH MAGNETIC SPRING */}
                <motion.section
                  initial={{ opacity: 0, y: 24 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.12 }}
                  transition={{ duration: 0.48, ease: EASE_RETAIL }}
                  aria-label="Categorias"
                  className="bg-white rounded-lg border border-line/80 shadow-xs overflow-hidden"
                >
                  <div className="px-4 sm:px-5 py-3.5 border-b border-line flex items-center justify-between">
                    <h2 className="text-[14px] sm:text-[15px] font-extrabold uppercase tracking-wider text-ink-soft">
                      Categorias
                    </h2>
                    <button
                      type="button"
                      onClick={() => openCategory("todos")}
                      className="inline-flex items-center gap-0.5 text-[12.5px] font-bold text-berry hover:text-berry-dark cursor-pointer group"
                    >
                      Explorar todas
                      <CaretRight
                        weight="bold"
                        className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform"
                      />
                    </button>
                  </div>

                  <div className="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-6">
                    {EXTENDED_CATEGORY_CIRCLES.map((tile, idx) => (
                      <motion.button
                        key={tile.id}
                        type="button"
                        initial={{ opacity: 0, scale: 0.94 }}
                        whileInView={{ opacity: 1, scale: 1 }}
                        viewport={{ once: true }}
                        transition={{
                          delay: idx * 0.025,
                          duration: 0.34,
                          ease: EASE_RETAIL,
                        }}
                        whileHover={{ y: -3 }}
                        whileTap={{ scale: 0.97 }}
                        onClick={() => openCategory(tile.targetCategory)}
                        className="group flex flex-col items-center justify-start p-3 sm:p-4 border-r border-b border-line/70 hover:shadow-md hover:z-10 hover:bg-berry-soft/30 bg-white transition-all cursor-pointer text-center"
                      >
                        <div className="w-16 h-16 sm:w-[76px] sm:h-[76px] rounded-full overflow-hidden bg-canvas border-2 border-line/70 mb-2.5 group-hover:scale-108 group-hover:border-berry transition-all duration-300 shadow-xs">
                          <img
                            src={tile.image}
                            alt={tile.label}
                            loading="lazy"
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <span className="text-[12.5px] sm:text-[13px] font-semibold text-ink group-hover:text-berry transition-colors leading-snug line-clamp-2">
                          {tile.label}
                        </span>
                      </motion.button>
                    ))}
                  </div>
                </motion.section>

                {/* 6. DESTAQUES PARA VOCÊ — FOLDED TOP RIBBON CARDS */}
                <motion.section
                  initial={{ opacity: 0, y: 24 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.12 }}
                  transition={{ duration: 0.48, ease: EASE_RETAIL }}
                  aria-label="Destaques para você"
                  className="bg-white rounded-lg border border-line/80 shadow-xs overflow-hidden"
                >
                  <div className="px-4 sm:px-5 py-3.5 border-b border-line flex items-center justify-between">
                    <h2 className="font-promo text-[21px] sm:text-[23px] font-extrabold uppercase tracking-wide text-berry leading-none">
                      Destaques Para Você
                    </h2>
                    <button
                      type="button"
                      onClick={() => openCategory("todos")}
                      className="inline-flex items-center gap-0.5 text-[13px] font-bold text-berry hover:text-berry-dark cursor-pointer group"
                    >
                      Ver Tudo
                      <CaretRight
                        weight="bold"
                        className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform"
                      />
                    </button>
                  </div>

                  <div className="p-3 sm:p-4 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                    {topPickProducts.map((product, idx) => (
                      <motion.article
                        key={product.id}
                        initial={{ opacity: 0, y: 18 }}
                        whileInView={{ opacity: 1, y: 0 }}
                        viewport={{ once: true }}
                        transition={{
                          delay: idx * 0.05,
                          duration: 0.4,
                          ease: EASE_RETAIL,
                        }}
                        whileHover={{ y: -5, transition: SPRING_SNAPPY }}
                        whileTap={{ scale: 0.98 }}
                        onClick={() => openProduct(product)}
                        className="group cursor-pointer flex flex-col"
                      >
                        <div className="relative aspect-square rounded-[6px] bg-canvas overflow-hidden border border-line/80 group-hover:border-berry transition-colors shadow-xs">
                          <img
                            src={product.image}
                            alt={product.title}
                            loading="lazy"
                            className="w-full h-full object-cover group-hover:scale-108 transition-transform duration-400 ease-out"
                          />

                          {/* Signature Folded TOP Ribbon */}
                          <div
                            className="absolute top-0 left-2 w-8 pb-2.5 pt-1.5 bg-gradient-to-b from-berry to-berry-dark text-white font-promo text-[12px] font-extrabold text-center tracking-wider shadow-sm group-hover:pt-2 transition-all"
                            style={{
                              clipPath: "polygon(0 0, 100% 0, 100% 78%, 50% 100%, 0 78%)",
                            }}
                          >
                            TOP
                          </div>

                          {/* Translucent bottom stats strip */}
                          <div className="absolute inset-x-0 bottom-0 bg-ink/65 backdrop-blur-[2px] px-2 py-1 text-center text-[11px] font-bold text-white">
                            {product.soldLabel}
                          </div>
                        </div>

                        <h3 className="mt-2.5 text-[13px] sm:text-[13.5px] font-semibold text-ink group-hover:text-berry transition-colors line-clamp-2 leading-snug">
                          {product.shortTitle}
                        </h3>
                        <p
                          className={`mt-0.5 font-extrabold text-berry tabular-nums ${
                            product.price > 0 ? "text-[15px]" : "text-[12px]"
                          }`}
                        >
                          {formatProductPrice(product.price, product.platform)}
                        </p>
                      </motion.article>
                    ))}
                  </div>
                </motion.section>

                {/* 7. DESCOBERTAS DO DIA — 6-COL DENSE SHOPEE GRID + SPRING SLIDING TABS & SIMILARES BAR */}
                <section ref={discoveriesRef} aria-label="Descobertas do Dia">
                  {/* Centered Underlined Header Bar */}
                  <div className="bg-white rounded-t-lg border border-line/80 shadow-xs">
                    <div className="relative flex flex-col sm:flex-row items-center justify-between px-4 sm:px-5 pt-3.5 pb-0 gap-2">
                      {/* Animated Sliding Pill Tabs (Desktop) */}
                      <div className="hidden sm:flex items-center gap-1 pb-3">
                        {(["Todas", "Shopee", "Mercado Livre"] as const).map((plat) => {
                          const active = homePlatformFilter === plat;
                          return (
                            <button
                              key={plat}
                              type="button"
                              onClick={() => setHomePlatformFilter(plat)}
                              className={`relative px-3 py-1.5 rounded-[5px] text-[12px] font-bold transition-colors cursor-pointer ${
                                active ? "text-white" : "text-ink-soft hover:text-berry"
                              }`}
                            >
                              {active && (
                                <motion.span
                                  layoutId="homePlatformPill"
                                  transition={SPRING_SNAPPY}
                                  className="absolute inset-0 rounded-[5px] bg-berry shadow-xs"
                                />
                              )}
                              <span className="relative z-10">{plat}</span>
                            </button>
                          );
                        })}
                      </div>

                      <div className="pb-3 border-b-4 border-berry px-5">
                        <h2 className="font-promo text-[22px] sm:text-[25px] font-extrabold uppercase tracking-wider text-berry text-center leading-none">
                          Descobertas do Dia
                        </h2>
                      </div>

                      <div className="pb-3 flex items-center gap-2">
                        <div className="flex sm:hidden items-center gap-1">
                          {(["Todas", "Shopee", "Mercado Livre"] as const).map((plat) => (
                            <button
                              key={plat}
                              type="button"
                              onClick={() => setHomePlatformFilter(plat)}
                              className={`px-2.5 py-1 rounded-[4px] text-[11.5px] font-bold cursor-pointer ${
                                homePlatformFilter === plat
                                  ? "bg-berry text-white"
                                  : "bg-canvas text-ink-soft"
                              }`}
                            >
                              {plat}
                            </button>
                          ))}
                        </div>
                        <button
                          type="button"
                          onClick={() => openCategory("todos")}
                          className="hidden sm:inline-flex items-center gap-0.5 text-[12.5px] font-bold text-berry hover:text-berry-dark cursor-pointer group"
                        >
                          Filtrar tudo
                          <CaretRight
                            weight="bold"
                            className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform"
                          />
                        </button>
                      </div>
                    </div>

                    {/* Impulse Budget Filter Strip */}
                    <div className="px-4 sm:px-5 py-2.5 border-t border-line/70 bg-surface-subtle/60 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                      <span className="text-[11px] font-extrabold uppercase tracking-wider text-ink-muted mr-1 shrink-0">
                        Orçamento:
                      </span>
                      {(
                        [
                          { id: "all", label: "Qualquer preço" },
                          { id: "under30", label: "Até R$ 30" },
                          { id: "under50", label: "Até R$ 50" },
                          { id: "under100", label: "Até R$ 100" },
                          { id: "bestDiscount", label: "Maior desconto" },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setHomeBudgetFilter(opt.id)}
                          className={`px-3 py-1 rounded-md text-[11.5px] font-bold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                            homeBudgetFilter === opt.id
                              ? "bg-ink text-gold-bright shadow-xs"
                              : "bg-white border border-line text-ink-secondary hover:border-berry hover:text-berry"
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Dense Product Grid with Quick-Buy & R$ Savings */}
                  {discoveryProducts.length === 0 ? (
                    <div className="mt-3 rounded-lg bg-white border border-line p-8 text-center space-y-2.5">
                      <p className="font-display text-lg font-extrabold text-ink">
                        Nenhum achadinho nessa faixa de preço agora
                      </p>
                      <p className="text-xs text-ink-muted">
                        Limpe o filtro de orçamento ou troque a plataforma para ver todas as ofertas ativas.
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setHomeBudgetFilter("all");
                          setHomePlatformFilter("Todas");
                        }}
                        className="px-4 py-2 rounded-lg bg-berry text-white text-xs font-bold cursor-pointer"
                      >
                        Mostrar todas as ofertas
                      </button>
                    </div>
                  ) : (
                  <motion.div
                    layout
                    className="mt-3 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2.5"
                  >
                    <AnimatePresence mode="popLayout">
                      {discoveryProducts.map((product, idx) => {
                        const isSaved = savedIds.has(product.id);
                        const isML = product.platform === "Mercado Livre";
                        const savingsVal =
                          product.price > 0
                            ? Math.max(0, product.originalPrice - product.price)
                            : 0;
                        const safeAffiliate = /^https:\/\//i.test(product.affiliateUrl)
                          ? product.affiliateUrl
                          : isML
                          ? "https://www.mercadolivre.com.br"
                          : "https://shopee.com.br";
                        return (
                          <motion.article
                            layout
                            key={product.id}
                            initial={{ opacity: 0, y: 18, scale: 0.96 }}
                            whileInView={{ opacity: 1, y: 0, scale: 1 }}
                            exit={{ opacity: 0, scale: 0.94 }}
                            viewport={{ once: true, amount: 0.1 }}
                            transition={{
                              delay: Math.min(idx * 0.035, 0.28),
                              duration: 0.36,
                              ease: EASE_RETAIL,
                            }}
                            whileHover={{ y: -4, transition: SPRING_SNAPPY }}
                            onClick={() => openProduct(product)}
                            className="group relative bg-white rounded-[6px] border border-line/90 hover:border-berry hover:shadow-lg hover:z-20 transition-colors duration-150 cursor-pointer flex flex-col"
                          >
                            {/* Image Container (with 2nd-photo hover preview & video badge) */}
                            <div className="relative aspect-square bg-canvas overflow-hidden rounded-t-[5px]">
                              <img
                                src={product.image}
                                alt={product.title}
                                loading="lazy"
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover group-hover:scale-107 transition-transform duration-350 ease-out"
                              />
                              {product.gallery.length > 1 && product.gallery[1] && (
                                <img
                                  src={product.gallery[1]}
                                  alt={`${product.shortTitle} — foto 2`}
                                  loading="lazy"
                                  referrerPolicy="no-referrer"
                                  className="absolute inset-0 w-full h-full object-cover opacity-0 group-hover:opacity-100 transition-opacity duration-300"
                                />
                              )}
                              {/* Top-right discount stamp */}
                              {product.price > 0 && product.discountPercent > 0 && (
                                <span className="absolute top-0 right-0 px-1.5 py-0.5 bg-berry-soft text-berry font-promo text-[13.5px] font-extrabold leading-tight">
                                  -{product.discountPercent}%
                                </span>
                              )}

                              {product.videoUrl && (
                                <span className="pointer-events-none absolute top-1.5 right-1.5 mt-6 px-1.5 py-0.5 rounded bg-ink/85 text-white text-[9.5px] font-extrabold inline-flex items-center gap-0.5 shadow-xs">
                                  <Play weight="fill" className="w-2.5 h-2.5 text-[#FFE600]" />
                                  Vídeo
                                </span>
                              )}

                              {/* Save / Favorite Heart */}
                              <motion.button
                                type="button"
                                whileTap={{ scale: 0.8 }}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleToggleSave(product);
                                }}
                                aria-label={
                                  isSaved
                                    ? `Remover ${product.shortTitle} da sacola`
                                    : `Salvar ${product.shortTitle} na sacola`
                                }
                                className={`absolute top-1.5 left-1.5 w-7.5 h-7.5 rounded-full flex items-center justify-center transition-all cursor-pointer ${
                                  isSaved
                                    ? "bg-berry text-white opacity-100 shadow-sm"
                                    : "bg-white/92 text-ink-soft opacity-0 group-hover:opacity-100 hover:text-berry shadow-xs"
                                }`}
                              >
                                <Heart
                                  weight={isSaved ? "fill" : "bold"}
                                  className="w-4 h-4"
                                />
                              </motion.button>

                              {/* Bottom platform badge + product number */}
                              <span
                                className={`absolute bottom-1.5 left-1.5 px-1.5 py-0.5 rounded-[3px] text-[9.5px] font-extrabold uppercase tracking-wide shadow-xs ${
                                  product.platform === "Shopee"
                                    ? "bg-berry text-white"
                                    : "bg-ml-yellow text-ml-blue"
                                }`}
                              >
                                {product.platform}
                              </span>
                              <span className="absolute bottom-1.5 right-1.5 px-1.5 py-0.5 rounded-[3px] bg-ink/90 text-[#FFE600] font-promo text-[10.5px] font-black tabular-nums shadow-xs">
                                {formatProductNumber(product.productNumber)}
                              </span>
                            </div>

                            {/* Card Info */}
                            <div className="p-2.5 flex-1 flex flex-col justify-between gap-2">
                              <h3 className="text-[12.5px] font-medium leading-[1.35] text-ink line-clamp-2">
                                <span
                                  className={`inline-block align-middle mr-1 px-1 py-[1px] rounded-[3px] text-[9.5px] font-extrabold uppercase tracking-tight ${
                                    product.storeBadge === "Loja Oficial"
                                      ? "bg-ink text-gold-bright"
                                      : "bg-berry text-white"
                                  }`}
                                >
                                  {product.storeBadge === "Loja Oficial"
                                    ? "Oficial"
                                    : "Indicado"}
                                </span>
                                {product.title}
                              </h3>

                              <div className="space-y-1.5">
                                {/* Price + Pix/Cupom or R$ Savings */}
                                <div>
                                  <div className="flex items-baseline flex-wrap gap-1">
                                    <span
                                      className={`font-extrabold text-berry tabular-nums tracking-tight ${
                                        product.price > 0 ? "text-[17px]" : "text-[12.5px]"
                                      }`}
                                    >
                                      {formatProductPrice(product.price, product.platform)}
                                    </span>
                                    {product.price > 0 &&
                                      product.originalPrice > product.price && (
                                        <span className="text-[10.5px] text-ink-muted line-through tabular-nums">
                                          {formatBRL(product.originalPrice)}
                                        </span>
                                      )}
                                  </div>
                                  {!isML && product.price > 0 ? (
                                    <p className="text-[10px] font-bold text-deal-green">
                                      + desc. Pix e cupom na Shopee
                                    </p>
                                  ) : (
                                    savingsVal >= 1 && (
                                      <p className="text-[10.5px] font-bold text-deal-green tabular-nums">
                                        Economize {formatBRL(savingsVal)}
                                      </p>
                                    )
                                  )}
                                </div>

                                {/* Verified Shipping Status */}
                                {product.shippingVerified && product.freeShipping ? (
                                  <p className="text-[10.5px] font-bold text-deal-green flex items-center gap-0.5">
                                    {product.isFullDelivery && (
                                      <Lightning weight="fill" className="w-3 h-3" />
                                    )}
                                    {product.isFullDelivery
                                      ? "Frete grátis FULL"
                                      : "Frete grátis"}
                                  </p>
                                ) : (
                                  <p className="text-[10px] font-medium text-ink-muted">
                                    {product.soldLabel}
                                  </p>
                                )}

                                {/* Quick 1-Click Conversion Row (+ Sacola | Ir na Loja) */}
                                <div className="pt-1.5 border-t border-line/60 flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleToggleSave(product);
                                    }}
                                    title={isSaved ? "Na sacola" : "Adicionar à sacola"}
                                    className={`px-2 py-1.5 rounded-[4px] text-[10.5px] font-bold inline-flex items-center justify-center gap-0.5 transition-colors cursor-pointer shrink-0 ${
                                      isSaved
                                        ? "bg-deal-green-soft text-deal-green border border-deal-green/35"
                                        : "bg-surface-subtle hover:bg-berry-soft text-ink hover:text-berry border border-line"
                                    }`}
                                  >
                                    {isSaved ? (
                                      <Check weight="bold" className="w-3 h-3" />
                                    ) : (
                                      <Plus weight="bold" className="w-3 h-3" />
                                    )}
                                    <span>Sacola</span>
                                  </button>

                                  <a
                                    href={safeAffiliate}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleTrackBuyClick(product, "home_card");
                                    }}
                                    className={`flex-1 py-1.5 px-1.5 rounded-[4px] text-[10.5px] font-extrabold inline-flex items-center justify-center gap-1 transition-colors whitespace-nowrap ${
                                      isML
                                        ? "bg-[#FFE600] hover:bg-[#F2DA00] text-[#1A2138]"
                                        : "bg-[#EE4D2D] hover:bg-[#D63516] text-white"
                                    }`}
                                  >
                                    <span>{isML ? "Ver no ML" : "Shopee"}</span>
                                    <ArrowSquareOut weight="bold" className="w-3 h-3 shrink-0" />
                                  </a>
                                </div>
                              </div>
                            </div>
                          </motion.article>
                        );
                      })}
                    </AnimatePresence>
                  </motion.div>
                  )}

                  {/* Centered "Ver Mais" Marketplace CTA */}
                  <div className="mt-8 flex justify-center">
                    <motion.button
                      type="button"
                      whileHover={{ y: -3, scale: 1.02 }}
                      whileTap={{ scale: 0.97 }}
                      transition={SPRING_SNAPPY}
                      onClick={() => openCategory("todos")}
                      className="px-10 py-3 rounded-[6px] bg-white border border-line-strong hover:border-berry hover:text-berry text-ink text-[13.5px] font-extrabold shadow-xs transition-colors inline-flex items-center gap-2 cursor-pointer"
                    >
                      Ver Todos os Achadinhos com Filtros
                      <ArrowRight weight="bold" className="w-4 h-4" />
                    </motion.button>
                  </div>
                </section>

                {/* 7.5 REPEAT TRAFFIC CONVERSION BAND — WHATSAPP VIP PRICE-DROP ALERTS */}
                <motion.section
                  initial={{ opacity: 0, y: 22 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.2 }}
                  transition={{ duration: 0.48, ease: EASE_RETAIL }}
                  aria-label="Grupo VIP de alertas de queda de preço no WhatsApp"
                  className="rounded-xl overflow-hidden shadow-md border border-gold/40"
                  style={{
                    background:
                      "linear-gradient(118deg, #14192B 0%, #1E2747 58%, #EE4D2D 100%)",
                  }}
                >
                  <div className="px-5 sm:px-8 py-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5 text-white">
                    <div className="space-y-2 max-w-2xl">
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#25D366]/20 border border-[#25D366]/45 text-[#7CF6A8] text-[11px] font-extrabold uppercase tracking-wider">
                        <WhatsappLogo weight="fill" className="w-3.5 h-3.5" />
                        Alertas em tempo real · 100% gratuito
                      </span>
                      <h2 className="font-display text-2xl sm:text-[1.85rem] font-black leading-tight text-white">
                        Receba quedas de preço da Shopee e Mercado Livre antes de esgotar
                      </h2>
                      <p className="text-xs sm:text-sm text-white/85 leading-relaxed">
                        Entramos nos anúncios todos os dias e enviamos direto no seu WhatsApp apenas ofertas com desconto real, fotos verdadeiras e link oficial seguro — sem spam.
                      </p>
                    </div>

                    <div className="flex flex-col sm:flex-row lg:flex-col items-stretch sm:items-center gap-2.5 shrink-0">
                      <a
                        href={CLUB_BRAND.whatsappGroupUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-[#25D366] hover:bg-[#1EBE5D] text-[#0A2916] text-sm font-black shadow-lg transition-all active:scale-[0.98] whitespace-nowrap"
                      >
                        <WhatsappLogo weight="fill" className="w-5 h-5" />
                        <span>Entrar no Grupo VIP WhatsApp</span>
                        <ArrowSquareOut weight="bold" className="w-4 h-4" />
                      </a>
                      <span className="text-[11px] text-center text-white/80 font-medium">
                        Grupo silencioso · Só links verificados
                      </span>
                    </div>
                  </div>
                </motion.section>

                {/* 8. CURADORIA CLUBE DE ACHADINHOS — 4 PILLARS + BRAND BANNER */}
                <motion.section
                  initial={{ opacity: 0, y: 26 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.15 }}
                  transition={{ duration: 0.52, ease: EASE_RETAIL }}
                  aria-label="Por que comprar pelo Clube de Achadinhos"
                  className="bg-white rounded-lg border border-line/80 shadow-xs overflow-hidden"
                >
                  <div className="grid grid-cols-1 lg:grid-cols-12">
                    <div className="lg:col-span-7 p-5 sm:p-7 flex flex-col justify-between gap-6">
                      <div>
                        <span className="inline-flex items-center gap-1.5 text-[11.5px] font-extrabold uppercase tracking-wider text-berry">
                          <ShieldCheck weight="duotone" className="w-4.5 h-4.5" />
                          Curadoria Independente
                        </span>
                        <h2 className="mt-1.5 font-display text-[23px] sm:text-[27px] font-black tracking-tight text-ink leading-tight">
                          Ofertas reais, sem preço inflado e só de lojas verificadas
                        </h2>
                        <p className="mt-2 text-[14px] text-ink-soft max-w-[60ch]">
                          {CLUB_BRAND.tagline} Nossa equipe acompanha o histórico de preços e
                          as avaliações reais de compradores todos os dias.
                        </p>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                        {CLUB_BRAND.pillars.map((pillar, idx) => (
                          <motion.div
                            key={pillar.index}
                            initial={{ opacity: 0, y: 14 }}
                            whileInView={{ opacity: 1, y: 0 }}
                            viewport={{ once: true }}
                            transition={{
                              delay: idx * 0.06,
                              duration: 0.38,
                              ease: EASE_RETAIL,
                            }}
                            className="p-3.5 rounded-lg bg-canvas/75 border border-line/80 hover:border-berry/35 transition-colors"
                          >
                            <div className="flex items-center gap-2">
                              <span className="font-promo text-[14px] font-extrabold text-berry bg-berry-soft px-2 py-0.5 rounded">
                                {pillar.index}
                              </span>
                              <h3 className="text-[14px] font-bold text-ink">
                                {pillar.title}
                              </h3>
                            </div>
                            <p className="mt-1.5 text-[12.5px] text-ink-soft leading-relaxed">
                              {pillar.description}
                            </p>
                          </motion.div>
                        ))}
                      </div>

                      <div className="flex flex-wrap items-center gap-3">
                        <a
                          href={CLUB_BRAND.whatsappGroupUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="clube-sheen-btn px-5 py-2.5 rounded-[6px] text-[13.5px] font-extrabold inline-flex items-center gap-2"
                        >
                          <WhatsappLogo weight="fill" className="w-4.5 h-4.5" />
                          Entrar no Grupo VIP de Ofertas
                        </a>
                        <button
                          type="button"
                          onClick={() => setCouponsOpen(true)}
                          className="px-4 py-2.5 rounded-[6px] border border-berry/30 bg-berry-soft/65 text-berry hover:bg-berry-soft text-[13.5px] font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                        >
                          <Tag weight="duotone" className="w-4.5 h-4.5" />
                          Ver Cupons do Dia
                        </button>
                      </div>
                    </div>

                    <div
                      className="lg:col-span-5 relative p-5 sm:p-6 flex flex-col justify-between gap-4 text-white overflow-hidden"
                      style={{
                        background:
                          "linear-gradient(135deg, #171d34 0%, #263056 46%, #ee4d2d 100%)",
                      }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <ClubeCrownEmblem className="w-8 h-8" />
                          <div>
                            <p className="font-display text-[15px] font-black leading-none">
                              Clube de <span className="text-gold-bright">Achadinhos</span>
                            </p>
                            <p className="text-[11px] text-white/80 mt-0.5">
                              Tech · Casa · Moda · Café · Beleza
                            </p>
                          </div>
                        </div>
                        <span className="px-2.5 py-1 rounded bg-gold-bright text-gold-ink font-promo text-[12px] font-extrabold uppercase tracking-wide">
                          Seleção Diária
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-2.5">
                        {[
                          ACHADINHOS_PRODUCTS[3],
                          ACHADINHOS_PRODUCTS[10],
                          ACHADINHOS_PRODUCTS[9],
                          ACHADINHOS_PRODUCTS[5],
                        ]
                          .filter(Boolean)
                          .map((item) => (
                            <motion.button
                              key={item.id}
                              type="button"
                              whileHover={{ y: -3, scale: 1.02 }}
                              whileTap={{ scale: 0.97 }}
                              onClick={() => openProduct(item)}
                              className="group bg-white rounded-lg p-2 text-left shadow-md cursor-pointer"
                            >
                              <div className="relative aspect-[4/3] rounded overflow-hidden bg-canvas">
                                <img
                                  src={item.image}
                                  alt={item.shortTitle}
                                  className="w-full h-full object-cover group-hover:scale-106 transition-transform duration-300"
                                />
                                {item.price > 0 && item.discountPercent > 0 && (
                                  <span className="absolute top-1 right-1 px-1.5 py-0.5 rounded bg-berry text-white font-promo text-[11px] font-extrabold leading-none">
                                    -{item.discountPercent}%
                                  </span>
                                )}
                              </div>
                              <p className="mt-1.5 text-[11.5px] font-bold text-ink line-clamp-1">
                                {item.shortTitle}
                              </p>
                              <p className="text-[12.5px] font-extrabold text-berry tabular-nums">
                                {formatProductPrice(item.price, item.platform)}
                              </p>
                            </motion.button>
                          ))}
                      </div>
                    </div>
                  </div>
                </motion.section>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </main>

        {/* MARKETPLACE FOOTER */}
        <footer className="mt-10 bg-white border-t-4 border-berry text-ink">
          <div className="max-w-[1240px] mx-auto px-4 py-8 grid grid-cols-1 md:grid-cols-12 gap-8">
            <div className="md:col-span-5 space-y-3">
              <button
                type="button"
                onClick={goHome}
                className="flex items-center gap-2.5 cursor-pointer"
              >
                <ClubeCrownEmblem className="w-8.5 h-8.5" />
                <span className="font-display text-[19px] font-black text-ink">
                  Clube de <span className="text-berry">Achadinhos</span>
                </span>
              </button>
              <p className="text-[13.5px] text-ink-soft leading-relaxed max-w-[46ch]">
                Vitrine curada de ofertas da Shopee e do Mercado Livre. Todos os links
                direcionam para as lojas oficiais com compra garantida pelo marketplace.
              </p>
              <p className="text-[12px] text-ink-muted">
                Transparência de afiliados: podemos receber uma pequena comissão nas compras
                realizadas pelos links sem nenhum custo adicional para você.
              </p>
            </div>

            <div className="md:col-span-3 space-y-2.5">
              <h3 className="text-[12px] font-extrabold uppercase tracking-wider text-ink">
                Departamentos
              </h3>
              <ul className="space-y-1.5 text-[13.5px] text-ink-soft">
                {CATEGORY_TILES.slice(1, 7).map((cat) => (
                  <li key={cat.id}>
                    <button
                      type="button"
                      onClick={() => openCategory(cat.id)}
                      className="hover:text-berry transition-colors cursor-pointer"
                    >
                      {cat.label}
                    </button>
                  </li>
                ))}
              </ul>
            </div>

            <div className="md:col-span-4 space-y-2.5">
              <h3 className="text-[12px] font-extrabold uppercase tracking-wider text-ink">
                Atalhos & Comunidade
              </h3>
              <ul className="space-y-1.5 text-[13.5px] text-ink-soft">
                <li>
                  <button
                    type="button"
                    onClick={openAdmin}
                    className="hover:text-berry transition-colors cursor-pointer font-semibold"
                  >
                    Área de ADM (Cadastrar links & ver cliques)
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => setBagOpen(true)}
                    className="hover:text-berry transition-colors cursor-pointer"
                  >
                    Minha Sacola de Achadinhos ({totalBagQty})
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => setHelpOpen(true)}
                    className="hover:text-berry transition-colors cursor-pointer"
                  >
                    Como funcionam os links seguros
                  </button>
                </li>
                <li>
                  <a
                    href={CLUB_BRAND.whatsappGroupUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="hover:text-berry transition-colors"
                  >
                    Grupo VIP WhatsApp
                  </a>
                </li>
              </ul>
            </div>
          </div>

          <div className="border-t border-line bg-canvas/60">
            <div className="max-w-[1240px] mx-auto px-4 py-3.5 flex flex-col sm:flex-row items-center justify-between gap-2 text-[12px] text-ink-muted">
              <span>© {new Date().getFullYear()} Clube de Achadinhos · Curadoria independente.</span>
              <span>Preços e estoques sujeitos à alteração pelos lojistas parceiros.</span>
            </div>
          </div>
        </footer>

        {/* SAVED BAG DRAWER */}
        <SavedBagDrawer
          open={bagOpen}
          onClose={() => setBagOpen(false)}
          items={bagItems}
          onUpdateQty={handleUpdateQty}
          onRemoveItem={handleRemoveItem}
          activeCoupon={activeCoupon}
          onSelectCoupon={setActiveCoupon}
          onInspectProduct={(product) => {
            setBagOpen(false);
            openProduct(product, "bag_drawer");
          }}
          onTrackBuyClick={handleTrackBuyClick}
        />

        {/* COUPONS MODAL */}
        <CouponsModal
          open={couponsOpen}
          onClose={() => setCouponsOpen(false)}
          copiedCode={copiedCode}
          onCopyCoupon={handleCopyCoupon}
          activeCoupon={activeCoupon}
          onApplyCoupon={(coupon) => {
            setActiveCoupon(coupon);
            showToast(`Cupom ${coupon.code} aplicado à sua sacola.`);
          }}
        />

        {/* LINK IMPORTER & ROTATING ADS MODAL */}
        <LinkImporterModal
          open={importerOpen}
          onClose={() => setImporterOpen(false)}
          importedAds={importedAds}
          onPublishProduct={handlePublishImported}
          onToggleRotateAd={handleToggleRotateAd}
          onDeleteImported={handleDeleteImported}
          onInspectProduct={openProduct}
        />

        {/* HELP / TRANSPARENCY MODAL */}
        <AnimatePresence>
          {helpOpen && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setHelpOpen(false)}
              role="dialog"
              aria-modal="true"
              aria-label="Como funciona o Clube de Achadinhos"
              className="fixed inset-0 z-50 bg-ink/55 backdrop-blur-xs flex items-center justify-center p-4"
            >
              <motion.div
                initial={{ opacity: 0, scale: 0.94, y: 16 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.94, y: 12 }}
                transition={SPRING_SNAPPY}
                onClick={(e) => e.stopPropagation()}
                data-lenis-prevent
                className="w-full max-w-lg bg-white rounded-xl shadow-2xl border border-line overflow-hidden"
              >
                <div className="px-5 py-4 border-b border-line flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <ShieldCheck weight="duotone" className="w-5.5 h-5.5 text-berry" />
                    <h2 className="font-display text-[17px] font-black text-ink">
                      Como funciona o Clube de Achadinhos
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setHelpOpen(false)}
                    className="p-1 text-ink-muted hover:text-ink cursor-pointer"
                    aria-label="Fechar janela de ajuda"
                  >
                    <X weight="bold" className="w-5 h-5" />
                  </button>
                </div>
                <div className="p-5 space-y-3.5 text-[14px] text-ink-soft leading-relaxed">
                  <p>
                    <strong className="text-ink">1. Escolha seu achadinho:</strong> Navegue
                    pelas categorias, compare preços, confira o guia de tamanhos e leia as
                    avaliações reais.
                  </p>
                  <p>
                    <strong className="text-ink">2. Salve na Sacola ou abra direto:</strong> Você
                    pode adicionar vários produtos na sacola para comprar depois — cada item fica
                    com o botão oficial de compra ao lado.
                  </p>
                  <p>
                    <strong className="text-ink">3. Finalize com segurança na loja:</strong> Ao
                    clicar na foto ou no botão de compra, você vai direto para o anúncio oficial na
                    Shopee ou no Mercado Livre para calcular o frete do seu CEP e concluir o pedido
                    com toda garantia da plataforma.
                  </p>
                </div>
                <div className="px-5 py-3.5 bg-canvas/70 border-t border-line flex justify-end">
                  <button
                    type="button"
                    onClick={() => setHelpOpen(false)}
                    className="px-5 py-2 rounded-[6px] bg-berry hover:bg-berry-dark text-white text-[13.5px] font-bold cursor-pointer"
                  >
                    Entendi
                  </button>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* LIVE MOTION POP-UP DE OFERTAS E DESCONTOS NO AR */}
        <LiveDealMotionPopup
          products={allProducts}
          enabled={
            (activeView.type === "home" || activeView.type === "category") &&
            !bagOpen &&
            !couponsOpen &&
            !helpOpen &&
            !importerOpen &&
            !toastMessage
          }
          liveTick={liveSoldTick}
          onOpenProduct={(prod) => openProduct(prod, "hero_banner")}
        />

        {/* FLOATING TOAST FEEDBACK */}
        <AnimatePresence>
          {toastMessage && (
            <motion.div
              initial={{ opacity: 0, y: 24, scale: 0.94 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 14, scale: 0.94 }}
              transition={SPRING_SNAPPY}
              className="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-lg bg-ink text-white text-[13.5px] font-semibold shadow-2xl border border-white/10 flex items-center gap-2 max-w-[92vw]"
              role="status"
              aria-live="polite"
            >
              <CheckCircle weight="fill" className="w-4.5 h-4.5 text-gold-bright shrink-0" />
              <span>{toastMessage}</span>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      </MotionConfig>
    </IconContext.Provider>
  );
}
