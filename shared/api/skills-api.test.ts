// Run with `npm test` (Node's own test runner; Node reads the TypeScript directly, no extra package).
import { test, before } from 'node:test';
import assert from 'node:assert/strict';

// Loaded by its file path: Node needs the .ts extension, which the type check does not accept in a static import
let api: typeof import('./skills-api');

// The rows of the 3 reference tables, as the backend creates them (databaseBootstrap.ts)
const REFERENCE = {
  ok: true,
  categories: [
    { id: 1, code: 'finance', label: 'Finance & Comptabilité', sort_order: 1, active: true },
    { id: 2, code: 'commercial', label: 'Commercial & Ventes', sort_order: 2, active: true },
    { id: 3, code: 'operations', label: 'Opérations & Exploitation', sort_order: 3, active: true },
    { id: 4, code: 'achats', label: 'Achats & Fournisseurs', sort_order: 4, active: true },
    { id: 5, code: 'logistique', label: 'Logistique & Transport', sort_order: 5, active: true },
    { id: 6, code: 'productivite', label: 'Productivité & Style', sort_order: 6, active: true },
    { id: 7, code: 'autre', label: 'Autre', sort_order: 7, active: true },
  ],
  kinds: [
    { id: 1, code: 'style', label: 'Style / Formatage (Personnel ou Partagé)', admin_only: false, is_system: false, n8n_code: 'style', sort_order: 1 },
    { id: 2, code: 'method', label: 'Méthode Métier / ERP', admin_only: true, is_system: false, n8n_code: 'method', sort_order: 2 },
    { id: 3, code: 'system', label: 'Système', admin_only: true, is_system: true, n8n_code: 'method', sort_order: 3 },
  ],
  scopes: [
    { id: 1, code: 'GLOBAL', label: 'Plateforme Globale (Tous les utilisateurs)', precedence: 1, admin_only: true, requires_owner: false, requires_tenant: false, requires_erp: false },
    { id: 2, code: 'ERP', label: 'Spécifique ERP', precedence: 2, admin_only: true, requires_owner: false, requires_tenant: false, requires_erp: true },
    { id: 3, code: 'TENANT', label: 'Organisation', precedence: 3, admin_only: true, requires_owner: false, requires_tenant: true, requires_erp: false },
    { id: 4, code: 'USER', label: 'Personnel (Mon compte uniquement)', precedence: 4, admin_only: false, requires_owner: true, requires_tenant: false, requires_erp: false },
  ],
};

before(async () => {
  api = await import(new URL('./skills-api.ts', import.meta.url).href);
  globalThis.fetch = (async () => ({ ok: true, json: async () => REFERENCE })) as unknown as typeof fetch;
  assert.ok(await api.fetchSkillReference());
});

test('the category dropdown shows the same options and labels as before', () => {
  assert.deepEqual(
    api.categoryOptions('productivite').map((o) => [o.value, o.label]),
    [
      ['finance', 'Finance & Comptabilité'],
      ['commercial', 'Commercial & Ventes'],
      ['operations', 'Opérations & Exploitation'],
      ['achats', 'Achats & Fournisseurs'],
      ['logistique', 'Logistique & Transport'],
      ['productivite', 'Productivité & Style'],
      ['autre', 'Autre'],
    ]
  );
});

test('the type dropdown shows the same options and labels as before', () => {
  assert.deepEqual(
    api.kindOptions(true).map((o) => [o.value, o.label]),
    [
      ['style', 'Style / Formatage (Personnel ou Partagé)'],
      ['method', 'Méthode Métier / ERP (Administrateur uniquement)'],
      ['system', 'Système (Administrateur uniquement)'],
    ]
  );
  // A user only sees the types that are not admin_only
  assert.deepEqual(api.kindOptions(false).map((o) => o.value), ['style']);
});

test('the scope dropdown shows the same options, labels and order as before', () => {
  const options = api.scopeOptions({ isAdmin: true, activeClientId: 'DEMO', activeErpType: 'tralis' });
  assert.deepEqual(
    options.map((o) => [o.value, o.label, o.disabled]),
    [
      ['USER', 'Personnel (Mon compte uniquement)', false],
      ['TENANT', 'Organisation (DEMO)', false],
      ['ERP', 'Spécifique ERP', false],
      ['GLOBAL', 'Plateforme Globale (Tous les utilisateurs)', false],
    ]
  );
  assert.equal(api.scopeOptions({ isAdmin: true }).find((o) => o.value === 'TENANT')?.label, 'Organisation');
  assert.deepEqual(api.scopeOptions({ isAdmin: false }).map((o) => o.value), ['USER']);
});

test('the rules are read from the columns, not from the codes', () => {
  assert.equal(api.defaultKindCode(), 'style');
  assert.equal(api.userScopeCode(), 'USER');
  assert.deepEqual(['style', 'method', 'system'].map(api.kindIsAdminOnly), [false, true, true]);
  assert.deepEqual(['style', 'method', 'system'].map(api.kindIsSystem), [false, false, true]);
  assert.deepEqual(['USER', 'TENANT', 'ERP', 'GLOBAL'].map(api.scopeFamily), ['personal', 'organisation', 'erp', 'platform']);
  assert.deepEqual(['USER', 'TENANT', 'ERP', 'GLOBAL'].map(api.scopeIsPlatform), [false, false, false, true]);
  // An unknown code is treated as reserved to administrators
  assert.equal(api.kindIsAdminOnly('inconnu'), true);
  assert.equal(api.scopeIsAdminOnly('inconnu'), true);
});
