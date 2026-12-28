// Codes of the reference tables (GET /api/skills/reference). The allowed values and their rules
// are read from those lists (columns admin_only, is_system, n8n_code, precedence, requires_*), never written here.
export type SkillScope = string;
export type SkillKind = string;
export type SkillCategory = string;
export type SkillKpiAgent = 'VDATA' | 'VFIN' | 'VSELL' | 'VBUY' | 'VMOVE' | 'VSTOCK';

export interface InstalledSkillItem {
  id: number;
  slug: string;
  title: string;
  description: string;
  category: SkillCategory;
  kind: SkillKind;
  kpi_agent?: SkillKpiAgent | null;
  scope: SkillScope;
  erp_type: string | null;
  erp_types?: string[];
  tenant_key: string | null;
  owner_user_id: number | null;
  references: string[];
  sub_skills?: Array<{ slug: string; path: string; title: string; description: string }>;
  version: number;
  enabled: boolean;
  row_enabled: boolean;
  user_pref_enabled: boolean;
  has_lower_scope_default: boolean;
  is_personal_owner: boolean;
  source: 'ui' | 'catalog';
  // Administrateurs seulement : skill système, actif pour tous (jamais envoyé aux autres utilisateurs)
  is_system?: boolean;
}

export interface SkillDetail extends InstalledSkillItem {
  body_md: string;
  references_json: Record<string, string>;
  // Admins only: the catalog has a newer version of this skill, which was edited in the UI
  catalog_update_available?: boolean;
}

export interface DiscoverSkillItem {
  id: number;
  slug: string;
  scope: SkillScope;
  erp_type: string | null;
  erp_types?: string[];
  title: string;
  description: string;
  category: SkillCategory;
  kind: SkillKind;
  references: string[];
  sub_skills?: Array<{ slug: string; path: string; title: string; description: string }>;
  version: number;
  enabled: boolean;
  source: 'ui' | 'catalog';
  is_system?: boolean;
  updated_at?: string;
}

export interface SkillVersionItem {
  skill_id: number;
  version: number;
  title: string;
  description: string;
  body_md: string;
  references_json: Record<string, string>;
  comment: string | null;
  changed_by: number | null;
  changed_by_username?: string | null;
  changed_at: string;
}

export interface SkillWritePayload {
  slug?: string;
  title: string;
  description: string;
  category: SkillCategory;
  kind: SkillKind;
  kpi_agent?: SkillKpiAgent | null;
  scope: SkillScope;
  erp_types?: string[];
  tenant_key?: string | null;
  body_md: string;
  references_json?: Record<string, string>;
  comment?: string;
  enabled?: boolean;
}

const getBaseUrl = () => process.env.NEXT_PUBLIC_API_URL || 'https://localhost:3001';

function formatConnectionQuery(connectionId?: number | string | null): string {
  if (connectionId !== undefined && connectionId !== null && connectionId !== '') {
    return `?connection_id=${encodeURIComponent(String(connectionId))}`;
  }
  return '';
}

export async function fetchInstalledSkills(connectionId?: number | string | null): Promise<{
  skills: InstalledSkillItem[];
  connection: { id: number | null; erpType: string | null; clientId: string | null } | null;
}> {
  const qs = formatConnectionQuery(connectionId);
  const res = await fetch(`${getBaseUrl()}/api/skills/installed${qs}`, {
    credentials: 'include',
  });
  const data = await res.json();
  if (!res.ok || !data.ok) {
    throw new Error(data.error || 'Impossible de récupérer les skills installés.');
  }
  return {
    skills: Array.isArray(data.skills) ? data.skills : [],
    connection: data.connection ?? null,
  };
}

export async function fetchDiscoverSkills(params?: {
  q?: string;
  category?: string;
  connectionId?: number | string | null;
}): Promise<DiscoverSkillItem[]> {
  const search = new URLSearchParams();
  if (params?.q) search.set('q', params.q);
  if (params?.category && params.category !== 'all') search.set('category', params.category);
  if (params?.connectionId !== undefined && params?.connectionId !== null && params?.connectionId !== '') {
    search.set('connection_id', String(params.connectionId));
  }
  const qs = search.toString() ? `?${search.toString()}` : '';

  const res = await fetch(`${getBaseUrl()}/api/skills/discover${qs}`, {
    credentials: 'include',
  });
  const data = await res.json();
  if (!res.ok || !data.ok) {
    throw new Error(data.error || 'Impossible de charger le catalogue des skills.');
  }
  return Array.isArray(data.skills) ? data.skills : [];
}

export async function fetchSkillDetail(
  slug: string,
  connectionId?: number | string | null
): Promise<SkillDetail> {
  const qs = formatConnectionQuery(connectionId);
  const res = await fetch(`${getBaseUrl()}/api/skills/${encodeURIComponent(slug)}${qs}`, {
    credentials: 'include',
  });
  const data = await res.json();
  if (!res.ok || !data.ok) {
    throw new Error(data.error || 'Skill introuvable.');
  }
  return data.skill;
}

/** The active connection for the editor: connected or not, ERP and client. Never calls the ERP. */
export async function fetchSkillConnection(connectionId?: number | string | null): Promise<{
  connected: boolean;
  erpType: string | null;
  clientId: string | null;
}> {
  const qs = formatConnectionQuery(connectionId);
  try {
    const res = await fetch(`${getBaseUrl()}/api/skills/connection${qs}`, {
      credentials: 'include',
    });
    const data = await res.json();
    if (!res.ok || !data.ok) return { connected: false, erpType: null, clientId: null };
    return {
      connected: Boolean(data.connected),
      erpType: data.erp_type ?? null,
      clientId: data.client_id ?? null,
    };
  } catch {
    return { connected: false, erpType: null, clientId: null };
  }
}

/** Authoring limits, set in the backend .env and applied by its validator. */
export interface SkillLimits {
  maxSlugLength: number;
  maxTitleLength: number;
  minDescriptionLength: number;
  maxDescriptionLength: number;
  maxBodyLines: number;
  maxBodyChars: number;
  maxReferenceFiles: number;
  maxReferenceFileChars: number;
  maxTotalReferencesChars: number;
  // Starting texts of new instructions and reference files, written by the backend only; {name} is the file name
  starters: { body: string; document: string; subSkill: string };
}

let skillLimitsRequest: Promise<SkillLimits | null> | null = null;

/** Loads the limits and starting texts once per page; null when the backend cannot be reached. */
export function fetchSkillLimits(): Promise<SkillLimits | null> {
  if (!skillLimitsRequest) {
    skillLimitsRequest = fetch(`${getBaseUrl()}/api/skills/limits`, { credentials: 'include' })
      .then(async (res) => {
        const data = await res.json();
        return res.ok && data.ok && data.limits && data.starters
          ? ({ ...data.limits, starters: data.starters } as SkillLimits)
          : null;
      })
      .catch(() => null)
      .then((limits) => {
        if (!limits) skillLimitsRequest = null;
        return limits;
      });
  }
  return skillLimitsRequest;
}

export interface SkillCategoryRef {
  id: number;
  code: string;
  label: string;
  sort_order: number;
  active: boolean;
}

export interface SkillKindRef {
  id: number;
  code: string;
  label: string;
  admin_only: boolean;
  is_system: boolean;
  n8n_code: string;
  sort_order: number;
}

export interface SkillScopeRef {
  id: number;
  code: string;
  label: string;
  precedence: number;
  admin_only: boolean;
  requires_owner: boolean;
  requires_tenant: boolean;
  requires_erp: boolean;
}

/** The 3 reference lists: categories (by sort_order), types (by sort_order), scopes (by precedence, lowest first). */
export interface SkillReference {
  categories: SkillCategoryRef[];
  kinds: SkillKindRef[];
  scopes: SkillScopeRef[];
}

let skillReference: SkillReference | null = null;
let skillReferenceRequest: Promise<SkillReference | null> | null = null;

/** Loads the reference lists once per page; null when the backend cannot be reached. */
export function fetchSkillReference(): Promise<SkillReference | null> {
  if (!skillReferenceRequest) {
    skillReferenceRequest = fetch(`${getBaseUrl()}/api/skills/reference`, { credentials: 'include' })
      .then(async (res) => {
        const data = await res.json();
        return res.ok && data.ok && Array.isArray(data.kinds) && Array.isArray(data.scopes) && Array.isArray(data.categories)
          ? ({ categories: data.categories, kinds: data.kinds, scopes: data.scopes } as SkillReference)
          : null;
      })
      .catch(() => null)
      .then((reference) => {
        if (!reference) skillReferenceRequest = null;
        skillReference = reference ?? skillReference;
        return reference;
      });
  }
  return skillReferenceRequest;
}

/** The reference lists already loaded, or null. Components re-render through useSkillReference once they arrive. */
export const loadedSkillReference = (): SkillReference | null => skillReference;

export const kindRef = (code: string | null | undefined) => skillReference?.kinds.find((k) => k.code === code);
export const scopeRef = (code: string | null | undefined) => skillReference?.scopes.find((s) => s.code === code);
export const categoryRef = (code: string | null | undefined) => skillReference?.categories.find((c) => c.code === code);

/** Rules of a type or a scope, read from its row. An unknown code is treated as reserved to administrators. */
export const kindIsAdminOnly = (code: string | null | undefined) => kindRef(code)?.admin_only ?? true;
export const kindIsSystem = (code: string | null | undefined) => kindRef(code)?.is_system ?? false;
export const scopeIsAdminOnly = (code: string | null | undefined) => scopeRef(code)?.admin_only ?? true;
export const scopeRequiresOwner = (code: string | null | undefined) => scopeRef(code)?.requires_owner ?? false;
export const scopeRequiresTenant = (code: string | null | undefined) => scopeRef(code)?.requires_tenant ?? false;
export const scopeRequiresErp = (code: string | null | undefined) => scopeRef(code)?.requires_erp ?? false;
/** Platform scope: no owner, organisation or ERP required. */
export const scopeIsPlatform = (code: string | null | undefined) => {
  const s = scopeRef(code);
  return Boolean(s && !s.requires_owner && !s.requires_tenant && !s.requires_erp);
};

/** Display family of a scope, read from its columns: picks the badge colour and short text of a card. */
export type SkillScopeFamily = 'personal' | 'organisation' | 'erp' | 'platform';
export const scopeFamily = (code: string | null | undefined): SkillScopeFamily =>
  scopeRequiresOwner(code) ? 'personal' : scopeRequiresErp(code) ? 'erp' : scopeRequiresTenant(code) ? 'organisation' : 'platform';

/** Defaults read from the columns: the first type a user can choose, the scope a user can choose. */
export const defaultKindCode = (): SkillKind => skillReference?.kinds.find((k) => !k.admin_only)?.code ?? '';
export const userScopeCode = (): SkillScope => skillReference?.scopes.find((s) => !s.admin_only)?.code ?? '';

export interface SkillOption {
  value: string;
  label: string;
  disabled?: boolean;
}

/** Options of the editor's « Catégorie »: active categories, plus the skill's own if it was deactivated. */
export function categoryOptions(current?: string | null): SkillOption[] {
  return (skillReference?.categories ?? [])
    .filter((c) => c.active || c.code === current)
    .map((c) => ({ value: c.code, label: c.label }));
}

/** Options of « Type de compétence »: admin_only types only for an administrator, marked as such. */
export function kindOptions(isAdmin: boolean): SkillOption[] {
  return (skillReference?.kinds ?? [])
    .filter((k) => isAdmin || !k.admin_only)
    .map((k) => ({ value: k.code, label: k.admin_only ? `${k.label} (Administrateur uniquement)` : k.label }));
}

/** Options of « Portée », highest precedence first; the organisation scope shows the active client. */
export function scopeOptions(params: {
  isAdmin: boolean;
  activeClientId?: string | null;
  activeErpType?: string | null;
}): SkillOption[] {
  const { isAdmin, activeClientId, activeErpType } = params;
  return [...(skillReference?.scopes ?? [])]
    .filter((s) => isAdmin || !s.admin_only)
    .sort((a, b) => b.precedence - a.precedence)
    .map((s) => ({
      value: s.code,
      label: s.requires_tenant && activeClientId ? `${s.label} (${activeClientId})` : s.label,
      disabled: (s.requires_tenant && !isAdmin && !activeClientId) || (s.requires_erp && !isAdmin && !activeErpType),
    }));
}

/** Category given to a skill that names none, as the backend does (SKILL.md without `category`). */
export const DEFAULT_CATEGORY_CODE: SkillCategory = 'productivite';

export type SkillIssueLevel = 'blocking' | 'warning' | 'info';

export interface SkillIssue {
  code: string;
  level: SkillIssueLevel;
  field: string;
  title: string;
  why: string;
  fix: string;
  term?: string;
  // The reference file to open when the issue is clicked, when it differs from `term`
  path?: string;
}

/** Error thrown by a save, carrying the problems found so the editor can show them. */
export class SkillSaveError extends Error {
  issues: SkillIssue[];
  constructor(message: string, issues: SkillIssue[] = []) {
    super(message);
    this.issues = issues;
  }
}

/**
 * Runs the save rules and the warnings on a skill being written, without saving anything.
 */
/** Where each reference file is cited: `body` (the instructions) or the citing file, with the exact text used. */
export type SkillCitations = Record<string, Array<{ place: string; token: string }>>;

export async function checkSkill(
  payload: SkillWritePayload & { skill_id?: number | null },
  connectionId?: number | string | null
): Promise<{ issues: SkillIssue[]; citations: SkillCitations }> {
  const res = await fetch(`${getBaseUrl()}/api/skills/check${formatConnectionQuery(connectionId)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok) {
    throw new Error(data.error || 'Vérification impossible pour le moment.');
  }
  return {
    issues: Array.isArray(data.issues) ? data.issues : [],
    citations: data.citations && typeof data.citations === 'object' ? data.citations : {},
  };
}

export async function createSkill(payload: SkillWritePayload): Promise<any> {
  const res = await fetch(`${getBaseUrl()}/api/skills`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok || !data.ok) {
    throw new SkillSaveError(data.error || 'Erreur lors de la création du skill.', Array.isArray(data.issues) ? data.issues : []);
  }
  return data.skill;
}

export async function updateSkill(
  id: number,
  payload: SkillWritePayload
): Promise<{ mode: 'update' | 'copy_on_write'; skill: any }> {
  const res = await fetch(`${getBaseUrl()}/api/skills/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok || !data.ok) {
    throw new SkillSaveError(data.error || 'Erreur lors de la sauvegarde du skill.', Array.isArray(data.issues) ? data.issues : []);
  }
  return { mode: data.mode, skill: data.skill };
}

export async function toggleSkill(
  slug: string,
  // 'all' : skill système, pour tous les utilisateurs (administrateur seulement)
  options: { enabled: boolean; for?: 'me' | 'tenant' | 'all'; tenant_key?: string }
): Promise<any> {
  const res = await fetch(`${getBaseUrl()}/api/skills/${encodeURIComponent(slug)}/toggle`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(options),
  });
  const data = await res.json();
  if (!res.ok || !data.ok) {
    throw new Error(data.error || 'Erreur lors de l\'activation/désactivation du skill.');
  }
  return data;
}

export async function deleteSkill(id: number): Promise<void> {
  const res = await fetch(`${getBaseUrl()}/api/skills/${id}`, {
    method: 'DELETE',
    credentials: 'include',
  });
  const data = await res.json();
  if (!res.ok || !data.ok) {
    throw new Error(data.error || 'Erreur lors de la suppression du skill.');
  }
}

export async function removeSkillFromSpace(slug: string): Promise<void> {
  const res = await fetch(`${getBaseUrl()}/api/skills/space/${encodeURIComponent(slug)}`, {
    method: 'DELETE',
    credentials: 'include',
  });
  const data = await res.json();
  if (!res.ok || !data.ok) {
    throw new Error(data.error || 'Erreur lors du retrait du skill de votre espace.');
  }
}

export async function fetchSkillVersions(id: number): Promise<SkillVersionItem[]> {
  const res = await fetch(`${getBaseUrl()}/api/skills/${id}/versions`, {
    credentials: 'include',
  });
  const data = await res.json();
  if (!res.ok || !data.ok) {
    throw new Error(data.error || 'Impossible de récupérer l\'historique des versions.');
  }
  return Array.isArray(data.versions) ? data.versions : [];
}

export async function rollbackSkillVersion(
  id: number,
  version: number,
  comment?: string
): Promise<any> {
  const res = await fetch(`${getBaseUrl()}/api/skills/${id}/rollback`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ version, comment }),
  });
  const data = await res.json();
  if (!res.ok || !data.ok) {
    throw new Error(data.error || 'Erreur lors de la restauration de la version.');
  }
  return data.skill;
}

/**
 * Platform admins: replaces a catalog skill edited in the UI by the newer catalog version (kept in the history).
 * `reset`: « Réinitialiser » a system skill to the catalog version, even if the catalog has not changed.
 */
export async function applyCatalogUpdate(id: number, options: { reset?: boolean } = {}): Promise<number> {
  const res = await fetch(`${getBaseUrl()}/api/skills/${id}/catalog-update`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ reset: options.reset === true }),
  });
  const data = await res.json();
  if (!res.ok || !data.ok) {
    throw new Error(data.error || 'Mise à jour depuis le catalogue impossible.');
  }
  return Number(data.version);
}

// Saves a SKILL.md at once (the chat's drafted skills); file, URL and pasted imports go through previewSkillImport.
export async function importSkillMd(payload: {
  content?: string;
  scope?: SkillScope;
  comment?: string;
}): Promise<any> {
  const res = await fetch(`${getBaseUrl()}/api/skills/import`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok || !data.ok) {
    const errMsg =
      Array.isArray(data.errors) && data.errors.length > 0
        ? data.errors.join('\n')
        : data.error || 'Erreur lors de l\'import du skill.';
    throw new Error(errMsg);
  }
  return data.skill;
}

export interface SkillImportDraft {
  slug: string;
  title: string;
  description: string;
  category: string;
  kind: SkillKind;
  erp_types: string[];
  body_md: string;
  references_json: Record<string, string>;
}

// Reads an imported SKILL.md / .zip / URL into editor fields; nothing is saved: the editor opens it.
export async function previewSkillImport(payload: {
  content?: string;
  zipBase64?: string;
  url?: string;
}): Promise<{ draft: SkillImportDraft; notices: string[] }> {
  const res = await fetch(`${getBaseUrl()}/api/skills/import/preview`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok || !data.ok) {
    const errMsg =
      Array.isArray(data.errors) && data.errors.length > 0
        ? data.errors.join('\n')
        : data.error || 'Erreur lors de la lecture du skill importé.';
    throw new Error(errMsg);
  }
  return { draft: data.draft, notices: Array.isArray(data.notices) ? data.notices : [] };
}

export async function exportSkillMd(id: number, fallbackSlug = 'skill'): Promise<void> {
  const res = await fetch(`${getBaseUrl()}/api/skills/${id}/export`, {
    credentials: 'include',
  });
  if (!res.ok) {
    throw new Error('Impossible d\'exporter le fichier SKILL.md.');
  }
  const text = await res.text();
  const blob = new Blob([text], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${fallbackSlug}-SKILL.md`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export async function exportSkillZip(id: number, fallbackSlug = 'skill'): Promise<void> {
  const res = await fetch(`${getBaseUrl()}/api/skills/${id}/export?format=zip`, {
    credentials: 'include',
  });
  if (!res.ok) {
    throw new Error('Impossible d\'exporter l\'archive ZIP du skill.');
  }
  const buf = await res.arrayBuffer();
  const blob = new Blob([buf], { type: 'application/zip' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${fallbackSlug}.zip`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export async function fetchAvailableTenantsForAdmin(): Promise<
  Array<{ client_id: string; display_name?: string }>
> {
  try {
    const res = await fetch(`${getBaseUrl()}/api/admin/tenants/getAll`, {
      credentials: 'include',
    });
    if (!res.ok) return [];
    const data = await res.json();
    if (!data?.ok || !Array.isArray(data.tenants)) return [];
    return data.tenants.map((t: any) => ({
      client_id: String(t.client_id).toUpperCase(),
      display_name: t.display_name || t.client_id,
    }));
  } catch {
    return [];
  }
}
