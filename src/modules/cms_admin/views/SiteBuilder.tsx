"use client";

import { useMemo, useState, type ReactNode } from "react";
import {
  ArrowDown,
  ArrowUp,
  ClipboardList,
  Code2,
  Columns2,
  Copy,
  Database,
  EllipsisVertical,
  GripVertical,
  Heading1,
  Image as ImageIcon,
  Monitor,
  MousePointerClick,
  MoveVertical,
  Plus,
  Smartphone,
  Sparkles,
  Tablet,
  Trash2,
  Type,
  type LucideIcon,
} from "lucide-react";
import { useConfirm } from "@/components/app/ConfirmDialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import type { CmsCollectionWithFields } from "@/modules/cms/cms-types";
import {
  clone_site_block,
  create_site_block,
  SITE_BLOCK_DEFINITIONS,
  SITE_BLOCK_ORDER,
  site_block_summary,
  site_theme_css,
  type SiteBlock,
  type SiteBlockField,
  type SiteBlockType,
} from "@/modules/site/blocks";
import { SitePageView } from "@/modules/site/render";
import type { SitePage, SiteSettings } from "@/modules/site/site-store";

type Device = "desktop" | "tablet" | "mobile";

const BLOCK_ICONS: Record<SiteBlockType, LucideIcon> = {
  hero: Sparkles,
  heading: Heading1,
  text: Type,
  image: ImageIcon,
  button: MousePointerClick,
  columns: Columns2,
  spacer: MoveVertical,
  html: Code2,
  collection_list: Database,
  form: ClipboardList,
};

const DEVICE_ICONS: Array<{ value: Device; label: string; icon: LucideIcon }> = [
  { value: "desktop", label: "Desktop", icon: Monitor },
  { value: "tablet", label: "Tablet", icon: Tablet },
  { value: "mobile", label: "Mobile", icon: Smartphone },
];

function empty_repeater_item(field: SiteBlockField): Record<string, unknown> {
  const item: Record<string, unknown> = {};
  for (const item_field of field.itemFields ?? []) {
    if (item_field.type === "number") item[item_field.key] = item_field.min ?? 0;
    else if (item_field.type === "boolean") item[item_field.key] = false;
    else item[item_field.key] = "";
  }
  return item;
}

function ScalarField({
  id,
  field,
  value,
  disabled,
  collections,
  onChange,
  onPickMedia,
}: {
  id: string;
  field: SiteBlockField;
  value: unknown;
  disabled: boolean;
  collections: CmsCollectionWithFields[];
  onChange: (value: unknown) => void;
  onPickMedia?: () => void;
}) {
  if (field.type === "textarea") {
    return (
      <Textarea
        id={id}
        rows={field.rows ?? 4}
        value={String(value ?? "")}
        onChange={(event) => onChange(event.target.value)}
        disabled={disabled}
      />
    );
  }

  if (field.type === "number") {
    return (
      <Input
        id={id}
        type="number"
        min={field.min}
        max={field.max}
        step={field.step}
        value={String(value ?? "")}
        onChange={(event) => onChange(Number(event.target.value))}
        disabled={disabled}
      />
    );
  }

  if (field.type === "image") {
    return (
      <div className="flex gap-2">
        <Input
          id={id}
          value={String(value ?? "")}
          onChange={(event) => onChange(event.target.value)}
          disabled={disabled}
        />
        {onPickMedia ? (
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={onPickMedia}
            disabled={disabled}
          >
            Media
          </Button>
        ) : null}
      </div>
    );
  }

  if (field.type === "select") {
    const options = field.options ?? [];
    const current = String(value ?? options[0]?.value ?? "");
    return (
      <Select
        value={current}
        onValueChange={onChange}
        disabled={disabled}
      >
        <SelectTrigger id={id} className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    );
  }

  if (field.type === "collection") {
    const current = String(value ?? "");
    return (
      <Select
        value={current || "__none"}
        onValueChange={(next) => onChange(next === "__none" ? "" : next)}
        disabled={disabled}
      >
        <SelectTrigger id={id} className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="__none">None</SelectItem>
          {collections.map((collection) => (
            <SelectItem key={collection.name} value={collection.name}>
              {collection.label || collection.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    );
  }

  if (field.type === "boolean") {
    return (
      <div className="flex items-center gap-3">
        <Switch
          id={id}
          checked={value === true}
          onCheckedChange={onChange}
          disabled={disabled}
        />
        <Label htmlFor={id}>{field.label}</Label>
      </div>
    );
  }

  return (
    <Input
      id={id}
      type="text"
      value={String(value ?? "")}
      onChange={(event) => onChange(event.target.value)}
      disabled={disabled}
    />
  );
}

function BlockField({
  block,
  field,
  disabled,
  collections,
  onPropChange,
  onPickMedia,
}: {
  block: SiteBlock;
  field: SiteBlockField;
  disabled: boolean;
  collections: CmsCollectionWithFields[];
  onPropChange: (key: string, value: unknown) => void;
  onPickMedia: (key: string) => void;
}) {
  if (field.type === "boolean") {
    return (
      <ScalarField
        id={`${block.id}-${field.key}`}
        field={field}
        value={block.props[field.key]}
        disabled={disabled}
        collections={collections}
        onChange={(value) => onPropChange(field.key, value)}
      />
    );
  }

  if (field.type === "repeater") {
    const items = Array.isArray(block.props[field.key])
      ? (block.props[field.key] as Array<Record<string, unknown>>)
      : [];
    const updateItem = (item_index: number, patch: Record<string, unknown>) => {
      const next = items.map((item, entry) =>
        entry === item_index ? { ...item, ...patch } : item
      );
      onPropChange(field.key, next);
    };
    return (
      <div className="grid gap-2">
        <div className="flex items-center justify-between gap-2">
          <Label>{field.label}</Label>
          <Button
            type="button"
            size="xs"
            variant="outline"
            onClick={() =>
              onPropChange(field.key, [...items, empty_repeater_item(field)])
            }
            disabled={disabled}
          >
            <Plus className="size-3" />
            Add
          </Button>
        </div>
        {items.map((item, item_index) => (
          <div
            key={`${block.id}-${field.key}-${item_index}`}
            className="grid gap-2 rounded-md border border-border bg-background p-2"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-muted-foreground">
                {field.itemLabel ?? "Item"} {item_index + 1}
              </span>
              <div className="flex items-center gap-1">
                <Button
                  type="button"
                  size="icon-xs"
                  variant="ghost"
                  aria-label="Move up"
                  title="Move up"
                  disabled={disabled || item_index === 0}
                  onClick={() => {
                    const next = [...items];
                    const [moved] = next.splice(item_index, 1);
                    if (!moved) return;
                    next.splice(item_index - 1, 0, moved);
                    onPropChange(field.key, next);
                  }}
                >
                  <ArrowUp />
                </Button>
                <Button
                  type="button"
                  size="icon-xs"
                  variant="ghost"
                  aria-label="Move down"
                  title="Move down"
                  disabled={disabled || item_index === items.length - 1}
                  onClick={() => {
                    const next = [...items];
                    const [moved] = next.splice(item_index, 1);
                    if (!moved) return;
                    next.splice(item_index + 1, 0, moved);
                    onPropChange(field.key, next);
                  }}
                >
                  <ArrowDown />
                </Button>
                <Button
                  type="button"
                  size="icon-xs"
                  variant="ghost"
                  aria-label="Delete"
                  title="Delete"
                  disabled={disabled}
                  onClick={() =>
                    onPropChange(
                      field.key,
                      items.filter((_, entry) => entry !== item_index)
                    )
                  }
                >
                  <Trash2 />
                </Button>
              </div>
            </div>
            {(field.itemFields ?? []).map((item_field) => {
              const id = `${block.id}-${field.key}-${item_index}-${item_field.key}`;
              return (
                <div key={item_field.key} className="grid gap-1">
                  <Label htmlFor={id}>{item_field.label}</Label>
                  <ScalarField
                    id={id}
                    field={item_field}
                    value={item[item_field.key]}
                    disabled={disabled}
                    collections={collections}
                    onChange={(value) =>
                      updateItem(item_index, { [item_field.key]: value })
                    }
                  />
                </div>
              );
            })}
          </div>
        ))}
        {items.length === 0 ? (
          <p className="text-xs text-muted-foreground">No items.</p>
        ) : null}
      </div>
    );
  }

  const id = `${block.id}-${field.key}`;
  return (
    <div className="grid gap-1">
      <Label htmlFor={id}>{field.label}</Label>
      <ScalarField
        id={id}
        field={field}
        value={block.props[field.key]}
        disabled={disabled}
        collections={collections}
        onChange={(value) => onPropChange(field.key, value)}
        onPickMedia={
          field.type === "image" ? () => onPickMedia(field.key) : undefined
        }
      />
    </div>
  );
}

export function SiteBuilder({
  page,
  blocks,
  onBlocksChange,
  settings,
  collections,
  onPickMedia,
  pageSettings,
  sidebar,
  children,
  busy = false,
}: {
  page: SitePage;
  blocks: SiteBlock[];
  onBlocksChange: (blocks: SiteBlock[]) => void;
  settings: SiteSettings;
  collections: CmsCollectionWithFields[];
  onPickMedia: (blockId: string, key: string) => void;
  pageSettings: ReactNode;
  sidebar?: ReactNode;
  children?: ReactNode;
  busy?: boolean;
}) {
  const { confirm, dialog } = useConfirm();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [device, setDevice] = useState<Device>("desktop");
  const [dragIndex, setDragIndex] = useState<number | null>(null);

  const selectedBlock = useMemo(
    () => blocks.find((block) => block.id === selectedId) ?? null,
    [blocks, selectedId]
  );

  const previewPage = useMemo(
    () => ({ ...page, blocks }),
    [blocks, page]
  );

  const setBlocks = (next: SiteBlock[]) => onBlocksChange(next);

  const updateBlock = (id: string, patch: (block: SiteBlock) => SiteBlock) => {
    setBlocks(blocks.map((block) => (block.id === id ? patch(block) : block)));
  };

  const setProp = (id: string, key: string, value: unknown) => {
    updateBlock(id, (block) => ({
      ...block,
      props: { ...block.props, [key]: value },
    }));
  };

  const addBlock = (type: SiteBlockType) => {
    const block = create_site_block(type);
    const anchor = selectedBlock
      ? blocks.findIndex((entry) => entry.id === selectedBlock.id)
      : blocks.length - 1;
    const next = [...blocks];
    next.splice(anchor + 1, 0, block);
    setBlocks(next);
    setSelectedId(block.id);
  };

  const moveBlock = (id: string, direction: -1 | 1) => {
    const index = blocks.findIndex((block) => block.id === id);
    const target = index + direction;
    if (index < 0 || target < 0 || target >= blocks.length) return;
    const next = [...blocks];
    [next[index], next[target]] = [next[target]!, next[index]!];
    setBlocks(next);
  };

  const reorderBlock = (from: number, to: number) => {
    if (from === to || from < 0 || to < 0 || to >= blocks.length) return;
    const next = [...blocks];
    const [moved] = next.splice(from, 1);
    if (!moved) return;
    next.splice(to, 0, moved);
    setBlocks(next);
  };

  const duplicateBlock = (id: string) => {
    const index = blocks.findIndex((block) => block.id === id);
    if (index < 0) return;
    const copy = clone_site_block(blocks[index]!);
    const next = [...blocks];
    next.splice(index + 1, 0, copy);
    setBlocks(next);
    setSelectedId(copy.id);
  };

  const removeBlock = async (id: string) => {
    const block = blocks.find((entry) => entry.id === id);
    if (!block) return;
    const approved = await confirm({
      title: "Delete block?",
      description: `${SITE_BLOCK_DEFINITIONS[block.type].label} will be removed from this page.`,
      confirmLabel: "Delete",
      tone: "destructive",
    });
    if (!approved) return;
    setBlocks(blocks.filter((entry) => entry.id !== id));
    if (selectedId === id) setSelectedId(null);
  };

  const canvas = (
    <div
      className={cn(
        "mx-auto",
        device === "desktop"
          ? "w-full"
          : device === "tablet"
            ? "w-[768px] max-w-full"
            : "w-[390px] max-w-full"
      )}
      data-site-editor
      data-device={device}
      onClickCapture={(event) => {
        const target = event.target as HTMLElement;
        if (target.closest("a")) event.preventDefault();
      }}
    >
      <SitePageView
        page={previewPage}
        settings={settings}
        blocks={blocks}
        themeCss={site_theme_css(settings.theme)}
        renderBlock={(block, index, node) => (
          <div
            key={block.id}
            className={cn(
              "group/site-block relative",
              block.id === selectedId
                ? "outline-2 outline-offset-2 outline-foreground/60"
                : "hover:outline hover:outline-1 hover:outline-offset-2 hover:outline-border"
            )}
            onClickCapture={(event) => {
              const target = event.target as HTMLElement;
              if (target.closest("a")) event.preventDefault();
              if (!target.closest("[data-block-controls]")) {
                setSelectedId(block.id);
              }
            }}
          >
            {node}
            <Badge
              variant="outline"
              className="absolute -top-3 left-2 z-20 rounded-md bg-control text-xs"
            >
              {SITE_BLOCK_DEFINITIONS[block.type].label}
            </Badge>
            <div
              data-block-controls
              className={cn(
                "absolute -top-3 right-2 z-20 flex items-center gap-1 opacity-0 transition-opacity group-hover/site-block:opacity-100",
                block.id === selectedId && "opacity-100"
              )}
              onClick={(event) => event.stopPropagation()}
            >
              <Button
                type="button"
                size="icon-xs"
                variant="outline"
                aria-label="Move up"
                title="Move up"
                disabled={busy || index === 0}
                onClick={() => moveBlock(block.id, -1)}
              >
                <ArrowUp />
              </Button>
              <Button
                type="button"
                size="icon-xs"
                variant="outline"
                aria-label="Move down"
                title="Move down"
                disabled={busy || index === blocks.length - 1}
                onClick={() => moveBlock(block.id, 1)}
              >
                <ArrowDown />
              </Button>
              <Button
                type="button"
                size="icon-xs"
                variant="outline"
                aria-label="Duplicate"
                title="Duplicate"
                disabled={busy}
                onClick={() => duplicateBlock(block.id)}
              >
                <Copy />
              </Button>
              <Button
                type="button"
                size="icon-xs"
                variant="outline"
                aria-label="Delete"
                title="Delete"
                disabled={busy}
                onClick={() => void removeBlock(block.id)}
              >
                <Trash2 />
              </Button>
            </div>
          </div>
        )}
      />
    </div>
  );

  return (
    <div className="grid gap-4 xl:grid-cols-[300px_minmax(0,1fr)] xl:items-start">
      {dialog}
      <section className="order-1 min-w-0 space-y-5 xl:order-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1 rounded-lg bg-muted p-1">
            {DEVICE_ICONS.map((entry) => {
              const Icon = entry.icon;
              return (
                <Button
                  key={entry.value}
                  type="button"
                  size="icon-sm"
                  variant={device === entry.value ? "outline" : "ghost"}
                  aria-label={entry.label}
                  title={entry.label}
                  aria-pressed={device === entry.value}
                  onClick={() => setDevice(entry.value)}
                >
                  <Icon />
                </Button>
              );
            })}
          </div>
          <Badge variant="outline" className="rounded-md text-xs">
            {blocks.length} blocks
          </Badge>
        </div>
        <div className="overflow-auto rounded-lg border border-border bg-surface-subtle p-3 sm:p-4">
          {canvas}
        </div>
        {children}
      </section>

      <aside className="order-2 min-w-0 space-y-4 rounded-lg border border-border bg-sidebar p-2 xl:order-1 xl:sticky xl:top-20 xl:max-h-[calc(100vh-6rem)] xl:overflow-y-auto">
        {sidebar}
        <Tabs defaultValue="design" className="gap-3">
          <TabsList className="w-full">
            <TabsTrigger value="design">Design</TabsTrigger>
            <TabsTrigger value="page">Page</TabsTrigger>
          </TabsList>

          <TabsContent value="design" className="space-y-4">
            <section className="space-y-2">
              <h3 className="text-sm font-semibold">Blocks</h3>
              <div className="grid grid-cols-2 gap-1.5">
                {SITE_BLOCK_ORDER.map((type) => {
                  const definition = SITE_BLOCK_DEFINITIONS[type];
                  const Icon = BLOCK_ICONS[type];
                  return (
                    <Button
                      key={type}
                      type="button"
                      size="sm"
                      variant="outline"
                      className="justify-start"
                      onClick={() => addBlock(type)}
                      disabled={busy}
                    >
                      <Icon />
                      {definition.label}
                    </Button>
                  );
                })}
              </div>
            </section>

            <Separator />

            <section className="space-y-2">
              <h3 className="text-sm font-semibold">Structure</h3>
              {blocks.length === 0 ? (
                <p className="text-xs text-muted-foreground">No blocks.</p>
              ) : (
                <div className="grid gap-1">
                  {blocks.map((block, index) => {
                    const definition = SITE_BLOCK_DEFINITIONS[block.type];
                    const Icon = BLOCK_ICONS[block.type];
                    return (
                      <div
                        key={block.id}
                        draggable={!busy}
                        onDragStart={() => setDragIndex(index)}
                        onDragEnd={() => setDragIndex(null)}
                        onDragOver={(event) => event.preventDefault()}
                        onDrop={(event) => {
                          event.preventDefault();
                          if (dragIndex !== null) reorderBlock(dragIndex, index);
                          setDragIndex(null);
                        }}
                        className={cn(
                          "flex items-center gap-1 rounded-md border px-1.5 py-1",
                          block.id === selectedId
                            ? "border-border bg-control"
                            : "border-transparent hover:bg-muted",
                          dragIndex === index && "opacity-60"
                        )}
                      >
                        <GripVertical className="size-3.5 shrink-0 text-muted-foreground" />
                        <button
                          type="button"
                          className="flex min-w-0 flex-1 items-center gap-2 text-left"
                          onClick={() => setSelectedId(block.id)}
                        >
                          <Icon className="size-3.5 shrink-0 text-muted-foreground" />
                          <span className="truncate text-xs font-medium">
                            {definition.label}
                          </span>
                          <span className="truncate text-xs text-muted-foreground">
                            {site_block_summary(block)}
                          </span>
                        </button>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button
                              type="button"
                              size="icon-xs"
                              variant="ghost"
                              aria-label={`Actions for ${definition.label}`}
                              title="Actions"
                            >
                              <EllipsisVertical className="size-3.5" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem
                              onSelect={() => moveBlock(block.id, -1)}
                              disabled={index === 0}
                            >
                              <ArrowUp />
                              Up
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onSelect={() => moveBlock(block.id, 1)}
                              disabled={index === blocks.length - 1}
                            >
                              <ArrowDown />
                              Down
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onSelect={() => duplicateBlock(block.id)}
                            >
                              <Copy />
                              Duplicate
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem
                              variant="destructive"
                              onSelect={() => void removeBlock(block.id)}
                            >
                              <Trash2 />
                              Delete
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            <Separator />

            <section className="space-y-3">
              <h3 className="text-sm font-semibold">
                {selectedBlock
                  ? SITE_BLOCK_DEFINITIONS[selectedBlock.type].label
                  : "Settings"}
              </h3>
              {selectedBlock ? (
                <div className="grid gap-3">
                  {SITE_BLOCK_DEFINITIONS[selectedBlock.type].fields.map(
                    (field) => (
                      <BlockField
                        key={field.key}
                        block={selectedBlock}
                        field={field}
                        disabled={busy}
                        collections={collections}
                        onPropChange={(key, value) =>
                          setProp(selectedBlock.id, key, value)
                        }
                        onPickMedia={(key) => onPickMedia(selectedBlock.id, key)}
                      />
                    )
                  )}
                </div>
              ) : (
                <p className="text-xs text-muted-foreground">
                  No block selected.
                </p>
              )}
            </section>
          </TabsContent>

          <TabsContent value="page" className="space-y-3">
            {pageSettings}
          </TabsContent>
        </Tabs>
      </aside>
    </div>
  );
}
