import React from "react";

interface BadgeIconProps {
  className?: string;
}

/**
 * Custom Clube de Achadinhos emblem uniting Shopee Orange + Mercado Livre Yellow + ML Navy
 */
export function ClubeCrownEmblem({ className = "w-9 h-9" }: BadgeIconProps) {
  return (
    <svg
      viewBox="0 0 44 44"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="clubeBgGrad" x1="3" y1="3" x2="41" y2="41" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFE600" />
          <stop offset="100%" stopColor="#F5BA00" />
        </linearGradient>
      </defs>
      <rect x="2" y="2" width="40" height="40" rx="11" fill="url(#clubeBgGrad)" stroke="#FFFFFF" strokeWidth="1.6" />
      <path
        d="M11 29.5L9.5 16.5L16.8 21.6L22 13L27.2 21.6L34.5 16.5L33 29.5H11Z"
        fill="#EE4D2D"
      />
      <rect x="11.5" y="31.2" width="21" height="2.8" rx="1.4" fill="#1A2138" />
      <circle cx="22" cy="11.4" r="2.2" fill="#1A2138" />
      <circle cx="9.5" cy="15.2" r="1.7" fill="#EE4D2D" />
      <circle cx="34.5" cy="15.2" r="1.7" fill="#EE4D2D" />
    </svg>
  );
}

/**
 * Custom colorful Shopee + Mercado Livre layered squircle shortcut icons
 */
export function ShortcutFlashIcon({ className = "w-12 h-12" }: BadgeIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="scFlash" x1="4" y1="4" x2="44" y2="44" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FF6B35" />
          <stop offset="100%" stopColor="#D63516" />
        </linearGradient>
      </defs>
      <rect x="3" y="3" width="42" height="42" rx="14" fill="url(#scFlash)" />
      <circle cx="35" cy="12" r="8" fill="#FFFFFF" fillOpacity="0.16" />
      <path d="M26.5 10L14.5 26H23.2L20.8 38L33.8 21.5H24.8L26.5 10Z" fill="#FFE600" />
      <path d="M26.5 10L23.2 26H24.8L26.5 10Z" fill="#FFFFFF" fillOpacity="0.55" />
    </svg>
  );
}

export function ShortcutCouponIcon({ className = "w-12 h-12" }: BadgeIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="scCoupon" x1="4" y1="4" x2="44" y2="44" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFE600" />
          <stop offset="100%" stopColor="#F0B400" />
        </linearGradient>
      </defs>
      <rect x="3" y="3" width="42" height="42" rx="14" fill="url(#scCoupon)" />
      <path
        d="M11 18.5C11 17.1 12.1 16 13.5 16H34.5C35.9 16 37 17.1 37 18.5V21.5C35.4 21.5 34.2 22.6 34.2 24C34.2 25.4 35.4 26.5 37 26.5V29.5C37 30.9 35.9 32 34.5 32H13.5C12.1 32 11 30.9 11 29.5V26.5C12.6 26.5 13.8 25.4 13.8 24C13.8 22.6 12.6 21.5 11 21.5V18.5Z"
        fill="#FFFFFF"
      />
      <path d="M20.5 19V29" stroke="#EE4D2D" strokeWidth="1.8" strokeDasharray="2.2 2.2" strokeLinecap="round" />
      <text x="24" y="27.2" fill="#EE4D2D" fontSize="9.5" fontWeight="900" fontFamily="Figtree, sans-serif">%</text>
    </svg>
  );
}

export function ShortcutUnder60Icon({ className = "w-12 h-12" }: BadgeIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="scUnder" x1="4" y1="4" x2="44" y2="44" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#2D3277" />
          <stop offset="100%" stopColor="#1A2138" />
        </linearGradient>
      </defs>
      <rect x="3" y="3" width="42" height="42" rx="14" fill="url(#scUnder)" />
      <circle cx="24" cy="24" r="13.5" fill="#FFE600" />
      <text x="24" y="21.5" textAnchor="middle" fill="#1A2138" fontSize="6.5" fontWeight="800" fontFamily="Figtree, sans-serif">ATÉ</text>
      <text x="24" y="30.5" textAnchor="middle" fill="#EE4D2D" fontSize="10.5" fontWeight="900" fontFamily="Figtree, sans-serif">R$60</text>
    </svg>
  );
}

export function ShortcutFullIcon({ className = "w-12 h-12" }: BadgeIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="scFull" x1="4" y1="4" x2="44" y2="44" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#00C464" />
          <stop offset="100%" stopColor="#008A42" />
        </linearGradient>
      </defs>
      <rect x="3" y="3" width="42" height="42" rx="14" fill="url(#scFull)" />
      <path d="M11 18.5C11 17.4 11.9 16.5 13 16.5H27.5V29.5H13C11.9 29.5 11 28.6 11 27.5V18.5Z" fill="#FFFFFF" />
      <path d="M27.5 20H33.2L37 24.5V29.5H27.5V20Z" fill="#D5FCE6" />
      <circle cx="17" cy="30.5" r="3.2" fill="#1A2138" stroke="#FFFFFF" strokeWidth="1.5" />
      <circle cx="32" cy="30.5" r="3.2" fill="#1A2138" stroke="#FFFFFF" strokeWidth="1.5" />
      <path d="M21 19L17.5 23.5H20.3L19.5 27L23.2 22.3H20.5L21 19Z" fill="#00A650" />
    </svg>
  );
}

export function ShortcutShopeeIcon({ className = "w-12 h-12" }: BadgeIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="scShopee" x1="4" y1="4" x2="44" y2="44" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FF6536" />
          <stop offset="100%" stopColor="#E1381A" />
        </linearGradient>
      </defs>
      <rect x="3" y="3" width="42" height="42" rx="14" fill="url(#scShopee)" />
      <path d="M18.5 18C18.5 14.9 20.9 12.5 24 12.5C27.1 12.5 29.5 14.9 29.5 18" stroke="#FFFFFF" strokeWidth="2.5" strokeLinecap="round" />
      <rect x="13" y="17.5" width="22" height="18" rx="4" fill="#FFFFFF" />
      <text x="24" y="31" textAnchor="middle" fill="#EE4D2D" fontSize="13.5" fontWeight="900" fontFamily="Figtree, sans-serif">S</text>
    </svg>
  );
}

export function ShortcutMLIcon({ className = "w-12 h-12" }: BadgeIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="scML" x1="4" y1="4" x2="44" y2="44" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFF04D" />
          <stop offset="100%" stopColor="#F5CA00" />
        </linearGradient>
      </defs>
      <rect x="3" y="3" width="42" height="42" rx="14" fill="url(#scML)" />
      <path d="M14 20.5L24 15L34 20.5V30.5L24 36L14 30.5V20.5Z" fill="#2D3277" />
      <path d="M14 20.5L24 26L34 20.5" stroke="#FFE600" strokeWidth="2" />
      <path d="M24 26V36" stroke="#FFE600" strokeWidth="2" />
      <path d="M19 17.8L29 23.2" stroke="#FFFFFF" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

export function ShortcutOfficialIcon({ className = "w-12 h-12" }: BadgeIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="scOfficial" x1="4" y1="4" x2="44" y2="44" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#262E4D" />
          <stop offset="100%" stopColor="#13182B" />
        </linearGradient>
      </defs>
      <rect x="3" y="3" width="42" height="42" rx="14" fill="url(#scOfficial)" />
      <path d="M24 11L34.5 15.2V23.4C34.5 29.8 30 34.9 24 37C18 34.9 13.5 29.8 13.5 23.4V15.2L24 11Z" fill="#FFE600" />
      <path d="M19.5 24L22.6 27.1L29 20.6" stroke="#1A2138" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function ShortcutTopPicksIcon({ className = "w-12 h-12" }: BadgeIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="scTop" x1="4" y1="4" x2="44" y2="44" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#EE4D2D" />
          <stop offset="100%" stopColor="#A6240B" />
        </linearGradient>
      </defs>
      <rect x="3" y="3" width="42" height="42" rx="14" fill="url(#scTop)" />
      <path d="M15 30.5L13.5 18.5L20 22.8L24 15L28 22.8L34.5 18.5L33 30.5H15Z" fill="#FFE600" />
      <rect x="15.5" y="32" width="17" height="2.6" rx="1.3" fill="#FFFFFF" />
    </svg>
  );
}
