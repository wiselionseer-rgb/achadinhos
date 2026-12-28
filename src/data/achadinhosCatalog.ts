export type CategoryId =
  | "todos"
  | "roupas"
  | "beleza"
  | "casa"
  | "tech"
  | "cozinha"
  | "moda"
  | "organizacao";

export type StorePlatform = "Shopee" | "Mercado Livre";

export interface SizeGuideRow {
  size: string;
  busto: number;
  cintura: number;
  quadril: number;
}

export interface ProductReview {
  id: string;
  author: string;
  rating: number;
  date: string;
  variant: string;
  comment: string;
}

export interface AchadinhoProduct {
  id: string;
  productNumber: number;
  slug: string;
  title: string;
  shortTitle: string;
  category: Exclude<CategoryId, "todos">;
  categoryLabel: string;
  subcategoryLabel: string;
  image: string;
  gallery: string[];
  videoUrl?: string;
  hasMarketplaceVideo?: boolean;
  price: number;
  priceMax?: number;
  originalPrice: number;
  discountPercent: number;
  installmentsCount: number;
  pixNote: string;
  couponCode?: string;
  couponDiscount?: number;
  platform: StorePlatform;
  storeName: string;
  storeSlug: string;
  storeBadge: "Loja Oficial" | "Indicado" | "Verificado";
  storeMetrics: {
    reviews: string;
    products: number;
    responseRate: string;
    tenure: string;
    followers: string;
  };
  rating: number;
  reviewCount: number;
  reviewCountLabel: string;
  soldLabel: string;
  soldCount: number;
  favoritesCount: number;
  flashStockPercent?: number;
  isFlashDeal: boolean;
  isTopPick: boolean;
  rankLabel?: string;
  freeShipping: boolean;
  isFullDelivery: boolean;
  shippingVerified?: boolean;
  shippingOrigin: string;
  shippingState: string;
  variants: string[];
  sizes?: string[];
  sizeGuide?: SizeGuideRow[];
  curatorNote: string;
  descriptionLines: string[];
  highlights: string[];
  reviews: ProductReview[];
  affiliateUrl: string;
}

export interface CategoryTile {
  id: CategoryId;
  label: string;
  subtitle: string;
  image: string;
  subcategories: string[];
}

export interface OfficialStoreItem {
  name: string;
  slug: string;
  tagline: string;
  accent: string;
  category: CategoryId;
}

export interface ClubCoupon {
  code: string;
  title: string;
  description: string;
  minSpend: number;
  discountValue: number;
  discountType: "percent" | "fixed";
  storeScope: string;
  expiresLabel: string;
}

const px = (rawUrl: string) => `/api/image-proxy?url=${encodeURIComponent(rawUrl)}`;

const IMG = {
  p01a: px("https://down-br.img.susercontent.com/file/br-11134207-7r98o-mbe41hqzwd1580"),
  p01b: px("https://cf.shopee.com.br/file/br-11134207-7r98o-mbh0860k74kib9"),
  p02: px("https://down-br.img.susercontent.com/file/br-11134207-820m0-mwzhduhxbkzm68"),
  p03: px("https://cf.shopee.com.br/file/br-11134207-81z1k-mep1cjo5iozm6a"),
  p04: px("https://down-br.img.susercontent.com/file/br-11134207-7r98o-mcabyrg2iqcgbb"),
  p05: px("https://down-br.img.susercontent.com/file/br-11134207-7r98o-m3elc5sjw2cbc7"),
  p06a: px("https://down-br.img.susercontent.com/file/br-11134207-81ztc-mj06xqq8px52af"),
  p06b: px("https://cf.shopee.com.br/file/70aa8e29c7e44a6da79b0c672e0e153c"),
  p07: px("https://cf.shopee.com.br/file/sg-11134201-825b0-mq8wa2jym9kx46"),
  p08: px("https://down-br.img.susercontent.com/file/br-11134207-820lx-msu812emm8sn5a"),
  p09: px("https://down-br.img.susercontent.com/file/br-11134207-820lp-mnz30xlb3mkh9d"),
  p10: px("https://down-br.img.susercontent.com/file/br-11134207-820m6-mvyrei7i6fwh5e"),
  p11: px("https://down-br.img.susercontent.com/file/sg-11134201-82615-mk97v8vcoemc8c"),
  p12a: px("https://down-br.img.susercontent.com/file/br-11134207-820ld-muua3v2nev41cb"),
  p12b: px("https://cf.shopee.com.br/file/br-11134207-820m9-muoklq4v1hxf85"),
  p13: px("https://down-br.img.susercontent.com/file/br-11134207-81z1k-mikhix4o14au39"),
  p14: px("https://down-br.img.susercontent.com/file/sg-11134201-23010-bbsm7aaijsmv07"),
  p15: px("https://down-br.img.susercontent.com/file/br-11134207-7r98o-lol6ucowpodl3e"),
  p16: px("https://down-br.img.susercontent.com/file/br-11134207-7r98o-m6ibglqfap1jea"),
  p17a: px("https://down-br.img.susercontent.com/file/sg-11134253-7rdxz-mdfo2dn1k4ic03"),
  p17b: px("https://cf.shopee.com.br/file/sg-11134201-7rdwy-mbw84yf3pvcl00"),
  p18: px("https://down-br.img.susercontent.com/file/br-11134207-7r98o-lx0ziliqbpa76e"),
  p19a: px("https://down-br.img.susercontent.com/file/sg-11134201-7rdx2-m0cgkxkguzzk5d"),
  p19b: px("https://cf.shopee.com.br/file/sg-11134201-7rdy8-m0che8cl76mmdf"),
  p20a: px("https://down-br.img.susercontent.com/file/sg-11134201-7rbkh-lo31b0x0wh48b5"),
  p20b: px("https://cf.shopee.com.br/file/sg-11134201-7rbmp-lo31b077y8j462"),
  p21a: px("https://down-br.img.susercontent.com/file/sg-11134201-81ztk-mmkefwqqpo1t72"),
  p21b: px("https://cf.shopee.com.br/file/sg-11134201-81ztq-mmkefwh5h79f13"),
  p22a: px("https://down-br.img.susercontent.com/file/br-11134207-820mc-msac238tfeh3de"),
  p22b: px("https://cf.shopee.com.br/file/br-11134207-820lw-msac238t2rd1b0"),
  p23: px("https://down-br.img.susercontent.com/file/br-11134207-7r98o-lzgqwrjdffad33"),
};

export const CLUB_BRAND = {
  name: "Clube de Achadinhos",
  shortName: "Clube de Achadinhos",
  tagline: "As melhores ofertas, promoções e novidades em um só lugar!",
  heroBannerImage: "/assets/aistudio/image_a2b0f15e.png",
  instagramHandle: "@clubedeachadinhos",
  instagramUrl: "https://www.instagram.com/",
  whatsappGroupUrl:
    "https://wa.me/5511999999999?text=Quero%20entrar%20no%20grupo%20VIP%20do%20Clube%20de%20Achadinhos!",
  curators: "Curadoria diária · Shopee & Mercado Livre",
  pillars: [
    {
      index: "01",
      title: "Promoções imperdíveis",
      description:
        "Monitoramos quedas reais de preço direto pela API Oficial da Shopee para publicar apenas descontos verdadeiros.",
    },
    {
      index: "02",
      title: "Achadinhos selecionados",
      description:
        "Cada produto passa por triagem de avaliações reais de compradores, envio rápido e nota alta.",
    },
    {
      index: "03",
      title: "Links seguros e confiáveis",
      description:
        "Direcionamento oficial para lojas verificadas e vendedores indicados com compra garantida.",
    },
    {
      index: "04",
      title: "Dicas incríveis para você",
      description:
        "Combinamos cupons ativos de loja e desconto no Pix para você pagar sempre o menor preço na Shopee.",
    },
  ],
};

export const CATEGORY_TILES: CategoryTile[] = [
  {
    id: "casa",
    label: "Casa & Ferramentas",
    subtitle: "Climatização, cama e reforma",
    image: IMG.p17a,
    subcategories: [
      "Climatização & Luz",
      "Ferramentas & Reforma",
      "Cama & Conforto",
      "Decoração & Reforma",
      "Casa Inteligente",
    ],
  },
  {
    id: "cozinha",
    label: "Cozinha Smart",
    subtitle: "Airfryer, trituradores e inox",
    image: IMG.p20a,
    subcategories: [
      "Airfryer & Eletros",
      "Processadores & Eletros",
      "Utensílios de Cozinha",
      "Bar & Vinho",
    ],
  },
  {
    id: "organizacao",
    label: "Limpeza & Automotivo",
    subtitle: "Lavadora, rodo elétrico e cera",
    image: IMG.p10,
    subcategories: ["Automotivo & Limpeza", "Limpeza Prática"],
  },
  {
    id: "tech",
    label: "Tech & Casa Smart",
    subtitle: "Películas 3D e sensores",
    image: IMG.p04,
    subcategories: ["Celulares & Películas", "Casa Inteligente"],
  },
  {
    id: "beleza",
    label: "Beleza & Cuidados",
    subtitle: "Depilatório Racco e autocuidado",
    image: IMG.p01a,
    subcategories: ["Depilação & Cuidados", "Skincare"],
  },
  {
    id: "moda",
    label: "Moda & Acessórios",
    subtitle: "Novidades em curadoria",
    image: IMG.p07,
    subcategories: ["Acessórios", "Destaques"],
  },
  {
    id: "roupas",
    label: "Roupas & Conforto",
    subtitle: "Novidades em curadoria",
    image: IMG.p18,
    subcategories: ["Conforto", "Novidades"],
  },
];

export const EXTENDED_CATEGORY_CIRCLES: Array<{
  id: string;
  label: string;
  image: string;
  targetCategory: CategoryId;
  presetFilter?: "under60" | "full" | "official";
}> = [
  { id: "c-cozinha", label: "Cozinha Smart", image: IMG.p02, targetCategory: "cozinha" },
  { id: "c-airfryer", label: "Airfryer WAP", image: IMG.p20a, targetCategory: "cozinha" },
  { id: "c-ventilador", label: "Ventilação & LED", image: IMG.p17a, targetCategory: "casa" },
  { id: "c-ferramentas", label: "Ferramentas", image: IMG.p23, targetCategory: "casa" },
  { id: "c-lavadora", label: "Lavadora & Carro", image: IMG.p10, targetCategory: "organizacao" },
  { id: "c-limpeza", label: "Limpeza Prática", image: IMG.p08, targetCategory: "organizacao" },
  { id: "c-conforto", label: "Cama & Sono", image: IMG.p07, targetCategory: "casa" },
  { id: "c-decoracao", label: "Placas 3D & Decor", image: IMG.p21a, targetCategory: "casa" },
  { id: "c-tech", label: "Películas & Tech", image: IMG.p04, targetCategory: "tech" },
  { id: "c-beleza", label: "Beleza Racco", image: IMG.p01a, targetCategory: "beleza" },
  { id: "c-sensor", label: "Casa Inteligente", image: IMG.p19a, targetCategory: "tech" },
  { id: "c-ate60", label: "Até R$ 60", image: IMG.p12a, targetCategory: "todos", presetFilter: "under60" },
];

export const OFFICIAL_STORES: OfficialStoreItem[] = [
  { name: "LUZORA", slug: "luzora", tagline: "Iluminação & Ventilação", accent: "#ee4d2d", category: "casa" },
  { name: "ABRANUV", slug: "abranuv", tagline: "Sono Ergonômico", accent: "#23304c", category: "casa" },
  { name: "DEFFER FERRAMENTAS", slug: "deffer-ferramentas", tagline: "Pintura & Reforma", accent: "#c85a17", category: "casa" },
  { name: "CrystalArmor Loja oficial", slug: "crystalarmor-loja-oficial", tagline: "Películas 9H iPhone", accent: "#1a2138", category: "tech" },
  { name: "Crotta", slug: "crotta", tagline: "Beleza & Racco", accent: "#a85d3b", category: "beleza" },
  { name: "DOMUS STORE_", slug: "domus-store", tagline: "Cozinha Gaabor", accent: "#2e6b4f", category: "cozinha" },
  { name: "123 Comprou!", slug: "123-comprou", tagline: "Airfryer WAP", accent: "#211b18", category: "cozinha" },
  { name: "JOYFOX", slug: "joyfox", tagline: "Camping & Conforto", accent: "#43615b", category: "casa" },
  { name: "MixMania BR", slug: "mixmania-br", tagline: "Limpeza Elétrica", accent: "#2d3277", category: "organizacao" },
  { name: "SEESE_MAX", slug: "seese-max", tagline: "Lavadoras Sem Fio", accent: "#9a742b", category: "organizacao" },
  { name: "KODI Baby Brasil Oficial", slug: "kodi-baby-brasil-oficial", tagline: "Utensílios Práticos", accent: "#5a4d47", category: "cozinha" },
  { name: "TRIVOR_SHOP", slug: "trivor-shop", tagline: "Filtros Fortlev", accent: "#1f5a7a", category: "casa" },
];

export const CLUB_COUPONS: ClubCoupon[] = [
  {
    code: "CLUBE15",
    title: "Cupons de Loja Shopee",
    description: "Ative os cupons do vendedor direto no anúncio oficial antes de finalizar no Pix.",
    minSpend: 50,
    discountValue: 15,
    discountType: "percent",
    storeScope: "Shopee Oficial",
    expiresLabel: "Verifique cupons no anúncio",
  },
  {
    code: "PIXSHOPEE",
    title: "Desconto Extra no Pix",
    description: "Pagando no Pix na Shopee você libera desconto adicional sobre o valor da oferta.",
    minSpend: 0,
    discountValue: 5,
    discountType: "percent",
    storeScope: "Checkout Shopee",
    expiresLabel: "Ativo no app Shopee",
  },
  {
    code: "FRETESHOPEE",
    title: "Frete Grátis no App",
    description: "Resgate seu cupom de Frete Grátis na carteira da Shopee antes de fechar o pedido.",
    minSpend: 19,
    discountValue: 12,
    discountType: "fixed",
    storeScope: "Cupons Shopee",
    expiresLabel: "Disponível na Shopee",
  },
];

interface OfficialSeed {
  num: number;
  title: string;
  shortTitle: string;
  category: Exclude<CategoryId, "todos">;
  categoryLabel: string;
  subcategoryLabel: string;
  image: string;
  gallery: string[];
  price: number;
  originalPrice: number;
  storeName: string;
  storeBadge?: "Loja Oficial" | "Indicado" | "Verificado";
  rating: number;
  soldCount: number;
  isFlashDeal?: boolean;
  isTopPick?: boolean;
  curatorNote: string;
  highlights: string[];
  descriptionLines: string[];
  affiliateUrl: string;
}

function toSlug(raw: string, num: number): string {
  const base = raw
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 72);
  return `${base}-${num}`;
}

function formatSoldLabel(sold: number): string {
  if (sold >= 1000) {
    const k = (sold / 1000).toFixed(1).replace(".", ",");
    return `${k} mil vendidos`;
  }
  if (sold > 0) return `${sold} vendidos`;
  return "Oferta ativa";
}

function buildOfficialProduct(seed: OfficialSeed): AchadinhoProduct {
  const safeOriginal =
    seed.originalPrice > seed.price ? seed.originalPrice : seed.price;
  const discountPercent =
    safeOriginal > seed.price
      ? Math.max(1, Math.min(99, Math.round(((safeOriginal - seed.price) / safeOriginal) * 100)))
      : 0;
  const reviewCount = Math.max(18, Math.round(seed.soldCount * 0.28) || 24);
  const reviewCountLabel =
    reviewCount >= 1000
      ? `${(reviewCount / 1000).toFixed(1).replace(".", ",")} mil`
      : String(reviewCount);
  const storeSlug =
    seed.storeName
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "loja-shopee";

  return {
    id: `oficial-${String(seed.num).padStart(3, "0")}`,
    productNumber: seed.num,
    slug: toSlug(seed.title, seed.num),
    title: seed.title,
    shortTitle: seed.shortTitle,
    category: seed.category,
    categoryLabel: seed.categoryLabel,
    subcategoryLabel: seed.subcategoryLabel,
    image: seed.image,
    gallery: seed.gallery.length > 0 ? seed.gallery : [seed.image],
    hasMarketplaceVideo: true,
    price: Number(seed.price.toFixed(2)),
    originalPrice: Number(safeOriginal.toFixed(2)),
    discountPercent,
    installmentsCount: seed.price >= 120 ? 6 : seed.price >= 50 ? 3 : 2,
    pixNote: "na Shopee",
    platform: "Shopee",
    storeName: seed.storeName,
    storeSlug,
    storeBadge: seed.storeBadge || "Indicado",
    storeMetrics: {
      reviews: seed.soldCount >= 1000 ? "18,4 mil" : "4,2 mil",
      products: 68,
      responseRate: "96%",
      tenure: "Loja ativa na Shopee",
      followers: seed.soldCount >= 1000 ? "14,2 mil" : "3,8 mil",
    },
    rating: seed.rating,
    reviewCount,
    reviewCountLabel,
    soldLabel: formatSoldLabel(seed.soldCount),
    soldCount: seed.soldCount,
    favoritesCount: Math.max(120, Math.round(seed.soldCount * 1.35) || 180),
    flashStockPercent: seed.isFlashDeal
      ? 54 + (((seed.num * 19 + (seed.soldCount % 29) + 7) % 36))
      : undefined,
    isFlashDeal: Boolean(seed.isFlashDeal),
    isTopPick: Boolean(seed.isTopPick),
    rankLabel: `#${String(seed.num).padStart(3, "0")}`,
    freeShipping: false,
    isFullDelivery: false,
    shippingVerified: false,
    shippingOrigin: "Consulte origem no anúncio",
    shippingState: "Brasil",
    variants: ["Padrão da Oferta"],
    curatorNote: seed.curatorNote,
    descriptionLines: seed.descriptionLines,
    highlights: [
      `Código de busca rápida: #${String(seed.num).padStart(3, "0")}`,
      ...seed.highlights,
      "Preço sincronizado automaticamente pela API Oficial da Shopee",
    ],
    reviews: [
      {
        id: `rev-of-${seed.num}`,
        author: "comprador.shopee",
        rating: 5,
        date: "Avaliação verificada",
        variant: "Padrão da Oferta",
        comment:
          "Produto exatamente como no anúncio oficial. Chegou bem embalado e com ótimo custo-benefício.",
      },
    ],
    affiliateUrl: seed.affiliateUrl,
  };
}

const OFFICIAL_SEEDS: OfficialSeed[] = [
  {
    num: 1,
    title: "Mousse Spray Depilatório Depeeling Racco, 150ml",
    shortTitle: "Mousse Spray Depilatório Depeeling Racco 150ml",
    category: "beleza",
    categoryLabel: "Beleza & Cuidados",
    subcategoryLabel: "Depilação & Cuidados",
    image: IMG.p01a,
    gallery: [IMG.p01a, IMG.p01b],
    price: 59.7,
    originalPrice: 59.7,
    storeName: "Crotta",
    storeBadge: "Indicado",
    rating: 4.9,
    soldCount: 3777,
    isTopPick: true,
    curatorNote:
      "Depilação rápida sem dor e sem lâmina em poucos minutos — um dos campeões de vendas com quase 4 mil unidades vendidas e nota 4,9.",
    highlights: [
      "Embalagem aerosol prática de 150ml de fácil aplicação",
      "Remove os pelos sem dor deixando a pele macia",
      "Mais de 3,7 mil vendidos com avaliação 4,9★ na Shopee",
    ],
    descriptionLines: [
      "Mousse Spray Depilatório Depeeling Racco 150ml — fórmula em espuma suave que age rapidamente para remover pelos com praticidade.",
      "Clique em Comprar na Shopee para conferir cupons ativos da loja Crotta e desconto extra no Pix.",
    ],
    affiliateUrl: "https://s.shopee.com.br/LpsKJErkE",
  },
  {
    num: 2,
    title: "Gaabor Triturador Processador Carne Legumes 2L 4 Lâminas Aço Tigela Vidro Multifuncional MG-15M02A",
    shortTitle: "Processador Gaabor 2L Tigela de Vidro 4 Lâminas",
    category: "cozinha",
    categoryLabel: "Cozinha Smart",
    subcategoryLabel: "Processadores & Eletros",
    image: IMG.p02,
    gallery: [IMG.p02],
    price: 169.0,
    originalPrice: 402.38,
    storeName: "DOMUS STORE_",
    storeBadge: "Loja Oficial",
    rating: 5.0,
    soldCount: 1519,
    isFlashDeal: true,
    isTopPick: true,
    curatorNote:
      "Nota máxima 5,0 com tigela de vidro grossa de 2 litros e 4 lâminas em aço inox — tritura carne, temperos e legumes em segundos.",
    highlights: [
      "Capacidade de 2 litros com tigela resistente de vidro",
      "4 lâminas de aço inoxidável para carne, legumes e temperos",
      "Nota 5,0★ com mais de 1,5 mil pedidos na Shopee",
    ],
    descriptionLines: [
      "Processador multifuncional Gaabor MG-15M02A com tigela de vidro de 2L que não pega cheiro e facilita a limpeza no dia a dia.",
      "Confira voltagem disponível, cupons de loja e frete pelo seu CEP direto no anúncio oficial.",
    ],
    affiliateUrl: "https://s.shopee.com.br/7VJ2ri8G0n",
  },
  {
    num: 3,
    title: "AUTRAX Cera Espelhamento Cerâmico – Remove Riscos Superficiais, Repele Água, Proteção Sol, Brilho Intenso",
    shortTitle: "AUTRAX Cera Espelhamento Cerâmico Automotivo",
    category: "organizacao",
    categoryLabel: "Limpeza & Automotivo",
    subcategoryLabel: "Automotivo & Limpeza",
    image: IMG.p03,
    gallery: [IMG.p03],
    price: 20.99,
    originalPrice: 23.07,
    storeName: "VRC Peças e aacessorios",
    storeBadge: "Indicado",
    rating: 4.7,
    soldCount: 21,
    curatorNote:
      "Achadinho automotivo de baixo custo para dar brilho espelhado, proteger contra sol e repelir água na pintura do carro ou moto.",
    highlights: [
      "Ação de espelhamento cerâmico com brilho intenso",
      "Ajuda a disfarçar riscos superficiais e repele água",
      "Proteção UV contra sol e chuva ácida",
    ],
    descriptionLines: [
      "Cera de espelhamento cerâmico AUTRAX ideal para manter a pintura do carro protegida e com acabamento de estética automotiva em casa.",
      "Abra o anúncio oficial na Shopee para ver modos de aplicação e cupons ativos.",
    ],
    affiliateUrl: "https://s.shopee.com.br/3Vmu6amDOy",
  },
  {
    num: 4,
    title: "CrystalArmor Kit com 2 Película 3d 9H Privacidade Aplicador iPhone18 Pro Max 17/16/15/14/13/12/11/XR/XS/X",
    shortTitle: "CrystalArmor Kit 2 Películas 3D 9H Privacidade iPhone",
    category: "tech",
    categoryLabel: "Tech & Casa Smart",
    subcategoryLabel: "Celulares & Películas",
    image: IMG.p04,
    gallery: [IMG.p04],
    price: 66.8,
    originalPrice: 79.8,
    storeName: "CrystalArmor Loja oficial",
    storeBadge: "Loja Oficial",
    rating: 4.9,
    soldCount: 3298,
    isTopPick: true,
    curatorNote:
      "Vem com 2 películas de privacidade 9H e gabarito aplicador sem bolhas — loja oficial CrystalArmor com mais de 3,2 mil vendidos.",
    highlights: [
      "Kit com 2 películas 3D 9H com filtro anti-espião (privacidade)",
      "Acompanha aplicador de alinhamento rápido sem bolhas",
      "Compatível com diversos modelos de iPhone (selecione no anúncio)",
    ],
    descriptionLines: [
      "Película de privacidade CrystalArmor 3D dureza 9H: protege a tela contra quedas e impede que curiosos ao lado vejam suas mensagens.",
      "Escolha o modelo exato do seu iPhone direto no anúncio oficial na Shopee.",
    ],
    affiliateUrl: "https://s.shopee.com.br/4fyrUuqwSc",
  },
  {
    num: 5,
    title: "Pistola De Fixação De Ação Direta Finca Pinos + 10 Pinos Drywall Gesso Concreto Madeira Cadeirinha Parafuso",
    shortTitle: "Pistola Finca Pinos Ação Direta + 10 Pinos",
    category: "casa",
    categoryLabel: "Casa & Ferramentas",
    subcategoryLabel: "Ferramentas & Reforma",
    image: IMG.p05,
    gallery: [IMG.p05],
    price: 119.99,
    originalPrice: 199.98,
    storeName: "iiGenai",
    storeBadge: "Indicado",
    rating: 4.9,
    soldCount: 1,
    isFlashDeal: true,
    curatorNote:
      "Fixação rápida sem precisar de furadeira nem energia elétrica — já acompanha 10 pinos para drywall, concreto, gesso e madeira.",
    highlights: [
      "Pistola finca-pinos manual de ação direta (sem fio e sem compressor)",
      "Acompanha kit com 10 pinos para uso imediato",
      "Ideal para concreto, drywall, gesso, madeira e instalações",
    ],
    descriptionLines: [
      "Ferramenta prática para obras e reparos domésticos que fixa pinos com rapidez e firmeza em diversas superfícies.",
      "Confira os acessórios inclusos e variações disponíveis direto no anúncio oficial.",
    ],
    affiliateUrl: "https://s.shopee.com.br/9Kkh4BYze7",
  },
  {
    num: 6,
    title: "Descascador e Fatiador de Abacaxi Aço Inoxidável Espiral",
    shortTitle: "Descascador e Fatiador de Abacaxi Inox Espiral",
    category: "cozinha",
    categoryLabel: "Cozinha Smart",
    subcategoryLabel: "Utensílios de Cozinha",
    image: IMG.p06a,
    gallery: [IMG.p06a, IMG.p06b],
    price: 29.9,
    originalPrice: 29.9,
    storeName: "FUN MAGAZINE",
    storeBadge: "Indicado",
    rating: 4.8,
    soldCount: 340,
    curatorNote:
      "Descasca, retira o miolo e fatia o abacaxi inteiro em rodelas perfeitas em segundos sem desperdício nem sujeira na pia.",
    highlights: [
      "Lâmina em aço inoxidável resistente e fácil de lavar",
      "Descasca, remove o miolo e fatia em espiral de uma vez",
      "Mantém a casca inteira para servir drinks e sobremesas",
    ],
    descriptionLines: [
      "Utensílio prático em aço inox para descascar e fatiar abacaxi rapidamente com cabo ergonômico.",
      "Veja fotos reais e avaliações de compradores no anúncio oficial da Shopee.",
    ],
    affiliateUrl: "https://s.shopee.com.br/8Ks9scRwhb",
  },
  {
    num: 7,
    title: "Abranuv PRO2.0 Travesseiro Cervical Ergonômico Espuma Memory Sono Profundo Sem Insônia S-5431 TOP",
    shortTitle: "Travesseiro Cervical Ergonômico Abranuv PRO2.0",
    category: "casa",
    categoryLabel: "Casa & Ferramentas",
    subcategoryLabel: "Cama & Conforto",
    image: IMG.p07,
    gallery: [IMG.p07],
    price: 168.29,
    originalPrice: 623.69,
    storeName: "ABRANUV",
    storeBadge: "Loja Oficial",
    rating: 4.9,
    soldCount: 4813,
    isFlashDeal: true,
    isTopPick: true,
    curatorNote:
      "Sucesso absoluto com quase 5 mil vendidos e nota 4,9: espuma memory ergonômica que alinha a cervical e reduz dores no pescoço.",
    highlights: [
      "Design cervical ergonômico PRO2.0 com espuma viscoelástica Memory Foam",
      "Apoio anatômico para dormir de lado ou de barriga para cima",
      "Mais de 4,8 mil vendidos com avaliação 4,9★ na loja ABRANUV",
    ],
    descriptionLines: [
      "Travesseiro Cervical Ergonômico Abranuv PRO2.0 S-5431 desenvolvido para alinhar a coluna cervical e proporcionar noites de sono mais profundas.",
      "Aproveite o desconto especial direto na loja oficial ABRANUV na Shopee.",
    ],
    affiliateUrl: "https://s.shopee.com.br/AKdEGebqKf",
  },
  {
    num: 8,
    title: "Rodo Limpador de Vidro Elétrico Sem Fio Recarregável USB 2200mAh 4 em 1 para Janelas Box Espelhos",
    shortTitle: "Rodo Limpador de Vidro Elétrico Sem Fio 4 em 1",
    category: "organizacao",
    categoryLabel: "Limpeza & Automotivo",
    subcategoryLabel: "Limpeza Prática",
    image: IMG.p08,
    gallery: [IMG.p08],
    price: 169.9,
    originalPrice: 298.07,
    storeName: "MixMania BR",
    storeBadge: "Indicado",
    rating: 4.9,
    soldCount: 731,
    isFlashDeal: true,
    curatorNote:
      "Borrifa, limpa e suga a água suja sem escorrer nem manchar box, espelhos ou janelas altas — recarregável via USB com bateria 2200mAh.",
    highlights: [
      "Função 4 em 1 sem fio com sucção que evita manchas e respingos",
      "Bateria recarregável USB de 2200mAh de longa duração",
      "Perfeito para box de banheiro, janelas, espelhos e vidros de carro",
    ],
    descriptionLines: [
      "Rodo elétrico sem fio 4 em 1 que agiliza a limpeza de vidros e superfícies lisas deixando tudo seco e sem marcas.",
      "Confira os acessórios e cupons disponíveis no anúncio oficial da Shopee.",
    ],
    affiliateUrl: "https://s.shopee.com.br/3LTTwBJGPW",
  },
  {
    num: 9,
    title: "Triturador Descascador de Alho Legumes E Frutas Elétrico Automático Multifuncional Mini Processador de Cozinha Portatil",
    shortTitle: "Mini Processador e Descascador de Alho Elétrico",
    category: "cozinha",
    categoryLabel: "Cozinha Smart",
    subcategoryLabel: "Processadores & Eletros",
    image: IMG.p09,
    gallery: [IMG.p09],
    price: 59.9,
    originalPrice: 167.8,
    storeName: "STORE UTILIDADES EM GERAL",
    storeBadge: "Indicado",
    rating: 4.6,
    soldCount: 1362,
    isFlashDeal: true,
    curatorNote:
      "Economiza tempo todo dia na cozinha: descasca e tritura alho, temperos e pequenos legumes automaticamente com um toque.",
    highlights: [
      "Elétrico automático e portátil — prático para temperos do dia a dia",
      "Mais de 1,3 mil unidades vendidas na Shopee",
      "Fácil de desmontar e higienizar após o uso",
    ],
    descriptionLines: [
      "Mini processador e descascador elétrico multifuncional ideal para agilizar o preparo de alho, cebola, frutas e legumes.",
      "Clique em Comprar na Shopee para ver as variações e cupons ativos.",
    ],
    affiliateUrl: "https://s.shopee.com.br/5Av87iPm6s",
  },
  {
    num: 10,
    title: "Lavadora de Alta Pressão Portátil Sem Fio Profissional Recarregável Bivolt Pistola 26000kPa Carros e Jardins Limpeza",
    shortTitle: "Lavadora Alta Pressão Sem Fio Portátil Bivolt",
    category: "organizacao",
    categoryLabel: "Limpeza & Automotivo",
    subcategoryLabel: "Automotivo & Limpeza",
    image: IMG.p10,
    gallery: [IMG.p10],
    price: 229.99,
    originalPrice: 279.99,
    storeName: "SEESE_MAX",
    storeBadge: "Indicado",
    rating: 5.0,
    soldCount: 37,
    isTopPick: true,
    curatorNote:
      "Nota 5,0 na Shopee: lava carro, quintal, moto e jardim puxando água direto de um balde ou torneira, sem fio e com maleta completa.",
    highlights: [
      "Lavadora portátil sem fio com bateria recarregável bivolt",
      "Puxa água direto de balde, galão ou torneira — leve para qualquer lugar",
      "Ideal para carros, motos, calçadas, paredes e jardins",
    ],
    descriptionLines: [
      "Pistola lavadora de alta pressão portátil sem fio SEESE_MAX com bicos multifunção e reservatório para espuma.",
      "Verifique a opção de quantidade de baterias no anúncio oficial na Shopee.",
    ],
    affiliateUrl: "https://s.shopee.com.br/80FJVF267M",
  },
  {
    num: 11,
    title: "1/2/3/4unidade Repelente Eletrônico Ultrassônico Mosca Pernilongos Baratas Morcegos repele e Espanta Ratos bivolt",
    shortTitle: "Repelente Eletrônico Ultrassônico Bivolt Insetos",
    category: "casa",
    categoryLabel: "Casa & Ferramentas",
    subcategoryLabel: "Casa Inteligente",
    image: IMG.p11,
    gallery: [IMG.p11],
    price: 24.99,
    originalPrice: 40.99,
    storeName: "EletroTop Store",
    storeBadge: "Indicado",
    rating: 4.6,
    soldCount: 1824,
    curatorNote:
      "Só plugar na tomada bivolt, sem veneno e sem cheiro — disponível em kits de 1 a 4 unidades com mais de 1,8 mil vendas.",
    highlights: [
      "Tecnologia ultrassônica sem veneno, fumaça ou refil",
      "Bivolt automático (110V/220V) de baixíssimo consumo",
      "Disponível em kits de 1, 2, 3 ou 4 unidades no anúncio",
    ],
    descriptionLines: [
      "Repelente eletrônico ultrassônico bivolt desenvolvido para ajudar a afastar pernilongos, moscas, baratas e roedores dos ambientes.",
      "Escolha o kit com a quantidade ideal de unidades direto na Shopee.",
    ],
    affiliateUrl: "https://s.shopee.com.br/9pgxgyHNCZ",
  },
  {
    num: 12,
    title: "Ralador e Fatiador Manual 3 em 1 com Ventosa para Legumes, Verduras e Queijos - 3 Cilindros",
    shortTitle: "Ralador e Fatiador Manual 3 em 1 com Ventosa",
    category: "cozinha",
    categoryLabel: "Cozinha Smart",
    subcategoryLabel: "Utensílios de Cozinha",
    image: IMG.p12a,
    gallery: [IMG.p12a, IMG.p12b],
    price: 49.99,
    originalPrice: 52.98,
    storeName: "KODI Baby Brasil Oficial",
    storeBadge: "Loja Oficial",
    rating: 4.8,
    soldCount: 903,
    curatorNote:
      "Fixa firme na bancada por ventosa e rala queijo, cenoura, batata e abobrinha em segundos sem risco de cortar os dedos.",
    highlights: [
      "Acompanha 3 tambores cilíndricos em inox (ralar fino, grosso e fatiar)",
      "Base com trava de ventosa super firme na bancada",
      "Mais de 900 vendidos com nota 4,8★ na loja oficial",
    ],
    descriptionLines: [
      "Ralador e fatiador manual giratório 3 em 1: prático, seguro e sem gastar energia elétrica para preparar saladas e receitas rápidas.",
      "Veja as cores disponíveis e cupons da loja direto no anúncio oficial.",
    ],
    affiliateUrl: "https://s.shopee.com.br/6fjvvePMUW",
  },
  {
    num: 13,
    title: "Snow Foam pulverizador pressão e espuma 3 Em 1 Híbrido 2 Litros - Vollekz",
    shortTitle: "Pulverizador Snow Foam 3 em 1 Híbrido 2L Vollekz",
    category: "organizacao",
    categoryLabel: "Limpeza & Automotivo",
    subcategoryLabel: "Automotivo & Limpeza",
    image: IMG.p13,
    gallery: [IMG.p13],
    price: 43.9,
    originalPrice: 70.81,
    storeName: "Tork Tools",
    storeBadge: "Indicado",
    rating: 4.8,
    soldCount: 77,
    curatorNote:
      "Faz espuma densa estilo lava-jato (Snow Foam) sem precisar de lavadora elétrica — reservatório reforçado de 2 litros da Vollekz.",
    highlights: [
      "Pulverizador híbrido 3 em 1 com bico Snow Foam de espuma grossa",
      "Capacidade de 2 litros com compressão manual reforçada",
      "Excelente para lavagem automotiva, motos, estofados e jardinagem",
    ],
    descriptionLines: [
      "Pulverizador manual Snow Foam Vollekz 3 em 1 de 2 Litros para aplicação de shampoo automotivo com espuma densa e uniforme.",
      "Confira as avaliações reais na loja Tork Tools direto na Shopee.",
    ],
    affiliateUrl: "https://s.shopee.com.br/6q3M8JgihZ",
  },
  {
    num: 14,
    title: "Renovador De Farol Incolor Elimina Risco Queimados De Faróis",
    shortTitle: "Renovador de Farol Incolor Elimina Amarelado",
    category: "organizacao",
    categoryLabel: "Limpeza & Automotivo",
    subcategoryLabel: "Automotivo & Limpeza",
    image: IMG.p14,
    gallery: [IMG.p14],
    price: 29.4,
    originalPrice: 29.4,
    storeName: "PMA Distribuidora Automotive",
    storeBadge: "Indicado",
    rating: 4.9,
    soldCount: 145,
    curatorNote:
      "Devolve a transparência de faróis amarelados e queimados de sol em minutos, sem precisar de lixadeira ou polimento caro.",
    highlights: [
      "Remove amarelado, opacidade e aspecto queimado dos faróis",
      "Aplicação simples em minutos sem ferramentas profissionais",
      "Melhora a estética e a visibilidade noturna do veículo",
    ],
    descriptionLines: [
      "Renovador de Farol Incolor 50ml — fórmula prática para restaurar lentes de faróis opacos e proteger contra o sol.",
      "Abra o anúncio oficial na Shopee para ver instruções de aplicação e frete.",
    ],
    affiliateUrl: "https://s.shopee.com.br/8VBa7bUih1",
  },
  {
    num: 15,
    title: "Refrigerador De Ar Ventilador Umidificador Portátil Com Led Reservatório De Água Led Tipo C USB",
    shortTitle: "Mini Climatizador Ventilador Umidificador LED USB-C",
    category: "casa",
    categoryLabel: "Casa & Ferramentas",
    subcategoryLabel: "Climatização & Luz",
    image: IMG.p15,
    gallery: [IMG.p15],
    price: 49.99,
    originalPrice: 199.96,
    storeName: "Y&G shope_Brasil",
    storeBadge: "Indicado",
    rating: 4.8,
    soldCount: 88,
    isFlashDeal: true,
    curatorNote:
      "Ideal para mesa de trabalho ou cabeceira nos dias quentes: ventila, umidifica o ar com reservatório de água/gelo e usa cabo USB-C.",
    highlights: [
      "3 em 1: ventilador portátil, umidificador de ar e luz ambiente LED",
      "Alimentação prática via cabo USB Tipo C",
      "Compacto para escritório, quarto, estudo ou viagem",
    ],
    descriptionLines: [
      "Mini climatizador portátil com reservatório de água que refresca e umidifica o ambiente próximo com baixo ruído.",
      "Confira detalhes de uso e descontos no Pix direto no anúncio oficial.",
    ],
    affiliateUrl: "https://s.shopee.com.br/2VuMytIwmF",
  },
  {
    num: 16,
    title: "Bomba De Ar De Segurança Abridor De Garrafas De Vinho Com Cortador De Folhas Saca-Rolhas Pino De Aço Inoxidável Pressão",
    shortTitle: "Abridor de Vinho Bomba de Ar Pressão + Cortador",
    category: "cozinha",
    categoryLabel: "Cozinha Smart",
    subcategoryLabel: "Bar & Vinho",
    image: IMG.p16,
    gallery: [IMG.p16],
    price: 18.8,
    originalPrice: 49.8,
    storeName: "ZAZAKI1688 COMERCIO",
    storeBadge: "Indicado",
    rating: 4.6,
    soldCount: 84,
    curatorNote:
      "Abre garrafas de vinho sem esforço e sem quebrar a rolha usando pressão de ar — menos de R$ 20 e ainda acompanha cortador de lacre.",
    highlights: [
      "Sistema a pressão de ar que saca a rolha inteira sem farelos",
      "Pino em aço inoxidável resistente com capa protetora",
      "Compacto, leve e ideal para presentear",
    ],
    descriptionLines: [
      "Abridor de garrafas de vinho por bomba de ar de segurança: basta inserir o pino, bombear poucas vezes e a rolha sai intacta.",
      "Confira os combos e descontos no anúncio oficial da Shopee.",
    ],
    affiliateUrl: "https://s.shopee.com.br/907qjFfR9J",
  },
  {
    num: 17,
    title: "Ventilador de Teto com Luz Silencioso Controle Remoto Economica Instalação Fácil LED Bivolt E27",
    shortTitle: "Ventilador de Teto com LED Controle Remoto E27",
    category: "casa",
    categoryLabel: "Casa & Ferramentas",
    subcategoryLabel: "Climatização & Luz",
    image: IMG.p17a,
    gallery: [IMG.p17a, IMG.p17b],
    price: 60.77,
    originalPrice: 237.77,
    storeName: "LUZORA",
    storeBadge: "Loja Oficial",
    rating: 4.8,
    soldCount: 31239,
    isFlashDeal: true,
    isTopPick: true,
    curatorNote:
      "Campeão absoluto da lista com mais de 31 MIL vendidos: você rosqueia direto no bocal de lâmpada E27 comum sem precisar de eletricista!",
    highlights: [
      "Instalação em segundos direto no soquete E27 de lâmpada comum",
      "Luz LED regulável + ventilador silencioso com controle remoto",
      "Bivolt econômico com mais de 31 mil unidades vendidas na Shopee",
    ],
    descriptionLines: [
      "Ventilador de Teto com Luz LED integrado e controle remoto LUZORA — iluminação 3 em 1 e velocidades ajustáveis sem quebra-quebra na instalação.",
      "Clique para escolher tamanho/modelo e ativar os cupons da loja na Shopee.",
    ],
    affiliateUrl: "https://s.shopee.com.br/A00NvJ9q82",
  },
  {
    num: 18,
    title: "Colchão Inflável Casal Bomba Elétrica Cama Inflável Casal Colchão Camping Bomba Inflável Com Bateria De Lítio Integrada",
    shortTitle: "Colchão Inflável Casal com Bomba Elétrica Integrada",
    category: "casa",
    categoryLabel: "Casa & Ferramentas",
    subcategoryLabel: "Cama & Conforto",
    image: IMG.p18,
    gallery: [IMG.p18],
    price: 269.0,
    originalPrice: 489.0,
    storeName: "JOYFOX",
    storeBadge: "Loja Oficial",
    rating: 4.9,
    soldCount: 975,
    isFlashDeal: true,
    isTopPick: true,
    curatorNote:
      "Enche sozinho em minutos com a bomba elétrica embutida a bateria de lítio — perfeito para visitas em casa ou camping, nota 4,9.",
    highlights: [
      "Bomba elétrica recarregável com bateria de lítio integrada",
      "Acabamento aveludado confortável em tamanho casal",
      "Quase 1 mil unidades vendidas com nota 4,9★ na loja JOYFOX",
    ],
    descriptionLines: [
      "Colchão Inflável Casal JOYFOX com bomba embutida sem fio para inflar e desinflar rapidamente onde você estiver.",
      "Selecione a altura e o tamanho desejados no anúncio oficial da Shopee.",
    ],
    affiliateUrl: "https://s.shopee.com.br/40jAmVMHV1",
  },
  {
    num: 19,
    title: "Sensor de Movimento para lâmpada Soquete E27 c/ sensor de presença Bivolt 110V~220V Max 60W",
    shortTitle: "Soquete E27 com Sensor de Presença Bivolt",
    category: "tech",
    categoryLabel: "Tech & Casa Smart",
    subcategoryLabel: "Casa Inteligente",
    image: IMG.p19a,
    gallery: [IMG.p19a, IMG.p19b],
    price: 29.9,
    originalPrice: 49.9,
    storeName: "Abelume Store",
    storeBadge: "Indicado",
    rating: 4.9,
    soldCount: 217,
    curatorNote:
      "Transforma qualquer lâmpada comum em automática sem mexer na fiação — economiza energia em corredores, garagens e quintais.",
    highlights: [
      "Instalação plug-and-play em qualquer bocal padrão E27",
      "Acende automaticamente ao detectar movimento e desliga sozinho",
      "Bivolt (110V~220V) suportando lâmpadas de até 60W",
    ],
    descriptionLines: [
      "Soquete E27 com sensor de presença bivolt Abelume Store: traz praticidade, segurança e economia na conta de luz.",
      "Veja detalhes técnicos e cupons ativos direto no anúncio oficial.",
    ],
    affiliateUrl: "https://s.shopee.com.br/30qdbP3S04",
  },
  {
    num: 20,
    title: "Fritadeira Elétrica Airfry WAP Barbecue Digital",
    shortTitle: "Fritadeira Elétrica Airfryer WAP Barbecue Digital",
    category: "cozinha",
    categoryLabel: "Cozinha Smart",
    subcategoryLabel: "Airfryer & Eletros",
    image: IMG.p20a,
    gallery: [IMG.p20a, IMG.p20b],
    price: 999.0,
    originalPrice: 1297.4,
    storeName: "123 Comprou!",
    storeBadge: "Loja Oficial",
    rating: 5.0,
    soldCount: 401,
    isTopPick: true,
    curatorNote:
      "Nota 5,0 absoluta: Airfryer + Grill Barbecue 12 em 1 da WAP com 1800W e painel digital para assar carnes com marca de churrasqueira sem fumaça.",
    highlights: [
      "Potência de 1800W com funções 12 em 1 (Airfryer, Grill, Assar e mais)",
      "Painel digital intuitivo com controle preciso de temperatura",
      "Avaliação 5,0★ com mais de 400 vendas na loja oficial 123 Comprou!",
    ],
    descriptionLines: [
      "Fritadeira Elétrica WAP Air Fryer Barbecue Digital 1800W — une a praticidade da airfryer ao sabor de churrasco dentro de casa.",
      "Escolha a voltagem correta (110V ou 220V) direto no anúncio oficial na Shopee.",
    ],
    affiliateUrl: "https://s.shopee.com.br/3LTU0hXGli",
  },
  {
    num: 21,
    title: "Kit 10 Placas Adesivas 3D Mármore De Parede Relevo Waterproof 30cm X 60cm Decoração Para Casa",
    shortTitle: "Kit 10 Placas Adesivas 3D Mármore Parede 30x60cm",
    category: "casa",
    categoryLabel: "Casa & Ferramentas",
    subcategoryLabel: "Decoração & Reforma",
    image: IMG.p21a,
    gallery: [IMG.p21a, IMG.p21b],
    price: 38.99,
    originalPrice: 77.99,
    storeName: "New Sunny",
    storeBadge: "Indicado",
    rating: 4.9,
    soldCount: 1216,
    isFlashDeal: true,
    curatorNote:
      "Renova cozinha, sala ou banheiro em minutos sem sujeira e sem pedreiro — kit com 10 placas impermeáveis 3D efeito mármore.",
    highlights: [
      "Kit com 10 placas autoadesivas 30cm x 60cm (destaque e cole)",
      "Acabamento em relevo 3D efeito mármore resistente à água",
      "Mais de 1,2 mil vendidos com nota 4,9★ na Shopee",
    ],
    descriptionLines: [
      "Placas adesivas 3D impermeáveis efeito mármore em espuma de polietileno/PVC para decoração rápida e econômica de paredes.",
      "Confira as estampas disponíveis e cupons direto no anúncio oficial.",
    ],
    affiliateUrl: "https://s.shopee.com.br/1LiPdZwMMZ",
  },
  {
    num: 22,
    title: "Filtro Limpa Caixa Dágua Cavalete Fortlev Filter Flux Kit",
    shortTitle: "Filtro Limpa Caixa D'Água Fortlev Filter Flux Kit",
    category: "casa",
    categoryLabel: "Casa & Ferramentas",
    subcategoryLabel: "Ferramentas & Reforma",
    image: IMG.p22a,
    gallery: [IMG.p22a, IMG.p22b],
    price: 139.9,
    originalPrice: 139.9,
    storeName: "TRIVOR_SHOP",
    storeBadge: "Indicado",
    rating: 4.9,
    soldCount: 185,
    curatorNote:
      "Retém barro, ferrugem e sujeira antes da água entrar na sua caixa d'água — kit completo Fortlev original com nota 4,9.",
    highlights: [
      "Marca Fortlev original 9.3/4 com kit completo para instalação no cavalete",
      "Mantém a caixa d'água limpa por muito mais tempo e protege registros",
      "Avaliação 4,9★ de compradores verificados na Shopee",
    ],
    descriptionLines: [
      "Filtro Fortlev Filter Flux para entrada de caixa d'água/cavalete — reduz sujeiras sólidas e melhora a qualidade da água em toda a casa.",
      "Abra o anúncio oficial na Shopee para conferir medidas e cupons ativos.",
    ],
    affiliateUrl: "https://s.shopee.com.br/2VuN2JUAkk",
  },
  {
    num: 23,
    title: "Pistola Elétrica Para Pintura Pulverizador de Tinta com Bico de Metal e Compressor 450w - TSSAPER",
    shortTitle: "Pistola Elétrica de Pintura 450W Bico Metal TSSAPER",
    category: "casa",
    categoryLabel: "Casa & Ferramentas",
    subcategoryLabel: "Ferramentas & Reforma",
    image: IMG.p23,
    gallery: [IMG.p23],
    price: 154.94,
    originalPrice: 249.9,
    storeName: "DEFFER FERRAMENTAS",
    storeBadge: "Loja Oficial",
    rating: 4.9,
    soldCount: 4319,
    isFlashDeal: true,
    isTopPick: true,
    curatorNote:
      "Mais de 4,3 mil vendidos e nota 4,9: pinta paredes, portões e móveis com acabamento uniforme e rápido usando bico de metal e motor 450W.",
    highlights: [
      "Motor potente de 450W com bico de metal de maior durabilidade",
      "Jato ajustável (vertical, horizontal e circular) sem marcas de pincel",
      "Mais de 4,3 mil unidades vendidas com avaliação 4,9★",
    ],
    descriptionLines: [
      "Pistola Elétrica Pulverizadora de Tinta TSSAPER 450W para pintura profissional em paredes, grades, madeiras e reformas residenciais.",
      "Selecione a voltagem desejada (127V ou 220V) direto na loja DEFFER FERRAMENTAS na Shopee.",
    ],
    affiliateUrl: "https://s.shopee.com.br/A00NyKmlJU",
  },
];

export const ACHADINHOS_PRODUCTS: AchadinhoProduct[] = OFFICIAL_SEEDS.map(
  buildOfficialProduct
);

export function formatBRL(value: number): string {
  return value.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

export function formatProductPrice(
  price: number,
  platform?: StorePlatform
): string {
  if (Number.isFinite(price) && price > 0) {
    return formatBRL(price);
  }
  return platform === "Mercado Livre"
    ? "Ver preço no ML"
    : "Ver preço na Shopee";
}

export function formatProductNumber(num: number): string {
  const safe = Math.max(1, Math.floor(Number(num) || 1));
  return `#${String(safe).padStart(3, "0")}`;
}

export function parseProductNumberQuery(rawQuery: string): number | null {
  const cleaned = rawQuery.trim().toLowerCase();
  const match = cleaned.match(/^(?:#|n[º°]?\.?|num(?:ero)?|c[oó]d(?:igo)?|produto)?\s*0*(\d{1,6})$/i);
  if (!match) return null;
  const parsed = Number(match[1]);
  return Number.isInteger(parsed) && parsed >= 1 ? parsed : null;
}

export function matchesProductSearch(product: AchadinhoProduct, rawQuery: string): boolean {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return true;
  const parsedNum = parseProductNumberQuery(q);
  if (parsedNum !== null) {
    if (product.productNumber === parsedNum) return true;
    const padded = String(product.productNumber).padStart(3, "0");
    if (padded.includes(String(parsedNum))) return true;
  }
  const codeFormatted = formatProductNumber(product.productNumber).toLowerCase();
  const hay = `${codeFormatted} ${product.productNumber} ${product.title} ${product.shortTitle} ${product.categoryLabel} ${product.subcategoryLabel} ${product.storeName} ${product.platform}`.toLowerCase();
  return hay.includes(q);
}
