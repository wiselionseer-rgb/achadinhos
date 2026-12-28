import React, { useMemo, useRef, useState } from "react";
import {
  ArrowSquareOut,
  ArrowsClockwise,
  Check,
  CheckCircle,
  ClipboardText,
  FileCsv,
  Lightning,
  Sparkle,
  UploadSimple,
  WarningCircle,
} from "@phosphor-icons/react";
import {
  type AchadinhoProduct,
  formatBRL,
  formatProductNumber,
} from "../data/achadinhosCatalog";
import {
  saveAdminProduct,
  type FirestoreAdminProduct,
} from "../firebase";

interface PriceSyncCenterProps {
  allProducts: AchadinhoProduct[];
  firestoreById: Map<string, FirestoreAdminProduct>;
  onInspectProduct: (product: AchadinhoProduct) => void;
  onShowToast: (msg: string) => void;
}

type AutoRowState =
  | { status: "idle" }
  | { status: "checking" }
  | {
      status: "updated";
      oldPrice: number;
      newPrice: number;
      source: string;
    }
  | { status: "unchanged"; price: number; source: string }
  | { status: "blocked"; reason: string };

interface CsvMatchedUpdate {
  product: AchadinhoProduct;
  newPrice: number;
  newOriginalPrice: number;
  matchedBy: "ID do anúncio" | "Nome do produto";
  selected: boolean;
}

interface ParsedBatchDraft {
  price: number | null;
  originalPrice: number | null;
}

function isSafeHttpsUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === "https:";
  } catch {
    return false;
  }
}

function extractMarketplaceItemId(url: string): string | null {
  if (!url) return null;
  const shopeeMatch =
    url.match(/-i\.\d+\.(\d{5,20})/) || url.match(/\/product\/\d+\/(\d{5,20})/);
  if (shopeeMatch) return shopeeMatch[1];
  const mlMatch = url.match(/MLB-?(\d{6,15})/i);
  if (mlMatch) return `MLB${mlMatch[1]}`;
  return null;
}

function normalizeTokens(text: string): string[] {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 3);
}

/**
 * Parses either a plain number ("643,08" / "643.08") OR raw pasted text copied
 * straight from a Shopee / Mercado Livre page (e.g. "R$643,08 - R$735,08").
 */
function parseSmartPriceText(raw: string): ParsedBatchDraft {
  const cleaned = raw.trim();
  if (!cleaned) return { price: null, originalPrice: null };

  // Look for explicit Brazilian currency occurrences first ("R$ 1.234,56" or "R$643,08")
  const brlMatches = Array.from(
    cleaned.matchAll(/R\$\s*(\d{1,3}(?:\.\d{3})*(?:,\d{1,2})|\d+(?:[.,]\d{1,2})?)/gi)
  )
    .map((m) => {
      const token = m[1];
      if (token.includes(",")) {
        return Number(token.replace(/\./g, "").replace(",", "."));
      }
      return Number(token);
    })
    .filter((n) => Number.isFinite(n) && n >= 1 && n < 500000);

  if (brlMatches.length > 0) {
    const uniqueSorted = [...new Set(brlMatches.map((n) => Number(n.toFixed(2))))].sort(
      (a, b) => a - b
    );
    return {
      price: uniqueSorted[0],
      originalPrice:
        uniqueSorted.length > 1 && uniqueSorted[uniqueSorted.length - 1] > uniqueSorted[0]
          ? uniqueSorted[uniqueSorted.length - 1]
          : null,
    };
  }

  // Fallback for direct numeric typing like "643,08" or "1.299,90" or "643.08"
  const numericOnly = cleaned.replace(/[^\d.,]/g, "");
  if (!numericOnly) return { price: null, originalPrice: null };

  let num: number;
  if (numericOnly.includes(",") && numericOnly.includes(".")) {
    // Brazilian format: 1.234,56
    num = Number(numericOnly.replace(/\./g, "").replace(",", "."));
  } else if (numericOnly.includes(",")) {
    num = Number(numericOnly.replace(",", "."));
  } else {
    num = Number(numericOnly);
  }

  if (!Number.isFinite(num) || num <= 0 || num >= 500000) {
    return { price: null, originalPrice: null };
  }
  return { price: Number(num.toFixed(2)), originalPrice: null };
}

function parseCsvNumber(raw: string | undefined): number | null {
  if (!raw) return null;
  const trimmed = raw.trim().replace(/^["']|["']$/g, "");
  if (!trimmed) return null;
  const parsed = parseSmartPriceText(trimmed);
  return parsed.price;
}

/** RFC-4180 aware CSV parser supporting comma, semicolon, or tab delimiters */
function parseCsvRows(text: string): string[][] {
  const clean = text.replace(/^\uFEFF/, "");
  const firstLine = clean.split(/\r?\n/)[0] || "";
  const commaCount = (firstLine.match(/,/g) || []).length;
  const semiCount = (firstLine.match(/;/g) || []).length;
  const tabCount = (firstLine.match(/\t/g) || []).length;
  const delimiter =
    tabCount > commaCount && tabCount > semiCount
      ? "\t"
      : semiCount > commaCount
      ? ";"
      : ",";

  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    const next = clean[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(field);
      field = "";
    } else if (ch === "\n") {
      row.push(field);
      if (row.some((cell) => cell.trim() !== "")) {
        rows.push(row);
      }
      row = [];
      field = "";
    } else if (ch !== "\r") {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    if (row.some((cell) => cell.trim() !== "")) {
      rows.push(row);
    }
  }

  return rows;
}

export function PriceSyncCenter({
  allProducts,
  firestoreById,
  onInspectProduct,
  onShowToast,
}: PriceSyncCenterProps) {
  // 1. Automatic Batch Scanner State
  const [isScanningAll, setIsScanningAll] = useState(false);
  const [scanCurrentIndex, setScanCurrentIndex] = useState(0);
  const [scanSummary, setScanSummary] = useState<{
    checked: number;
    updated: number;
    unchanged: number;
    blocked: number;
    quotaExceeded: boolean;
    shopeeApiActive: boolean;
  } | null>(null);
  const [autoRowStates, setAutoRowStates] = useState<Record<string, AutoRowState>>({});
  const cancelScanRef = useRef(false);

  // 2. Shopee CSV Feed Importer State
  const [csvFileName, setCsvFileName] = useState<string | null>(null);
  const [csvTotalRows, setCsvTotalRows] = useState(0);
  const [csvMatches, setCsvMatches] = useState<CsvMatchedUpdate[]>([]);
  const [csvError, setCsvError] = useState<string | null>(null);
  const [isApplyingCsv, setIsApplyingCsv] = useState(false);

  // 3. Guided Link-by-Link Smart Paste Queue State
  const [queueFilter, setQueueFilter] = useState<"all" | "missing" | "Shopee" | "Mercado Livre">(
    "all"
  );
  const [queueInputs, setQueueInputs] = useState<Record<string, string>>({});
  const [openedLinks, setOpenedLinks] = useState<Record<string, boolean>>({});
  const [isSavingQueue, setIsSavingQueue] = useState(false);

  const sortedProducts = useMemo(
    () => [...allProducts].sort((a, b) => a.productNumber - b.productNumber),
    [allProducts]
  );

  const missingPriceCount = useMemo(
    () => sortedProducts.filter((p) => p.price <= 0).length,
    [sortedProducts]
  );

  const filteredQueueProducts = useMemo(() => {
    return sortedProducts.filter((p) => {
      if (queueFilter === "missing") return p.price <= 0;
      if (queueFilter === "Shopee") return p.platform === "Shopee";
      if (queueFilter === "Mercado Livre") return p.platform === "Mercado Livre";
      return true;
    });
  }, [sortedProducts, queueFilter]);

  const parsedQueueChanges = useMemo(() => {
    const changes: Array<{
      product: AchadinhoProduct;
      newPrice: number;
      newOriginalPrice: number;
    }> = [];

    for (const prod of sortedProducts) {
      const raw = queueInputs[prod.id];
      if (!raw || !raw.trim()) continue;
      const parsed = parseSmartPriceText(raw);
      if (!parsed.price) continue;
      const nextOrig =
        parsed.originalPrice && parsed.originalPrice > parsed.price
          ? parsed.originalPrice
          : prod.originalPrice > parsed.price
          ? prod.originalPrice
          : parsed.price;
      changes.push({
        product: prod,
        newPrice: parsed.price,
        newOriginalPrice: nextOrig,
      });
    }
    return changes;
  }, [sortedProducts, queueInputs]);

  const persistProductPrice = async (
    prod: AchadinhoProduct,
    nextPrice: number,
    nextOriginalPrice: number,
    storeNameOverride?: string | null
  ) => {
    const fsDoc = firestoreById.get(prod.id);
    const cleanPrice = Number(nextPrice.toFixed(2));
    const cleanOrig =
      nextOriginalPrice > cleanPrice ? Number(nextOriginalPrice.toFixed(2)) : cleanPrice;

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
      price: cleanPrice,
      originalPrice: cleanOrig,
      storeName: storeNameOverride || prod.storeName,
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
  };

  // ==================== HANDLER 1: 1-CLICK AUTOMATIC LINK SCAN ====================

  const handleRunAutomaticScan = async () => {
    if (isScanningAll || sortedProducts.length === 0) return;
    cancelScanRef.current = false;
    setIsScanningAll(true);
    setScanCurrentIndex(0);
    setScanSummary(null);
    setAutoRowStates({});

    let checked = 0;
    let updated = 0;
    let unchanged = 0;
    let blocked = 0;
    let quotaExceeded = false;
    let shopeeApiActive = false;
    let consecutiveQuotaBlocks = 0;

    try {
      for (let i = 0; i < sortedProducts.length; i++) {
        if (cancelScanRef.current) break;
        const prod = sortedProducts[i];
        setScanCurrentIndex(i + 1);
        setAutoRowStates((prev) => ({ ...prev, [prod.id]: { status: "checking" } }));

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
          checked += 1;

          if (data?.shopeeApiActive) shopeeApiActive = true;
          if (data?.quotaExceeded) quotaExceeded = true;

          if (res.ok && data?.synced && typeof data.price === "number" && data.price > 0) {
            consecutiveQuotaBlocks = 0;
            const nextPrice = Number(data.price.toFixed(2));
            const nextOrig =
              typeof data.originalPrice === "number" && data.originalPrice > nextPrice
                ? Number(data.originalPrice.toFixed(2))
                : nextPrice;

            if (
              Math.abs(nextPrice - prod.price) >= 0.01 ||
              Math.abs(nextOrig - prod.originalPrice) >= 0.01
            ) {
              await persistProductPrice(prod, nextPrice, nextOrig, data.storeName);
              updated += 1;
              setAutoRowStates((prev) => ({
                ...prev,
                [prod.id]: {
                  status: "updated",
                  oldPrice: prod.price,
                  newPrice: nextPrice,
                  source: data.priceSource || "anúncio",
                },
              }));
            } else {
              unchanged += 1;
              setAutoRowStates((prev) => ({
                ...prev,
                [prod.id]: {
                  status: "unchanged",
                  price: nextPrice,
                  source: data.priceSource || "anúncio",
                },
              }));
            }
          } else {
            blocked += 1;
            const reason = data?.quotaExceeded
              ? "Shopee bloqueou leitura direta + busca atingiu limite da chave gratuita"
              : "Plataforma bloqueou leitura aberta sem Open API";
            setAutoRowStates((prev) => ({
              ...prev,
              [prod.id]: { status: "blocked", reason },
            }));

            if (data?.quotaExceeded && !data?.shopeeApiActive) {
              consecutiveQuotaBlocks += 1;
              // Avoid making the user wait through 15 identical blocked requests
              if (consecutiveQuotaBlocks >= 2) {
                const remaining = sortedProducts.length - (i + 1);
                blocked += remaining;
                break;
              }
            }
          }
        } catch {
          checked += 1;
          blocked += 1;
          setAutoRowStates((prev) => ({
            ...prev,
            [prod.id]: { status: "blocked", reason: "Falha de conexão com o anúncio" },
          }));
        }
      }

      setScanSummary({
        checked,
        updated,
        unchanged,
        blocked,
        quotaExceeded,
        shopeeApiActive,
      });

      if (updated > 0) {
        onShowToast(
          `Varredura concluída: ${updated} ${
            updated === 1 ? "produto teve o preço atualizado" : "produtos tiveram o preço atualizado"
          } automaticamente!`
        );
      } else if (unchanged > 0 && blocked === 0) {
        onShowToast("Todos os preços verificados já estão iguais aos anúncios.");
      } else {
        onShowToast(
          "A Shopee bloqueou a leitura direta pelo servidor. Use o Feed de Produto CSV ou a fila rápida logo abaixo!"
        );
      }
    } finally {
      setIsScanningAll(false);
    }
  };

  // ==================== HANDLER 2: SHOPEE PRODUCT FEED CSV IMPORT ====================

  const handleUploadFeedCsv = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setCsvError(null);
    setCsvMatches([]);
    setCsvFileName(file.name);

    if (file.size > 25 * 1024 * 1024) {
      setCsvError("Arquivo muito grande (máx. 25 MB). Baixe o Feed de Produto por categoria na Shopee.");
      return;
    }

    try {
      const text = await file.text();
      const rows = parseCsvRows(text);
      if (rows.length < 2) {
        setCsvError("O arquivo CSV parece vazio ou não tem colunas de produtos.");
        return;
      }

      const headers = rows[0].map((h) =>
        h
          .trim()
          .toLowerCase()
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "")
          .replace(/[^a-z0-9_]/g, "_")
      );

      const findCol = (candidates: string[]) =>
        headers.findIndex((h) => candidates.some((c) => h === c || h.includes(c)));

      const idCol = findCol(["itemid", "item_id", "product_id", "productid", "global_item_id"]);
      const urlCol = findCol([
        "product_link",
        "offer_link",
        "product_url",
        "tracking_link",
        "link",
        "url",
      ]);
      const titleCol = findCol([
        "product_name",
        "item_name",
        "title",
        "nome_do_produto",
        "nome",
        "produto",
        "name",
      ]);
      const salePriceCol = findCol([
        "sale_price",
        "price_min",
        "saleprice",
        "promo_price",
        "preco_promocional",
        "preco_atual",
        "current_price",
      ]);
      const basePriceCol = findCol([
        "price",
        "preco",
        "original_price",
        "price_max",
        "list_price",
        "preco_original",
      ]);

      if (salePriceCol === -1 && basePriceCol === -1) {
        setCsvError(
          "Não encontramos coluna de preço (ex: price, sale_price ou preco) nesse CSV. Exporte o arquivo em Criativo > Feed de produto na Shopee."
        );
        return;
      }

      // Build lookup map of CSV rows by itemId and keep list for title fallback
      const csvByItemId = new Map<
        string,
        { price: number; originalPrice: number; title: string }
      >();
      const csvEntries: Array<{
        tokens: Set<string>;
        price: number;
        originalPrice: number;
      }> = [];

      const dataRows = rows.slice(1);
      setCsvTotalRows(dataRows.length);

      for (const cols of dataRows) {
        const saleVal = salePriceCol >= 0 ? parseCsvNumber(cols[salePriceCol]) : null;
        const baseVal = basePriceCol >= 0 ? parseCsvNumber(cols[basePriceCol]) : null;
        const currentPrice = saleVal ?? baseVal;
        if (!currentPrice || currentPrice <= 0) continue;

        const origPrice =
          baseVal && baseVal > currentPrice ? baseVal : currentPrice;

        const rawId = idCol >= 0 ? (cols[idCol] || "").trim().replace(/[^\d]/g, "") : "";
        const rawUrl = urlCol >= 0 ? (cols[urlCol] || "").trim() : "";
        const extractedUrlId = extractMarketplaceItemId(rawUrl);
        const finalItemId =
          rawId.length >= 5 ? rawId : extractedUrlId || null;
        const rowTitle = titleCol >= 0 ? (cols[titleCol] || "").trim() : "";

        if (finalItemId) {
          csvByItemId.set(finalItemId, {
            price: currentPrice,
            originalPrice: origPrice,
            title: rowTitle,
          });
        }

        if (rowTitle && csvEntries.length < 15000) {
          const tokens = normalizeTokens(rowTitle);
          if (tokens.length >= 2) {
            csvEntries.push({
              tokens: new Set(tokens),
              price: currentPrice,
              originalPrice: origPrice,
            });
          }
        }
      }

      const matchedList: CsvMatchedUpdate[] = [];

      for (const prod of sortedProducts) {
        const prodItemId = extractMarketplaceItemId(prod.affiliateUrl);
        if (prodItemId && csvByItemId.has(prodItemId)) {
          const hit = csvByItemId.get(prodItemId)!;
          matchedList.push({
            product: prod,
            newPrice: hit.price,
            newOriginalPrice: hit.originalPrice,
            matchedBy: "ID do anúncio",
            selected: true,
          });
          continue;
        }

        // Title token overlap fallback
        const prodTokens = normalizeTokens(prod.title);
        if (prodTokens.length >= 3 && csvEntries.length > 0) {
          let bestScore = 0;
          let bestEntry: { price: number; originalPrice: number } | null = null;
          for (const entry of csvEntries) {
            let hits = 0;
            for (const tk of prodTokens) {
              if (entry.tokens.has(tk)) hits += 1;
            }
            const score = hits / prodTokens.length;
            if (score > bestScore) {
              bestScore = score;
              bestEntry = entry;
            }
          }
          if (bestEntry && bestScore >= 0.72) {
            matchedList.push({
              product: prod,
              newPrice: bestEntry.price,
              newOriginalPrice: bestEntry.originalPrice,
              matchedBy: "Nome do produto",
              selected: true,
            });
          }
        }
      }

      setCsvMatches(matchedList);
      if (matchedList.length === 0) {
        setCsvError(
          `Lemos ${dataRows.length.toLocaleString("pt-BR")} produtos do CSV, mas nenhum correspondeu aos links cadastrados na sua vitrine. Confira se o Feed baixado inclui a categoria dos seus produtos.`
        );
      } else {
        onShowToast(
          `${matchedList.length} ${
            matchedList.length === 1 ? "produto encontrado" : "produtos encontrados"
          } no Feed CSV! Clique em Aplicar para atualizar todos.`
        );
      }
    } catch {
      setCsvError("Não foi possível ler o arquivo CSV. Verifique se é um arquivo CSV válido.");
    }
  };

  const handleApplyCsvUpdates = async () => {
    const selected = csvMatches.filter((m) => m.selected);
    if (selected.length === 0 || isApplyingCsv) return;

    setIsApplyingCsv(true);
    let savedCount = 0;
    try {
      for (const item of selected) {
        await persistProductPrice(item.product, item.newPrice, item.newOriginalPrice);
        savedCount += 1;
      }
      onShowToast(
        `${savedCount} ${
          savedCount === 1 ? "preço atualizado" : "preços atualizados"
        } na vitrine pelo Feed Shopee!`
      );
      setCsvMatches([]);
      setCsvFileName(null);
    } catch {
      onShowToast("Erro ao salvar alguns preços. Tente novamente.");
    } finally {
      setIsApplyingCsv(false);
    }
  };

  // ==================== HANDLER 3: BATCH SAVE SMART-PASTE QUEUE ====================

  const handleSaveAllQueueChanges = async () => {
    if (parsedQueueChanges.length === 0 || isSavingQueue) return;
    setIsSavingQueue(true);
    let saved = 0;
    try {
      for (const item of parsedQueueChanges) {
        await persistProductPrice(item.product, item.newPrice, item.newOriginalPrice);
        saved += 1;
      }
      setQueueInputs({});
      onShowToast(
        `${saved} ${
          saved === 1 ? "produto atualizado" : "produtos atualizados"
        } na vitrine com os preços reais!`
      );
    } catch {
      onShowToast("Erro ao salvar os preços no banco de dados.");
    } finally {
      setIsSavingQueue(false);
    }
  };

  const scanProgressPct =
    sortedProducts.length > 0
      ? Math.min(100, Math.round((scanCurrentIndex / sortedProducts.length) * 100))
      : 0;

  return (
    <div className="p-5 sm:p-6 space-y-6">
      {/* SECTION 1: 1-CLICK AUTOMATIC SCANNER */}
      <section className="rounded-2xl border border-berry/25 bg-gradient-to-br from-[#FFF8F5] via-white to-[#FFFDF5] p-5 space-y-4 shadow-xs">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1 max-w-2xl">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="px-2 py-0.5 rounded bg-berry text-white text-[10.5px] font-extrabold uppercase tracking-wider">
                Sincronizador em Lote
              </span>
              {missingPriceCount > 0 && (
                <span className="px-2 py-0.5 rounded bg-[#FFE600] text-[#1A2138] text-[10.5px] font-black">
                  {missingPriceCount}{" "}
                  {missingPriceCount === 1 ? "item sem R$" : "itens sem R$"}
                </span>
              )}
            </div>
            <h2 className="font-display text-lg sm:text-xl font-black text-ink">
              Atualizar Preços de Todos os Links em 1 Clique
            </h2>
            <p className="text-xs sm:text-sm text-ink-secondary leading-relaxed">
              O botão abaixo percorre todos os <strong>{sortedProducts.length} links</strong>{" "}
              ativos da sua vitrine, consulta o preço real dos anúncios e salva automaticamente no
              site.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {isScanningAll ? (
              <button
                type="button"
                onClick={() => {
                  cancelScanRef.current = true;
                }}
                className="px-5 py-3 rounded-xl bg-ink hover:bg-ink-soft text-white text-xs sm:text-sm font-extrabold cursor-pointer transition-colors"
              >
                Parar verificação ({scanCurrentIndex}/{sortedProducts.length})
              </button>
            ) : (
              <button
                type="button"
                onClick={handleRunAutomaticScan}
                className="clube-sheen-btn px-6 py-3.5 rounded-xl text-xs sm:text-sm font-black inline-flex items-center gap-2 shadow-md cursor-pointer"
              >
                <ArrowsClockwise weight="bold" className="w-4.5 h-4.5" />
                <span>Atualizar Todos os Preços ({sortedProducts.length})</span>
              </button>
            )}
          </div>
        </div>

        {/* Live Progress Bar */}
        {isScanningAll && (
          <div className="space-y-1.5 pt-1">
            <div className="flex items-center justify-between text-xs font-bold text-ink tabular-nums">
              <span className="inline-flex items-center gap-1.5 text-berry">
                <ArrowsClockwise weight="bold" className="w-3.5 h-3.5 animate-spin" />
                Consultando anúncio {scanCurrentIndex} de {sortedProducts.length}...
              </span>
              <span>{scanProgressPct}%</span>
            </div>
            <div className="h-2.5 w-full rounded-full bg-berry-soft overflow-hidden">
              <div
                className="h-full bg-berry rounded-full transition-all duration-300"
                style={{ width: `${scanProgressPct}%` }}
              />
            </div>
          </div>
        )}

        {/* Scan Result Banner */}
        {scanSummary && !isScanningAll && (
          <div
            className={`rounded-xl border p-4 space-y-2 text-xs ${
              scanSummary.updated > 0 || scanSummary.blocked === 0
                ? "bg-deal-green-soft/60 border-deal-green/35 text-ink"
                : "bg-[#FFF4E5] border-[#EE4D2D]/35 text-[#7C2D12]"
            }`}
          >
            <div className="flex flex-wrap items-center gap-3 font-extrabold">
              <span className="inline-flex items-center gap-1 text-deal-green">
                <CheckCircle weight="fill" className="w-4 h-4" />
                {scanSummary.updated} atualizados
              </span>
              <span className="text-ink-secondary">
                · {scanSummary.unchanged} já iguais
              </span>
              {scanSummary.blocked > 0 && (
                <span className="inline-flex items-center gap-1 text-[#C2410C]">
                  · <WarningCircle weight="fill" className="w-4 h-4" />
                  {scanSummary.blocked} bloqueados pela Shopee/ML
                </span>
              )}
            </div>

            {scanSummary.blocked > 0 && (
              <p className="leading-relaxed">
                <strong>Por que a Shopee bloqueou?</strong> Como a sua conta ainda não tem a{" "}
                <em>Open API</em> liberada pela Shopee (e a chave gratuita de busca atingiu o limite
                diário), os servidores da Shopee bloqueiam robôs externos.{" "}
                <strong>Use uma das 2 opções abaixo que funcionam 100% agora sem precisar de Open API:</strong>
              </p>
            )}
          </div>
        )}
      </section>

      {/* SECTION 2: SHOPEE PRODUCT FEED CSV IMPORTER (WORKS WITHOUT OPEN API!) */}
      <section className="rounded-2xl border border-line bg-white p-5 space-y-4 shadow-xs">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1 max-w-2xl">
            <div className="flex items-center gap-2">
              <span className="w-6 h-6 rounded-md bg-deal-green text-white text-xs font-black inline-flex items-center justify-center">
                A
              </span>
              <span className="px-2 py-0.5 rounded bg-deal-green-soft text-deal-green text-[10.5px] font-extrabold uppercase">
                Sem precisar da Open API
              </span>
            </div>
            <h3 className="font-display text-base sm:text-lg font-black text-ink">
              Importar “Feed de Produto” da Shopee (CSV) — Atualiza Tudo em Lote
            </h3>
            <p className="text-xs text-ink-secondary leading-relaxed">
              No seu painel de Afiliados Shopee, essa função <strong>já está liberada</strong> no
              menu esquerdo em <strong>Criativo → Feed de produto</strong>. Baixe o arquivo CSV lá e
              envie aqui — o site cruza o ID/nome de cada anúncio e atualiza todos os preços de uma
              vez!
            </p>
          </div>

          <label className="px-5 py-3 rounded-xl bg-deal-green hover:bg-[#008f44] text-white text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer shadow-sm transition-colors shrink-0">
            <FileCsv weight="fill" className="w-4.5 h-4.5" />
            <span>Enviar CSV do Feed Shopee</span>
            <input
              type="file"
              accept=".csv,.txt,text/csv"
              onChange={handleUploadFeedCsv}
              className="hidden"
            />
          </label>
        </div>

        {csvError && (
          <div className="p-3 rounded-xl bg-berry-soft border border-berry/25 text-berry text-xs font-bold flex items-center gap-2">
            <WarningCircle weight="fill" className="w-4 h-4 shrink-0" />
            <span>{csvError}</span>
          </div>
        )}

        {csvMatches.length > 0 && (
          <div className="rounded-xl border border-deal-green/35 bg-deal-green-soft/25 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-sm font-extrabold text-ink">
                  {csvMatches.length} produtos encontrados em{" "}
                  <span className="text-deal-green">{csvFileName}</span>{" "}
                  <span className="text-xs font-normal text-ink-muted">
                    ({csvTotalRows.toLocaleString("pt-BR")} linhas lidas)
                  </span>
                </p>
                <p className="text-[11.5px] text-ink-secondary">
                  Confira os novos preços reais vindos da Shopee e clique em aplicar.
                </p>
              </div>
              <button
                type="button"
                disabled={isApplyingCsv || csvMatches.every((m) => !m.selected)}
                onClick={handleApplyCsvUpdates}
                className="px-4 py-2.5 rounded-xl bg-deal-green hover:bg-[#008f44] text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                <Check weight="bold" className="w-4 h-4" />
                <span>
                  {isApplyingCsv
                    ? "Aplicando..."
                    : `Aplicar ${csvMatches.filter((m) => m.selected).length} Preços na Vitrine`}
                </span>
              </button>
            </div>

            <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
              {csvMatches.map((match) => (
                <label
                  key={match.product.id}
                  className="p-2.5 rounded-lg bg-white border border-line flex items-center justify-between gap-3 text-xs cursor-pointer"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <input
                      type="checkbox"
                      checked={match.selected}
                      onChange={() =>
                        setCsvMatches((prev) =>
                          prev.map((m) =>
                            m.product.id === match.product.id
                              ? { ...m, selected: !m.selected }
                              : m
                          )
                        )
                      }
                      className="w-4 h-4 accent-deal-green rounded shrink-0"
                    />
                    <span className="px-1.5 py-0.5 rounded bg-ink text-[#FFE600] font-promo text-[11px] font-black shrink-0">
                      {formatProductNumber(match.product.productNumber)}
                    </span>
                    <div className="min-w-0">
                      <p className="font-bold text-ink truncate">{match.product.title}</p>
                      <p className="text-[10.5px] text-ink-muted">
                        Encontrado por {match.matchedBy}
                      </p>
                    </div>
                  </div>
                  <div className="text-right tabular-nums shrink-0">
                    <span className="text-[11px] text-ink-muted line-through mr-1.5">
                      {match.product.price > 0 ? formatBRL(match.product.price) : "Sem R$"}
                    </span>
                    <span className="text-sm font-black text-deal-green">
                      {formatBRL(match.newPrice)}
                    </span>
                  </div>
                </label>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* SECTION 3: FAST BROWSER-ASSISTED QUEUE WITH SMART PASTE */}
      <section className="rounded-2xl border border-line bg-white p-5 space-y-4 shadow-xs">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="space-y-1 max-w-2xl">
            <div className="flex items-center gap-2">
              <span className="w-6 h-6 rounded-md bg-ink text-[#FFE600] text-xs font-black inline-flex items-center justify-center">
                B
              </span>
              <span className="px-2 py-0.5 rounded bg-[#EBF3FF] text-[#2968C8] text-[10.5px] font-extrabold uppercase">
                Funciona 100% no seu navegador
              </span>
            </div>
            <h3 className="font-display text-base sm:text-lg font-black text-ink">
              Fila Rápida de Conferência & Colagem Inteligente
            </h3>
            <p className="text-xs text-ink-secondary leading-relaxed">
              Clique em <strong>Abrir anúncio ↗</strong>, copie o preço lá na Shopee (pode copiar o
              texto inteiro tipo <code className="px-1 py-0.5 rounded bg-surface-subtle">R$643,08 - R$735,08</code>) e aperte{" "}
              <strong>Ctrl+V</strong> no campo ao lado — o site separa o valor atual e o original
              automaticamente e salva tudo junto!
            </p>
          </div>

          <button
            type="button"
            disabled={parsedQueueChanges.length === 0 || isSavingQueue}
            onClick={handleSaveAllQueueChanges}
            className="px-5 py-3 rounded-xl bg-[#EE4D2D] hover:bg-[#D63516] disabled:opacity-45 text-white text-xs sm:text-sm font-black inline-flex items-center justify-center gap-2 shadow-sm cursor-pointer shrink-0 transition-colors"
          >
            <Check weight="bold" className="w-4 h-4" />
            <span>
              {isSavingQueue
                ? "Salvando na vitrine..."
                : parsedQueueChanges.length > 0
                ? `Salvar ${parsedQueueChanges.length} ${
                    parsedQueueChanges.length === 1 ? "Preço Alterado" : "Preços Alterados"
                  }`
                : "Salvar Preços Alterados"}
            </span>
          </button>
        </div>

        {/* Filter Pills */}
        <div className="flex flex-wrap items-center justify-between gap-2 pb-1 border-b border-line">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: "all", label: `Todos (${sortedProducts.length})` },
                { id: "missing", label: `Sem R$ (${missingPriceCount})` },
                {
                  id: "Shopee",
                  label: `Shopee (${sortedProducts.filter((p) => p.platform === "Shopee").length})`,
                },
                {
                  id: "Mercado Livre",
                  label: `Mercado Livre (${
                    sortedProducts.filter((p) => p.platform === "Mercado Livre").length
                  })`,
                },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setQueueFilter(tab.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  queueFilter === tab.id
                    ? "bg-ink text-[#FFE600]"
                    : "bg-surface-subtle text-ink-secondary hover:bg-line/70"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <span className="text-[11px] font-semibold text-ink-muted inline-flex items-center gap-1">
            <ClipboardText weight="duotone" className="w-3.5 h-3.5 text-berry" />
            Dica: cole direto do anúncio com Ctrl+V
          </span>
        </div>

        {/* Product Rows */}
        <div className="space-y-2.5">
          {filteredQueueProducts.length === 0 ? (
            <div className="py-8 text-center text-xs text-ink-muted">
              Nenhum produto nesse filtro. Todos os itens já estão com preço cadastrado!
            </div>
          ) : (
            filteredQueueProducts.map((prod) => {
              const rawInput = queueInputs[prod.id] ?? "";
              const parsed = parseSmartPriceText(rawInput);
              const autoState = autoRowStates[prod.id];
              const isOpened = Boolean(openedLinks[prod.id]);
              const safeUrl = isSafeHttpsUrl(prod.affiliateUrl)
                ? prod.affiliateUrl
                : prod.platform === "Mercado Livre"
                ? "https://www.mercadolivre.com.br"
                : "https://shopee.com.br";

              return (
                <div
                  key={prod.id}
                  className={`p-3 rounded-xl border transition-colors flex flex-col lg:flex-row lg:items-center justify-between gap-3 ${
                    parsed.price
                      ? "border-deal-green/60 bg-deal-green-soft/20"
                      : prod.price <= 0
                      ? "border-[#EE4D2D]/55 bg-[#FFF8F5]"
                      : "border-line bg-white"
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <span className="w-11 h-11 rounded-lg bg-ink text-[#FFE600] font-promo text-sm font-black flex items-center justify-center shrink-0 tabular-nums">
                      {formatProductNumber(prod.productNumber)}
                    </span>
                    <img
                      src={prod.image}
                      alt={prod.title}
                      referrerPolicy="no-referrer"
                      className="w-12 h-12 rounded-lg object-cover border border-line bg-surface-subtle shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span
                          className={`px-1.5 py-0.5 rounded text-[9.5px] font-extrabold uppercase ${
                            prod.platform === "Mercado Livre"
                              ? "bg-[#FFE600] text-[#1A2138]"
                              : "bg-[#EE4D2D] text-white"
                          }`}
                        >
                          {prod.platform}
                        </span>
                        {prod.price <= 0 && (
                          <span className="px-1.5 py-0.5 rounded bg-[#EE4D2D] text-white text-[9.5px] font-extrabold">
                            Sem preço
                          </span>
                        )}
                        {autoState?.status === "updated" && (
                          <span className="px-1.5 py-0.5 rounded bg-deal-green text-white text-[9.5px] font-extrabold">
                            Atualizado automático ({formatBRL(autoState.newPrice)})
                          </span>
                        )}
                        {autoState?.status === "unchanged" && (
                          <span className="px-1.5 py-0.5 rounded bg-deal-green-soft text-deal-green text-[9.5px] font-extrabold">
                            Confirmado ({formatBRL(autoState.price)})
                          </span>
                        )}
                        {isOpened && !parsed.price && (
                          <span className="px-1.5 py-0.5 rounded bg-[#EBF3FF] text-[#2968C8] text-[9.5px] font-bold">
                            Link aberto
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => onInspectProduct(prod)}
                        className="mt-0.5 block text-left text-xs sm:text-sm font-bold text-ink hover:text-berry line-clamp-1 cursor-pointer"
                      >
                        {prod.title}
                      </button>
                      <p className="text-[11px] text-ink-muted tabular-nums">
                        Atual na vitrine:{" "}
                        <strong className={prod.price > 0 ? "text-ink" : "text-berry"}>
                          {prod.price > 0 ? formatBRL(prod.price) : "Sem R$"}
                        </strong>
                        {prod.price > 0 && prod.originalPrice > prod.price && (
                          <span className="line-through ml-1.5">
                            {formatBRL(prod.originalPrice)}
                          </span>
                        )}
                      </p>
                    </div>
                  </div>

                  {/* Action Controls: Open Link + Smart Paste Box */}
                  <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 shrink-0">
                    <a
                      href={safeUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() =>
                        setOpenedLinks((prev) => ({ ...prev, [prod.id]: true }))
                      }
                      className={`px-3 py-2 rounded-lg text-xs font-extrabold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                        prod.platform === "Mercado Livre"
                          ? "bg-[#FFE600] hover:bg-[#F2DA00] text-[#1A2138]"
                          : "bg-[#FFF1EC] hover:bg-[#FFE0D6] text-[#EE4D2D] border border-[#EE4D2D]/25"
                      }`}
                    >
                      <span>Abrir anúncio</span>
                      <ArrowSquareOut weight="bold" className="w-3.5 h-3.5" />
                    </a>

                    <div className="relative flex-1 sm:w-52">
                      <input
                        type="text"
                        value={rawInput}
                        onChange={(e) =>
                          setQueueInputs((prev) => ({
                            ...prev,
                            [prod.id]: e.target.value,
                          }))
                        }
                        placeholder="Cole R$ ou texto da Shopee..."
                        className={`w-full px-3 py-2 rounded-lg border text-xs font-bold tabular-nums focus:outline-none ${
                          parsed.price
                            ? "border-deal-green bg-white text-deal-green"
                            : "border-line-strong bg-white text-ink focus:border-berry"
                        }`}
                      />
                      {parsed.price && (
                        <span className="block text-[10px] font-extrabold text-deal-green mt-0.5 tabular-nums">
                          → Vai salvar {formatBRL(parsed.price)}
                          {parsed.originalPrice
                            ? ` (de ${formatBRL(parsed.originalPrice)})`
                            : ""}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Bottom Sticky Save CTA */}
        {parsedQueueChanges.length > 0 && (
          <div className="pt-3 border-t border-line flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs font-bold text-deal-green inline-flex items-center gap-1.5">
              <Sparkle weight="fill" className="w-4 h-4" />
              <span>
                {parsedQueueChanges.length}{" "}
                {parsedQueueChanges.length === 1
                  ? "novo preço pronto para ir ao ar"
                  : "novos preços prontos para ir ao ar"}
              </span>
            </p>
            <button
              type="button"
              disabled={isSavingQueue}
              onClick={handleSaveAllQueueChanges}
              className="px-6 py-3 rounded-xl bg-deal-green hover:bg-[#008f44] text-white text-xs sm:text-sm font-black inline-flex items-center gap-2 shadow-md cursor-pointer disabled:opacity-60"
            >
              <UploadSimple weight="bold" className="w-4 h-4" />
              <span>
                {isSavingQueue
                  ? "Atualizando vitrine..."
                  : `Salvar Todos os ${parsedQueueChanges.length} Preços Agora`}
              </span>
            </button>
          </div>
        )}
      </section>

      {/* Honest Note on Full 1-Click Automatic Server Sync */}
      <div className="rounded-xl bg-surface-subtle border border-line px-4 py-3 text-[11.5px] text-ink-secondary flex items-start gap-2.5">
        <Lightning weight="fill" className="w-4 h-4 text-berry shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          <strong className="text-ink">Dica para 100% automático no botão superior:</strong> o botão{" "}
          <strong>“Atualizar Todos os Preços”</strong> já está conectado à busca em tempo real e à
          API Oficial Shopee. Ele passa a atualizar os valores sozinho sem precisar de CSV assim que
          você ativar uma chave Gemini com faturamento em <strong>Settings &gt; Secrets</strong>{" "}
          (sem precisar esperar a Shopee liberar a Open API) ou quando a Shopee aprovar seu{" "}
          <strong>SHOPEE_APP_ID</strong> e <strong>SHOPEE_APP_SECRET</strong>.
        </p>
      </div>
    </div>
  );
}
