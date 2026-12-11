import crypto from "node:crypto";
import { activeDbAdapter } from "@/engine/active/db-adapter";
import { prepareQuery } from "@/engine/db/sql";
import { ensure_cms_schema } from "@/modules/cms/cms-schema";

export const DEFAULT_PORTAL_LABELS: Record<string, Record<string, string>> = {
  en: {
    "portal.sign_in": "Sign in",
    "portal.email": "Email",
    "portal.password": "Password",
    "portal.forgot": "Forgot password?",
    "portal.invitation_only": "Invitation only",
    "portal.welcome": "Welcome back",
    "portal.choose": "Choose a portal to continue.",
    "portal.profile": "Profile",
    "portal.tasks": "Tasks",
    "portal.notifications": "Notifications",
    "portal.sign_out": "Sign out",
    "portal.no_portals": "No portals are available for your account yet.",
  },
  fr: {
    "portal.sign_in": "Se connecter",
    "portal.email": "E-mail",
    "portal.password": "Mot de passe",
    "portal.forgot": "Mot de passe oublié ?",
    "portal.invitation_only": "Sur invitation",
    "portal.welcome": "Bon retour",
    "portal.choose": "Choisissez un portail pour continuer.",
    "portal.profile": "Profil",
    "portal.tasks": "Tâches",
    "portal.notifications": "Notifications",
    "portal.sign_out": "Se déconnecter",
    "portal.no_portals": "Aucun portail n’est encore disponible pour votre compte.",
  },
  de: {
    "portal.sign_in": "Anmelden",
    "portal.email": "E-Mail",
    "portal.password": "Passwort",
    "portal.forgot": "Passwort vergessen?",
    "portal.invitation_only": "Nur mit Einladung",
    "portal.welcome": "Willkommen zurück",
    "portal.choose": "Wählen Sie ein Portal.",
    "portal.profile": "Profil",
    "portal.tasks": "Aufgaben",
    "portal.notifications": "Benachrichtigungen",
    "portal.sign_out": "Abmelden",
    "portal.no_portals": "Für Ihr Konto sind noch keine Portale verfügbar.",
  },
  es: {
    "portal.sign_in": "Iniciar sesión",
    "portal.email": "Correo electrónico",
    "portal.password": "Contraseña",
    "portal.forgot": "¿Olvidó su contraseña?",
    "portal.invitation_only": "Solo por invitación",
    "portal.welcome": "Bienvenido de nuevo",
    "portal.choose": "Elija un portal para continuar.",
    "portal.profile": "Perfil",
    "portal.tasks": "Tareas",
    "portal.notifications": "Notificaciones",
    "portal.sign_out": "Cerrar sesión",
    "portal.no_portals": "Todavía no hay portales disponibles para su cuenta.",
  },
  ar: {
    "portal.sign_in": "تسجيل الدخول",
    "portal.email": "البريد الإلكتروني",
    "portal.password": "كلمة المرور",
    "portal.forgot": "هل نسيت كلمة المرور؟",
    "portal.invitation_only": "بدعوة فقط",
    "portal.welcome": "مرحبًا بعودتك",
    "portal.choose": "اختر بوابة للمتابعة.",
    "portal.profile": "الملف الشخصي",
    "portal.tasks": "المهام",
    "portal.notifications": "الإشعارات",
    "portal.sign_out": "تسجيل الخروج",
    "portal.no_portals": "لا توجد بوابات متاحة لحسابك بعد.",
  },
  he: {
    "portal.sign_in": "כניסה",
    "portal.email": "דוא״ל",
    "portal.password": "סיסמה",
    "portal.forgot": "שכחת סיסמה?",
    "portal.invitation_only": "בהזמנה בלבד",
    "portal.welcome": "ברוך שובך",
    "portal.choose": "בחר פורטל להמשך.",
    "portal.profile": "פרופיל",
    "portal.tasks": "משימות",
    "portal.notifications": "התראות",
    "portal.sign_out": "יציאה",
    "portal.no_portals": "אין פורטלים זמינים לחשבון שלך עדיין.",
  },
};

export interface TranslationRow {
  id: string;
  locale: string;
  namespace: string;
  key: string;
  value: string;
  updated_at: number;
}

async function rows<T>(sql: string, params: unknown[] = []): Promise<T[]> {
  const prepared = prepareQuery(sql, params, activeDbAdapter.dialect);
  return activeDbAdapter.query<T>(prepared.sql, prepared.params as unknown[]);
}

async function run(sql: string, params: unknown[] = []): Promise<void> {
  const prepared = prepareQuery(sql, params, activeDbAdapter.dialect);
  await activeDbAdapter.execute(prepared.sql, prepared.params as unknown[]);
}

function normalize_locale(locale: string): string {
  return locale.trim().replace("_", "-").slice(0, 16) || "en";
}

export async function list_translations(
  locale?: string,
  namespace?: string
): Promise<TranslationRow[]> {
  await ensure_cms_schema();
  const filters: string[] = [];
  const params: unknown[] = [];
  if (locale) {
    filters.push("locale = ?");
    params.push(normalize_locale(locale));
  }
  if (namespace) {
    filters.push("namespace = ?");
    params.push(namespace);
  }
  const loaded = await rows<TranslationRow>(
    `SELECT * FROM cms_translations
      ${filters.length ? `WHERE ${filters.join(" AND ")}` : ""}
      ORDER BY locale ASC, namespace ASC, key ASC`,
    params
  );
  return loaded.map((row) => ({
    id: String(row.id),
    locale: String(row.locale),
    namespace: String(row.namespace),
    key: String(row.key),
    value: String(row.value),
    updated_at: Number(row.updated_at ?? 0),
  }));
}

export async function save_translation(input: {
  locale: string;
  namespace?: string;
  key: string;
  value: string;
}): Promise<TranslationRow> {
  await ensure_cms_schema();
  const locale = normalize_locale(input.locale);
  const namespace = input.namespace?.trim() || "portal";
  const key = input.key.trim();
  if (!locale || !key) {
    throw new Error("Locale and key are required.");
  }
  const existing = await rows<{ id: string }>(
    `SELECT id FROM cms_translations WHERE locale = ? AND namespace = ? AND key = ? LIMIT 1`,
    [locale, namespace, key]
  );
  const now = Math.floor(Date.now() / 1000);
  if (existing[0]) {
    await run(
      `UPDATE cms_translations SET value = ?, updated_at = ? WHERE id = ?`,
      [input.value, now, existing[0].id]
    );
  } else {
    await run(
      `INSERT INTO cms_translations (id, locale, namespace, key, value, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [crypto.randomUUID(), locale, namespace, key, input.value, now]
    );
  }
  const loaded = await rows<TranslationRow>(
    `SELECT * FROM cms_translations WHERE locale = ? AND namespace = ? AND key = ? LIMIT 1`,
    [locale, namespace, key]
  );
  return loaded[0]!;
}

export async function delete_translation(id: string): Promise<void> {
  await ensure_cms_schema();
  await run(`DELETE FROM cms_translations WHERE id = ?`, [id]);
}

/** Default labels merged with database overrides for one locale. */
export async function portal_labels(locale: string): Promise<Record<string, string>> {
  const normalized = normalize_locale(locale);
  const base =
    DEFAULT_PORTAL_LABELS[normalized.split("-")[0] ?? "en"] ??
    DEFAULT_PORTAL_LABELS.en ??
    {};
  const overrides: Record<string, string> = {};
  try {
    const stored = await list_translations(normalized, "portal");
    for (const row of stored) overrides[row.key] = row.value;
  } catch {
    /* fall back to defaults */
  }
  return { ...base, ...overrides };
}

export function translate(
  labels: Record<string, string>,
  key: string,
  fallback = ""
): string {
  return labels[key] ?? fallback ?? key;
}
