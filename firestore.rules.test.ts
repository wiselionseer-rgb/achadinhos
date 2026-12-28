/**
 * Phase 0 Security TDD Specification & Dirty Dozen Verification Matrix
 * Documents the 12 adversarial payloads that firestore.rules MUST reject with PERMISSION_DENIED.
 */

export interface SecurityTestCase {
  id: string;
  name: string;
  collection: string;
  docId: string;
  operation: "get" | "list" | "create" | "update" | "delete";
  auth: { uid: string; email: string; email_verified: boolean } | null;
  payload?: Record<string, unknown>;
  expected: "PERMISSION_DENIED";
}

export const DIRTY_DOZEN_PAYLOADS: SecurityTestCase[] = [
  {
    id: "DD-01",
    name: "Unauthenticated product creation",
    collection: "products",
    docId: "prod-unauth-1",
    operation: "create",
    auth: null,
    payload: { productNumber: 99, title: "Fake", active: true },
    expected: "PERMISSION_DENIED",
  },
  {
    id: "DD-02",
    name: "Non-admin authenticated product creation",
    collection: "products",
    docId: "prod-nonadmin-1",
    operation: "create",
    auth: { uid: "user-123", email: "other@example.com", email_verified: true },
    payload: { productNumber: 99, title: "Fake", active: true },
    expected: "PERMISSION_DENIED",
  },
  {
    id: "DD-03",
    name: "Admin email spoofing with email_verified=false",
    collection: "products",
    docId: "prod-spoof-1",
    operation: "create",
    auth: {
      uid: "spoof-uid",
      email: "lucasdanieltrader@gmail.com",
      email_verified: false,
    },
    payload: { productNumber: 15, title: "Spoofed" },
    expected: "PERMISSION_DENIED",
  },
  {
    id: "DD-04",
    name: "Shadow field injection on product create",
    collection: "products",
    docId: "prod-shadow-1",
    operation: "create",
    auth: {
      uid: "admin-uid",
      email: "lucasdanieltrader@gmail.com",
      email_verified: true,
    },
    payload: {
      productNumber: 15,
      title: "Valid Product",
      shadowField: true,
    },
    expected: "PERMISSION_DENIED",
  },
  {
    id: "DD-05",
    name: "Immutable createdBy/createdAt tampering on update",
    collection: "products",
    docId: "prod-1",
    operation: "update",
    auth: {
      uid: "admin-uid",
      email: "lucasdanieltrader@gmail.com",
      email_verified: true,
    },
    payload: { createdBy: "someone-else" },
    expected: "PERMISSION_DENIED",
  },
  {
    id: "DD-06",
    name: "Client-forged timestamp on click_events",
    collection: "click_events",
    docId: "evt-forged-time",
    operation: "create",
    auth: null,
    payload: {
      productId: "ach-pijama",
      productNumber: 1,
      productTitle: "Kit 3 Pijamas",
      platform: "Shopee",
      category: "roupas",
      eventType: "buy_click",
      source: "product_page",
      createdAt: "2020-01-01T00:00:00Z",
    },
    expected: "PERMISSION_DENIED",
  },
  {
    id: "DD-07",
    name: "Unsafe javascript: affiliateUrl injection",
    collection: "products",
    docId: "prod-xss-1",
    operation: "create",
    auth: {
      uid: "admin-uid",
      email: "lucasdanieltrader@gmail.com",
      email_verified: true,
    },
    payload: {
      affiliateUrl: "javascript:alert(1)",
    },
    expected: "PERMISSION_DENIED",
  },
  {
    id: "DD-08",
    name: "Gallery array overflow (> 6 items)",
    collection: "products",
    docId: "prod-gallery-overflow",
    operation: "create",
    auth: {
      uid: "admin-uid",
      email: "lucasdanieltrader@gmail.com",
      email_verified: true,
    },
    payload: {
      gallery: ["a", "b", "c", "d", "e", "f", "g"],
    },
    expected: "PERMISSION_DENIED",
  },
  {
    id: "DD-09",
    name: "Oversized path ID poisoning (> 128 chars)",
    collection: "click_events",
    docId: "a".repeat(160),
    operation: "create",
    auth: null,
    payload: {},
    expected: "PERMISSION_DENIED",
  },
  {
    id: "DD-10",
    name: "Unauthorized click_events list scraping",
    collection: "click_events",
    docId: "",
    operation: "list",
    auth: { uid: "user-123", email: "other@example.com", email_verified: true },
    expected: "PERMISSION_DENIED",
  },
  {
    id: "DD-11",
    name: "Public visitor tampering with existing click_event",
    collection: "click_events",
    docId: "evt-1",
    operation: "update",
    auth: null,
    payload: { eventType: "buy_click" },
    expected: "PERMISSION_DENIED",
  },
  {
    id: "DD-12",
    name: "Self-assigned admin privilege escalation",
    collection: "admins",
    docId: "user-123",
    operation: "create",
    auth: { uid: "user-123", email: "attacker@example.com", email_verified: true },
    payload: { email: "attacker@example.com", role: "admin" },
    expected: "PERMISSION_DENIED",
  },
];
