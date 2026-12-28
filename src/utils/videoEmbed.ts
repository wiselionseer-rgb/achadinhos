export type ParsedProductVideo =
  | {
      kind: "native";
      src: string;
      label: string;
    }
  | {
      kind: "iframe";
      embedUrl: string;
      provider: "YouTube" | "Vimeo";
      label: string;
    };

/**
 * Safely parses a product video URL into either a playable native HTML5 <video>
 * source (using the server's allowlisted /api/video-proxy for Shopee CDN MP4s)
 * or a privacy-enhanced embeddable iframe (YouTube, YouTube Shorts, Vimeo).
 */
export function parseProductVideo(rawUrl?: string | null): ParsedProductVideo | null {
  if (!rawUrl || typeof rawUrl !== "string") return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  // Local blob preview (attached directly in browser session)
  if (trimmed.startsWith("blob:")) {
    return { kind: "native", src: trimmed, label: "Vídeo do produto" };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  if (parsed.protocol !== "https:") return null;
  const host = parsed.hostname.toLowerCase();

  // 1. YouTube / YouTube Shorts / youtu.be
  if (
    host === "youtube.com" ||
    host === "www.youtube.com" ||
    host === "m.youtube.com" ||
    host === "youtu.be" ||
    host === "youtube-nocookie.com" ||
    host === "www.youtube-nocookie.com"
  ) {
    let videoId = "";
    if (host === "youtu.be") {
      videoId = parsed.pathname.replace(/^\/+/, "").split("/")[0] || "";
    } else if (parsed.pathname.startsWith("/shorts/")) {
      videoId = parsed.pathname.slice("/shorts/".length).split("/")[0] || "";
    } else if (parsed.pathname.startsWith("/embed/")) {
      videoId = parsed.pathname.slice("/embed/".length).split("/")[0] || "";
    } else {
      videoId = parsed.searchParams.get("v") || "";
    }

    if (/^[a-zA-Z0-9_-]{8,16}$/.test(videoId)) {
      return {
        kind: "iframe",
        embedUrl: `https://www.youtube-nocookie.com/embed/${videoId}?rel=0&modestbranding=1&playsinline=1`,
        provider: "YouTube",
        label: parsed.pathname.startsWith("/shorts/")
          ? "Vídeo Shorts do produto"
          : "Vídeo YouTube do produto",
      };
    }
    return null;
  }

  // 2. Vimeo
  if (host === "vimeo.com" || host === "www.vimeo.com" || host === "player.vimeo.com") {
    const match = parsed.pathname.match(/\/(?:video\/)?(\d{6,14})/);
    if (match) {
      return {
        kind: "iframe",
        embedUrl: `https://player.vimeo.com/video/${match[1]}?title=0&byline=0&portrait=0`,
        provider: "Vimeo",
        label: "Vídeo Vimeo do produto",
      };
    }
    return null;
  }

  // 3. Official Shopee CDN MP4 videos -> proxy safely through /api/video-proxy
  if (
    host === "cvf.shopee.com.br" ||
    host.endsWith(".vod.susercontent.com") ||
    host.endsWith(".susercontent.com") ||
    host.endsWith(".shopee.com.br")
  ) {
    return {
      kind: "native",
      src: `/api/video-proxy?url=${encodeURIComponent(trimmed)}`,
      label: "Vídeo oficial Shopee",
    };
  }

  // 4. Direct HTTPS MP4 / WebM / MOV video files
  if (/\.(mp4|webm|mov|m4v)(\?.*)?$/i.test(parsed.pathname + parsed.search)) {
    return {
      kind: "native",
      src: trimmed,
      label: "Vídeo do produto",
    };
  }

  return null;
}

export interface ShopeeOfficialCampaign {
  id: string;
  offerName: string;
  imageUrl: string;
  offerLink: string;
  commissionRate: number;
  offerType: number;
  periodEndTime: number;
}

export interface ShopeeOfficialShopOffer {
  id: string;
  shopName: string;
  imageUrl: string;
  offerLink: string;
  ratingStar: number;
  commissionRate: number;
}
