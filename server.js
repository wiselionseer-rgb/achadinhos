import dotenv from "dotenv";
import express from "express";
import { GoogleGenAI } from "@google/genai";
import crypto from "crypto";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const APP_ROOT = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(APP_ROOT, ".env") });
dotenv.config();

const LIVE_PRICE_CACHE = new Map();
const LIVE_PRICE_TTL_MS = 10 * 60 * 1000;

function getGeminiClient() {
  const apiKey = (process.env.GEMINI_API_KEY || "").trim();
  if (!apiKey || apiKey === "MY_GEMINI_API_KEY") return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

const PORT = Number(process.env.PORT) || 3000;

const ALLOWED_HOSTS = new Set([
  "shopee.com.br",
  "www.shopee.com.br",
  "s.shopee.com.br",
  "shope.ee",
  "shp.ee",
  "br.shp.ee",
  "mercadolivre.com.br",
  "www.mercadolivre.com.br",
  "produto.mercadolivre.com.br",
  "lista.mercadolivre.com.br",
  "mercadolivre.com",
  "www.mercadolivre.com",
  "meli.la",
]);

function isAllowedMarketplaceUrl(raw) {
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "https:") return null;
    const host = parsed.hostname.toLowerCase();
    if (!ALLOWED_HOSTS.has(host)) return null;
    return parsed;
  } catch {
    return null;
  }
}

function isAllowedImageUrl(raw) {
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "https:") return false;
    const host = parsed.hostname.toLowerCase();
    return (
      host === "down-br.img.susercontent.com" ||
      host === "cf.shopee.com.br" ||
      host === "http2.mlstatic.com" ||
      host.endsWith(".susercontent.com") ||
      host.endsWith(".shopee.com.br") ||
      host.endsWith(".shopeemobile.com") ||
      host.endsWith(".mlstatic.com")
    );
  } catch {
    return false;
  }
}

function isAllowedVideoUrl(raw) {
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "https:") return false;
    const host = parsed.hostname.toLowerCase();
    return (
      host === "cvf.shopee.com.br" ||
      host.endsWith(".vod.susercontent.com") ||
      host.endsWith(".susercontent.com") ||
      host.endsWith(".shopee.com.br")
    );
  } catch {
    return false;
  }
}

function extractShopeeImageKey(imgUrl) {
  const m = String(imgUrl || "").match(/\/file\/([a-zA-Z0-9_-]{8,96})(?:_tn)?(?:\.[a-z]+)?(?:\?|$)/i);
  return m ? m[1].toLowerCase() : String(imgUrl || "").trim().toLowerCase();
}

function detectPlatform(hostname) {
  const h = hostname.toLowerCase();
  if (h.includes("shopee") || h.includes("shope.ee")) return "Shopee";
  return "Mercado Livre";
}

function prettifySlug(slug) {
  const lowerWords = new Set(["de", "da", "do", "das", "dos", "e", "em", "com", "para", "por", "a", "o"]);
  return decodeURIComponent(slug)
    .replace(/-i\.\d+\.\d+.*$/i, "")
    .replace(/[-_]+/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((word, idx) => {
      const lower = word.toLowerCase();
      if (idx > 0 && lowerWords.has(lower)) return lower;
      if (/^[0-9]+[a-zA-Z]*$/.test(word)) return word;
      return lower.charAt(0).toUpperCase() + lower.slice(1);
    })
    .join(" ");
}

function classifyProduct(title) {
  const normalized = title
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

  const rules = [
    {
      category: "casa",
      patterns: [
        { re: /\b(arvore de natal|enfeite de natal|decoracao natalina|guirlanda|pisca pisca|papai noel|natalina|natalino|natal)\b/, sub: "Natal & Decoração", weight: 4 },
        { re: /\b(lencol|jogo de cama|edredom|cobertor|manta|travesseiro|fronha|capa de almofada|colcha|toalha|tapete|cortina|cama box|colchao)\b/, sub: "Cama, Mesa & Banho", weight: 3 },
        { re: /\b(luminaria|abajur|fita led|lampada|lustre|pendente|arandela|projetor galaxia|luz noturna|refletor)\b/, sub: "Iluminação", weight: 3 },
        { re: /\b(bicicleta|bike|mtb|aro 29|aro 26|aro 24|patinete|capacete|esteira|halter|academia|barraca|camping)\b/, sub: "Bikes & Esporte", weight: 4 },
        { re: /\b(vaso|quadro|decoracao|decorativo|difusor|umidificador|aromatizador|vela aromatica|relogio de parede|sofa|cadeira|escrivaninha|poltrona|estante|rack|ventilador|aquecedor|climatizador|ferramenta|parafusadeira|furadeira|cama pet|coleira|jardim|planta artificial|galhos)\b/, sub: "Decoração & Utilidades", weight: 2 },
      ],
    },
    {
      category: "roupas",
      patterns: [
        { re: /\b(pijama|baby doll|babydoll|camisola|robe)\b/, sub: "Pijamas & Baby Doll", weight: 4 },
        { re: /\b(lingerie|sutia|calcinha|cueca|meia|meias|espartilho)\b/, sub: "Moda Íntima", weight: 3 },
        { re: /\b(vestido|saia|macacao|macaquinho|conjunto feminino)\b/, sub: "Vestidos & Conjuntos", weight: 3 },
        { re: /\b(blusa|camiseta|camisa|cropped|regata|moletom|casaco|jaqueta|sueter|cardiga|blazer)\b/, sub: "Blusas & Casacos", weight: 3 },
        { re: /\b(short|shorts|bermuda|calca|legging|jeans|jogger|biquini|maio|saia shorts)\b/, sub: "Shorts, Calças & Fitness", weight: 2 },
        { re: /\b(roupa|moda feminina|moda masculina|polo|t-shirt|body feminino)\b/, sub: "Moda & Vestuário", weight: 2 },
      ],
    },
    {
      category: "beleza",
      patterns: [
        { re: /\b(serum|skincare|vitamina c|retinol|acido hialuronico|niacinamida|hidratante facial|protetor solar|sabonete facial|agua micelar|esfoliante|tonico facial|creme facial)\b/, sub: "Séruns & Skincare", weight: 4 },
        { re: /\b(maquiagem|batom|gloss|base liquida|base facial|base matte|base de maquiagem|bb cream|cc cream|corretivo|rimel|mascara de cilios|delineador|blush|paleta de sombra|pincel de maquiagem|esponja de maquiagem|beauty blender)\b/, sub: "Maquiagem", weight: 4 },
        { re: /\b(espelho led|espelho de maquiagem|penteadeira|roller facial|gua sha|massageador facial)\b/, sub: "Espelhos LED & Acessórios", weight: 3 },
        { re: /\b(shampoo|condicionador|mascara capilar|secador de cabelo|chapinha|prancha de cabelo|escova secadora|modelador de cachos|babyliss|oleo capilar)\b/, sub: "Cabelos & Styling", weight: 3 },
        { re: /\b(perfume|body splash|colonia|desodorante|esmalte|unha em gel|depilador|barbeador|maquina de cortar cabelo|hidratante corporal)\b/, sub: "Perfumaria & Cuidados", weight: 3 },
      ],
    },
    {
      category: "tech",
      patterns: [
        { re: /\b(fone de ouvido|fone bluetooth|headphone|headset|earbud|airpods|tws|caixa de som|jbl|microfone|soundbar)\b/, sub: "Áudio & Fones", weight: 4 },
        { re: /\b(smartwatch|relogio inteligente|pulseira inteligente|mi band|apple watch)\b/, sub: "Smartwatches", weight: 4 },
        { re: /\b(celular|smartphone|iphone|samsung|xiaomi|motorola|tablet|ipad|capinha|pelicula|suporte celular)\b/, sub: "Celulares & Acessórios", weight: 3 },
        { re: /\b(carregador|powerbank|power bank|cabo usb|usb-c|fonte turbo|adaptador|hub usb|tomada inteligente|alexa|echo dot|camera wifi)\b/, sub: "Carregadores & Smart Home", weight: 3 },
        { re: /\b(teclado|mouse|mousepad|notebook|monitor|webcam|ssd|pendrive|gamer|controle|joystick|videogame|ring light|tripe)\b/, sub: "Informática & Gamer", weight: 3 },
      ],
    },
    {
      category: "cozinha",
      patterns: [
        { re: /\b(copo termico|garrafa termica|stanley|squeeze|caneca|garrafa de agua|garrafa motivacional)\b/, sub: "Copos & Garrafas Térmicas", weight: 4 },
        { re: /\b(cafeteira|expresso|moedor de cafe|chaleira|bule|prensa francesa|capsula de cafe)\b/, sub: "Café & Chá", weight: 4 },
        { re: /\b(liquidificador|mixer|processador de alimentos|triturador|batedeira|air fryer|airfryer|fritadeira|sanduicheira|torradeira|forno eletrico|panela eletrica)\b/, sub: "Eletroportáteis", weight: 4 },
        { re: /\b(panela|frigideira|jogo de panelas|assadeira|faqueiro|talher|prato|pote hermetico|marmita|escorredor|cozinha|utensilio)\b/, sub: "Panelas & Utensílios", weight: 3 },
      ],
    },
    {
      category: "moda",
      patterns: [
        { re: /\b(bolsa|mochila|carteira|necessaire|mala de viagem|sacola|pochete|shoulder bag|clutch)\b/, sub: "Bolsas & Mochilas", weight: 3 },
        { re: /\b(tenis|sapato|sandalia|chinelo|bota|rasteirinha|salto alto|mocassim|sapatilha|calcado)\b/, sub: "Calçados", weight: 3 },
        { re: /\b(oculos de sol|oculos|bone|chapeu|cinto|relogio analogico|colar|brinco|anel|pulseira|semijoia|joia|bijuteria|lenco)\b/, sub: "Acessórios & Joias", weight: 2 },
      ],
    },
    {
      category: "organizacao",
      patterns: [
        { re: /\b(organizador|caixa organizadora|cesto organizador|colmeia organizadora|porta treco|porta maquiagem|acrilico organizador)\b/, sub: "Organizadores & Caixas", weight: 4 },
        { re: /\b(cabide|sapateira|arara de roupas|prateleira|nicho|gancho adesivo|suporte adesivo|porta tempero|dispenser)\b/, sub: "Armário & Prateleiras", weight: 3 },
        { re: /\b(lixeira|mop|rodo magico|vassoura|aspirador|lavanderia|varal|saco a vacuo)\b/, sub: "Limpeza & Lavanderia", weight: 3 },
      ],
    },
  ];

  let best = null;
  for (const rule of rules) {
    let score = 0;
    let topSub = null;
    let topKeyword = null;
    let topWeight = 0;

    for (const pat of rule.patterns) {
      const m = normalized.match(pat.re);
      if (m) {
        const phraseBonus = m[0].includes(" ") ? 2 : 0;
        const w = pat.weight + phraseBonus;
        score += w;
        if (w > topWeight) {
          topWeight = w;
          topSub = pat.sub;
          topKeyword = m[0];
        }
      }
    }

    if (score > 0 && (!best || score > best.score)) {
      best = {
        score,
        category: rule.category,
        subcategory: topSub,
        matchedKeyword: topKeyword,
      };
    }
  }

  if (best) {
    return {
      category: best.category,
      subcategory: best.subcategory,
      matchedKeyword: best.matchedKeyword,
    };
  }

  return {
    category: "casa",
    subcategory: "Casa & Utilidades",
    matchedKeyword: null,
  };
}

function suggestCategory(title) {
  return classifyProduct(title).category;
}

function decodeHtmlEntities(str) {
  return str
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#(\d+);/g, (_m, dec) => String.fromCharCode(Number(dec)))
    .replace(/&#x([0-9a-f]+);/gi, (_m, hex) => String.fromCharCode(parseInt(hex, 16)))
    .trim();
}

function extractMeta(html, attrName, attrValue) {
  const pattern1 = new RegExp(
    `<meta[^>]+${attrName}=["']${attrValue}["'][^>]+content=["']([^"']+)["']`,
    "i"
  );
  const pattern2 = new RegExp(
    `<meta[^>]+content=["']([^"']+)["'][^>]+${attrName}=["']${attrValue}["']`,
    "i"
  );
  const match = html.match(pattern1) || html.match(pattern2);
  return match ? decodeHtmlEntities(match[1]) : null;
}

/**
 * Optional official Shopee Affiliate Open API (Brazil) GraphQL lookup
 * Automatically activates when SHOPEE_APP_ID & SHOPEE_APP_SECRET are set in server secrets.
 */
function getShopeeAffiliateCreds() {
  let appId = (process.env.SHOPEE_APP_ID || "")
    .trim()
    .replace(/^["']+|["']+$/g, "")
    .replace(/^app\s*id\s*[:=]\s*/i, "")
    .trim();
  let secret = (process.env.SHOPEE_APP_SECRET || "")
    .trim()
    .replace(/^["']+|["']+$/g, "")
    .replace(/^(?:senha|secret|app\s*secret)\s*[:=]\s*/i, "")
    .trim();

  if (!/^\d{6,20}$/.test(appId) && /^\d{6,20}$/.test(secret)) {
    const tmp = appId;
    appId = secret;
    secret = tmp;
  }
  return { appId, secret };
}

function hasShopeeAffiliateCreds() {
  const { appId, secret } = getShopeeAffiliateCreds();
  return Boolean(appId && secret);
}

const SHOPEE_MIN_INTERVAL_MS = 220;
const shopeeHighPriorityQueue = [];
const shopeeNormalQueue = [];
let shopeeWorkerRunning = false;
let shopeeLastCallAt = 0;
let shopeeCooldownUntil = 0;

function sleepMs(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function pumpShopeeQueue() {
  if (shopeeWorkerRunning) return;
  shopeeWorkerRunning = true;
  try {
    while (shopeeHighPriorityQueue.length > 0 || shopeeNormalQueue.length > 0) {
      const entry =
        shopeeHighPriorityQueue.length > 0
          ? shopeeHighPriorityQueue.shift()
          : shopeeNormalQueue.shift();
      if (!entry) continue;

      const now = Date.now();
      const waitUntil = Math.max(
        shopeeLastCallAt + SHOPEE_MIN_INTERVAL_MS,
        shopeeCooldownUntil
      );
      if (waitUntil > now) {
        await sleepMs(waitUntil - now);
      }
      shopeeLastCallAt = Date.now();
      try {
        const result = await entry.task();
        entry.resolve(result);
      } catch (err) {
        entry.reject(err);
      }
    }
  } finally {
    shopeeWorkerRunning = false;
  }
}

function scheduleShopeeRequest(task, options = {}) {
  const highPriority = Boolean(options?.highPriority);
  return new Promise((resolve, reject) => {
    const queue = highPriority ? shopeeHighPriorityQueue : shopeeNormalQueue;
    queue.push({ task, resolve, reject });
    void pumpShopeeQueue();
  });
}

function extractShopeeErrorCode(errMsg) {
  const m = String(errMsg || "").match(/\[(\d{4,6})\]/);
  return m ? Number(m[1]) : null;
}

async function executeShopeeGraphQLOnce(appId, secret, query, variables) {
  const bodyObj = variables ? { query, variables } : { query };
  const payload = JSON.stringify(bodyObj);
  const timestamp = Math.floor(Date.now() / 1000);
  const signature = crypto
    .createHash("sha256")
    .update(`${appId}${timestamp}${payload}${secret}`)
    .digest("hex");

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6000);
  try {
    const res = await fetch("https://open-api.affiliate.shopee.com.br/graphql", {
      method: "POST",
      signal: controller.signal,
      headers: {
        "Content-Type": "application/json",
        Authorization: `SHA256 Credential=${appId},Timestamp=${timestamp},Signature=${signature}`,
      },
      body: payload,
    });
    clearTimeout(timer);
    const json = await res.json().catch(() => null);
    if (!res.ok) {
      const errMsg = String(json?.errors?.[0]?.message || `HTTP_${res.status}`);
      return {
        ok: false,
        error: errMsg,
        errorCode: extractShopeeErrorCode(errMsg),
        data: null,
        nodes: [],
      };
    }
    if (Array.isArray(json?.errors) && json.errors.length > 0) {
      const errMsg = String(json.errors[0]?.message || "graphql_error");
      const rawCode = json.errors[0]?.extensions?.code;
      const errorCode =
        typeof rawCode === "number"
          ? rawCode
          : extractShopeeErrorCode(errMsg);
      return {
        ok: false,
        error: errMsg,
        errorCode,
        data: null,
        nodes: [],
      };
    }
    const nodes = json?.data?.productOfferV2?.nodes;
    return {
      ok: true,
      error: null,
      errorCode: null,
      data: json?.data || null,
      nodes: Array.isArray(nodes) ? nodes : [],
    };
  } catch (err) {
    clearTimeout(timer);
    const msg =
      err && typeof err === "object" && err.name === "AbortError"
        ? "Tempo esgotado na consulta à API da Shopee."
        : err instanceof Error
        ? err.message
        : "network_error";
    return { ok: false, error: msg, errorCode: null, data: null, nodes: [] };
  }
}

async function callShopeeAffiliateGraphQL(
  query,
  variables = undefined,
  maxRetries = 1,
  options = {}
) {
  const { appId, secret } = getShopeeAffiliateCreds();
  if (!appId || !secret) {
    return { ok: false, error: "not_configured", errorCode: null, data: null, nodes: [] };
  }

  const highPriority = Boolean(options?.highPriority);
  let lastResult = null;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const result = await scheduleShopeeRequest(
      () => executeShopeeGraphQLOnce(appId, secret, query, variables),
      { highPriority }
    );
    lastResult = result;
    if (result.ok) {
      return result;
    }

    const isRateLimit =
      result.errorCode === 10030 || /rate\s*limit/i.test(result.error || "");
    const isSystemErr =
      result.errorCode === 10000 || /system\s*error/i.test(result.error || "");

    if (isRateLimit) {
      shopeeCooldownUntil = Math.max(shopeeCooldownUntil, Date.now() + 2000);
      if (attempt < maxRetries) {
        continue;
      }
      return result;
    }

    if (isSystemErr) {
      shopeeCooldownUntil = Math.max(shopeeCooldownUntil, Date.now() + 700);
      if (attempt < maxRetries) {
        continue;
      }
      return result;
    }

    // Non-retryable GraphQL error
    return result;
  }

  return (
    lastResult || {
      ok: false,
      error: "shopee_api_unavailable",
      errorCode: null,
      data: null,
      nodes: [],
    }
  );
}

const SHOPEE_CAMPAIGNS_CACHE = {
  expiresAt: 0,
  campaigns: [],
  shopOffers: [],
};
const SHOPEE_CAMPAIGNS_TTL_MS = 15 * 60 * 1000;

const SHOPEE_OFFER_NAME_PT = {
  health: "Saúde & Bem-Estar",
  beauty: "Beleza & Cuidados",
  "fashion accessories": "Acessórios de Moda",
  "home appliances": "Eletrodomésticos",
  "home & living": "Casa & Decoração",
  "men clothes": "Moda Masculina",
  "men shoes": "Calçados Masculinos",
  "women clothes": "Moda Feminina",
  "women shoes": "Calçados Femininos",
  "women bags": "Bolsas Femininas",
  "men bags": "Mochilas & Bolsas Masculinas",
  "mobile & gadgets": "Celulares & Gadgets",
  "computers & accessories": "Informática & PC",
  "travel & luggage": "Viagem & Malas",
  "sports & outdoors": "Esporte & Lazer",
  "toys, kids & babies": "Infantil & Brinquedos",
  "mom & baby": "Bebês & Maternidade",
  automotive: "Automotivo",
  audio: "Áudio & Fones",
  "gaming & consoles": "Games & Consoles",
  watches: "Relógios",
  pets: "Pet Shop",
  "food & beverages": "Alimentos & Bebidas",
  "cameras & drones": "Câmeras & Drones",
  stationery: "Papelaria",
  "hobbies & collections": "Hobbies & Coleções",
  "books & magazines": "Livros & Leitura",
  "motorcycles": "Motos & Acessórios",
};

function formatShopeeCampaignName(rawName) {
  const cleaned = String(rawName || "")
    .replace(/^[\s\-–—:|]+/, "")
    .replace(/\s+/g, " ")
    .trim();
  if (!cleaned) return "Campanha Oficial Shopee";
  const mapped = SHOPEE_OFFER_NAME_PT[cleaned.toLowerCase()];
  if (mapped) return `Ofertas Shopee: ${mapped}`;
  return cleaned;
}

let shopeeCampaignsInFlight = null;

async function fetchShopeeOfficialCampaigns(forceRefresh = false) {
  if (!hasShopeeAffiliateCreds()) {
    return { campaigns: [], shopOffers: [] };
  }
  if (!forceRefresh && Date.now() < SHOPEE_CAMPAIGNS_CACHE.expiresAt) {
    return {
      campaigns: SHOPEE_CAMPAIGNS_CACHE.campaigns,
      shopOffers: SHOPEE_CAMPAIGNS_CACHE.shopOffers,
    };
  }
  if (!forceRefresh && shopeeCampaignsInFlight) {
    return shopeeCampaignsInFlight;
  }

  const work = (async () => {
    const campaignFields =
      "commissionRate imageUrl offerLink originalLink offerName offerType categoryId collectionId periodStartTime periodEndTime";

    // Execute sequentially through global pacer to avoid Shopee QPS burst limits
    const latestCampaignRes = await callShopeeAffiliateGraphQL(
      `query { shopeeOfferV2(sortType: 1, limit: 20) { nodes { ${campaignFields} } } }`
    );
    const topCommissionCampaignRes = await callShopeeAffiliateGraphQL(
      `query { shopeeOfferV2(sortType: 2, limit: 16) { nodes { ${campaignFields} } } }`
    );
    const shopRes = await callShopeeAffiliateGraphQL(
      `query { shopOfferV2(sortType: 2, limit: 10) { nodes { commissionRate imageUrl offerLink shopId shopName ratingStar periodStartTime periodEndTime } } }`
    );

    const rawCampaignNodes = [
      ...(Array.isArray(latestCampaignRes.data?.shopeeOfferV2?.nodes)
        ? latestCampaignRes.data.shopeeOfferV2.nodes
        : []),
      ...(Array.isArray(topCommissionCampaignRes.data?.shopeeOfferV2?.nodes)
        ? topCommissionCampaignRes.data.shopeeOfferV2.nodes
        : []),
    ];
    const rawShopNodes = Array.isArray(shopRes.data?.shopOfferV2?.nodes)
      ? shopRes.data.shopOfferV2.nodes
      : [];

    // Prioritize official Collection/Event campaigns (offerType === 1) before generic categories
    rawCampaignNodes.sort((a, b) => {
      const aIsPromo = Number(a?.offerType) === 1 ? 0 : 1;
      const bIsPromo = Number(b?.offerType) === 1 ? 0 : 1;
      if (aIsPromo !== bIsPromo) return aIsPromo - bIsPromo;
      return (Number(b?.commissionRate) || 0) - (Number(a?.commissionRate) || 0);
    });

    const isVerifiedAffiliateShortLink = (link) =>
      typeof link === "string" &&
      /^https:\/\/s\.shopee\.com\.br\/[A-Za-z0-9]+/i.test(link.trim()) &&
      Boolean(isAllowedMarketplaceUrl(link));

    const seenImg = new Set();
    const seenNames = new Set();
    const campaigns = rawCampaignNodes
      .filter((node) => node && typeof node.imageUrl === "string" && isAllowedImageUrl(node.imageUrl))
      .filter((node) => isVerifiedAffiliateShortLink(node.offerLink))
      .filter((node) => {
        const k = extractShopeeImageKey(node.imageUrl);
        const nameKey = formatShopeeCampaignName(node.offerName).toLowerCase();
        if (seenImg.has(k) || seenNames.has(nameKey)) return false;
        seenImg.add(k);
        seenNames.add(nameKey);
        return true;
      })
      .slice(0, 8)
      .map((node, idx) => ({
        id: `shopee-camp-${node.collectionId || node.categoryId || idx}`,
        offerName: formatShopeeCampaignName(node.offerName),
        imageUrl: `/api/image-proxy?url=${encodeURIComponent(node.imageUrl)}`,
        offerLink: String(node.offerLink).trim(),
        commissionRate: Number(node.commissionRate) || 0,
        offerType: Number(node.offerType) || 1,
        periodEndTime: Number(node.periodEndTime) || 0,
      }));

    const shopOffers = rawShopNodes
      .filter((node) => node && typeof node.imageUrl === "string" && isAllowedImageUrl(node.imageUrl))
      .filter((node) => isVerifiedAffiliateShortLink(node.offerLink))
      .slice(0, 6)
      .map((node) => ({
        id: `shopee-shop-${node.shopId || Math.random().toString(36).slice(2, 8)}`,
        shopName: String(node.shopName || "Loja Oficial Shopee").trim(),
        imageUrl: `/api/image-proxy?url=${encodeURIComponent(node.imageUrl)}`,
        offerLink: String(node.offerLink).trim(),
        ratingStar: Number(node.ratingStar) || 4.9,
        commissionRate: Number(node.commissionRate) || 0,
      }));

    if (campaigns.length > 0 || shopOffers.length > 0) {
      SHOPEE_CAMPAIGNS_CACHE.expiresAt = Date.now() + SHOPEE_CAMPAIGNS_TTL_MS;
      SHOPEE_CAMPAIGNS_CACHE.campaigns = campaigns;
      SHOPEE_CAMPAIGNS_CACHE.shopOffers = shopOffers;
    } else if (SHOPEE_CAMPAIGNS_CACHE.campaigns.length > 0 || SHOPEE_CAMPAIGNS_CACHE.shopOffers.length > 0) {
      // Preserve last known good campaigns on temporary upstream error
      SHOPEE_CAMPAIGNS_CACHE.expiresAt = Date.now() + 60 * 1000;
      return {
        campaigns: SHOPEE_CAMPAIGNS_CACHE.campaigns,
        shopOffers: SHOPEE_CAMPAIGNS_CACHE.shopOffers,
      };
    } else {
      SHOPEE_CAMPAIGNS_CACHE.expiresAt = Date.now() + 30 * 1000;
    }

    return { campaigns, shopOffers };
  })().finally(() => {
    shopeeCampaignsInFlight = null;
  });

  shopeeCampaignsInFlight = work;
  return work;
}

const SHOPEE_OFFER_CACHE = new Map();
const SHOPEE_OFFER_INFLIGHT = new Map();
const SHOPEE_OFFER_TTL_MS = 20 * 60 * 1000;

function getCachedShopeeOffer(key) {
  const hit = SHOPEE_OFFER_CACHE.get(key);
  if (!hit) return undefined;
  if (Date.now() > hit.expiresAt) {
    SHOPEE_OFFER_CACHE.delete(key);
    return undefined;
  }
  return hit.offer;
}

function setCachedShopeeOffer(key, offer) {
  if (SHOPEE_OFFER_CACHE.size > 600) {
    const oldest = SHOPEE_OFFER_CACHE.keys().next().value;
    if (oldest) SHOPEE_OFFER_CACHE.delete(oldest);
  }
  SHOPEE_OFFER_CACHE.set(key, {
    expiresAt: Date.now() + (offer ? SHOPEE_OFFER_TTL_MS : 2 * 60 * 1000),
    offer,
  });
}

async function fetchShopeeAffiliateOffer(itemId, options = {}) {
  const { appId, secret } = getShopeeAffiliateCreds();
  if (!appId || !secret) return null;

  const cleanItemId = /^\d{5,20}$/.test(String(itemId || "")) ? String(itemId) : null;
  const cleanShopId = /^\d{3,20}$/.test(String(options.shopId || "")) ? String(options.shopId) : null;
  const titleHint = typeof options.title === "string" ? options.title.trim() : "";
  const allowKeywordFallback = options.allowKeywordFallback !== false;
  const highPriority = Boolean(options.highPriority);
  const maxRetries = typeof options.maxRetries === "number" ? options.maxRetries : 1;

  const cacheKey = cleanItemId
    ? `item:${cleanItemId}`
    : cleanShopId && titleHint
    ? `shop:${cleanShopId}:${titleHint.slice(0, 48).toLowerCase()}`
    : null;

  if (cacheKey && !options.forceRefresh) {
    const cached = getCachedShopeeOffer(cacheKey);
    if (cached !== undefined) return cached;
    if (SHOPEE_OFFER_INFLIGHT.has(cacheKey)) {
      return SHOPEE_OFFER_INFLIGHT.get(cacheKey);
    }
  }

  const lookupPromise = (async () => {
    const fields =
      "productName itemId shopId shopName priceMin priceMax priceDiscountRate imageUrl ratingStar sales productLink offerLink commissionRate";

    let rateLimited = false;

    // Attempt 1: direct itemId lookup (Int64)
    if (cleanItemId) {
      const q1 = `query { productOfferV2(itemId: ${cleanItemId}, limit: 5) { nodes { ${fields} } } }`;
      const r1 = await callShopeeAffiliateGraphQL(q1, undefined, maxRetries, { highPriority });
      if (r1.nodes.length > 0) {
        const found =
          r1.nodes.find((n) => String(n.itemId) === cleanItemId) || r1.nodes[0];
        if (cacheKey) setCachedShopeeOffer(cacheKey, found);
        return found;
      }
      if (r1.errorCode === 10030) {
        rateLimited = true;
      }

      // Attempt 2: shopId + itemId lookup only if Attempt 1 succeeded cleanly with 0 results
      if (!rateLimited && r1.ok && cleanShopId && !options.fastLookup) {
        const q2 = `query { productOfferV2(shopId: ${cleanShopId}, itemId: ${cleanItemId}, limit: 5) { nodes { ${fields} } } }`;
        const r2 = await callShopeeAffiliateGraphQL(q2, undefined, maxRetries, { highPriority });
        if (r2.nodes.length > 0) {
          const found =
            r2.nodes.find((n) => String(n.itemId) === cleanItemId) || r2.nodes[0];
          if (cacheKey) setCachedShopeeOffer(cacheKey, found);
          return found;
        }
        if (r2.errorCode === 10030) {
          rateLimited = true;
        }
      }
    }

    // Attempt 3: keyword search fallback (skip on rate-limit or bulk scans where itemId was already checked)
    if (!rateLimited && (allowKeywordFallback || !cleanItemId) && titleHint.length >= 4) {
      const shortKeyword = titleHint
        .replace(/[^\p{L}\p{N}\s]/gu, " ")
        .split(/\s+/)
        .filter((w) => w.length >= 2)
        .slice(0, 6)
        .join(" ");
      if (shortKeyword.length >= 4) {
        const q3 = `query SearchOffer($kw: String) { productOfferV2(keyword: $kw, limit: 20) { nodes { ${fields} } } }`;
        const r3 = await callShopeeAffiliateGraphQL(q3, { kw: shortKeyword }, maxRetries, {
          highPriority,
        });
        if (r3.nodes.length > 0) {
          if (cleanItemId) {
            const exactItem = r3.nodes.find((n) => String(n.itemId) === cleanItemId);
            if (exactItem) {
              if (cacheKey) setCachedShopeeOffer(cacheKey, exactItem);
              return exactItem;
            }
          }
          if (cleanShopId) {
            const sameShop = r3.nodes.find((n) => String(n.shopId) === cleanShopId);
            if (sameShop) {
              if (cacheKey) setCachedShopeeOffer(cacheKey, sameShop);
              return sameShop;
            }
          }
        }
      }
    }

    if (cacheKey && !rateLimited) {
      setCachedShopeeOffer(cacheKey, null);
    }
    return null;
  })().finally(() => {
    if (cacheKey) SHOPEE_OFFER_INFLIGHT.delete(cacheKey);
  });

  if (cacheKey) {
    SHOPEE_OFFER_INFLIGHT.set(cacheKey, lookupPromise);
  }
  return lookupPromise;
}

function parseShopeeOfferPricing(apiOffer) {
  if (!apiOffer) return { price: null, originalPrice: null };
  const rawMin = Number(apiOffer.priceMin ?? apiOffer.price ?? 0);
  const rawMax = Number(apiOffer.priceMax ?? 0);
  if (!Number.isFinite(rawMin) || rawMin <= 0) {
    return { price: null, originalPrice: null };
  }
  const price = Number(rawMin.toFixed(2));
  let originalPrice = null;

  const rawDiscount = Number(apiOffer.priceDiscountRate ?? 0);
  const discountPct =
    rawDiscount > 0 && rawDiscount < 1 ? rawDiscount * 100 : rawDiscount;

  if (Number.isFinite(rawMax) && rawMax > price) {
    originalPrice = Number(rawMax.toFixed(2));
  } else if (Number.isFinite(discountPct) && discountPct > 0 && discountPct < 95) {
    originalPrice = Number((price / (1 - discountPct / 100)).toFixed(2));
  }

  return { price, originalPrice };
}

function normalizeShopeeCommissionRate(raw) {
  const num = Number(raw);
  if (!Number.isFinite(num) || num <= 0) return null;
  const decimal = num > 1 ? num / 100 : num;
  if (decimal <= 0 || decimal >= 1) return null;
  return Number(decimal.toFixed(4));
}

function sanitizeSubId(raw) {
  if (typeof raw !== "string") return "";
  return raw
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, "")
    .slice(0, 32);
}

async function generateShopeeShortLink(originUrl, subIds = [], options = {}) {
  const parsed = isAllowedMarketplaceUrl(originUrl);
  if (!parsed || detectPlatform(parsed.hostname) !== "Shopee") {
    return { ok: false, shortLink: null, error: "Link Shopee inválido.", errorCode: null };
  }
  if (!hasShopeeAffiliateCreds()) {
    return {
      ok: false,
      shortLink: null,
      error: "API da Shopee não configurada no servidor.",
      errorCode: null,
    };
  }

  const highPriority = options?.highPriority !== false;
  const cleanSubIds = (Array.isArray(subIds) ? subIds : [])
    .map(sanitizeSubId)
    .filter(Boolean)
    .slice(0, 5);

  const mutationWithSubIds = `
    mutation GenerateShortLink($originUrl: String!, $subIds: [String!]) {
      generateShortLink(input: { originUrl: $originUrl, subIds: $subIds }) {
        shortLink
      }
    }
  `;
  const simpleMutation = `
    mutation GenerateShortLinkSimple($originUrl: String!) {
      generateShortLink(input: { originUrl: $originUrl }) {
        shortLink
      }
    }
  `;

  const res =
    cleanSubIds.length > 0
      ? await callShopeeAffiliateGraphQL(
          mutationWithSubIds,
          {
            originUrl: parsed.toString(),
            subIds: cleanSubIds,
          },
          1,
          { highPriority }
        )
      : await callShopeeAffiliateGraphQL(
          simpleMutation,
          {
            originUrl: parsed.toString(),
          },
          1,
          { highPriority }
        );

  const shortLink = res?.data?.generateShortLink?.shortLink;
  if (typeof shortLink === "string" && isAllowedMarketplaceUrl(shortLink)) {
    return { ok: true, shortLink: shortLink.trim(), error: null, errorCode: null };
  }

  // Fallback without subIds only if Shopee rejected custom subIds (skip if rate-limited or timed out)
  if (cleanSubIds.length > 0 && res?.errorCode !== 10030 && res?.errorCode !== null) {
    const retryRes = await callShopeeAffiliateGraphQL(
      simpleMutation,
      {
        originUrl: parsed.toString(),
      },
      0,
      { highPriority }
    );
    const retryLink = retryRes?.data?.generateShortLink?.shortLink;
    if (typeof retryLink === "string" && isAllowedMarketplaceUrl(retryLink)) {
      return { ok: true, shortLink: retryLink.trim(), error: null, errorCode: null };
    }
  }

  return {
    ok: false,
    shortLink: null,
    errorCode: res?.errorCode ?? null,
    error:
      res?.errorCode === 10030
        ? "Limite temporário de consultas da API Shopee atingido. Aguarde alguns segundos e tente novamente."
        : res?.error || "Não foi possível gerar o link curto na API da Shopee.",
  };
}

const SHOPEE_COMMISSION_CACHE = new Map();
const SHOPEE_COMMISSION_TTL_MS = 30 * 60 * 1000;

function getCachedCommission(key) {
  const hit = SHOPEE_COMMISSION_CACHE.get(key);
  if (!hit) return null;
  if (Date.now() > hit.expiresAt) {
    SHOPEE_COMMISSION_CACHE.delete(key);
    return null;
  }
  return hit.data;
}

function setCachedCommission(key, data) {
  if (SHOPEE_COMMISSION_CACHE.size > 500) {
    const oldest = SHOPEE_COMMISSION_CACHE.keys().next().value;
    if (oldest) SHOPEE_COMMISSION_CACHE.delete(oldest);
  }
  SHOPEE_COMMISSION_CACHE.set(key, {
    expiresAt: Date.now() + SHOPEE_COMMISSION_TTL_MS,
    data,
  });
}

async function runWithConcurrency(items, concurrency, worker) {
  const results = new Array(items.length);
  let cursor = 0;
  const runners = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (cursor < items.length) {
      const idx = cursor;
      cursor += 1;
      results[idx] = await worker(items[idx], idx);
    }
  });
  await Promise.all(runners);
  return results;
}

/**
 * Official public Mercado Livre Items API lookup (returns real photos, title, price, FULL status)
 */
async function fetchMercadoLivreItem(urlStr) {
  const idMatch = urlStr.match(/MLB-?(\d{6,15})/i);
  if (!idMatch) return null;
  const mlbId = `MLB${idMatch[1]}`;
  if (!/^MLB\d{6,15}$/.test(mlbId)) return null;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4500);
  try {
    const res = await fetch(`https://api.mercadolibre.com/items/${mlbId}`, {
      method: "GET",
      signal: controller.signal,
      headers: { Accept: "application/json" },
    });
    clearTimeout(timer);
    if (!res.ok) return null;
    const data = await res.json();
    if (!data || !data.title) return null;

    const pictures = Array.isArray(data.pictures)
      ? data.pictures
          .map((pic) => pic?.secure_url || pic?.url)
          .filter((u) => typeof u === "string" && isAllowedImageUrl(u.replace(/^http:/, "https:")))
          .map((u) => u.replace(/^http:/, "https:"))
          .slice(0, 10)
      : [];

    return {
      title: String(data.title),
      price: typeof data.price === "number" ? data.price : null,
      originalPrice:
        typeof data.original_price === "number" && data.original_price > data.price
          ? data.original_price
          : null,
      gallery: pictures,
      hasMarketplaceVideo: Boolean(data.video_id),
      freeShipping: Boolean(data.shipping?.free_shipping),
      isFull: data.shipping?.logistic_type === "fulfillment",
      soldQuantity: typeof data.sold_quantity === "number" ? data.sold_quantity : null,
    };
  } catch {
    clearTimeout(timer);
    return null;
  }
}

/**
 * Server-side real-time price lookup via Google Search Grounding (gemini-4-hydrogen)
 * Used when official Shopee Affiliate API keys are not configured or Mercado Livre blocks direct API.
 * Strictly returns null if an exact verified price cannot be found in search results.
 */
async function fetchLivePriceViaGeminiSearch({ url, title, platform, shopId, itemId }) {
  const ai = getGeminiClient();
  if (!ai) return { ok: false, reason: "no_gemini_key" };

  const domain = platform === "Mercado Livre" ? "mercadolivre.com.br" : "shopee.com.br";
  const cleanTitle = (title || "").trim();
  const prompt = [
    `Pesquise no Google o preço atual em Reais (BRL) na ${platform} Brasil (${domain}) para este produto:`,
    `Produto: "${cleanTitle}"`,
    shopId && itemId ? `IDs do anúncio: shop ${shopId}, item ${itemId}` : "",
    `Link de referência: ${url}`,
    "",
    `Faça a busca usando o nome do produto junto com "${domain} preço R$".`,
    "Retorne APENAS um JSON puro (sem blocos markdown) neste formato exato:",
    '{"price": 643.08, "originalPrice": 735.08, "storeName": "Nome da Loja", "rating": 4.9, "soldCount": 100, "verified": true}',
    "Regras:",
    "- 'price': menor preço real atual encontrado na plataforma em Reais (número decimal com ponto, ex: 156.66 ou 643.08).",
    "- 'originalPrice': maior preço ou preço anterior encontrado na plataforma (se maior que price), senão null.",
    "- 'verified': true se encontrou preço real nos resultados da busca para esse produto na plataforma; false apenas se não houver nenhum preço nos resultados.",
  ]
    .filter(Boolean)
    .join("\n");

  const modelsToTry = ["gemini-3.1-flash-lite", "gemini-4-hydrogen"];
  let lastError = "unknown_error";

  for (const modelName of modelsToTry) {
    try {
      const response = await ai.models.generateContent({
        model: modelName,
        contents: prompt,
        config: {
          tools: [{ googleSearch: {} }],
        },
      });

      const rawText = (response.text || "").trim();
      let parsed = null;
      const jsonMatch = rawText.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        try {
          parsed = JSON.parse(jsonMatch[0]);
        } catch {
          parsed = null;
        }
      }

      let validPrice = null;
      let validOriginal = null;
      let validRating = null;
      let validSold = null;
      let cleanStore = null;

      if (parsed) {
        const priceNum = Number(
          String(parsed?.price ?? "").replace(/[^\d.,]/g, "").replace(",", ".")
        );
        if (
          parsed?.verified !== false &&
          Number.isFinite(priceNum) &&
          priceNum >= 1 &&
          priceNum < 500000
        ) {
          validPrice = Number(priceNum.toFixed(2));
        }

        const origNum = Number(
          String(parsed?.originalPrice ?? "").replace(/[^\d.,]/g, "").replace(",", ".")
        );
        if (validPrice && Number.isFinite(origNum) && origNum > validPrice && origNum < 500000) {
          validOriginal = Number(origNum.toFixed(2));
        }

        const ratingNum = Number(String(parsed?.rating ?? "").replace(",", "."));
        if (Number.isFinite(ratingNum) && ratingNum >= 1 && ratingNum <= 5) {
          validRating = Number(ratingNum.toFixed(1));
        }

        const soldNum = Number(parsed?.soldCount);
        if (Number.isFinite(soldNum) && soldNum >= 0 && soldNum < 10000000) {
          validSold = Math.round(soldNum);
        }

        if (typeof parsed?.storeName === "string" && parsed.storeName.trim().length >= 2) {
          cleanStore = parsed.storeName.trim().slice(0, 80);
        }
      }

      // Fallback: if model returned prose with R$ values instead of strict JSON
      if (!validPrice && rawText) {
        const brlMatches = Array.from(
          rawText.matchAll(/R\$\s*(\d{1,3}(?:\.\d{3})*,\d{2}|\d+,\d{2})/g)
        )
          .map((m) => Number(m[1].replace(/\./g, "").replace(",", ".")))
          .filter((n) => Number.isFinite(n) && n >= 1 && n < 500000);
        if (brlMatches.length > 0) {
          const sorted = [...new Set(brlMatches)].sort((a, b) => a - b);
          validPrice = Number(sorted[0].toFixed(2));
          if (sorted.length > 1 && sorted[sorted.length - 1] > validPrice) {
            validOriginal = Number(sorted[sorted.length - 1].toFixed(2));
          }
        }
      }

      if (validPrice) {
        return {
          ok: true,
          price: validPrice,
          originalPrice: validOriginal,
          storeName: cleanStore,
          rating: validRating,
          soldCount: validSold,
        };
      }

      lastError = `unverified_response:${rawText.slice(0, 100)}`;
    } catch (err) {
      lastError = err instanceof Error ? err.message : "unknown_error";
      console.warn(`Live price search (${modelName}) error:`, lastError.slice(0, 140));
    }
  }

  return { ok: false, reason: `api_error:${lastError.slice(0, 160)}` };
}

function extractPriceFromHtml(html) {
  if (!html) return { price: null, originalPrice: null };
  const metaPrice =
    extractMeta(html, "property", "product:price:amount") ||
    extractMeta(html, "property", "og:price:amount") ||
    extractMeta(html, "itemprop", "price");

  if (metaPrice) {
    const num = Number(metaPrice.replace(/[^\d.,]/g, "").replace(",", "."));
    if (Number.isFinite(num) && num >= 1 && num < 500000) {
      return { price: Number(num.toFixed(2)), originalPrice: null };
    }
  }

  // Try JSON-LD Product/Offer price if present
  const ldMatches = html.match(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi) || [];
  for (const block of ldMatches) {
    const inner = block.replace(/^<script[^>]*>|<\/script>$/gi, "").trim();
    try {
      const data = JSON.parse(inner);
      const items = Array.isArray(data) ? data : [data];
      for (const item of items) {
        const offers = item?.offers;
        if (!offers) continue;
        const rawP = offers.lowPrice ?? offers.price ?? offers[0]?.price;
        const rawHigh = offers.highPrice;
        const p = Number(String(rawP ?? "").replace(",", "."));
        if (Number.isFinite(p) && p >= 1 && p < 500000) {
          const h = Number(String(rawHigh ?? "").replace(",", "."));
          return {
            price: Number(p.toFixed(2)),
            originalPrice: Number.isFinite(h) && h > p && h < 500000 ? Number(h.toFixed(2)) : null,
          };
        }
      }
    } catch {
      // ignore malformed JSON-LD
    }
  }

  return { price: null, originalPrice: null };
}

function getCachedPrice(cacheKey) {
  const hit = LIVE_PRICE_CACHE.get(cacheKey);
  if (!hit) return null;
  if (Date.now() > hit.expiresAt) {
    LIVE_PRICE_CACHE.delete(cacheKey);
    return null;
  }
  return hit.data;
}

function setCachedPrice(cacheKey, data) {
  if (LIVE_PRICE_CACHE.size >= 500) {
    const firstKey = LIVE_PRICE_CACHE.keys().next().value;
    if (firstKey) LIVE_PRICE_CACHE.delete(firstKey);
  }
  LIVE_PRICE_CACHE.set(cacheKey, {
    expiresAt: Date.now() + LIVE_PRICE_TTL_MS,
    data,
  });
}

async function safeFetchFollowingAllowlist(startUrl, maxHops = 5) {
  let currentUrl = startUrl;
  for (let hop = 0; hop <= maxHops; hop++) {
    const validated = isAllowedMarketplaceUrl(currentUrl);
    if (!validated) {
      return { finalUrl: currentUrl, html: null };
    }

    const isShortenerHost = /^(s\.shopee\.com\.br|shope\.ee|shp\.ee|meli\.la)$/i.test(
      validated.hostname
    );
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5500);
    try {
      const response = await fetch(validated.toString(), {
        method: "GET",
        redirect: "manual",
        signal: controller.signal,
        headers: {
          "User-Agent": isShortenerHost
            ? "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36"
            : "WhatsApp/2.23.20.0",
          Accept: "text/html,application/xhtml+xml",
          "Accept-Language": "pt-BR,pt;q=0.9",
        },
      });
      clearTimeout(timer);

      if (response.status >= 300 && response.status < 400) {
        const loc = response.headers.get("location");
        if (!loc) return { finalUrl: validated.toString(), html: null };
        const nextResolved = new URL(loc, validated).toString();
        if (!isAllowedMarketplaceUrl(nextResolved)) {
          return { finalUrl: validated.toString(), html: null };
        }
        currentUrl = nextResolved;
        continue;
      }

      if (!response.ok) {
        return { finalUrl: validated.toString(), html: null };
      }

      const reader = response.body?.getReader();
      if (!reader) return { finalUrl: validated.toString(), html: null };
      const chunks = [];
      let totalBytes = 0;
      const MAX_BYTES = 256 * 1024;
      while (totalBytes < MAX_BYTES) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(value);
        totalBytes += value.byteLength;
      }
      reader.cancel().catch(() => {});
      const html = Buffer.concat(chunks).toString("utf-8");
      return { finalUrl: validated.toString(), html };
    } catch {
      clearTimeout(timer);
      return { finalUrl: validated.toString(), html: null };
    }
  }
  return { finalUrl: currentUrl, html: null };
}

async function resolveRedirectUrl(parsedUrl) {
  if (!parsedUrl) return parsedUrl;
  // Fast path: full Shopee product URL already contains shopId & itemId
  if (
    /-i\.(\d+)\.(\d+)/.test(parsedUrl.pathname) ||
    /\/product\/(\d+)\/(\d+)/.test(parsedUrl.pathname)
  ) {
    return parsedUrl;
  }
  try {
    const { finalUrl } = await safeFetchFollowingAllowlist(
      parsedUrl.toString(),
      5
    );
    const resolved = isAllowedMarketplaceUrl(finalUrl);
    return resolved || parsedUrl;
  } catch {
    return parsedUrl;
  }
}

const STORE_DIR = path.resolve(APP_ROOT, "data");
const ADMIN_AUTH_STORE_FILE = path.resolve(STORE_DIR, "admin-auth.json");
const CATALOG_STORE_FILE = path.resolve(STORE_DIR, "admin-catalog.json");
const CLICKS_STORE_FILE = path.resolve(STORE_DIR, "click-events.json");

function ensureStoreFileConfined(filePath) {
  const resolved = path.resolve(filePath);
  if (!resolved.startsWith(STORE_DIR + path.sep)) {
    throw new Error("Invalid store path");
  }
  if (!fs.existsSync(STORE_DIR)) {
    fs.mkdirSync(STORE_DIR, { recursive: true });
  }
  return resolved;
}

function readJsonStore(filePath, fallback) {
  try {
    const safe = ensureStoreFileConfined(filePath);
    if (!fs.existsSync(safe)) return fallback;
    const raw = fs.readFileSync(safe, "utf-8");
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : fallback;
  } catch {
    return fallback;
  }
}

function writeJsonStoreAtomic(filePath, data) {
  const safe = ensureStoreFileConfined(filePath);
  const tmp = `${safe}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), { encoding: "utf-8", mode: 0o600 });
  fs.renameSync(tmp, safe);
}

const EPHEMERAL_SESSION_SECRET = crypto.randomBytes(32);
const REVOKED_SESSION_JTIS = new Map();
const ADMIN_SESSION_TTL_MS = 8 * 60 * 60 * 1000;
const ADMIN_LOGIN_ATTEMPTS = new Map();
const ADMIN_RATE_WINDOW_MS = 15 * 60 * 1000;
const ADMIN_MAX_ATTEMPTS = 8;
let claimedAdminCredential = null;

function loadPersistedAdminCredential() {
  if (claimedAdminCredential) return claimedAdminCredential;
  const raw = readJsonStore(ADMIN_AUTH_STORE_FILE, null);
  if (
    raw &&
    typeof raw.username === "string" &&
    raw.username.trim().length >= 2 &&
    typeof raw.saltHex === "string" &&
    /^[a-f0-9]{32}$/i.test(raw.saltHex) &&
    typeof raw.hashHex === "string" &&
    /^[a-f0-9]{128}$/i.test(raw.hashHex)
  ) {
    claimedAdminCredential = {
      username: raw.username.trim().slice(0, 64),
      salt: Buffer.from(raw.saltHex, "hex"),
      hash: Buffer.from(raw.hashHex, "hex"),
    };
    return claimedAdminCredential;
  }
  return null;
}

function savePersistedAdminCredential(username, salt, hash) {
  claimedAdminCredential = { username, salt, hash };
  try {
    writeJsonStoreAtomic(ADMIN_AUTH_STORE_FILE, {
      username,
      saltHex: salt.toString("hex"),
      hashHex: hash.toString("hex"),
      createdAtMs: Date.now(),
    });
  } catch {
    // Keep in-memory credential if filesystem is read-only
  }
}

function getEnvAdminCreds() {
  const password = (process.env.ADMIN_PASSWORD || "").trim();
  if (!password) return null;
  const username = (process.env.ADMIN_USERNAME || "ADM").trim() || "ADM";
  return { username, password };
}

function sha256Buffer(val) {
  return crypto.createHash("sha256").update(String(val), "utf8").digest();
}

function safeEqualText(a, b) {
  const bufA = sha256Buffer(a);
  const bufB = sha256Buffer(b);
  return crypto.timingSafeEqual(bufA, bufB);
}

function hashAdminPassword(password) {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(password, salt, 64);
  return { salt, hash };
}

function verifyClaimedPassword(password, cred) {
  const derived = crypto.scryptSync(password, cred.salt, 64);
  return (
    derived.length === cred.hash.length &&
    crypto.timingSafeEqual(derived, cred.hash)
  );
}

function getClientIp(req) {
  return String(req.ip || req.socket?.remoteAddress || "unknown").slice(0, 64);
}

function isAdminRateLimited(ip) {
  const rec = ADMIN_LOGIN_ATTEMPTS.get(ip);
  if (!rec) return false;
  if (Date.now() > rec.resetAt) {
    ADMIN_LOGIN_ATTEMPTS.delete(ip);
    return false;
  }
  return rec.count >= ADMIN_MAX_ATTEMPTS;
}

function recordFailedAdminAttempt(ip) {
  const now = Date.now();
  const existing = ADMIN_LOGIN_ATTEMPTS.get(ip);
  if (!existing || now > existing.resetAt) {
    ADMIN_LOGIN_ATTEMPTS.set(ip, { count: 1, resetAt: now + ADMIN_RATE_WINDOW_MS });
  } else {
    existing.count += 1;
  }
}

function clearAdminAttempts(ip) {
  ADMIN_LOGIN_ATTEMPTS.delete(ip);
}

function getSessionSigningKey() {
  const explicitSecret = (process.env.SESSION_SECRET || "").trim();
  if (explicitSecret.length >= 16) {
    return crypto.createHash("sha256").update(explicitSecret, "utf8").digest();
  }
  const envCreds = getEnvAdminCreds();
  if (envCreds) {
    return crypto
      .createHmac("sha256", "clube-adm-session-key-v1")
      .update(`${envCreds.username}\0${envCreds.password}`)
      .digest();
  }
  const claimed = loadPersistedAdminCredential();
  if (claimed) {
    return crypto
      .createHmac("sha256", "clube-adm-session-key-v1")
      .update(`${claimed.username}\0${claimed.hash.toString("hex")}`)
      .digest();
  }
  return EPHEMERAL_SESSION_SECRET;
}

function createAdminSession(username) {
  const now = Date.now();
  for (const [jti, exp] of REVOKED_SESSION_JTIS.entries()) {
    if (now > exp) REVOKED_SESSION_JTIS.delete(jti);
  }
  const payload = {
    u: String(username || "ADM").slice(0, 64),
    exp: now + ADMIN_SESSION_TTL_MS,
    jti: crypto.randomBytes(16).toString("hex"),
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sigB64 = crypto
    .createHmac("sha256", getSessionSigningKey())
    .update(payloadB64)
    .digest("base64url");
  return `${payloadB64}.${sigB64}`;
}

function extractBearerToken(req) {
  const authHeader = req.headers?.authorization;
  if (typeof authHeader === "string") {
    const match = authHeader.match(/^Bearer\s+([A-Za-z0-9_-]{16,512}\.[A-Za-z0-9_-]{32,128})$/);
    if (match) return match[1];
  }
  const fallbackHeader = req.headers?.["x-admin-token"];
  if (typeof fallbackHeader === "string") {
    const clean = fallbackHeader.trim();
    if (/^[A-Za-z0-9_-]{16,512}\.[A-Za-z0-9_-]{32,128}$/.test(clean)) {
      return clean;
    }
  }
  return null;
}

function verifyAdminSessionToken(token) {
  if (!token || typeof token !== "string") return null;
  const dotIdx = token.indexOf(".");
  if (dotIdx <= 0 || dotIdx !== token.lastIndexOf(".")) return null;
  const payloadB64 = token.slice(0, dotIdx);
  const sigB64 = token.slice(dotIdx + 1);

  const expectedSig = crypto
    .createHmac("sha256", getSessionSigningKey())
    .update(payloadB64)
    .digest();
  let receivedSig;
  try {
    receivedSig = Buffer.from(sigB64, "base64url");
  } catch {
    return null;
  }
  if (receivedSig.length !== expectedSig.length) return null;
  if (!crypto.timingSafeEqual(receivedSig, expectedSig)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(payloadB64, "base64url").toString("utf8"));
    if (
      !parsed ||
      typeof parsed.u !== "string" ||
      typeof parsed.exp !== "number" ||
      typeof parsed.jti !== "string"
    ) {
      return null;
    }
    if (Date.now() > parsed.exp) return null;
    if (REVOKED_SESSION_JTIS.has(parsed.jti)) return null;
    return { token, username: parsed.u, jti: parsed.jti, exp: parsed.exp };
  } catch {
    return null;
  }
}

function readValidAdminSession(req) {
  const token = extractBearerToken(req);
  if (!token) return null;
  return verifyAdminSessionToken(token);
}

async function startServer() {
  const app = express();
  app.set("trust proxy", 1);
  app.disable("x-powered-by");
  app.use((req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    if (req.path === "/data" || req.path.startsWith("/data/")) {
      return res.status(404).end();
    }
    next();
  });
  app.use(express.json({ limit: "64kb" }));

  // ==================== ADMIN CREDENTIAL GATE (SERVER-VERIFIED) ====================

  app.get("/api/admin-auth/status", (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    const envCreds = getEnvAdminCreds();
    const envConfigured = Boolean(envCreds);
    const claimed = envConfigured ? null : loadPersistedAdminCredential();
    const needsSetup = !envConfigured && !claimed;
    const session = readValidAdminSession(req);
    return res.json({
      authenticated: Boolean(session),
      username: session ? session.username : null,
      needsSetup,
      envConfigured,
    });
  });

  app.post("/api/admin-auth/setup", (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    if (getEnvAdminCreds() || loadPersistedAdminCredential()) {
      return res.status(403).json({
        error: "As credenciais do ADM já estão configuradas no servidor.",
      });
    }
    const rawUser = typeof req.body?.username === "string" ? req.body.username.trim() : "";
    const rawPass = typeof req.body?.password === "string" ? req.body.password : "";

    if (rawUser.length < 2 || rawUser.length > 64) {
      return res.status(400).json({ error: "Informe um login entre 2 e 64 caracteres." });
    }
    if (rawPass.length < 6 || rawPass.length > 128) {
      return res.status(400).json({ error: "A senha deve ter entre 6 e 128 caracteres." });
    }

    const { salt, hash } = hashAdminPassword(rawPass);
    savePersistedAdminCredential(rawUser, salt, hash);
    const token = createAdminSession(rawUser);
    return res.json({
      authenticated: true,
      token,
      username: rawUser,
    });
  });

  app.post("/api/admin-auth/login", (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    const ip = getClientIp(req);
    if (isAdminRateLimited(ip)) {
      return res.status(429).json({
        error: "Muitas tentativas incorretas. Aguarde alguns minutos e tente novamente.",
      });
    }

    const envCreds = getEnvAdminCreds();
    const claimed = envCreds ? null : loadPersistedAdminCredential();
    if (!envCreds && !claimed) {
      return res.status(409).json({
        error: "Defina o login e a senha de primeiro acesso do ADM.",
        needsSetup: true,
      });
    }

    const rawUser = typeof req.body?.username === "string" ? req.body.username.trim() : "";
    const rawPass = typeof req.body?.password === "string" ? req.body.password : "";
    if (!rawUser || rawUser.length > 64 || !rawPass || rawPass.length > 128) {
      recordFailedAdminAttempt(ip);
      return res.status(401).json({ error: "Login ou senha incorretos." });
    }

    let ok = false;
    let resolvedUser = rawUser;

    if (envCreds) {
      const userOk = safeEqualText(rawUser.toUpperCase(), envCreds.username.toUpperCase());
      const passOk = safeEqualText(rawPass, envCreds.password);
      ok = userOk && passOk;
      resolvedUser = envCreds.username;
    } else if (claimed) {
      const userOk = safeEqualText(
        rawUser.toUpperCase(),
        claimed.username.toUpperCase()
      );
      const passOk = verifyClaimedPassword(rawPass, claimed);
      ok = userOk && passOk;
      resolvedUser = claimed.username;
    }

    if (!ok) {
      recordFailedAdminAttempt(ip);
      return res.status(401).json({ error: "Login ou senha incorretos." });
    }

    clearAdminAttempts(ip);
    const token = createAdminSession(resolvedUser);
    return res.json({
      authenticated: true,
      token,
      username: resolvedUser,
    });
  });

  app.post("/api/admin-auth/logout", (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    const session = readValidAdminSession(req);
    if (session?.jti) {
      REVOKED_SESSION_JTIS.set(session.jti, session.exp);
    }
    return res.json({ ok: true });
  });

  // ==================== SERVER-SIDE ADMIN CATALOG & CLICKS STORE ====================
  const VALID_STORE_CATEGORIES = new Set([
    "roupas",
    "beleza",
    "casa",
    "tech",
    "cozinha",
    "moda",
    "organizacao",
  ]);
  const CATEGORY_LABELS_MAP = {
    roupas: "Roupas",
    beleza: "Beleza & Cuidados",
    casa: "Casa & Ferramentas",
    tech: "Tech & Acessórios",
    cozinha: "Cozinha & Eletro",
    moda: "Moda & Calçados",
    organizacao: "Organização",
  };
  const VALID_PLATFORMS = new Set(["Shopee", "Mercado Livre"]);
  const VALID_STORE_BADGES = new Set(["Loja Oficial", "Indicado", "Verificado"]);
  const VALID_EVENT_TYPES = new Set(["view", "buy_click", "bag_add"]);
  const VALID_CLICK_SOURCES = new Set([
    "home_card",
    "product_page",
    "product_photo",
    "bag_drawer",
    "category_grid",
    "hero_banner",
    "search_number",
  ]);
  const CLICK_RATE_MAP = new Map();

  function isSafeHttpsUrlStr(raw) {
    if (typeof raw !== "string") return false;
    try {
      const u = new URL(raw.trim());
      return u.protocol === "https:";
    } catch {
      return false;
    }
  }

  function isSafeStoreImage(raw) {
    if (typeof raw !== "string") return false;
    const trimmed = raw.trim();
    if (!trimmed || trimmed.length > 200000) return false;
    if (trimmed.startsWith("/") && !trimmed.startsWith("//")) return true;
    if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)) {
      return true;
    }
    return isSafeHttpsUrlStr(trimmed);
  }

  function sanitizeStoreDocId(raw, fallbackPrefix = "prod") {
    const cleaned = String(raw || "")
      .replace(/[^a-zA-Z0-9_-]/g, "")
      .slice(0, 128);
    if (cleaned.length >= 1) return cleaned;
    return `${fallbackPrefix}_${Date.now()}_${crypto.randomBytes(4).toString("hex")}`;
  }

  function toSafeSlugStr(title, num) {
    const slug = String(title || "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 140);
    return slug.length >= 2 ? slug : `produto-${num}`;
  }

  function readCatalogState() {
    const state = readJsonStore(CATALOG_STORE_FILE, { products: [], deletedIds: [] });
    return {
      products: Array.isArray(state.products) ? state.products : [],
      deletedIds: Array.isArray(state.deletedIds) ? state.deletedIds : [],
    };
  }

  function readClicksState() {
    const state = readJsonStore(CLICKS_STORE_FILE, { events: [] });
    return Array.isArray(state.events) ? state.events : [];
  }

  // Public storefront endpoint: returns active custom/updated products & removed IDs
  app.get("/api/catalog/custom", (_req, res) => {
    res.setHeader("Cache-Control", "no-store");
    const state = readCatalogState();
    const activeProducts = state.products.filter((p) => p && p.active !== false);
    return res.json({
      ok: true,
      products: activeProducts,
      deletedIds: state.deletedIds,
    });
  });

  // Admin-only: read full catalog (including paused) + click analytics
  app.get("/api/admin/catalog", (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    const session = readValidAdminSession(req);
    if (!session) {
      return res.status(401).json({ error: "Sessão administrativa necessária." });
    }
    const state = readCatalogState();
    const events = readClicksState();
    return res.json({
      ok: true,
      products: state.products,
      deletedIds: state.deletedIds,
      clickEvents: events,
    });
  });

  // Admin-only: create or update product in persistent server store
  app.post(
    "/api/admin/catalog/save",
    express.json({ limit: "512kb" }),
    (req, res) => {
      res.setHeader("Cache-Control", "no-store");
      const session = readValidAdminSession(req);
      if (!session) {
        return res.status(401).json({ error: "Sessão administrativa necessária." });
      }

      const input = req.body && typeof req.body === "object" ? req.body : {};
      const docId = sanitizeStoreDocId(input.id, "prod");
      const productNumber = Math.max(
        1,
        Math.min(999999, Math.floor(Number(input.productNumber) || 1))
      );
      const title = String(input.title || "").trim().slice(0, 240);
      if (title.length < 2) {
        return res.status(400).json({ error: "Informe um título válido para o produto." });
      }
      const shortTitle =
        String(input.shortTitle || "").trim().slice(0, 100) ||
        (title.length > 42 ? `${title.slice(0, 41).trim()}…` : title);

      const category = VALID_STORE_CATEGORIES.has(input.category)
        ? input.category
        : "casa";
      const categoryLabel =
        String(input.categoryLabel || CATEGORY_LABELS_MAP[category] || "Ofertas")
          .trim()
          .slice(0, 60);
      const subcategoryLabel =
        String(input.subcategoryLabel || "Destaque").trim().slice(0, 80) || "Destaque";
      const platform = VALID_PLATFORMS.has(input.platform)
        ? input.platform
        : "Shopee";
      const affiliateUrl = isSafeHttpsUrlStr(input.affiliateUrl)
        ? String(input.affiliateUrl).trim().slice(0, 2048)
        : platform === "Mercado Livre"
        ? "https://www.mercadolivre.com.br"
        : "https://shopee.com.br";

      const safeImage = isSafeStoreImage(input.image)
        ? String(input.image).trim()
        : "/favicon.svg";
      const rawGallery = Array.isArray(input.gallery) ? input.gallery : [];
      const safeGallery = rawGallery
        .filter((g) => isSafeStoreImage(g))
        .map((g) => String(g).trim())
        .slice(0, 6);
      if (safeGallery.length === 0) {
        safeGallery.push(safeImage);
      } else if (!safeGallery.includes(safeImage)) {
        safeGallery.unshift(safeImage);
        if (safeGallery.length > 6) safeGallery.pop();
      }

      const safeVideo = isSafeHttpsUrlStr(input.videoUrl)
        ? String(input.videoUrl).trim().slice(0, 2048)
        : "";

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
          ? Math.max(
              0,
              Math.min(99, Math.round(((originalPrice - price) / originalPrice) * 100))
            )
          : 0;

      const storeName =
        String(
          input.storeName ||
            (platform === "Mercado Livre" ? "Loja Oficial ML" : "Vendedor Indicado Shopee")
        )
          .trim()
          .slice(0, 120) || "Loja Oficial";
      const storeBadge = VALID_STORE_BADGES.has(input.storeBadge)
        ? input.storeBadge
        : platform === "Mercado Livre"
        ? "Loja Oficial"
        : "Indicado";

      const now = Date.now();
      const state = readCatalogState();
      const existingIdx = state.products.findIndex((p) => p && p.id === docId);
      const existingCreatedAt =
        existingIdx >= 0 && Number.isFinite(state.products[existingIdx]?.createdAtMs)
          ? state.products[existingIdx].createdAtMs
          : now;

      const record = {
        id: docId,
        productNumber,
        slug: toSafeSlugStr(title, productNumber),
        title,
        shortTitle,
        category,
        categoryLabel,
        subcategoryLabel,
        platform,
        affiliateUrl,
        image: safeImage,
        gallery: safeGallery,
        videoUrl: safeVideo || undefined,
        hasMarketplaceVideo: Boolean(input.hasMarketplaceVideo || safeVideo),
        price,
        originalPrice,
        discountPercent,
        storeName,
        storeBadge,
        freeShipping: Boolean(input.freeShipping),
        isFullDelivery: Boolean(input.isFullDelivery),
        shippingVerified: Boolean(input.shippingVerified),
        rotateAsAd: Boolean(input.rotateAsAd),
        isFlashDeal: Boolean(input.isFlashDeal),
        adHeadline: String(input.adHeadline || "Oferta Destaque Hoje").trim().slice(0, 120),
        curatorNote: String(
          input.curatorNote ||
            "Link verificado na Área ADM do Clube de Achadinhos com compra direta na loja oficial."
        )
          .trim()
          .slice(0, 600),
        active: input.active !== false,
        createdBy: session.username,
        createdAtMs: existingCreatedAt,
        updatedAtMs: now,
      };

      if (existingIdx >= 0) {
        state.products[existingIdx] = record;
      } else {
        state.products.unshift(record);
        if (state.products.length > 1000) {
          state.products = state.products.slice(0, 1000);
        }
      }
      state.deletedIds = state.deletedIds.filter((d) => d !== docId);

      try {
        writeJsonStoreAtomic(CATALOG_STORE_FILE, state);
      } catch (err) {
        console.error("[admin/catalog/save] write error:", err);
        return res.status(500).json({ error: "Não foi possível gravar o produto no servidor." });
      }

      return res.json({ ok: true, id: docId, product: record });
    }
  );

  // Admin-only: delete product from catalog
  app.delete("/api/admin/catalog/:id", (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    const session = readValidAdminSession(req);
    if (!session) {
      return res.status(401).json({ error: "Sessão administrativa necessária." });
    }
    const rawId = String(req.params?.id || "");
    if (!/^[a-zA-Z0-9_-]{1,128}$/.test(rawId)) {
      return res.status(400).json({ error: "ID de produto inválido." });
    }
    const state = readCatalogState();
    state.products = state.products.filter((p) => p && p.id !== rawId);
    if (!state.deletedIds.includes(rawId)) {
      state.deletedIds.push(rawId);
      if (state.deletedIds.length > 500) {
        state.deletedIds = state.deletedIds.slice(-500);
      }
    }
    try {
      writeJsonStoreAtomic(CATALOG_STORE_FILE, state);
    } catch (err) {
      console.error("[admin/catalog/delete] write error:", err);
      return res.status(500).json({ error: "Não foi possível excluir o produto." });
    }
    return res.json({ ok: true, id: rawId });
  });

  // Public rate-limited append-only click tracking for Admin Analytics
  app.post("/api/clicks", (req, res) => {
    const ip = getClientIp(req);
    const now = Date.now();
    const bucket = CLICK_RATE_MAP.get(ip);
    if (bucket && now < bucket.resetAt) {
      if (bucket.count >= 60) {
        return res.status(429).json({ ok: false });
      }
      bucket.count += 1;
    } else {
      if (CLICK_RATE_MAP.size > 2000) CLICK_RATE_MAP.clear();
      CLICK_RATE_MAP.set(ip, { count: 1, resetAt: now + 60 * 1000 });
    }

    const body = req.body && typeof req.body === "object" ? req.body : {};
    const productId = sanitizeStoreDocId(body.productId, "prod");
    const productNumber = Math.max(
      1,
      Math.min(999999, Math.floor(Number(body.productNumber) || 1))
    );
    const productTitle = String(body.productTitle || "Produto").trim().slice(0, 240);
    const platform = VALID_PLATFORMS.has(body.platform) ? body.platform : "Shopee";
    const category = VALID_STORE_CATEGORIES.has(body.category) ? body.category : "casa";
    const eventType = VALID_EVENT_TYPES.has(body.eventType) ? body.eventType : "view";
    const source = VALID_CLICK_SOURCES.has(body.source) ? body.source : "home_card";

    const evt = {
      id: `evt_${now}_${crypto.randomBytes(3).toString("hex")}`,
      productId,
      productNumber,
      productTitle,
      platform,
      category,
      eventType,
      source,
      createdAtMs: now,
    };

    try {
      const events = readClicksState();
      events.unshift(evt);
      writeJsonStoreAtomic(CLICKS_STORE_FILE, {
        events: events.slice(0, 1500),
      });
      return res.json({ ok: true, id: evt.id });
    } catch {
      return res.status(500).json({ ok: false });
    }
  });

  // Admin-only: delete a click event
  app.delete("/api/admin/clicks/:id", (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    const session = readValidAdminSession(req);
    if (!session) {
      return res.status(401).json({ error: "Sessão administrativa necessária." });
    }
    const rawId = String(req.params?.id || "");
    if (!/^[a-zA-Z0-9_-]{1,128}$/.test(rawId)) {
      return res.status(400).json({ error: "ID de evento inválido." });
    }
    try {
      const events = readClicksState().filter((e) => e && e.id !== rawId);
      writeJsonStoreAtomic(CLICKS_STORE_FILE, { events });
      return res.json({ ok: true });
    } catch {
      return res.status(500).json({ error: "Falha ao remover evento." });
    }
  });

  // Admin-only: live Shopee commission rates & values for catalog products
  app.post("/api/admin/shopee-commissions", async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    const session = readValidAdminSession(req);
    if (!session) {
      return res.status(401).json({ error: "Sessão administrativa necessária." });
    }

    const rawItems = Array.isArray(req.body?.items) ? req.body.items.slice(0, 50) : [];
    const forceRefresh = Boolean(req.body?.forceRefresh);
    const shopeeApiActive = hasShopeeAffiliateCreds();

    if (!shopeeApiActive || rawItems.length === 0) {
      return res.json({
        ok: true,
        shopeeApiActive,
        results: {},
      });
    }

    let clientDisconnected = false;
    req.on("close", () => {
      clientDisconnected = true;
    });

    try {
      const entries = await runWithConcurrency(rawItems, 1, async (item) => {
        if (clientDisconnected) return null;
        const id = typeof item?.id === "string" ? item.id.slice(0, 128) : "";
        const rawUrl = typeof item?.url === "string" ? item.url.trim() : "";
        const titleHint = typeof item?.title === "string" ? item.title.trim().slice(0, 200) : "";
        const itemPrice = Number(item?.price);
        if (!id || !rawUrl) return null;

        try {
          const parsed = isAllowedMarketplaceUrl(rawUrl);
          if (!parsed || detectPlatform(parsed.hostname) !== "Shopee") {
            return [id, { commissionRate: null, commissionPercent: null, commissionValue: null, livePrice: null, offerLink: null, shopName: null, source: "other_platform" }];
          }

          const cacheKey = `${parsed.origin}${parsed.pathname}`;
          if (!forceRefresh) {
            const cached = getCachedCommission(cacheKey);
            if (cached) {
              const refPrice = Number.isFinite(itemPrice) && itemPrice > 0 ? itemPrice : cached.livePrice;
              return [
                id,
                {
                  ...cached,
                  commissionValue:
                    cached.commissionRate && refPrice > 0
                      ? Number((refPrice * cached.commissionRate).toFixed(2))
                      : null,
                },
              ];
            }
          }

          if (clientDisconnected) return null;
          const resolved = await resolveRedirectUrl(parsed);
          if (clientDisconnected) return null;
          const idMatch =
            resolved.pathname.match(/-i\.(\d+)\.(\d+)/) ||
            resolved.pathname.match(/\/product\/(\d+)\/(\d+)/);
          const shopId = idMatch ? idMatch[1] : null;
          const itemId = idMatch ? idMatch[2] : null;

          const apiOffer = await fetchShopeeAffiliateOffer(itemId, {
            shopId,
            title: titleHint,
            allowKeywordFallback: !itemId,
            fastLookup: true,
            maxRetries: 0,
          });

          const commissionRate = normalizeShopeeCommissionRate(apiOffer?.commissionRate);
          const commissionPercent =
            commissionRate !== null ? Number((commissionRate * 100).toFixed(2)) : null;
          const pricing = parseShopeeOfferPricing(apiOffer);
          const livePrice = pricing.price;
          const refPrice = Number.isFinite(itemPrice) && itemPrice > 0 ? itemPrice : livePrice;
          const commissionValue =
            commissionRate !== null && refPrice && refPrice > 0
              ? Number((refPrice * commissionRate).toFixed(2))
              : null;

          const payload = {
            commissionRate,
            commissionPercent,
            commissionValue,
            livePrice,
            offerLink:
              apiOffer?.offerLink && isAllowedMarketplaceUrl(apiOffer.offerLink)
                ? String(apiOffer.offerLink).trim()
                : null,
            shopName: apiOffer?.shopName ? String(apiOffer.shopName).trim() : null,
            source: commissionRate !== null ? "shopee_api" : "unavailable",
          };

          if (commissionRate !== null || livePrice !== null) {
            setCachedCommission(cacheKey, payload);
          }

          return [id, payload];
        } catch {
          return [id, { commissionRate: null, commissionPercent: null, commissionValue: null, livePrice: null, offerLink: null, shopName: null, source: "error" }];
        }
      });

      const results = {};
      for (const pair of entries) {
        if (pair && pair[0]) {
          results[pair[0]] = pair[1];
        }
      }

      return res.json({
        ok: true,
        shopeeApiActive,
        checkedAt: Date.now(),
        results,
      });
    } catch (err) {
      console.error("[shopee-commissions] error:", err);
      return res.status(500).json({
        error: "Erro interno ao consultar comissões na API da Shopee.",
      });
    }
  });

  // Admin-only: batch convert multiple Shopee URLs into official authenticated affiliate short links
  app.post("/api/admin/convert-links-batch", async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    const session = readValidAdminSession(req);
    if (!session) {
      return res.status(401).json({ error: "Sessão administrativa necessária." });
    }

    const rawLinks = Array.isArray(req.body?.links) ? req.body.links : [];
    const subId = sanitizeSubId(req.body?.subId || "");
    const uniqueLinks = [];
    const seen = new Set();
    for (const entry of rawLinks) {
      if (typeof entry !== "string") continue;
      const clean = entry.trim();
      if (!clean || seen.has(clean)) continue;
      seen.add(clean);
      uniqueLinks.push(clean);
      if (uniqueLinks.length >= 30) break;
    }

    if (uniqueLinks.length === 0) {
      return res.status(400).json({ error: "Cole pelo menos um link válido da Shopee para converter." });
    }

    const shopeeApiActive = hasShopeeAffiliateCreds();
    if (!shopeeApiActive) {
      return res.status(503).json({
        error: "Credenciais SHOPEE_APP_ID e SHOPEE_APP_SECRET não estão configuradas no servidor.",
      });
    }

    try {
      const results = await runWithConcurrency(uniqueLinks, 1, async (originalUrl) => {
        try {
          const parsedInput = isAllowedMarketplaceUrl(originalUrl);
          if (!parsedInput) {
            return {
              originalUrl,
              status: "error",
              error: "Link inválido ou fora dos domínios permitidos (Shopee / Mercado Livre).",
              platform: null,
              affiliateUrl: null,
              title: null,
              price: null,
              originalPrice: null,
              commissionRate: null,
              commissionPercent: null,
              commissionValue: null,
              imageUrl: "",
              storeName: null,
              category: "casa",
              subcategory: "Casa & Utilidades",
            };
          }

          const platform = detectPlatform(parsedInput.hostname);
          if (platform !== "Shopee") {
            return {
              originalUrl,
              status: "error",
              error: "A conversão automática pela API funciona apenas para links da Shopee. Para Mercado Livre, gere o link no painel de afiliados do ML.",
              platform,
              affiliateUrl: null,
              title: null,
              price: null,
              originalPrice: null,
              commissionRate: null,
              commissionPercent: null,
              commissionValue: null,
              imageUrl: "",
              storeName: null,
              category: "casa",
              subcategory: "Casa & Utilidades",
            };
          }

          const resolved = await resolveRedirectUrl(parsedInput);
          const idMatch =
            resolved.pathname.match(/-i\.(\d+)\.(\d+)/) ||
            resolved.pathname.match(/\/product\/(\d+)\/(\d+)/);
          const shopId = idMatch ? idMatch[1] : null;
          const itemId = idMatch ? idMatch[2] : null;

          const pathSeg = resolved.pathname.replace(/^\/+/, "").split("/")[0] || "";
          let title =
            pathSeg && !/^product$/i.test(pathSeg) ? prettifySlug(pathSeg) : "";

          // Try canonical product URL first so the affiliate short link is generated immediately with high priority
          const canonicalOriginUrl =
            shopId && itemId
              ? `https://shopee.com.br/product/${shopId}/${itemId}`
              : resolved.toString();

          let convertedLink = null;
          let conversionMethod = "generateShortLink";
          let lastError = null;
          let lastErrorCode = null;

          const primaryGen = await generateShopeeShortLink(
            canonicalOriginUrl,
            subId ? [subId] : [],
            { highPriority: true }
          );
          if (primaryGen.ok && primaryGen.shortLink) {
            convertedLink = primaryGen.shortLink;
          } else {
            lastError = primaryGen.error;
            lastErrorCode = primaryGen.errorCode ?? null;
          }

          // Fast high-priority metadata lookup (title, price, image, commission, fallback offerLink)
          const apiOffer = await fetchShopeeAffiliateOffer(itemId, {
            shopId,
            title,
            allowKeywordFallback: !itemId,
            highPriority: true,
            fastLookup: true,
            maxRetries: 0,
          });

          if (apiOffer?.productName) {
            title = String(apiOffer.productName).trim();
          }
          if (!title) {
            title = itemId ? `Achadinho Shopee #${itemId.slice(-6)}` : "Achadinho Selecionado Shopee";
          }

          const pricing = parseShopeeOfferPricing(apiOffer);
          const commissionRate = normalizeShopeeCommissionRate(apiOffer?.commissionRate);
          const commissionPercent =
            commissionRate !== null ? Number((commissionRate * 100).toFixed(2)) : null;
          const commissionValue =
            commissionRate !== null && pricing.price && pricing.price > 0
              ? Number((pricing.price * commissionRate).toFixed(2))
              : null;

          if (!convertedLink && apiOffer?.offerLink && isAllowedMarketplaceUrl(apiOffer.offerLink)) {
            convertedLink = String(apiOffer.offerLink).trim();
            conversionMethod = "productOfferV2";
          }

          if (
            !convertedLink &&
            lastErrorCode !== 10030 &&
            resolved.toString() !== canonicalOriginUrl
          ) {
            const genRaw = await generateShopeeShortLink(resolved.toString(), [], {
              highPriority: true,
            });
            if (genRaw.ok && genRaw.shortLink) {
              convertedLink = genRaw.shortLink;
              conversionMethod = "generateShortLink";
            } else {
              lastError = genRaw.error || lastError;
            }
          }

          if (!convertedLink) {
            return {
              originalUrl,
              status: "error",
              error: lastError || "A Shopee não conseguiu gerar link de afiliado para este endereço.",
              platform: "Shopee",
              affiliateUrl: null,
              title,
              price: pricing.price,
              originalPrice: pricing.originalPrice,
              commissionRate,
              commissionPercent,
              commissionValue,
              imageUrl:
                apiOffer?.imageUrl && isAllowedImageUrl(apiOffer.imageUrl)
                  ? `/api/image-proxy?url=${encodeURIComponent(apiOffer.imageUrl)}`
                  : "",
              storeName: apiOffer?.shopName ? String(apiOffer.shopName).trim() : null,
              category: classifyProduct(title).category,
              subcategory: classifyProduct(title).subcategory,
            };
          }

          const classification = classifyProduct(title);
          const rawImg =
            apiOffer?.imageUrl && isAllowedImageUrl(apiOffer.imageUrl)
              ? String(apiOffer.imageUrl).trim()
              : "";

          return {
            originalUrl,
            status: "converted",
            error: null,
            platform: "Shopee",
            affiliateUrl: convertedLink,
            conversionMethod,
            subId: subId || null,
            title,
            price: pricing.price,
            originalPrice: pricing.originalPrice,
            commissionRate,
            commissionPercent,
            commissionValue,
            imageUrl: rawImg ? `/api/image-proxy?url=${encodeURIComponent(rawImg)}` : "",
            storeName: apiOffer?.shopName ? String(apiOffer.shopName).trim() : "Loja Parceira Shopee",
            category: classification.category,
            subcategory: classification.subcategory,
            rating: apiOffer?.ratingStar ? Number(apiOffer.ratingStar) : null,
            soldCount: apiOffer?.sales ? Number(apiOffer.sales) : null,
          };
        } catch (itemErr) {
          console.error("[convert-links-batch] item error:", itemErr);
          return {
            originalUrl,
            status: "error",
            error: "Falha ao processar este link na API da Shopee.",
            platform: "Shopee",
            affiliateUrl: null,
            title: null,
            price: null,
            originalPrice: null,
            commissionRate: null,
            commissionPercent: null,
            commissionValue: null,
            imageUrl: "",
            storeName: null,
            category: "casa",
            subcategory: "Casa & Utilidades",
          };
        }
      });

      const convertedCount = results.filter((r) => r.status === "converted").length;
      return res.json({
        ok: true,
        shopeeApiActive,
        subId: subId || null,
        total: results.length,
        convertedCount,
        results,
      });
    } catch (err) {
      console.error("[convert-links-batch] error:", err);
      return res.status(500).json({
        error: "Erro interno ao converter os links na API da Shopee.",
      });
    }
  });

  app.get("/api/health", (_req, res) => {
    const shopeeAffiliateApiConnected = hasShopeeAffiliateCreds();
    const geminiSearchActive = Boolean(getGeminiClient());
    res.json({
      status: "ok",
      app: "Clube de Achadinhos",
      shopeeAffiliateApiConnected,
      geminiSearchActive,
      livePriceSyncActive: shopeeAffiliateApiConnected || geminiSearchActive,
    });
  });

  // Live official Shopee promotional campaigns & banners (propagandas oficiais)
  app.get("/api/shopee-campaigns", async (req, res) => {
    const force = req.query?.refresh === "1";
    const data = await fetchShopeeOfficialCampaigns(force);
    res.json({
      connected: hasShopeeAffiliateCreds(),
      campaigns: data.campaigns,
      shopOffers: data.shopOffers,
    });
  });

  // Strict allowlisted video proxy for official Shopee CDN MP4 videos (supports Range streaming)
  app.get("/api/video-proxy", async (req, res) => {
    const target = typeof req.query?.url === "string" ? req.query.url.trim() : "";
    if (!isAllowedVideoUrl(target)) {
      return res.status(400).send("URL de vídeo não permitida.");
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);
    try {
      const headers = { Accept: "video/*,*/*;q=0.8" };
      if (typeof req.headers.range === "string" && /^bytes=\d*-\d*$/i.test(req.headers.range)) {
        headers.Range = req.headers.range;
      }

      const upstream = await fetch(target, {
        method: "GET",
        redirect: "error",
        signal: controller.signal,
        headers,
      });
      clearTimeout(timer);

      if (!upstream.ok && upstream.status !== 206) {
        return res.status(502).send("Vídeo indisponível.");
      }

      const contentType = upstream.headers.get("content-type") || "video/mp4";
      if (!contentType.toLowerCase().startsWith("video/") && !contentType.includes("octet-stream")) {
        return res.status(415).send("Conteúdo não é um vídeo.");
      }

      const contentLength = upstream.headers.get("content-length");
      const contentRange = upstream.headers.get("content-range");
      const acceptRanges = upstream.headers.get("accept-ranges") || "bytes";

      res.status(upstream.status);
      res.setHeader("Content-Type", contentType.includes("octet-stream") ? "video/mp4" : contentType);
      res.setHeader("Accept-Ranges", acceptRanges);
      if (contentLength) res.setHeader("Content-Length", contentLength);
      if (contentRange) res.setHeader("Content-Range", contentRange);
      res.setHeader("Cache-Control", "public, max-age=3600");
      res.setHeader("X-Content-Type-Options", "nosniff");

      const reader = upstream.body?.getReader();
      if (!reader) return res.end();
      const MAX_VIDEO_BYTES = 25 * 1024 * 1024;
      let streamed = 0;
      while (streamed < MAX_VIDEO_BYTES) {
        const { done, value } = await reader.read();
        if (done) break;
        streamed += value.byteLength;
        res.write(Buffer.from(value));
      }
      if (streamed >= MAX_VIDEO_BYTES) {
        reader.cancel().catch(() => {});
      }
      return res.end();
    } catch {
      clearTimeout(timer);
      if (!res.headersSent) {
        return res.status(502).send("Erro ao carregar vídeo.");
      }
      return res.end();
    }
  });

  // Live automatic price synchronization endpoint (cached 10 min unless forceRefresh=true)
  app.post("/api/sync-price", async (req, res) => {
    const rawUrl = typeof req.body?.url === "string" ? req.body.url.trim() : "";
    const parsedInput = isAllowedMarketplaceUrl(rawUrl);
    if (!parsedInput) {
      return res.status(400).json({
        synced: false,
        error: "URL de anúncio inválida para sincronização de preço.",
      });
    }

    const forceRefresh = Boolean(req.body?.forceRefresh);
    const titleHint =
      typeof req.body?.title === "string" ? req.body.title.trim().slice(0, 240) : "";
    const cacheKey = `${parsedInput.origin}${parsedInput.pathname}`;

    if (!forceRefresh) {
      const cached = getCachedPrice(cacheKey);
      if (cached) {
        return res.json({ ...cached, cached: true });
      }
    }

    let resolvedTargetUrl = parsedInput.toString();
    let prefetchedHtml = null;
    let platform = detectPlatform(parsedInput.hostname);
    let shopId = null;
    let itemId = null;
    const extractShopeeIds = (str) =>
      str.match(/-i\.(\d+)\.(\d+)/) || str.match(/\/product\/(\d+)\/(\d+)/);

    let idsMatch = extractShopeeIds(parsedInput.pathname);
    if (idsMatch) {
      shopId = idsMatch[1];
      itemId = idsMatch[2];
    }

    // Resolve short affiliate links (e.g. s.shopee.com.br, shope.ee, meli.la) so API lookup gets the real itemId
    if (!itemId && platform === "Shopee") {
      const fetched = await safeFetchFollowingAllowlist(parsedInput.toString());
      resolvedTargetUrl = fetched.finalUrl || parsedInput.toString();
      prefetchedHtml = fetched.html;
      const finalP = isAllowedMarketplaceUrl(resolvedTargetUrl) || parsedInput;
      platform = detectPlatform(finalP.hostname);
      idsMatch = extractShopeeIds(finalP.pathname);
      if (!idsMatch && prefetchedHtml) {
        const ogUrl =
          extractMeta(prefetchedHtml, "property", "og:url") ||
          extractMeta(prefetchedHtml, "property", "al:web:url") ||
          "";
        idsMatch = extractShopeeIds(ogUrl);
      }
      if (idsMatch) {
        shopId = idsMatch[1];
        itemId = idsMatch[2];
      }
    }

    let price = null;
    let originalPrice = null;
    let storeName = null;
    let rating = null;
    let soldCount = null;
    let priceSource = null;

    // 1. Official Shopee Affiliate Open API (exact live price + discount)
    if (platform === "Shopee" && (itemId || titleHint)) {
      const apiOffer = await fetchShopeeAffiliateOffer(itemId, {
        shopId,
        title: titleHint,
      });
      const parsedPricing = parseShopeeOfferPricing(apiOffer);
      if (apiOffer && parsedPricing.price) {
        price = parsedPricing.price;
        originalPrice = parsedPricing.originalPrice;
        if (apiOffer.shopName) storeName = String(apiOffer.shopName);
        if (apiOffer.ratingStar) rating = Number(apiOffer.ratingStar);
        if (apiOffer.sales) soldCount = Number(apiOffer.sales);
        priceSource = "API Oficial Shopee";
      }
    }

    // 2. Official Mercado Livre Items API
    if (!price && platform === "Mercado Livre") {
      const mlItem = await fetchMercadoLivreItem(resolvedTargetUrl);
      if (mlItem && mlItem.price) {
        price = Number(mlItem.price.toFixed(2));
        originalPrice = mlItem.originalPrice ? Number(mlItem.originalPrice.toFixed(2)) : null;
        if (mlItem.soldQuantity) soldCount = mlItem.soldQuantity;
        priceSource = "API Oficial Mercado Livre";
      }
    }

    // 3. Direct HTML structured price meta / JSON-LD
    if (!price) {
      const html =
        prefetchedHtml !== null
          ? prefetchedHtml
          : (await safeFetchFollowingAllowlist(resolvedTargetUrl)).html;
      const htmlPrice = extractPriceFromHtml(html);
      if (htmlPrice.price) {
        price = htmlPrice.price;
        originalPrice = htmlPrice.originalPrice;
        priceSource = "Metadados do anúncio";
      }
    }

    // 4. Server-side real-time web price lookup (Google Search Grounding)
    let searchDiagnostic = null;
    if (!price) {
      const searchPrice = await fetchLivePriceViaGeminiSearch({
        url: parsedInput.toString(),
        title: titleHint,
        platform,
        shopId,
        itemId,
      });
      if (searchPrice?.ok && searchPrice.price) {
        price = searchPrice.price;
        originalPrice = searchPrice.originalPrice;
        storeName = storeName || searchPrice.storeName;
        rating = rating || searchPrice.rating;
        soldCount = soldCount || searchPrice.soldCount;
        priceSource = "Busca em tempo real";
      } else {
        searchDiagnostic = searchPrice?.reason || null;
      }
    }

    const resultPayload = {
      synced: Boolean(price),
      price,
      originalPrice,
      storeName,
      rating,
      soldCount,
      priceSource,
      checkedAt: Date.now(),
      shopeeApiActive: hasShopeeAffiliateCreds(),
      quotaExceeded: Boolean(searchDiagnostic && searchDiagnostic.includes("429")),
    };

    // Cache verified prices for 10 min (or negative lookup for 2 min)
    LIVE_PRICE_CACHE.set(cacheKey, {
      expiresAt: Date.now() + (price ? LIVE_PRICE_TTL_MS : 2 * 60 * 1000),
      data: resultPayload,
    });

    return res.json({ ...resultPayload, cached: false });
  });

  // Strict allowlisted image proxy for Shopee & Mercado Livre CDN product photos
  app.get("/api/image-proxy", async (req, res) => {
    const target = typeof req.query?.url === "string" ? req.query.url.trim() : "";
    if (!isAllowedImageUrl(target)) {
      return res.status(400).send("URL de imagem não permitida.");
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      const upstream = await fetch(target, {
        method: "GET",
        redirect: "error",
        signal: controller.signal,
        headers: { Accept: "image/*" },
      });
      clearTimeout(timer);

      if (!upstream.ok) {
        return res.status(502).send("Imagem indisponível.");
      }

      const contentType = upstream.headers.get("content-type") || "";
      if (!contentType.toLowerCase().startsWith("image/")) {
        return res.status(415).send("Conteúdo não é uma imagem.");
      }

      const reader = upstream.body?.getReader();
      if (!reader) return res.status(502).send("Falha ao ler imagem.");
      const chunks = [];
      let totalBytes = 0;
      const MAX_IMG_BYTES = 5 * 1024 * 1024;
      while (totalBytes < MAX_IMG_BYTES) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(value);
        totalBytes += value.byteLength;
      }
      if (totalBytes >= MAX_IMG_BYTES) {
        reader.cancel().catch(() => {});
        return res.status(413).send("Imagem muito grande.");
      }

      res.setHeader("Content-Type", contentType);
      res.setHeader("Cache-Control", "public, max-age=86400");
      res.setHeader("X-Content-Type-Options", "nosniff");
      return res.send(Buffer.concat(chunks));
    } catch {
      clearTimeout(timer);
      return res.status(502).send("Erro ao carregar imagem.");
    }
  });

  app.post("/api/import-link", async (req, res) => {
    const rawUrl = typeof req.body?.url === "string" ? req.body.url.trim() : "";
    const parsedInput = isAllowedMarketplaceUrl(rawUrl);

    if (!parsedInput) {
      return res.status(400).json({
        error:
          "Informe um link HTTPS válido da Shopee (shopee.com.br / s.shopee.com.br) ou do Mercado Livre (mercadolivre.com.br / meli.la).",
      });
    }

    const { finalUrl, html } = await safeFetchFollowingAllowlist(parsedInput.toString());
    const finalParsed = isAllowedMarketplaceUrl(finalUrl) || parsedInput;
    const platform = detectPlatform(finalParsed.hostname);

    let title = "";
    const gallerySet = new Set();
    const seenGalleryKeys = new Set();
    const addGalleryImage = (rawImgUrl) => {
      if (!rawImgUrl || typeof rawImgUrl !== "string") return false;
      const normalized = rawImgUrl.replace(/^http:/i, "https:").trim();
      if (!isAllowedImageUrl(normalized)) return false;
      const key = extractShopeeImageKey(normalized);
      if (seenGalleryKeys.has(key)) return false;
      seenGalleryKeys.add(key);
      gallerySet.add(normalized);
      return true;
    };

    let price = null;
    let originalPrice = null;
    let storeName = null;
    let affiliateUrl = parsedInput.toString();
    let affiliateConverted = false;
    let commissionRate = null;
    let shopId = null;
    let itemId = null;
    let rating = null;
    let soldCount = null;
    let freeShipping = false;
    let isFullDelivery = false;
    let shippingVerified = false;
    let extractedVideoUrl = "";
    const extractionSources = [];

    // 1. Parse Shopee URL metadata + ALL real image_ids from Shopee CDN
    const pathSegment = finalParsed.pathname.replace(/^\/+/, "").split("/")[0] || "";
    const shopeeIdsMatch =
      finalParsed.pathname.match(/-i\.(\d+)\.(\d+)/) ||
      finalParsed.pathname.match(/\/product\/(\d+)\/(\d+)/);
    if (shopeeIdsMatch) {
      shopId = shopeeIdsMatch[1];
      itemId = shopeeIdsMatch[2];
    }

    if (platform === "Shopee" && pathSegment && !/^product$/i.test(pathSegment)) {
      const slugTitle = prettifySlug(pathSegment);
      if (slugTitle.length >= 4) {
        title = slugTitle;
        extractionSources.push("título do anúncio Shopee");
      }
    }

    let hasMarketplaceVideo = false;
    const rawImageIds = [
      finalParsed.searchParams.get("image_ids") || "",
      finalParsed.searchParams.get("image_id") || "",
    ]
      .filter(Boolean)
      .join(",");
    const validIds = new Set(
      rawImageIds
        .split(",")
        .map((s) => s.trim())
        .filter((id) => /^[a-zA-Z0-9_-]{8,96}$/.test(id))
    );

    // Also scan decoded URL params for any additional Shopee CDN image hashes (e.g. br-11134207-...)
    const decodedQuery = decodeURIComponent(finalParsed.search || "");
    const extraShopeeHashes = decodedQuery.match(/\b(?:br|sg|cn|id|my|ph|th|vn)-\d{6,10}-[a-z0-9]{4,8}-[a-z0-9_-]{8,40}\b/gi) || [];
    for (const hash of extraShopeeHashes) {
      validIds.add(hash);
    }

    for (const id of validIds) {
      addGalleryImage(`https://down-br.img.susercontent.com/file/${id}`);
    }
    if (validIds.size > 0) {
      extractionSources.push(
        validIds.size === 1
          ? "foto real oficial do anúncio Shopee"
          : `${validIds.size} fotos reais do anúncio Shopee`
      );
    }

    // 2. If Shopee Affiliate Open API credentials are configured in server Secrets, enrich live!
    const applyShopeeApiOffer = (apiOffer) => {
      if (!apiOffer) return false;
      if (apiOffer.productName) title = String(apiOffer.productName);
      if (apiOffer.imageUrl) {
        addGalleryImage(apiOffer.imageUrl);
      }
      const parsedPricing = parseShopeeOfferPricing(apiOffer);
      if (parsedPricing.price) {
        price = parsedPricing.price;
        if (parsedPricing.originalPrice) originalPrice = parsedPricing.originalPrice;
      }
      if (apiOffer.shopName) storeName = String(apiOffer.shopName);
      if (apiOffer.offerLink && isAllowedMarketplaceUrl(apiOffer.offerLink)) {
        affiliateUrl = apiOffer.offerLink;
        affiliateConverted = true;
      }
      const parsedComm = normalizeShopeeCommissionRate(apiOffer.commissionRate);
      if (parsedComm !== null) {
        commissionRate = parsedComm;
      }
      if (apiOffer.ratingStar) rating = Number(apiOffer.ratingStar);
      if (apiOffer.sales) soldCount = Number(apiOffer.sales);
      if (!extractionSources.includes("API Oficial de Afiliados Shopee")) {
        extractionSources.push("API Oficial de Afiliados Shopee");
      }
      return true;
    };

    if (platform === "Shopee" && itemId) {
      const apiOffer = await fetchShopeeAffiliateOffer(itemId, {
        shopId,
        title,
      });
      applyShopeeApiOffer(apiOffer);
    }

    // 3. If Mercado Livre, fetch real item via official Mercado Livre Items API!
    if (platform === "Mercado Livre") {
      const mlItem = await fetchMercadoLivreItem(finalParsed.toString());
      if (mlItem) {
        title = mlItem.title;
        if (mlItem.price) price = mlItem.price;
        if (mlItem.originalPrice) originalPrice = mlItem.originalPrice;
        for (const pic of mlItem.gallery) {
          addGalleryImage(pic);
        }
        if (mlItem.hasMarketplaceVideo) hasMarketplaceVideo = true;
        freeShipping = Boolean(mlItem.freeShipping);
        isFullDelivery = Boolean(mlItem.isFull);
        shippingVerified = true;
        if (mlItem.soldQuantity) soldCount = mlItem.soldQuantity;
        extractionSources.push(
          `API Oficial Mercado Livre (${mlItem.gallery.length} fotos reais + preço + frete)`
        );
      }
    }

    // 4. OpenGraph & official CDN image + video extraction from marketplace SSR preview HTML
    let descriptionNote = "";
    if (html) {
      const ogTitle = extractMeta(html, "property", "og:title");
      const ogUrl =
        extractMeta(html, "property", "og:url") ||
        extractMeta(html, "property", "al:web:url");
      const ogDescription =
        extractMeta(html, "property", "og:description") ||
        extractMeta(html, "name", "description");
      const ogImageCandidates = [
        extractMeta(html, "property", "og:image:secure_url"),
        extractMeta(html, "property", "og:image"),
        extractMeta(html, "name", "twitter:image"),
        extractMeta(html, "itemprop", "image"),
      ].filter(Boolean);
      const ogVideoCandidates = [
        extractMeta(html, "property", "og:video:secure_url"),
        extractMeta(html, "property", "og:video:url"),
        extractMeta(html, "property", "og:video"),
      ].filter(Boolean);

      if (ogUrl && (!shopId || !itemId)) {
        const ogIds =
          ogUrl.match(/-i\.(\d+)\.(\d+)/) ||
          ogUrl.match(/\/product\/(\d+)\/(\d+)/);
        if (ogIds) {
          shopId = ogIds[1];
          itemId = ogIds[2];
        }
      }

      if (ogTitle && !/shopee brasil|login|captcha|verifique|account verification/i.test(ogTitle)) {
        const cleanedOg = ogTitle
          .replace(/\s*\|\s*(Shopee Brasil|Mercado Livre).*$/i, "")
          .replace(/\s*-\s*(R\$\s*[\d.,]+).*$/i, "")
          .trim();
        if (cleanedOg.length >= 4 && (!title || cleanedOg.length > title.length)) {
          title = cleanedOg;
          if (!extractionSources.includes("título do anúncio Shopee")) {
            extractionSources.push("título oficial do anúncio");
          }
        }
      }

      if (ogDescription) {
        const cleanedDesc = ogDescription
          .replace(/^Compre\s+.+?\s+na Shopee Brasil!\s*/i, "")
          .trim();
        if (cleanedDesc.length >= 12) {
          descriptionNote = cleanedDesc.slice(0, 260);
        }
      }

      let addedFromOg = 0;
      for (const candidate of ogImageCandidates) {
        if (addGalleryImage(candidate)) {
          addedFromOg += 1;
        }
      }

      // Scan HTML for official Shopee/ML product CDN photo URLs + raw Shopee file hashes
      const htmlCdnMatches =
        html.match(
          /https:\/\/(?:down-[a-z0-9-]+\.img\.susercontent\.com\/file\/[a-zA-Z0-9_-]{8,96}|cf\.shopee\.com\.br\/file\/[a-zA-Z0-9_-]{8,96}|http2\.mlstatic\.com\/D_NQ_NP_[a-zA-Z0-9_-]+\.(?:jpg|jpeg|webp))/gi
        ) || [];
      for (const rawCdn of htmlCdnMatches.slice(0, 12)) {
        if (addGalleryImage(rawCdn)) {
          addedFromOg += 1;
        }
      }

      // Extract raw Shopee image hashes embedded in SSR JSON payloads
      const htmlHashMatches =
        html.match(/\b(?:br|sg|cn|id|my|ph|th|vn)-\d{6,10}-[a-z0-9]{4,8}-[a-z0-9_-]{8,40}\b/gi) || [];
      for (const hash of htmlHashMatches.slice(0, 10)) {
        if (gallerySet.size >= 6) break;
        if (addGalleryImage(`https://down-br.img.susercontent.com/file/${hash}`)) {
          addedFromOg += 1;
        }
      }

      // Scan for official product videos (OG video tags + Shopee VOD MP4 URLs)
      for (const vidCand of ogVideoCandidates) {
        const normVid = vidCand.replace(/^http:/i, "https:").trim();
        if (isAllowedVideoUrl(normVid)) {
          extractedVideoUrl = normVid;
          hasMarketplaceVideo = true;
          break;
        }
      }
      if (!extractedVideoUrl) {
        const mp4Matches =
          html.match(
            /https:\/\/(?:cvf\.shopee\.com\.br|down-[a-z0-9-]+\.vod\.susercontent\.com|mms\.vod\.susercontent\.com)\/[^\s"'<>\\]+\.mp4(?:\?[^\s"'<>\\]+)?/gi
          ) || [];
        if (mp4Matches.length > 0 && isAllowedVideoUrl(mp4Matches[0])) {
          extractedVideoUrl = mp4Matches[0];
          hasMarketplaceVideo = true;
        }
      }
      if (extractedVideoUrl) {
        extractionSources.push("vídeo oficial do anúncio");
      }

      if (addedFromOg > 0 && validIds.size === 0) {
        extractionSources.push(
          addedFromOg === 1
            ? "foto real oficial do anúncio"
            : `${addedFromOg} fotos reais oficiais do anúncio`
        );
      }

      if (!price && platform === "Shopee" && (itemId || title)) {
        const lateApiOffer = await fetchShopeeAffiliateOffer(itemId, {
          shopId,
          title,
        });
        applyShopeeApiOffer(lateApiOffer);
      }

      if (!price) {
        const htmlPrice = extractPriceFromHtml(html);
        if (htmlPrice.price) {
          price = htmlPrice.price;
          if (htmlPrice.originalPrice) originalPrice = htmlPrice.originalPrice;
          extractionSources.push("preço real do anúncio");
        }
      }
    }

    const shopeeApiActive = hasShopeeAffiliateCreds();

    // 5. Server-side live web price lookup when official API / HTML meta didn't expose price
    let priceSource = price
      ? platform === "Mercado Livre"
        ? "API Oficial Mercado Livre"
        : shopeeApiActive
        ? "API Oficial Shopee"
        : "Metadados do anúncio"
      : null;

    if (!price) {
      const searchPrice = await fetchLivePriceViaGeminiSearch({
        url: finalParsed.toString(),
        title: title || pathSegment,
        platform,
        shopId,
        itemId,
      });
      if (searchPrice?.ok && searchPrice.price) {
        price = searchPrice.price;
        if (searchPrice.originalPrice) originalPrice = searchPrice.originalPrice;
        if (!storeName && searchPrice.storeName) storeName = searchPrice.storeName;
        if (!rating && searchPrice.rating) rating = searchPrice.rating;
        if (!soldCount && searchPrice.soldCount) soldCount = searchPrice.soldCount;
        priceSource = "Busca em tempo real";
        extractionSources.push(`preço atual verificado (R$ ${price.toFixed(2).replace(".", ",")})`);
      }
    }

    if (price) {
      const cacheKey = `${finalParsed.origin}${finalParsed.pathname}`;
      setCachedPrice(cacheKey, {
        synced: true,
        price,
        originalPrice,
        storeName,
        rating,
        soldCount,
        priceSource,
        checkedAt: Date.now(),
        shopeeApiActive,
      });
    }

    if (!title) {
      title =
        platform === "Shopee"
          ? "Achadinho Selecionado Shopee"
          : "Achadinho Selecionado Mercado Livre";
    }

    const gallery = Array.from(gallerySet).slice(0, 6);
    const proxiedGallery = gallery.map(
      (imgUrl) => `/api/image-proxy?url=${encodeURIComponent(imgUrl)}`
    );

    const classification = classifyProduct(title);

    let sourceNote =
      "Link validado com segurança. Confirme os dados abaixo e publique.";
    if (proxiedGallery.length > 0 && extractionSources.length > 0) {
      sourceNote = `Conectado com sucesso: ${extractionSources.join(" + ")}.${
        !price
          ? shopeeApiActive
            ? " Não foi possível puxar o preço automaticamente (confira se SHOPEE_APP_ID e SHOPEE_APP_SECRET em Settings > Secrets conferem com sua conta válida da Shopee ou digite o valor abaixo)."
            : " Informe o valor atual do anúncio abaixo para exibir no site (para puxar e atualizar o preço da Shopee 100% automático, configure SHOPEE_APP_ID e SHOPEE_APP_SECRET em Settings > Secrets)."
          : ""
      }`;
    } else if (proxiedGallery.length === 0) {
      sourceNote =
        platform === "Mercado Livre"
          ? "Título identificado, mas o Mercado Livre bloqueou o envio automático da foto. Copie a imagem do anúncio e aperte Ctrl+V aqui (ou suba a foto abaixo)."
          : "Título identificado, mas a Shopee não liberou a foto desse link automaticamente. Copie a foto do anúncio e aperte Ctrl+V aqui (ou suba a foto abaixo).";
    }

    // 5b. Guarantee Shopee affiliate short link via generateShortLink if productOfferV2 didn't provide one
    if (platform === "Shopee" && shopeeApiActive && !affiliateConverted) {
      const originForShortLink =
        shopId && itemId
          ? `https://shopee.com.br/product/${shopId}/${itemId}`
          : finalParsed.toString();
      const shortGen = await generateShopeeShortLink(originForShortLink, ["ClubeAchadinhos"]);
      if (shortGen.ok && shortGen.shortLink) {
        affiliateUrl = shortGen.shortLink;
        affiliateConverted = true;
        if (!extractionSources.includes("link de afiliado convertido pela API Shopee")) {
          extractionSources.push("link de afiliado convertido pela API Shopee");
        }
      }
    }

    const commissionPercent =
      commissionRate !== null ? Number((commissionRate * 100).toFixed(2)) : null;
    const commissionValue =
      commissionRate !== null && price && price > 0
        ? Number((price * commissionRate).toFixed(2))
        : null;

    return res.json({
      platform,
      title,
      description: descriptionNote,
      imageUrl: proxiedGallery[0] || "",
      rawImageUrl: gallery[0] || "",
      gallery: proxiedGallery,
      imageExtracted: proxiedGallery.length > 0,
      videoUrl: extractedVideoUrl || "",
      hasMarketplaceVideo: platform === "Shopee" ? true : hasMarketplaceVideo,
      freeShipping,
      isFullDelivery,
      shippingVerified,
      affiliateUrl,
      affiliateConverted,
      resolvedUrl: finalParsed.toString(),
      price,
      originalPrice,
      priceVerified: Boolean(price),
      priceSource,
      commissionRate,
      commissionPercent,
      commissionValue,
      storeName,
      rating,
      soldCount,
      suggestedCategory: classification.category,
      suggestedSubcategory: classification.subcategory,
      matchedCategoryKeyword: classification.matchedKeyword,
      shopId,
      itemId,
      shopeeApiActive,
      sourceNote,
    });
  });

  // Guard unknown API routes from falling through to index.html
  app.all("/api/*", (_req, res) => {
    return res.status(404).json({ error: "Rota de API não encontrada." });
  });

  const distPath = path.join(APP_ROOT, "dist");
  const distIndexPath = path.join(distPath, "index.html");
  const hasDistBuild = fs.existsSync(distIndexPath);
  const serveStaticDist =
    process.env.NODE_ENV === "production" ||
    (hasDistBuild && process.env.DEV_MODE !== "true");

  if (!serveStaticDist) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    if (!hasDistBuild) {
      console.error(
        'Pasta "dist/" não encontrada. Execute "npm run build" antes de iniciar em produção.'
      );
    }
    app.use(
      "/assets",
      express.static(path.join(distPath, "assets"), {
        maxAge: "1y",
        immutable: true,
      })
    );
    app.use(
      express.static(distPath, {
        index: false,
        maxAge: "1h",
      })
    );
    app.get("*", (_req, res) => {
      res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
      res.sendFile(distIndexPath);
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(
      `Clube de Achadinhos rodando em modo ${
        serveStaticDist ? "produção (dist/)" : "desenvolvimento (Vite)"
      } na porta ${PORT}`
    );
  });
}

startServer();
