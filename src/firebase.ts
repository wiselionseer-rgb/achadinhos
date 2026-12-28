import { initializeApp } from "firebase/app";
import {
  GoogleAuthProvider,
  getAuth,
  signInWithPopup,
  signOut,
  type User,
} from "firebase/auth";
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getFirestore,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Timestamp,
  type Unsubscribe,
} from "firebase/firestore";
import firebaseConfig from "../firebase-applet-config.json";
import {
  CATEGORY_TILES,
  type AchadinhoProduct,
  type CategoryId,
  type StorePlatform,
} from "./data/achadinhosCatalog";

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

export const ADMIN_EMAIL = "lucasdanieltrader@gmail.com";

export function isAuthorizedAdmin(user: User | null): boolean {
  if (!user) return false;
  return (
    user.emailVerified === true &&
    (user.email || "").toLowerCase() === ADMIN_EMAIL.toLowerCase()
  );
}

export async function signInAdminWithGoogle(): Promise<User> {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });
  const cred = await signInWithPopup(auth, provider);
  return cred.user;
}

export async function signOutAdmin(): Promise<void> {
  await signOut(auth);
}

// ==================== SERVER-VERIFIED ADM SESSION BRIDGE (IN-MEMORY ONLY) ====================

let activeAdminSessionToken: string | null = null;
const serverCatalogListeners = new Set<() => void>();

export function setActiveAdminSessionToken(token: string | null): void {
  activeAdminSessionToken = token && token.trim() ? token.trim() : null;
}

export function buildAdminAuthHeaders(token: string): Record<string, string> {
  return {
    Authorization: `Bearer ${token}`,
    "X-Admin-Token": token,
  };
}

export function subscribeServerCatalogChanges(listener: () => void): () => void {
  serverCatalogListeners.add(listener);
  return () => {
    serverCatalogListeners.delete(listener);
  };
}

export function notifyServerCatalogChanged(): void {
  serverCatalogListeners.forEach((listener) => {
    try {
      listener();
    } catch {
      // Ignore individual listener failures
    }
  });
}

// ==================== CONNECTION CHECK ====================

async function testConnection() {
  try {
    await getDocFromServer(doc(db, "test", "connection"));
  } catch (error) {
    if (
      error instanceof Error &&
      error.message.includes("the client is offline")
    ) {
      console.error("Please check your Firebase configuration.");
    }
  }
}
testConnection();

// ==================== STRUCTURED ERROR HANDLING ====================

export enum OperationType {
  CREATE = "create",
  UPDATE = "update",
  DELETE = "delete",
  LIST = "list",
  GET = "get",
  WRITE = "write",
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error("Firestore Error: ", JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

// ==================== TYPES & PAYLOAD SANITIZERS ====================

export type ClickEventType = "view" | "buy_click" | "bag_add";
export type ClickSource =
  | "home_card"
  | "product_page"
  | "product_photo"
  | "bag_drawer"
  | "category_grid"
  | "hero_banner"
  | "search_number";

export interface StoredClickEvent {
  id: string;
  productId: string;
  productNumber: number;
  productTitle: string;
  platform: StorePlatform;
  category: Exclude<CategoryId, "todos">;
  eventType: ClickEventType;
  source: ClickSource;
  createdAtMs: number;
}

export interface FirestoreAdminProduct extends AchadinhoProduct {
  rotateAsAd: boolean;
  adHeadline: string;
  active: boolean;
  isFirestoreDoc: true;
  createdBy: string;
  createdAtMs: number;
  updatedAtMs: number;
}

const VALID_CATEGORIES: ReadonlyArray<Exclude<CategoryId, "todos">> = [
  "roupas",
  "beleza",
  "casa",
  "tech",
  "cozinha",
  "moda",
  "organizacao",
];

function sanitizeCategory(val: string): Exclude<CategoryId, "todos"> {
  return VALID_CATEGORIES.includes(val as Exclude<CategoryId, "todos">)
    ? (val as Exclude<CategoryId, "todos">)
    : "casa";
}

function sanitizePlatform(val: string): StorePlatform {
  return val === "Mercado Livre" ? "Mercado Livre" : "Shopee";
}

function sanitizeStoreBadge(
  val: string
): "Loja Oficial" | "Indicado" | "Verificado" {
  if (val === "Loja Oficial" || val === "Indicado" || val === "Verificado") {
    return val;
  }
  return "Indicado";
}

export function toSafeSlug(raw: string, productNumber: number): string {
  const base = raw
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 140);
  const combined = base.length >= 2 ? `${base}-${productNumber}` : `produto-${productNumber}`;
  return combined.slice(0, 160).replace(/[^a-z0-9-]/g, "");
}

function sanitizeDocId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 128);
  return cleaned.length >= 1 ? cleaned : `prod-${Date.now()}`;
}

function clampString(val: string, minLen: number, maxLen: number, fallback: string): string {
  const trimmed = (val || "").trim();
  if (trimmed.length < minLen) return fallback.slice(0, maxLen);
  return trimmed.slice(0, maxLen);
}

function timestampToMs(ts: unknown): number {
  if (typeof ts === "number" && Number.isFinite(ts) && ts > 0) {
    return ts;
  }
  if (ts && typeof ts === "object" && "toMillis" in ts) {
    return (ts as Timestamp).toMillis();
  }
  return Date.now();
}

function mapDocToProduct(id: string, data: Record<string, unknown>): FirestoreAdminProduct {
  const category = sanitizeCategory(String(data.category || "casa"));
  const platform = sanitizePlatform(String(data.platform || "Shopee"));
  const catMeta = CATEGORY_TILES.find((c) => c.id === category);
  const title = String(data.title || "Achadinho Selecionado");
  const shortTitle = String(data.shortTitle || title.slice(0, 42));
  const rawPrice = Number(data.price);
  const price = Number.isFinite(rawPrice) && rawPrice > 0 ? Number(rawPrice.toFixed(2)) : 0;
  const rawOrig = Number(data.originalPrice);
  const originalPrice =
    price > 0 && Number.isFinite(rawOrig) && rawOrig > price
      ? Number(rawOrig.toFixed(2))
      : price;
  const discountPercent =
    price > 0 && originalPrice > price
      ? Math.max(0, Math.min(99, Math.round(((originalPrice - price) / originalPrice) * 100)))
      : 0;
  const storeName = String(data.storeName || "Loja Parceira");
  const storeBadge = sanitizeStoreBadge(String(data.storeBadge || "Indicado"));
  const image = String(data.image || "");
  const rawGallery = Array.isArray(data.gallery)
    ? data.gallery.filter((x): x is string => typeof x === "string" && x.length > 0)
    : [];
  const gallery = rawGallery.length > 0 ? rawGallery : image ? [image] : [];
  const productNumber = Math.max(1, Math.floor(Number(data.productNumber) || 1));

  return {
    id,
    productNumber,
    slug: String(data.slug || toSafeSlug(title, productNumber)),
    title,
    shortTitle,
    category,
    categoryLabel: String(data.categoryLabel || catMeta?.label || "Ofertas"),
    subcategoryLabel: String(
      data.subcategoryLabel || catMeta?.subcategories?.[0] || "Destaque"
    ),
    image,
    gallery,
    videoUrl: typeof data.videoUrl === "string" && data.videoUrl ? data.videoUrl : undefined,
    hasMarketplaceVideo: Boolean(data.hasMarketplaceVideo),
    price,
    originalPrice,
    discountPercent,
    installmentsCount: price >= 60 ? 6 : 3,
    pixNote: platform === "Mercado Livre" ? "no Mercado Livre" : "na Shopee",
    platform,
    storeName,
    storeSlug:
      storeName
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "") || "loja-verificada",
    storeBadge,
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
    soldLabel: "Oferta ativa",
    soldCount: 2400,
    favoritesCount: 1450,
    flashStockPercent: 56 + ((productNumber * 17 + 11) % 34),
    isFlashDeal: Boolean(data.isFlashDeal),
    isTopPick: Boolean(data.rotateAsAd || data.isFlashDeal),
    rankLabel: `#${String(productNumber).padStart(3, "0")}`,
    freeShipping: Boolean(data.freeShipping),
    isFullDelivery: Boolean(data.isFullDelivery),
    shippingVerified: Boolean(data.shippingVerified),
    shippingOrigin: "Consulte origem no anúncio",
    shippingState: "Brasil",
    variants: ["Padrão da Oferta"],
    curatorNote: String(
      data.curatorNote ||
        "Oferta selecionada na curadoria Clube de Achadinhos com link direto para a loja oficial."
    ),
    descriptionLines: [
      `${title} — produto #${String(productNumber).padStart(3, "0")} publicado na curadoria Clube de Achadinhos.`,
      `Clique no botão de compra para abrir o anúncio oficial ${
        platform === "Mercado Livre" ? "no Mercado Livre" : "na Shopee"
      } e conferir frete, prazo e variações.`,
    ],
    highlights: [
      `Código de busca rápida: #${String(productNumber).padStart(3, "0")}`,
      `Link direto oficial ${platform} validado`,
      `Frete e prazo calculados direto ${
        platform === "Mercado Livre" ? "no Mercado Livre" : "na Shopee"
      } pelo seu CEP`,
    ],
    reviews: [
      {
        id: `rev-${id}`,
        author: "cliente.verificado",
        rating: 5,
        date: "Recente",
        variant: "Padrão da Oferta",
        comment: "Achei super rápido pelo número do produto e comprei direto no anúncio oficial.",
      },
    ],
    affiliateUrl: String(data.affiliateUrl || "https://shopee.com.br"),
    rotateAsAd: Boolean(data.rotateAsAd),
    adHeadline: String(data.adHeadline || "Oferta Destaque Hoje"),
    active: data.active !== false,
    isFirestoreDoc: true,
    createdBy: String(data.createdBy || ""),
    createdAtMs: timestampToMs(data.createdAtMs ?? data.createdAt),
    updatedAtMs: timestampToMs(data.updatedAtMs ?? data.updatedAt),
  };
}

function mapRawClickEvent(data: Record<string, unknown>): StoredClickEvent {
  return {
    id: String(data.id || `evt_${Date.now()}`),
    productId: String(data.productId || ""),
    productNumber: Math.max(1, Math.floor(Number(data.productNumber) || 1)),
    productTitle: String(data.productTitle || "Produto"),
    platform: sanitizePlatform(String(data.platform || "Shopee")),
    category: sanitizeCategory(String(data.category || "casa")),
    eventType: (["view", "buy_click", "bag_add"].includes(String(data.eventType))
      ? data.eventType
      : "view") as ClickEventType,
    source: String(data.source || "home_card") as ClickSource,
    createdAtMs: timestampToMs(data.createdAtMs ?? data.createdAt),
  };
}

export async function fetchPublicServerCatalog(): Promise<{
  products: FirestoreAdminProduct[];
  deletedIds: string[];
}> {
  const res = await fetch("/api/catalog/custom", { cache: "no-store" });
  if (!res.ok) {
    return { products: [], deletedIds: [] };
  }
  const data = (await res.json().catch(() => ({}))) as {
    products?: Array<Record<string, unknown>>;
    deletedIds?: string[];
  };
  const products = Array.isArray(data.products)
    ? data.products
        .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === "object"))
        .map((item) => mapDocToProduct(String(item.id || ""), item))
        .filter((item) => item.id.length > 0)
    : [];
  const deletedIds = Array.isArray(data.deletedIds)
    ? data.deletedIds.filter((id): id is string => typeof id === "string" && id.length > 0)
    : [];
  return { products, deletedIds };
}

export async function fetchAdminServerWorkspace(token: string): Promise<{
  products: FirestoreAdminProduct[];
  deletedIds: string[];
  clickEvents: StoredClickEvent[];
}> {
  const res = await fetch("/api/admin/catalog", {
    headers: buildAdminAuthHeaders(token),
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error("Sessão administrativa expirada ou inválida.");
  }
  const data = (await res.json().catch(() => ({}))) as {
    products?: Array<Record<string, unknown>>;
    deletedIds?: string[];
    clickEvents?: Array<Record<string, unknown>>;
  };
  const products = Array.isArray(data.products)
    ? data.products
        .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === "object"))
        .map((item) => mapDocToProduct(String(item.id || ""), item))
        .filter((item) => item.id.length > 0)
    : [];
  const deletedIds = Array.isArray(data.deletedIds)
    ? data.deletedIds.filter((id): id is string => typeof id === "string" && id.length > 0)
    : [];
  const clickEvents = Array.isArray(data.clickEvents)
    ? data.clickEvents
        .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === "object"))
        .map((item) => mapRawClickEvent(item))
    : [];
  return { products, deletedIds, clickEvents };
}

// ==================== SUBSCRIPTIONS ====================

export function subscribePublicProducts(
  onUpdate: (products: FirestoreAdminProduct[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = "products";
  const q = query(collection(db, path), where("active", "==", true));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => mapDocToProduct(d.id, d.data() as Record<string, unknown>))
        .sort((a, b) => a.productNumber - b.productNumber);
      onUpdate(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (e) {
        onError?.(e as Error);
      }
    }
  );
}

export function subscribeAllProductsForAdmin(
  onUpdate: (products: FirestoreAdminProduct[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = "products";
  const q = query(collection(db, path), orderBy("productNumber", "asc"));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) =>
        mapDocToProduct(d.id, d.data() as Record<string, unknown>)
      );
      onUpdate(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (e) {
        onError?.(e as Error);
      }
    }
  );
}

export function subscribeClickEventsForAdmin(
  onUpdate: (events: StoredClickEvent[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = "click_events";
  const q = query(
    collection(db, path),
    orderBy("createdAt", "desc"),
    limit(500)
  );
  return onSnapshot(
    q,
    (snap) => {
      const events: StoredClickEvent[] = snap.docs.map((d) => {
        const data = d.data() as Record<string, unknown>;
        return {
          id: d.id,
          productId: String(data.productId || ""),
          productNumber: Math.max(1, Math.floor(Number(data.productNumber) || 1)),
          productTitle: String(data.productTitle || "Produto"),
          platform: sanitizePlatform(String(data.platform || "Shopee")),
          category: sanitizeCategory(String(data.category || "casa")),
          eventType: (["view", "buy_click", "bag_add"].includes(String(data.eventType))
            ? data.eventType
            : "view") as ClickEventType,
          source: String(data.source || "home_card") as ClickSource,
          createdAtMs: timestampToMs(data.createdAt),
        };
      });
      onUpdate(events);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (e) {
        onError?.(e as Error);
      }
    }
  );
}

// ==================== MUTATIONS ====================

export interface SaveProductInput {
  id?: string;
  productNumber: number;
  title: string;
  shortTitle?: string;
  category: Exclude<CategoryId, "todos">;
  subcategoryLabel?: string;
  platform: StorePlatform;
  affiliateUrl: string;
  image: string;
  gallery: string[];
  videoUrl?: string;
  hasMarketplaceVideo: boolean;
  price: number;
  originalPrice: number;
  storeName: string;
  storeBadge?: "Loja Oficial" | "Indicado" | "Verificado";
  freeShipping: boolean;
  isFullDelivery: boolean;
  shippingVerified: boolean;
  rotateAsAd: boolean;
  isFlashDeal: boolean;
  adHeadline?: string;
  curatorNote?: string;
  active?: boolean;
}

export async function saveAdminProduct(input: SaveProductInput): Promise<string> {
  const currentUser = auth.currentUser;
  const hasServerSession = Boolean(activeAdminSessionToken);
  const hasFirebaseAdmin = isAuthorizedAdmin(currentUser);

  if (!hasServerSession && !hasFirebaseAdmin) {
    throw new Error("Sessão administrativa necessária. Faça login na Área ADM.");
  }

  const docId = sanitizeDocId(input.id || `prod-${Date.now()}`);
  const productNumber = Math.max(
    1,
    Math.min(999999, Math.floor(Number(input.productNumber) || 1))
  );
  const title = clampString(input.title, 2, 240, "Achadinho Selecionado");
  const shortTitle = clampString(
    input.shortTitle || (title.length > 42 ? `${title.slice(0, 41).trim()}…` : title),
    2,
    100,
    title.slice(0, 40)
  );
  const category = sanitizeCategory(input.category);
  const catMeta = CATEGORY_TILES.find((c) => c.id === category);
  const categoryLabel = clampString(catMeta?.label || "Ofertas", 2, 60, "Ofertas");
  const subcategoryLabel = clampString(
    input.subcategoryLabel || catMeta?.subcategories?.[0] || "Destaque",
    2,
    80,
    "Destaque"
  );
  const platform = sanitizePlatform(input.platform);
  const safeAffiliate = /^https:\/\//i.test((input.affiliateUrl || "").trim())
    ? input.affiliateUrl.trim().slice(0, 2048)
    : platform === "Mercado Livre"
    ? "https://www.mercadolivre.com.br"
    : "https://shopee.com.br";

  const safeImage = clampString(input.image, 1, 200000, "/favicon.svg");
  const safeGallery = (input.gallery || [])
    .filter((item) => typeof item === "string" && item.length >= 1 && item.length <= 200000)
    .slice(0, 6);
  if (safeGallery.length === 0) {
    safeGallery.push(safeImage);
  } else if (!safeGallery.includes(safeImage)) {
    safeGallery.unshift(safeImage);
    if (safeGallery.length > 6) safeGallery.pop();
  }

  const rawPrice = Number(input.price);
  const price =
    Number.isFinite(rawPrice) && rawPrice > 0
      ? Math.min(500000, Number(rawPrice.toFixed(2)))
      : 0;
  const rawOriginal = Number(input.originalPrice);
  const originalPrice =
    price > 0 && Number.isFinite(rawOriginal) && rawOriginal > price
      ? Math.min(500000, Number(rawOriginal.toFixed(2)))
      : price;
  const discountPercent =
    price > 0 && originalPrice > price
      ? Math.max(0, Math.min(99, Math.round(((originalPrice - price) / originalPrice) * 100)))
      : 0;
  const storeName = clampString(
    input.storeName,
    1,
    120,
    platform === "Mercado Livre" ? "Loja Oficial ML" : "Vendedor Indicado Shopee"
  );
  const storeBadge = sanitizeStoreBadge(
    input.storeBadge || (platform === "Mercado Livre" ? "Loja Oficial" : "Indicado")
  );
  const safeVideo =
    input.videoUrl && /^https:\/\//i.test(input.videoUrl.trim())
      ? input.videoUrl.trim().slice(0, 2048)
      : "";

  const sanitizedFields = {
    productNumber,
    slug: toSafeSlug(title, productNumber),
    title,
    shortTitle,
    category,
    categoryLabel,
    subcategoryLabel,
    platform,
    affiliateUrl: safeAffiliate,
    image: safeImage,
    gallery: safeGallery,
    ...(safeVideo ? { videoUrl: safeVideo } : {}),
    hasMarketplaceVideo: Boolean(input.hasMarketplaceVideo || safeVideo),
    price: Number(price.toFixed(2)),
    originalPrice: Number(originalPrice.toFixed(2)),
    discountPercent,
    storeName,
    storeBadge,
    freeShipping: Boolean(input.freeShipping),
    isFullDelivery: Boolean(input.isFullDelivery),
    shippingVerified: Boolean(input.shippingVerified),
    rotateAsAd: Boolean(input.rotateAsAd),
    isFlashDeal: Boolean(input.isFlashDeal),
    adHeadline: (input.adHeadline || "Oferta Destaque Hoje").trim().slice(0, 120),
    curatorNote: (
      input.curatorNote ||
      "Link verificado na Área ADM do Clube de Achadinhos com compra direta na loja oficial."
    )
      .trim()
      .slice(0, 600),
    active: input.active !== false,
  };

  let savedToServer = false;
  if (hasServerSession && activeAdminSessionToken) {
    const res = await fetch("/api/admin/catalog/save", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...buildAdminAuthHeaders(activeAdminSessionToken),
      },
      body: JSON.stringify({
        id: docId,
        ...sanitizedFields,
      }),
    });
    const data = (await res.json().catch(() => ({}))) as { error?: string; id?: string };
    if (!res.ok) {
      throw new Error(data.error || "Não foi possível salvar o produto no servidor.");
    }
    savedToServer = true;
    notifyServerCatalogChanged();
  }

  // Optional Firestore mirror when a Firebase admin session is also active
  if (hasFirebaseAdmin && currentUser) {
    const docPath = `products/${docId}`;
    const docRef = doc(db, "products", docId);
    const firestorePayload = {
      ...sanitizedFields,
      updatedAt: serverTimestamp(),
    };
    try {
      const existingSnap = await getDoc(docRef);
      if (existingSnap.exists()) {
        await updateDoc(docRef, firestorePayload);
      } else {
        await setDoc(docRef, {
          ...firestorePayload,
          createdBy: currentUser.uid,
          createdAt: serverTimestamp(),
        });
      }
    } catch (error) {
      if (!savedToServer) {
        handleFirestoreError(error, OperationType.WRITE, docPath);
      }
    }
  }

  return docId;
}

export async function deleteAdminProduct(productId: string): Promise<void> {
  const docId = sanitizeDocId(productId);
  const hasServerSession = Boolean(activeAdminSessionToken);
  const hasFirebaseAdmin = isAuthorizedAdmin(auth.currentUser);

  if (!hasServerSession && !hasFirebaseAdmin) {
    throw new Error("Sessão administrativa necessária. Faça login na Área ADM.");
  }

  let deletedOnServer = false;
  if (hasServerSession && activeAdminSessionToken) {
    const res = await fetch(`/api/admin/catalog/${encodeURIComponent(docId)}`, {
      method: "DELETE",
      headers: buildAdminAuthHeaders(activeAdminSessionToken),
    });
    if (!res.ok) {
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(data.error || "Não foi possível excluir o produto.");
    }
    deletedOnServer = true;
    notifyServerCatalogChanged();
  }

  if (hasFirebaseAdmin) {
    const docPath = `products/${docId}`;
    try {
      await deleteDoc(doc(db, "products", docId));
    } catch (error) {
      if (!deletedOnServer) {
        handleFirestoreError(error, OperationType.DELETE, docPath);
      }
    }
  }
}

export async function deleteClickEvent(eventId: string): Promise<void> {
  const docId = sanitizeDocId(eventId);
  const hasServerSession = Boolean(activeAdminSessionToken);
  const hasFirebaseAdmin = isAuthorizedAdmin(auth.currentUser);

  if (!hasServerSession && !hasFirebaseAdmin) {
    throw new Error("Sessão administrativa necessária.");
  }

  let deletedOnServer = false;
  if (hasServerSession && activeAdminSessionToken) {
    const res = await fetch(`/api/admin/clicks/${encodeURIComponent(docId)}`, {
      method: "DELETE",
      headers: buildAdminAuthHeaders(activeAdminSessionToken),
    });
    if (!res.ok) {
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(data.error || "Não foi possível remover o clique.");
    }
    deletedOnServer = true;
    notifyServerCatalogChanged();
  }

  if (hasFirebaseAdmin) {
    const docPath = `click_events/${docId}`;
    try {
      await deleteDoc(doc(db, "click_events", docId));
    } catch (error) {
      if (!deletedOnServer) {
        handleFirestoreError(error, OperationType.DELETE, docPath);
      }
    }
  }
}

export async function trackProductClick(params: {
  product: AchadinhoProduct;
  eventType: ClickEventType;
  source: ClickSource;
}): Promise<void> {
  const { product, eventType, source } = params;
  const eventId = `evt_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const docPath = `click_events/${eventId}`;

  const baseEvent = {
    productId: sanitizeDocId(product.id),
    productNumber: Math.max(
      1,
      Math.min(999999, Math.floor(Number(product.productNumber) || 1))
    ),
    productTitle: clampString(product.title, 1, 240, "Produto"),
    platform: sanitizePlatform(product.platform),
    category: sanitizeCategory(product.category),
    eventType,
    source,
  };

  // Persist click on server store so ADM analytics work without Google Auth
  fetch("/api/clicks", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ id: eventId, ...baseEvent }),
  }).catch(() => {});

  const payload = {
    ...baseEvent,
    createdAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, "click_events", eventId), payload);
  } catch (error) {
    // Log structured error context without crashing storefront click navigation
    const errInfo: FirestoreErrorInfo = {
      error: error instanceof Error ? error.message : String(error),
      authInfo: {
        userId: auth.currentUser?.uid,
        email: auth.currentUser?.email,
        emailVerified: auth.currentUser?.emailVerified,
        isAnonymous: auth.currentUser?.isAnonymous,
        tenantId: auth.currentUser?.tenantId,
        providerInfo:
          auth.currentUser?.providerData?.map((p) => ({
            providerId: p.providerId,
            email: p.email,
          })) || [],
      },
      operationType: OperationType.CREATE,
      path: docPath,
    };
    console.error("Firestore Click Tracking Error: ", JSON.stringify(errInfo));
  }
}
