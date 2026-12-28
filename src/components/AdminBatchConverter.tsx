import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowSquareOut,
  ArrowsClockwise,
  Check,
  CheckCircle,
  Copy,
  FileCsv,
  LinkSimple,
  PlusCircle,
  Sparkle,
  Tag,
  Trash,
  WarningCircle,
} from "@phosphor-icons/react";
import {
  CATEGORY_TILES,
  type CategoryId,
  formatBRL,
  formatProductNumber,
} from "../data/achadinhosCatalog";
import { saveAdminProduct } from "../firebase";

interface BatchConvertedItem {
  originalUrl: string;
  status: "converted" | "error";
  error: string | null;
  platform: "Shopee" | "Mercado Livre" | null;
  affiliateUrl: string | null;
  conversionMethod?: string;
  subId?: string | null;
  title: string | null;
  price: number | null;
  originalPrice: number | null;
  commissionRate: number | null;
  commissionPercent: number | null;
  commissionValue: number | null;
  imageUrl: string;
  storeName: string | null;
  category: Exclude<CategoryId, "todos">;
  subcategory: string;
}

interface AdminBatchConverterProps {
  adminSessionToken: string | null;
  nextAvailableNumber: number;
  onShowToast: (msg: string) => void;
  onPublishedToCatalog?: () => void;
}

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

function extractUrlsFromText(raw: string): string[] {
  const matches = raw.match(/https?:\/\/[^\s<>"'`]+/gi) || [];
  const cleaned = matches
    .map((u) => u.replace(/[),.;!?]+$/, "").trim())
    .filter(Boolean);
  return Array.from(new Set(cleaned));
}

export function AdminBatchConverter({
  adminSessionToken,
  nextAvailableNumber,
  onShowToast,
  onPublishedToCatalog,
}: AdminBatchConverterProps) {
  const [rawLinksText, setRawLinksText] = useState("");
  const [subIdInput, setSubIdInput] = useState("ClubeAchadinhos");
  const [converting, setConverting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [results, setResults] = useState<BatchConvertedItem[]>([]);
  const [selectedIndexes, setSelectedIndexes] = useState<Set<number>>(new Set());
  const [publishedIndexes, setPublishedIndexes] = useState<Set<number>>(new Set());
  const [publishing, setPublishing] = useState(false);
  const [copiedIndex, setCopiedIndex] = useState<number | null>(null);
  const [copiedAll, setCopiedAll] = useState(false);
  const convertAbortRef = useRef<AbortController | null>(null);
  const cancelReasonRef = useRef<"user" | "timeout" | null>(null);

  useEffect(() => {
    return () => {
      convertAbortRef.current?.abort();
    };
  }, []);

  const detectedLinks = useMemo(() => extractUrlsFromText(rawLinksText), [rawLinksText]);
  const convertedItems = useMemo(
    () =>
      results
        .map((item, idx) => ({ item, idx }))
        .filter(({ item }) => item.status === "converted" && item.affiliateUrl),
    [results]
  );

  const handleCancelConversion = () => {
    cancelReasonRef.current = "user";
    convertAbortRef.current?.abort();
  };

  const handleConvertAll = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminSessionToken) {
      setErrorMsg("Sessão administrativa expirada. Faça login novamente.");
      return;
    }
    if (detectedLinks.length === 0) {
      setErrorMsg("Cole pelo menos um link válido da Shopee (começando com https://).");
      return;
    }

    convertAbortRef.current?.abort();
    const controller = new AbortController();
    convertAbortRef.current = controller;
    cancelReasonRef.current = null;

    setConverting(true);
    setErrorMsg(null);
    setPublishedIndexes(new Set());

    const linksToSend = detectedLinks.slice(0, 30);
    const timeoutMs = Math.min(90000, Math.max(25000, linksToSend.length * 6000));
    const timer = window.setTimeout(() => {
      cancelReasonRef.current = "timeout";
      controller.abort();
    }, timeoutMs);

    try {
      const res = await fetch("/api/admin/convert-links-batch", {
        method: "POST",
        signal: controller.signal,
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${adminSessionToken}`,
          "X-Admin-Token": adminSessionToken,
        },
        body: JSON.stringify({
          links: linksToSend,
          subId: subIdInput.trim(),
        }),
      });

      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        convertedCount?: number;
        total?: number;
        results?: BatchConvertedItem[];
        error?: string;
      };

      if (!res.ok || !Array.isArray(data.results)) {
        setErrorMsg(data.error || "Não foi possível converter os links no momento.");
        return;
      }

      setResults(data.results);
      const preselected = new Set<number>();
      data.results.forEach((item, idx) => {
        if (item.status === "converted" && item.affiliateUrl) {
          preselected.add(idx);
        }
      });
      setSelectedIndexes(preselected);

      onShowToast(
        `${data.convertedCount || 0} de ${data.total || linksToSend.length} links convertidos na sua API Shopee!`
      );
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        setErrorMsg(
          cancelReasonRef.current === "user"
            ? "Conversão cancelada."
            : "A API da Shopee demorou mais que o esperado para responder. Tente novamente agora."
        );
      } else {
        setErrorMsg("Falha de conexão ao converter os links. Tente novamente.");
      }
    } finally {
      window.clearTimeout(timer);
      if (convertAbortRef.current === controller) {
        convertAbortRef.current = null;
      }
      setConverting(false);
    }
  };

  const handleCopyAllConverted = async () => {
    if (convertedItems.length === 0) return;
    const text = convertedItems
      .map(({ item }) => {
        const pricePart = item.price ? ` · ${formatBRL(item.price)}` : "";
        return `${item.title || "Produto Shopee"}${pricePart}\n${item.affiliateUrl}`;
      })
      .join("\n\n");

    try {
      await navigator.clipboard.writeText(text);
      setCopiedAll(true);
      onShowToast(`${convertedItems.length} links convertidos copiados!`);
      window.setTimeout(() => setCopiedAll(false), 2500);
    } catch {
      onShowToast("Não foi possível copiar automaticamente.");
    }
  };

  const handleCopyOnlyUrls = async () => {
    if (convertedItems.length === 0) return;
    const text = convertedItems.map(({ item }) => item.affiliateUrl).join("\n");
    try {
      await navigator.clipboard.writeText(text);
      onShowToast(`${convertedItems.length} links curtos copiados (um por linha)!`);
    } catch {
      onShowToast("Não foi possível copiar os links.");
    }
  };

  const handleExportConvertedCsv = () => {
    if (results.length === 0) return;
    const headers = [
      "Status",
      "Produto",
      "Categoria",
      "Preço (R$)",
      "Comissão (%)",
      "Comissão Estimada (R$)",
      "Nosso Link Oficial Afiliado",
      "Link Original Colado",
      "SubID",
    ];
    const rows = results.map((item) => [
      item.status === "converted" ? "Convertido" : `Erro: ${item.error || ""}`,
      item.title || "",
      CATEGORY_TILES.find((c) => c.id === item.category)?.label || item.category,
      item.price ? item.price.toFixed(2).replace(".", ",") : "",
      item.commissionPercent !== null
        ? `${item.commissionPercent.toFixed(2).replace(".", ",")}%`
        : "",
      item.commissionValue !== null
        ? item.commissionValue.toFixed(2).replace(".", ",")
        : "",
      item.affiliateUrl || "",
      item.originalUrl,
      item.subId || "",
    ]);

    const lines = [
      headers.map(escapeCsvCell).join(";"),
      ...rows.map((r) => r.map(escapeCsvCell).join(";")),
    ];
    const blob = new Blob(["\uFEFF" + lines.join("\r\n")], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `links-convertidos-shopee-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    onShowToast("Planilha com os links convertidos exportada!");
  };

  const handlePublishSelectedToCatalog = async () => {
    const targets = convertedItems.filter(
      ({ idx }) => selectedIndexes.has(idx) && !publishedIndexes.has(idx)
    );
    if (targets.length === 0) {
      onShowToast("Selecione pelo menos um produto convertido ainda não publicado.");
      return;
    }

    setPublishing(true);
    let nextNum = nextAvailableNumber;
    let savedCount = 0;
    const newlyPublished = new Set(publishedIndexes);

    try {
      for (const { item, idx } of targets) {
        if (!item.affiliateUrl) continue;
        const safeImg = item.imageUrl || "/favicon.svg";
        await saveAdminProduct({
          productNumber: nextNum,
          title: item.title || `Achadinho Shopee #${String(nextNum).padStart(3, "0")}`,
          category: item.category,
          subcategoryLabel: item.subcategory || "Destaque",
          platform: "Shopee",
          affiliateUrl: item.affiliateUrl,
          image: safeImg,
          gallery: [safeImg],
          hasMarketplaceVideo: true,
          price: item.price && item.price > 0 ? item.price : 0,
          originalPrice:
            item.originalPrice && item.price && item.originalPrice > item.price
              ? item.originalPrice
              : item.price || 0,
          storeName: item.storeName || "Loja Parceira Shopee",
          storeBadge: "Indicado",
          freeShipping: false,
          isFullDelivery: false,
          shippingVerified: false,
          rotateAsAd: false,
          isFlashDeal: true,
          adHeadline: "Oferta Selecionada Hoje",
          curatorNote:
            "Link convertido automaticamente via API Oficial de Afiliados Shopee no Clube de Achadinhos.",
          active: true,
        });
        newlyPublished.add(idx);
        nextNum += 1;
        savedCount += 1;
      }

      setPublishedIndexes(newlyPublished);
      onShowToast(
        `${savedCount} ${
          savedCount === 1 ? "produto publicado" : "produtos publicados"
        } na vitrine com numeração sequencial!`
      );
      onPublishedToCatalog?.();
    } catch {
      onShowToast("Erro ao publicar alguns produtos. Verifique seu acesso ADM e tente novamente.");
    } finally {
      setPublishing(false);
    }
  };

  const toggleSelect = (idx: number) => {
    setSelectedIndexes((prev) => {
      const next = new Set(prev);
      if (next.has(idx)) next.delete(idx);
      else next.add(idx);
      return next;
    });
  };

  const pendingPublishCount = convertedItems.filter(
    ({ idx }) => selectedIndexes.has(idx) && !publishedIndexes.has(idx)
  ).length;

  return (
    <div className="p-5 sm:p-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-line">
        <div>
          <h2 className="font-display text-lg sm:text-xl font-black text-ink flex items-center gap-2">
            <Sparkle weight="fill" className="w-5 h-5 text-berry" />
            <span>Conversor em Lote · Vários Links Shopee na Nossa API</span>
          </h2>
          <p className="text-xs text-ink-secondary mt-0.5">
            Cole quantos links comuns da Shopee quiser (até 30 por vez). O servidor converte todos automaticamente para os seus links oficiais de afiliado (<strong className="text-ink">s.shopee.com.br</strong>), puxa preço e comissão, e ainda permite publicar direto na vitrine.
          </p>
        </div>
      </div>

      {/* Input Form */}
      <form onSubmit={handleConvertAll} className="space-y-4">
        <div className="rounded-xl bg-surface-subtle border border-line p-4 sm:p-5 space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label
              htmlFor="batch-links-textarea"
              className="text-xs sm:text-sm font-extrabold text-ink flex items-center gap-2"
            >
              <LinkSimple weight="bold" className="w-4 h-4 text-berry" />
              <span>Cole seus links da Shopee abaixo (um por linha ou junto com texto)</span>
            </label>
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-1 rounded-md bg-white border border-line text-[11px] font-extrabold text-ink tabular-nums">
                {detectedLinks.length}{" "}
                {detectedLinks.length === 1 ? "link detectado" : "links detectados"}
                {detectedLinks.length > 30 ? " (máx. 30 por lote)" : ""}
              </span>
              {rawLinksText && (
                <button
                  type="button"
                  onClick={() => {
                    setRawLinksText("");
                    setErrorMsg(null);
                  }}
                  className="text-[11px] font-bold text-ink-muted hover:text-berry inline-flex items-center gap-1 cursor-pointer"
                >
                  <Trash weight="bold" className="w-3.5 h-3.5" />
                  <span>Limpar</span>
                </button>
              )}
            </div>
          </div>

          <textarea
            id="batch-links-textarea"
            rows={6}
            value={rawLinksText}
            onChange={(e) => {
              setRawLinksText(e.target.value);
              if (errorMsg) setErrorMsg(null);
            }}
            placeholder={`Cole um link por linha, por exemplo:\nhttps://shopee.com.br/produto-1-i.123456.789012\nhttps://shopee.com.br/produto-2-i.654321.210987\nhttps://s.shopee.com.br/xxxxxxx`}
            className="w-full p-3.5 rounded-xl border border-line-strong bg-white text-xs sm:text-sm font-mono text-ink placeholder:text-ink-muted/80 focus:outline-none focus:ring-2 focus:ring-berry/25 focus:border-berry"
          />

          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div className="w-full sm:max-w-xs">
              <label
                htmlFor="batch-subid-input"
                className="block text-[11px] font-extrabold text-ink-secondary mb-1 flex items-center gap-1"
              >
                <Tag weight="bold" className="w-3.5 h-3.5 text-berry" />
                <span>Etiqueta / SubID de rastreio (opcional)</span>
              </label>
              <input
                id="batch-subid-input"
                type="text"
                maxLength={32}
                value={subIdInput}
                onChange={(e) =>
                  setSubIdInput(e.target.value.replace(/[^a-zA-Z0-9_-]/g, ""))
                }
                placeholder="Ex: ClubeAchadinhos, Reels, GrupoVIP"
                className="w-full px-3 py-2 rounded-xl border border-line-strong bg-white text-xs font-bold text-ink focus:outline-none focus:border-berry"
              />
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {converting && (
                <button
                  type="button"
                  onClick={handleCancelConversion}
                  className="px-4 py-3 rounded-xl border border-line-strong bg-white hover:bg-surface-subtle text-xs font-extrabold text-ink-secondary cursor-pointer transition-colors"
                >
                  Cancelar
                </button>
              )}
              <button
                type="submit"
                disabled={converting || detectedLinks.length === 0}
                className="clube-sheen-btn px-6 py-3 rounded-xl text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 shrink-0"
              >
                <ArrowsClockwise
                  weight="bold"
                  className={`w-4.5 h-4.5 ${converting ? "animate-spin" : ""}`}
                />
                <span>
                  {converting
                    ? `Convertendo ${Math.min(detectedLinks.length, 30)} ${
                        detectedLinks.length === 1 ? "link" : "links"
                      } na API Shopee...`
                    : `Converter ${Math.min(detectedLinks.length, 30) || ""} ${
                        detectedLinks.length === 1 ? "Link" : "Links"
                      } Agora`}
                </span>
              </button>
            </div>
          </div>
        </div>

        {errorMsg && (
          <div className="p-3.5 rounded-xl bg-berry-soft border border-berry/25 text-berry text-xs font-semibold flex items-center gap-2">
            <WarningCircle weight="fill" className="w-4.5 h-4.5 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}
      </form>

      {/* Conversion Results */}
      {results.length > 0 && (
        <div className="space-y-4">
          {/* Batch Actions Bar */}
          <div className="rounded-xl bg-ink text-white p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div>
              <p className="font-display text-sm sm:text-base font-black">
                {convertedItems.length} de {results.length} links convertidos com sucesso
              </p>
              <p className="text-[11px] text-white/75">
                Todos os links verdes já estão autenticados na sua conta de afiliado Shopee prontos para gerar comissão.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={convertedItems.length === 0}
                onClick={() => void handleCopyAllConverted()}
                className="px-3.5 py-2 rounded-lg bg-[#FFE600] hover:bg-[#F2DA00] text-[#1A2138] text-xs font-black inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {copiedAll ? (
                  <Check weight="bold" className="w-4 h-4" />
                ) : (
                  <Copy weight="bold" className="w-4 h-4" />
                )}
                <span>{copiedAll ? "Copiados!" : "Copiar Título + Links"}</span>
              </button>

              <button
                type="button"
                disabled={convertedItems.length === 0}
                onClick={() => void handleCopyOnlyUrls()}
                className="px-3 py-2 rounded-lg bg-white/14 hover:bg-white/22 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <LinkSimple weight="bold" className="w-3.5 h-3.5" />
                <span>Só Links</span>
              </button>

              <button
                type="button"
                onClick={handleExportConvertedCsv}
                className="px-3 py-2 rounded-lg bg-white/14 hover:bg-white/22 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <FileCsv weight="fill" className="w-4 h-4 text-[#FFE600]" />
                <span>Planilha (.csv)</span>
              </button>

              <button
                type="button"
                disabled={publishing || pendingPublishCount === 0}
                onClick={() => void handlePublishSelectedToCatalog()}
                className="px-3.5 py-2 rounded-lg bg-deal-green hover:bg-[#15803D] text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <PlusCircle weight="fill" className="w-4 h-4" />
                <span>
                  {publishing
                    ? "Publicando..."
                    : `Publicar ${pendingPublishCount} na Vitrine (${formatProductNumber(
                        nextAvailableNumber
                      )}+)`}
                </span>
              </button>
            </div>
          </div>

          {/* Individual Cards */}
          <div className="space-y-2.5">
            {results.map((item, idx) => {
              const isOk = item.status === "converted" && Boolean(item.affiliateUrl);
              const isSelected = selectedIndexes.has(idx);
              const isPublished = publishedIndexes.has(idx);
              const catLabel =
                CATEGORY_TILES.find((c) => c.id === item.category)?.label || item.category;

              return (
                <div
                  key={`${item.originalUrl}-${idx}`}
                  className={`rounded-xl border p-3.5 transition-colors ${
                    isOk
                      ? isPublished
                        ? "border-deal-green/50 bg-[#ECFDF5]/60"
                        : "border-line bg-white hover:border-berry/40"
                      : "border-berry/30 bg-berry-soft/40"
                  }`}
                >
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0 flex-1">
                      {isOk && (
                        <input
                          type="checkbox"
                          checked={isSelected}
                          disabled={isPublished}
                          onChange={() => toggleSelect(idx)}
                          aria-label={`Selecionar ${item.title || "produto"} para publicar`}
                          className="mt-1.5 w-4 h-4 accent-berry rounded cursor-pointer shrink-0"
                        />
                      )}

                      {item.imageUrl ? (
                        <img
                          src={item.imageUrl}
                          alt={item.title || "Produto Shopee"}
                          referrerPolicy="no-referrer"
                          className="w-14 h-14 rounded-xl object-cover border border-line bg-surface-subtle shrink-0"
                        />
                      ) : (
                        <div className="w-14 h-14 rounded-xl border border-line bg-surface-subtle flex items-center justify-center shrink-0">
                          {isOk ? (
                            <CheckCircle weight="fill" className="w-6 h-6 text-deal-green" />
                          ) : (
                            <WarningCircle weight="fill" className="w-6 h-6 text-berry" />
                          )}
                        </div>
                      )}

                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {isOk ? (
                            <span className="px-2 py-0.5 rounded bg-deal-green text-white text-[10px] font-extrabold uppercase">
                              Link Afiliado OK
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded bg-berry text-white text-[10px] font-extrabold uppercase">
                              Não convertido
                            </span>
                          )}
                          {isPublished && (
                            <span className="px-2 py-0.5 rounded bg-ink text-[#FFE600] text-[10px] font-extrabold uppercase">
                              Publicado na Vitrine
                            </span>
                          )}
                          {isOk && (
                            <span className="px-2 py-0.5 rounded bg-surface-subtle border border-line text-[10px] font-bold text-ink-secondary">
                              {catLabel}
                            </span>
                          )}
                          {item.commissionPercent !== null && (
                            <span className="px-2 py-0.5 rounded bg-deal-green-soft text-deal-green text-[10px] font-extrabold tabular-nums">
                              Comissão {item.commissionPercent.toFixed(1).replace(".", ",")}%
                              {item.commissionValue !== null
                                ? ` (${formatBRL(item.commissionValue)})`
                                : ""}
                            </span>
                          )}
                        </div>

                        <p className="text-xs sm:text-sm font-bold text-ink line-clamp-1">
                          {item.title || item.originalUrl}
                        </p>

                        {isOk && item.affiliateUrl ? (
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs tabular-nums">
                            {item.price && item.price > 0 && (
                              <strong className="text-berry font-extrabold">
                                {formatBRL(item.price)}
                              </strong>
                            )}
                            <span className="font-mono text-[11px] font-bold text-deal-green truncate max-w-full">
                              {item.affiliateUrl}
                            </span>
                          </div>
                        ) : (
                          <p className="text-xs font-semibold text-berry">
                            {item.error || "Não foi possível converter este link."}
                          </p>
                        )}
                      </div>
                    </div>

                    {isOk && item.affiliateUrl && (
                      <div className="flex items-center gap-1.5 shrink-0 self-end md:self-center">
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await navigator.clipboard.writeText(item.affiliateUrl!);
                              setCopiedIndex(idx);
                              onShowToast("Link oficial copiado!");
                              window.setTimeout(() => setCopiedIndex(null), 1800);
                            } catch {
                              onShowToast("Não foi possível copiar o link.");
                            }
                          }}
                          className="px-3 py-2 rounded-lg bg-berry hover:bg-berry-dark text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          {copiedIndex === idx ? (
                            <Check weight="bold" className="w-3.5 h-3.5" />
                          ) : (
                            <Copy weight="bold" className="w-3.5 h-3.5" />
                          )}
                          <span>{copiedIndex === idx ? "Copiado" : "Copiar Link"}</span>
                        </button>
                        <a
                          href={item.affiliateUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          title="Testar link convertido"
                          className="p-2 rounded-lg bg-white border border-line-strong text-ink hover:text-berry"
                        >
                          <ArrowSquareOut weight="bold" className="w-4 h-4" />
                        </a>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
