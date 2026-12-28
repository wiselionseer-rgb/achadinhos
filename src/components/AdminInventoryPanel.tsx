import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowSquareOut,
  ArrowsClockwise,
  Check,
  Coins,
  Copy,
  DownloadSimple,
  FileCsv,
  FileXls,
  FolderOpen,
  MagnifyingGlass,
  Package,
  Percent,
  Tag,
} from "@phosphor-icons/react";
import {
  CATEGORY_TILES,
  type AchadinhoProduct,
  type CategoryId,
  type StorePlatform,
  formatBRL,
  formatProductNumber,
} from "../data/achadinhosCatalog";
import type { StoredClickEvent } from "../firebase";

export interface LiveCommissionInfo {
  commissionRate: number | null;
  commissionPercent: number | null;
  commissionValue: number | null;
  livePrice: number | null;
  offerLink: string | null;
  shopName: string | null;
  source?: string;
}

interface AdminInventoryPanelProps {
  allProducts: AchadinhoProduct[];
  clickEvents: StoredClickEvent[];
  adminSessionToken: string | null;
  onInspectProduct: (product: AchadinhoProduct) => void;
  onShowToast: (msg: string) => void;
}

type SortOption =
  | "number_asc"
  | "price_desc"
  | "price_asc"
  | "commission_value_desc"
  | "commission_pct_desc"
  | "clicks_desc";

/** Neutralize spreadsheet formula injection characters (=, +, -, @, tab, CR) */
function sanitizeSpreadsheetCell(value: string | number | null | undefined): string {
  const raw = value === null || value === undefined ? "" : String(value);
  const cleaned = raw.replace(/\r?\n/g, " ").trim();
  if (/^[=+\-@\t\r]/.test(cleaned)) {
    return `'${cleaned}`;
  }
  return cleaned;
}

function escapeCsvCell(value: string | number | null | undefined): string {
  const safe = sanitizeSpreadsheetCell(value);
  if (safe.includes(";") || safe.includes('"') || safe.includes(",")) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

function escapeHtmlCell(value: string | number | null | undefined): string {
  return sanitizeSpreadsheetCell(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function formatDecimalBR(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "";
  return value.toFixed(2).replace(".", ",");
}

export function AdminInventoryPanel({
  allProducts,
  clickEvents,
  adminSessionToken,
  onInspectProduct,
  onShowToast,
}: AdminInventoryPanelProps) {
  const [commissionsById, setCommissionsById] = useState<
    Record<string, LiveCommissionInfo>
  >({});
  const [loadingCommissions, setLoadingCommissions] = useState(false);
  const [shopeeApiConnected, setShopeeApiConnected] = useState<boolean | null>(null);
  const [lastCheckedAt, setLastCheckedAt] = useState<number | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<CategoryId>("todos");
  const [selectedPlatform, setSelectedPlatform] = useState<"Todas" | StorePlatform>("Todas");
  const [searchQuery, setSearchQuery] = useState("");
  const [sortBy, setSortBy] = useState<SortOption>("number_asc");
  const [copiedSheet, setCopiedSheet] = useState(false);
  const commissionsAbortRef = useRef<AbortController | null>(null);

  const fetchCommissions = useCallback(
    async (forceRefresh = false) => {
      if (!adminSessionToken || allProducts.length === 0) return;
      commissionsAbortRef.current?.abort();
      const controller = new AbortController();
      commissionsAbortRef.current = controller;

      setLoadingCommissions(true);
      try {
        const items = allProducts
          .filter((p) => p.platform === "Shopee")
          .slice(0, 50)
          .map((p) => ({
            id: p.id,
            url: p.affiliateUrl,
            title: p.title,
            price: p.price,
          }));

        if (items.length === 0) {
          setLoadingCommissions(false);
          return;
        }

        const res = await fetch("/api/admin/shopee-commissions", {
          method: "POST",
          signal: controller.signal,
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${adminSessionToken}`,
            "X-Admin-Token": adminSessionToken,
          },
          body: JSON.stringify({ items, forceRefresh }),
        });

        const data = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          shopeeApiActive?: boolean;
          checkedAt?: number;
          results?: Record<string, LiveCommissionInfo>;
          error?: string;
        };

        if (!res.ok) {
          onShowToast(data.error || "Não foi possível consultar as comissões da Shopee.");
          return;
        }

        setShopeeApiConnected(Boolean(data.shopeeApiActive));
        if (data.results) {
          setCommissionsById(data.results);
        }
        setLastCheckedAt(data.checkedAt || Date.now());
        if (forceRefresh) {
          onShowToast("Comissões atualizadas direto da API Oficial da Shopee.");
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") {
          return;
        }
        onShowToast("Erro de conexão ao consultar comissões na Shopee.");
      } finally {
        if (commissionsAbortRef.current === controller) {
          commissionsAbortRef.current = null;
          setLoadingCommissions(false);
        }
      }
    },
    [adminSessionToken, allProducts, onShowToast]
  );

  // Auto-load live commissions once when entering the panel; abort on tab unmount
  useEffect(() => {
    if (adminSessionToken && allProducts.length > 0 && lastCheckedAt === null) {
      void fetchCommissions(false);
    }
    return () => {
      commissionsAbortRef.current?.abort();
    };
  }, [adminSessionToken, allProducts.length, lastCheckedAt, fetchCommissions]);

  const clicksByProductId = useMemo(() => {
    const map = new Map<string, { buyClicks: number; views: number; bagAdds: number }>();
    for (const ev of clickEvents) {
      const curr = map.get(ev.productId) || { buyClicks: 0, views: 0, bagAdds: 0 };
      if (ev.eventType === "buy_click") curr.buyClicks += 1;
      else if (ev.eventType === "view") curr.views += 1;
      else if (ev.eventType === "bag_add") curr.bagAdds += 1;
      map.set(ev.productId, curr);
    }
    return map;
  }, [clickEvents]);

  const enrichedProducts = useMemo(() => {
    return allProducts.map((prod) => {
      const liveComm = commissionsById[prod.id];
      const stats = clicksByProductId.get(prod.id) || {
        buyClicks: 0,
        views: 0,
        bagAdds: 0,
      };
      const effectivePrice = prod.price > 0 ? prod.price : liveComm?.livePrice || 0;
      const commissionPercent = liveComm?.commissionPercent ?? null;
      const commissionRate = liveComm?.commissionRate ?? null;
      const commissionValue =
        commissionRate !== null && effectivePrice > 0
          ? Number((effectivePrice * commissionRate).toFixed(2))
          : liveComm?.commissionValue ?? null;

      return {
        product: prod,
        effectivePrice,
        commissionRate,
        commissionPercent,
        commissionValue,
        buyClicks: stats.buyClicks,
        views: stats.views,
        bagAdds: stats.bagAdds,
      };
    });
  }, [allProducts, commissionsById, clicksByProductId]);

  const summary = useMemo(() => {
    const totalProducts = enrichedProducts.length;
    const shopeeCount = enrichedProducts.filter((r) => r.product.platform === "Shopee").length;
    const mlCount = totalProducts - shopeeCount;
    const pricedItems = enrichedProducts.filter((r) => r.effectivePrice > 0);
    const totalCatalogValue = pricedItems.reduce((acc, r) => acc + r.effectivePrice, 0);
    const avgPrice = pricedItems.length > 0 ? totalCatalogValue / pricedItems.length : 0;

    const commItems = enrichedProducts.filter((r) => r.commissionPercent !== null);
    const avgCommissionPercent =
      commItems.length > 0
        ? commItems.reduce((acc, r) => acc + (r.commissionPercent || 0), 0) / commItems.length
        : null;

    const commValueItems = enrichedProducts.filter((r) => r.commissionValue !== null);
    const totalUnitCommissionValue = commValueItems.reduce(
      (acc, r) => acc + (r.commissionValue || 0),
      0
    );
    const avgCommissionValue =
      commValueItems.length > 0 ? totalUnitCommissionValue / commValueItems.length : null;

    const categoriesWithProducts = new Set(enrichedProducts.map((r) => r.product.category)).size;
    const totalCategories = CATEGORY_TILES.filter((c) => c.id !== "todos").length;

    return {
      totalProducts,
      shopeeCount,
      mlCount,
      totalCatalogValue,
      avgPrice,
      commItemsCount: commItems.length,
      avgCommissionPercent,
      avgCommissionValue,
      totalUnitCommissionValue,
      categoriesWithProducts,
      totalCategories,
    };
  }, [enrichedProducts]);

  const categoryBreakdown = useMemo(() => {
    return CATEGORY_TILES.filter((c) => c.id !== "todos")
      .map((cat) => {
        const rows = enrichedProducts.filter((r) => r.product.category === cat.id);
        const priced = rows.filter((r) => r.effectivePrice > 0);
        const sumPrice = priced.reduce((acc, r) => acc + r.effectivePrice, 0);
        const avgPrice = priced.length > 0 ? sumPrice / priced.length : 0;
        const withComm = rows.filter((r) => r.commissionPercent !== null);
        const avgCommPct =
          withComm.length > 0
            ? withComm.reduce((acc, r) => acc + (r.commissionPercent || 0), 0) / withComm.length
            : null;
        const withCommVal = rows.filter((r) => r.commissionValue !== null);
        const sumCommVal = withCommVal.reduce((acc, r) => acc + (r.commissionValue || 0), 0);
        const avgCommVal = withCommVal.length > 0 ? sumCommVal / withCommVal.length : null;
        const totalClicks = rows.reduce((acc, r) => acc + r.buyClicks, 0);

        return {
          id: cat.id as Exclude<CategoryId, "todos">,
          label: cat.label,
          count: rows.length,
          sharePercent:
            enrichedProducts.length > 0
              ? Math.round((rows.length / enrichedProducts.length) * 100)
              : 0,
          sumPrice,
          avgPrice,
          avgCommPct,
          avgCommVal,
          sumCommVal,
          totalClicks,
        };
      })
      .sort((a, b) => b.count - a.count);
  }, [enrichedProducts]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = enrichedProducts.filter((row) => {
      if (selectedCategory !== "todos" && row.product.category !== selectedCategory) return false;
      if (selectedPlatform !== "Todas" && row.product.platform !== selectedPlatform) return false;
      if (!q) return true;
      const hay = `${formatProductNumber(row.product.productNumber)} ${row.product.productNumber} ${
        row.product.title
      } ${row.product.categoryLabel} ${row.product.storeName}`.toLowerCase();
      return hay.includes(q);
    });

    return [...list].sort((a, b) => {
      if (sortBy === "price_desc") return b.effectivePrice - a.effectivePrice;
      if (sortBy === "price_asc") return a.effectivePrice - b.effectivePrice;
      if (sortBy === "commission_value_desc") {
        return (b.commissionValue ?? -1) - (a.commissionValue ?? -1);
      }
      if (sortBy === "commission_pct_desc") {
        return (b.commissionPercent ?? -1) - (a.commissionPercent ?? -1);
      }
      if (sortBy === "clicks_desc") return b.buyClicks - a.buyClicks;
      return a.product.productNumber - b.product.productNumber;
    });
  }, [enrichedProducts, selectedCategory, selectedPlatform, searchQuery, sortBy]);

  const buildSpreadsheetMatrix = useCallback(() => {
    const headers = [
      "Número",
      "Produto",
      "Categoria",
      "Subcategoria",
      "Plataforma",
      "Loja",
      "Preço Atual (R$)",
      "Preço Anterior (R$)",
      "Desconto (%)",
      "Comissão (%)",
      "Comissão Estimada (R$)",
      "Cliques p/ Compra",
      "Visualizações",
      "Link Oficial Afiliado",
    ];

    const rows = filteredRows.map((row) => {
      const p = row.product;
      return [
        formatProductNumber(p.productNumber),
        p.title,
        p.categoryLabel,
        p.subcategoryLabel,
        p.platform,
        p.storeName,
        row.effectivePrice > 0 ? formatDecimalBR(row.effectivePrice) : "A consultar",
        p.originalPrice > row.effectivePrice ? formatDecimalBR(p.originalPrice) : "",
        p.discountPercent > 0 ? `${p.discountPercent}%` : "0%",
        row.commissionPercent !== null
          ? `${formatDecimalBR(row.commissionPercent)}%`
          : "Não informada",
        row.commissionValue !== null ? formatDecimalBR(row.commissionValue) : "",
        String(row.buyClicks),
        String(row.views),
        p.affiliateUrl,
      ];
    });

    return { headers, rows };
  }, [filteredRows]);

  const handleExportCsv = () => {
    const { headers, rows } = buildSpreadsheetMatrix();
    const lines = [
      headers.map(escapeCsvCell).join(";"),
      ...rows.map((r) => r.map(escapeCsvCell).join(";")),
    ];
    // UTF-8 BOM guarantees Excel opens Portuguese accents cleanly
    const csvContent = "\uFEFF" + lines.join("\r\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const dateStamp = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `clube-de-achadinhos-catalogo-${dateStamp}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    onShowToast(`Planilha CSV exportada com ${rows.length} produtos.`);
  };

  const handleExportExcel = () => {
    const { headers, rows } = buildSpreadsheetMatrix();
    const theadHtml = `<tr>${headers
      .map(
        (h) =>
          `<th style="background:#1A2138;color:#FFE600;font-weight:bold;padding:8px;border:1px solid #d1d5db;">${escapeHtmlCell(
            h
          )}</th>`
      )
      .join("")}</tr>`;
    const tbodyHtml = rows
      .map(
        (r) =>
          `<tr>${r
            .map(
              (cell) =>
                `<td style="padding:6px 8px;border:1px solid #e5e7eb;">${escapeHtmlCell(cell)}</td>`
            )
            .join("")}</tr>`
      )
      .join("");

    const htmlDoc = `<!DOCTYPE html><html><head><meta charset="utf-8" /></head><body><table><thead>${theadHtml}</thead><tbody>${tbodyHtml}</tbody></table></body></html>`;
    const blob = new Blob(["\uFEFF", htmlDoc], {
      type: "application/vnd.ms-excel;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const dateStamp = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `clube-de-achadinhos-catalogo-${dateStamp}.xls`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    onShowToast(`Planilha Excel (.xls) exportada com ${rows.length} produtos.`);
  };

  const handleCopyForSheets = async () => {
    const { headers, rows } = buildSpreadsheetMatrix();
    const tsv = [
      headers.map(sanitizeSpreadsheetCell).join("\t"),
      ...rows.map((r) => r.map(sanitizeSpreadsheetCell).join("\t")),
    ].join("\n");

    try {
      await navigator.clipboard.writeText(tsv);
      setCopiedSheet(true);
      onShowToast("Tabela copiada! Basta colar (Ctrl+V) no Google Sheets ou Excel.");
      window.setTimeout(() => setCopiedSheet(false), 2500);
    } catch {
      onShowToast("Não foi possível copiar automaticamente. Use o botão Exportar CSV.");
    }
  };

  return (
    <div className="p-5 sm:p-6 space-y-6">
      {/* Header + Export & Live Commission Refresh Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-line">
        <div>
          <h2 className="font-display text-lg sm:text-xl font-black text-ink">
            Visão Geral do Catálogo, Categorias & Comissões
          </h2>
          <p className="text-xs text-ink-secondary mt-0.5">
            Acompanhe quantos produtos temos por categoria, valores de venda, comissões reais da API Shopee e exporte a planilha completa.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={loadingCommissions}
            onClick={() => void fetchCommissions(true)}
            className="px-3.5 py-2 rounded-xl bg-deal-green-soft hover:bg-deal-green hover:text-white border border-deal-green/35 text-xs font-extrabold text-deal-green inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60"
          >
            <ArrowsClockwise
              weight="bold"
              className={`w-4 h-4 ${loadingCommissions ? "animate-spin" : ""}`}
            />
            <span>
              {loadingCommissions
                ? "Consultando API Shopee..."
                : "Atualizar Comissões Shopee"}
            </span>
          </button>

          <button
            type="button"
            onClick={handleExportCsv}
            className="px-3.5 py-2 rounded-xl bg-ink hover:bg-berry text-white text-xs font-extrabold inline-flex items-center gap-1.5 transition-colors cursor-pointer shadow-xs"
          >
            <FileCsv weight="fill" className="w-4 h-4 text-[#FFE600]" />
            <span>Exportar CSV</span>
          </button>

          <button
            type="button"
            onClick={handleExportExcel}
            className="px-3.5 py-2 rounded-xl bg-[#1D6F42] hover:bg-[#155734] text-white text-xs font-extrabold inline-flex items-center gap-1.5 transition-colors cursor-pointer shadow-xs"
          >
            <FileXls weight="fill" className="w-4 h-4" />
            <span>Exportar Excel</span>
          </button>

          <button
            type="button"
            onClick={() => void handleCopyForSheets()}
            className="px-3.5 py-2 rounded-xl bg-surface-subtle hover:bg-line/70 border border-line-strong text-xs font-bold text-ink inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            {copiedSheet ? (
              <Check weight="bold" className="w-4 h-4 text-deal-green" />
            ) : (
              <Copy weight="bold" className="w-4 h-4" />
            )}
            <span>{copiedSheet ? "Copiado!" : "Copiar p/ Sheets"}</span>
          </button>
        </div>
      </div>

      {/* Top Financial & Inventory KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="rounded-xl border border-line bg-surface-subtle/60 p-4">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-ink-muted">
              Total de Produtos
            </span>
            <Package weight="duotone" className="w-5 h-5 text-berry" />
          </div>
          <p className="mt-2 font-display text-2xl sm:text-3xl font-black text-ink tabular-nums">
            {summary.totalProducts}
          </p>
          <p className="mt-1 text-[11px] font-semibold text-ink-secondary tabular-nums">
            <strong className="text-[#EE4D2D]">{summary.shopeeCount} Shopee</strong> ·{" "}
            <strong className="text-ink">{summary.mlCount} Mercado Livre</strong>
          </p>
        </div>

        <div className="rounded-xl border border-line bg-surface-subtle/60 p-4">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-ink-muted">
              Categorias Ativas
            </span>
            <FolderOpen weight="duotone" className="w-5 h-5 text-[#2968C8]" />
          </div>
          <p className="mt-2 font-display text-2xl sm:text-3xl font-black text-ink tabular-nums">
            {summary.categoriesWithProducts}
            <span className="text-base font-bold text-ink-muted">
              /{summary.totalCategories}
            </span>
          </p>
          <p className="mt-1 text-[11px] font-semibold text-ink-secondary">
            Maior: <strong className="text-ink">{categoryBreakdown[0]?.label || "—"}</strong> (
            {categoryBreakdown[0]?.count || 0})
          </p>
        </div>

        <div className="rounded-xl border border-line bg-surface-subtle/60 p-4">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-ink-muted">
              Valores do Catálogo
            </span>
            <Tag weight="duotone" className="w-5 h-5 text-[#D9A700]" />
          </div>
          <p className="mt-2 font-display text-2xl sm:text-3xl font-black text-ink tabular-nums">
            {formatBRL(summary.totalCatalogValue)}
          </p>
          <p className="mt-1 text-[11px] font-semibold text-ink-secondary tabular-nums">
            Ticket médio: <strong className="text-ink">{formatBRL(summary.avgPrice)}</strong>
          </p>
        </div>

        <div className="rounded-xl border border-deal-green/35 bg-[#ECFDF5] p-4">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-deal-green">
              Comissão Shopee (API)
            </span>
            <Coins weight="duotone" className="w-5 h-5 text-deal-green" />
          </div>
          {loadingCommissions && summary.commItemsCount === 0 ? (
            <p className="mt-2 text-sm font-bold text-deal-green">
              Buscando taxas na Shopee...
            </p>
          ) : summary.avgCommissionPercent !== null ? (
            <>
              <p className="mt-2 font-display text-2xl sm:text-3xl font-black text-deal-green tabular-nums">
                {summary.avgCommissionPercent.toFixed(1).replace(".", ",")}%
                {summary.avgCommissionValue !== null && (
                  <span className="text-sm font-extrabold text-ink ml-2">
                    (~{formatBRL(summary.avgCommissionValue)}/venda)
                  </span>
                )}
              </p>
              <p className="mt-1 text-[11px] font-semibold text-ink-secondary tabular-nums">
                1 venda de cada: <strong className="text-deal-green">{formatBRL(summary.totalUnitCommissionValue)}</strong> ({summary.commItemsCount} com taxa)
              </p>
            </>
          ) : (
            <>
              <p className="mt-2 font-display text-lg font-black text-ink">
                {shopeeApiConnected === false ? "API desconectada" : "Sem taxa retornada"}
              </p>
              <p className="mt-1 text-[11px] font-semibold text-ink-secondary">
                Clique em &quot;Atualizar Comissões Shopee&quot; para consultar ao vivo.
              </p>
            </>
          )}
        </div>
      </div>

      {/* Category Breakdown Cards */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-display text-sm sm:text-base font-extrabold text-ink">
            Produtos, Valores e Comissões por Categoria
          </h3>
          {selectedCategory !== "todos" && (
            <button
              type="button"
              onClick={() => setSelectedCategory("todos")}
              className="text-xs font-bold text-berry hover:underline cursor-pointer"
            >
              Limpar filtro de categoria
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {categoryBreakdown.map((cat) => {
            const isSelected = selectedCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() =>
                  setSelectedCategory((prev) => (prev === cat.id ? "todos" : cat.id))
                }
                className={`text-left rounded-xl border p-3.5 transition-all cursor-pointer ${
                  isSelected
                    ? "border-berry bg-berry-soft/60 ring-2 ring-berry/20"
                    : "border-line bg-white hover:border-berry/40"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-ink truncate">
                    {cat.label}
                  </span>
                  <span className="px-2 py-0.5 rounded-md bg-ink text-[#FFE600] text-[11px] font-black tabular-nums shrink-0">
                    {cat.count} {cat.count === 1 ? "item" : "itens"}
                  </span>
                </div>

                {/* Progress Bar */}
                <div className="mt-2.5 h-1.5 rounded-full bg-line overflow-hidden">
                  <div
                    className="h-full bg-berry rounded-full transition-all"
                    style={{ width: `${Math.max(cat.count > 0 ? 6 : 0, cat.sharePercent)}%` }}
                  />
                </div>

                <div className="mt-2.5 grid grid-cols-2 gap-2 text-[11px] tabular-nums">
                  <div>
                    <span className="block text-ink-muted font-semibold">Valor médio</span>
                    <strong className="text-ink font-extrabold">
                      {cat.avgPrice > 0 ? formatBRL(cat.avgPrice) : "—"}
                    </strong>
                  </div>
                  <div className="text-right">
                    <span className="block text-ink-muted font-semibold">Comissão média</span>
                    <strong className="text-deal-green font-extrabold">
                      {cat.avgCommPct !== null
                        ? `${cat.avgCommPct.toFixed(1).replace(".", ",")}%`
                        : "—"}
                      {cat.avgCommVal !== null ? ` (${formatBRL(cat.avgCommVal)})` : ""}
                    </strong>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Filter & Sort Controls for Full Table */}
      <div className="rounded-xl bg-surface-subtle border border-line p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[240px]">
          <div className="relative flex-1 min-w-[180px] max-w-xs">
            <MagnifyingGlass className="w-4 h-4 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar nº, nome ou loja..."
              className="w-full pl-9 pr-3 py-2 rounded-lg border border-line-strong bg-white text-xs font-medium text-ink focus:outline-none focus:border-berry"
            />
          </div>

          <select
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value as CategoryId)}
            className="px-3 py-2 rounded-lg border border-line-strong bg-white text-xs font-bold text-ink"
          >
            <option value="todos">Todas as categorias ({allProducts.length})</option>
            {CATEGORY_TILES.filter((c) => c.id !== "todos").map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>

          <select
            value={selectedPlatform}
            onChange={(e) =>
              setSelectedPlatform(e.target.value as "Todas" | StorePlatform)
            }
            className="px-3 py-2 rounded-lg border border-line-strong bg-white text-xs font-bold text-ink"
          >
            <option value="Todas">Todas plataformas</option>
            <option value="Shopee">Só Shopee</option>
            <option value="Mercado Livre">Só Mercado Livre</option>
          </select>
        </div>

        <div className="flex items-center gap-2">
          <label htmlFor="inventory-sort" className="text-[11px] font-bold text-ink-muted">
            Ordenar:
          </label>
          <select
            id="inventory-sort"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortOption)}
            className="px-3 py-2 rounded-lg border border-line-strong bg-white text-xs font-bold text-ink"
          >
            <option value="number_asc">Número (#001 →)</option>
            <option value="commission_value_desc">Maior comissão (R$)</option>
            <option value="commission_pct_desc">Maior comissão (%)</option>
            <option value="price_desc">Maior preço</option>
            <option value="price_asc">Menor preço</option>
            <option value="clicks_desc">Mais clicados</option>
          </select>
        </div>
      </div>

      {/* Complete Products + Prices + Commissions Table */}
      <div className="overflow-x-auto rounded-xl border border-line bg-white">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="bg-surface-subtle border-b border-line text-[11px] font-extrabold uppercase tracking-wider text-ink-muted">
              <th className="py-3 px-3">Nº</th>
              <th className="py-3 px-3">Produto</th>
              <th className="py-3 px-3">Categoria</th>
              <th className="py-3 px-3 text-right">Valor</th>
              <th className="py-3 px-3 text-right">
                <span className="inline-flex items-center gap-1">
                  <Percent weight="bold" className="w-3.5 h-3.5 text-deal-green" />
                  Comissão %
                </span>
              </th>
              <th className="py-3 px-3 text-right">Comissão (R$)</th>
              <th className="py-3 px-3 text-center">Cliques</th>
              <th className="py-3 px-3 text-right">Link</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line tabular-nums">
            {filteredRows.map((row) => {
              const p = row.product;
              return (
                <tr key={p.id} className="hover:bg-surface-subtle/60 transition-colors">
                  <td className="py-2.5 px-3">
                    <span className="px-2 py-0.5 rounded bg-ink text-[#FFE600] font-promo text-xs font-black">
                      {formatProductNumber(p.productNumber)}
                    </span>
                  </td>
                  <td className="py-2.5 px-3">
                    <div className="flex items-center gap-2.5 min-w-[210px] max-w-[340px]">
                      <img
                        src={p.image}
                        alt={p.shortTitle}
                        referrerPolicy="no-referrer"
                        className="w-9 h-9 rounded-lg object-cover border border-line shrink-0"
                      />
                      <div className="min-w-0">
                        <button
                          type="button"
                          onClick={() => onInspectProduct(p)}
                          className="text-left font-bold text-ink hover:text-berry line-clamp-1 cursor-pointer"
                        >
                          {p.title}
                        </button>
                        <div className="flex items-center gap-1.5 mt-0.5">
                          <span
                            className={`px-1.5 py-0.2 rounded text-[10px] font-extrabold ${
                              p.platform === "Mercado Livre"
                                ? "bg-[#FFE600] text-[#1A2138]"
                                : "bg-[#EE4D2D]/12 text-[#EE4D2D]"
                            }`}
                          >
                            {p.platform}
                          </span>
                          <span className="text-[10.5px] text-ink-muted truncate">
                            {p.storeName}
                          </span>
                        </div>
                      </div>
                    </div>
                  </td>
                  <td className="py-2.5 px-3 whitespace-nowrap">
                    <span className="px-2 py-0.5 rounded-md bg-surface-subtle border border-line font-bold text-ink-secondary">
                      {p.categoryLabel}
                    </span>
                  </td>
                  <td className="py-2.5 px-3 text-right font-extrabold text-ink whitespace-nowrap">
                    {row.effectivePrice > 0 ? formatBRL(row.effectivePrice) : "—"}
                  </td>
                  <td className="py-2.5 px-3 text-right whitespace-nowrap">
                    {row.commissionPercent !== null ? (
                      <span className="px-2 py-0.5 rounded-md bg-deal-green-soft text-deal-green font-extrabold">
                        {row.commissionPercent.toFixed(1).replace(".", ",")}%
                      </span>
                    ) : loadingCommissions && p.platform === "Shopee" ? (
                      <span className="text-ink-muted">...</span>
                    ) : (
                      <span className="text-ink-muted">—</span>
                    )}
                  </td>
                  <td className="py-2.5 px-3 text-right font-extrabold text-deal-green whitespace-nowrap">
                    {row.commissionValue !== null ? formatBRL(row.commissionValue) : "—"}
                  </td>
                  <td className="py-2.5 px-3 text-center font-bold text-ink">
                    {row.buyClicks}
                  </td>
                  <td className="py-2.5 px-3 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await navigator.clipboard.writeText(p.affiliateUrl);
                            onShowToast(
                              `Link do ${formatProductNumber(p.productNumber)} copiado!`
                            );
                          } catch {
                            onShowToast("Não foi possível copiar o link.");
                          }
                        }}
                        title="Copiar link afiliado"
                        className="p-1.5 rounded-lg border border-line-strong hover:border-berry text-ink-secondary hover:text-berry cursor-pointer"
                      >
                        <Copy weight="bold" className="w-3.5 h-3.5" />
                      </button>
                      <a
                        href={
                          /^https:\/\//i.test(p.affiliateUrl)
                            ? p.affiliateUrl
                            : "https://shopee.com.br"
                        }
                        target="_blank"
                        rel="noopener noreferrer"
                        title="Abrir oferta na loja"
                        className="p-1.5 rounded-lg border border-line-strong hover:border-berry text-ink-secondary hover:text-berry"
                      >
                        <ArrowSquareOut weight="bold" className="w-3.5 h-3.5" />
                      </a>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>

        {filteredRows.length === 0 && (
          <div className="p-8 text-center text-xs font-semibold text-ink-muted">
            Nenhum produto encontrado com esses filtros.
          </div>
        )}
      </div>

      {/* Footer note with export shortcut */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-ink-muted pt-1">
        <span>
          Exibindo <strong className="text-ink">{filteredRows.length}</strong> de{" "}
          <strong className="text-ink">{allProducts.length}</strong> produtos · A exportação inclui exatamente os produtos filtrados acima.
        </span>
        <button
          type="button"
          onClick={handleExportCsv}
          className="inline-flex items-center gap-1 font-bold text-berry hover:underline cursor-pointer"
        >
          <DownloadSimple weight="bold" className="w-3.5 h-3.5" />
          <span>Baixar planilha agora (.csv)</span>
        </button>
      </div>
    </div>
  );
}
