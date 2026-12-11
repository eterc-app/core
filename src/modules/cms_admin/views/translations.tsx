"use client";

import { useCallback, useEffect, useState } from "react";
import { Loader2, Plus, RefreshCw, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { PageActions } from "@/components/app/PageActions";
import { PageActionsPortal } from "@/components/app/PageActionsSlot";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { EtViewProps } from "@/engine/views-registry";
import { cms_call } from "./ui";

interface Translation {
  id: string;
  locale: string;
  namespace: string;
  key: string;
  value: string;
  updated_at: number;
}

const LOCALES = [
  ["en-US", "English (US)"],
  ["en-GB", "English (UK)"],
  ["fr-FR", "Français"],
  ["de-DE", "Deutsch"],
  ["es-ES", "Español"],
  ["pt-BR", "Português"],
  ["ar-SA", "العربية"],
  ["he-IL", "עברית"],
  ["hi-IN", "हिन्दी"],
  ["zh-CN", "中文"],
];

export default function Translations(_props: EtViewProps) {
  const [locale, setLocale] = useState("en-US");
  const [translations, setTranslations] = useState<Translation[]>([]);
  const [key, setKey] = useState("");
  const [value, setValue] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async (nextLocale = locale) => {
    setLoading(true);
    try {
      const result = await cms_call<{ translations: Translation[] }>(
        "translations_state",
        { locale: nextLocale }
      );
      setTranslations(Array.isArray(result.translations) ? result.translations : []);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not load translations."
      );
    } finally {
      setLoading(false);
    }
  }, [locale]);

  useEffect(() => {
    void load(locale);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [locale]);

  const save = useCallback(async () => {
    if (!key.trim()) {
      toast.error("Enter a label key.");
      return;
    }
    setBusy(true);
    try {
      await cms_call("translation_save", {
        locale,
        key,
        value,
      });
      toast.success("Translation saved.");
      setKey("");
      setValue("");
      await load();
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not save the translation."
      );
    } finally {
      setBusy(false);
    }
  }, [key, load, locale, value]);

  const remove = useCallback(
    async (translation: Translation) => {
      setBusy(true);
      try {
        await cms_call("translation_delete", { id: translation.id });
        await load();
      } catch (error) {
        toast.error(
          error instanceof Error ? error.message : "Could not delete the translation."
        );
      } finally {
        setBusy(false);
      }
    },
    [load]
  );

  return (
    <div className="app-page">
      <PageActionsPortal>
        <PageActions
          items={[
            {
              label: "Refresh",
              icon: <RefreshCw className={loading ? "size-4 animate-spin" : "size-4"} />,
              disabled: loading,
              onSelect: () => void load(),
            },
          ]}
        />
      </PageActionsPortal>

      <div className="grid gap-4 bg-background p-4 sm:grid-cols-[240px_minmax(0,1fr)]">
        <div className="grid gap-3">
          <Label htmlFor="translation-locale">Locale</Label>
          <Select value={locale} onValueChange={setLocale}>
            <SelectTrigger id="translation-locale">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {LOCALES.map(([value, label]) => (
                <SelectItem key={value} value={value}>
                  {label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="grid gap-3">
            <Label htmlFor="translation-key">Key</Label>
            <Input
              id="translation-key"
              value={key}
              onChange={(event) => setKey(event.target.value)}
              placeholder="portal.sign_in"
            />
          </div>
          <div className="grid gap-3">
            <Label htmlFor="translation-value">Value</Label>
            <Input
              id="translation-value"
              value={value}
              onChange={(event) => setValue(event.target.value)}
              placeholder="Sign in"
            />
          </div>
          <div className="sm:col-span-2">
            <Button onClick={() => void save()} disabled={busy}>
              <Plus className="size-4" />
              Save
            </Button>
          </div>
        </div>
      </div>

      <div className="overflow-hidden bg-background">
        {loading ? (
          <p className="px-4 py-6 text-sm text-muted-foreground">
            <Loader2 className="mr-2 inline size-4 animate-spin" />
            Loading translations…
          </p>
        ) : translations.length === 0 ? (
          <p className="px-4 py-6 text-sm text-muted-foreground">
            No overrides for this locale.
          </p>
        ) : (
          translations.map((translation) => (
            <div
              key={translation.id}
              className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3 text-sm last:border-b-0"
            >
              <div className="min-w-0">
                <p className="font-mono text-xs">{translation.key}</p>
                <p className="mt-1">{translation.value}</p>
              </div>
              <Button
                size="icon"
                variant="ghost"
                aria-label="Delete translation"
                onClick={() => void remove(translation)}
                disabled={busy}
              >
                <Trash2 className="size-4" />
              </Button>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
