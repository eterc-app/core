import { CapabilityError } from "./context";
import type { CapabilityDefinition } from "./types";

const registry = new Map<string, CapabilityDefinition>();

const ID_PATTERN = /^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/;

export function registerCapability<I, O>(
  definition: CapabilityDefinition<I, O>
): CapabilityDefinition<I, O> {
  const id = String(definition.id ?? "").trim();
  if (!ID_PATTERN.test(id)) {
    throw new Error(
      `Capability id '${definition.id}' must look like 'pack.operation'.`
    );
  }
  if (!definition.title?.trim()) {
    throw new Error(`Capability '${id}' needs a title.`);
  }
  if (typeof definition.input?.safeParse !== "function") {
    throw new Error(`Capability '${id}' needs a Zod input schema.`);
  }
  if (typeof definition.run !== "function") {
    throw new Error(`Capability '${id}' needs a run function.`);
  }
  if (!Array.isArray(definition.collections)) {
    throw new Error(`Capability '${id}' needs a collections list.`);
  }
  if (registry.has(id) && registry.get(id) !== definition) {
    // Next.js dev reloads re-evaluate modules; the newest definition wins.
    registry.delete(id);
  }
  registry.set(id, definition as CapabilityDefinition);
  return definition;
}

export function getCapability(id: string): CapabilityDefinition {
  const capability = registry.get(String(id ?? "").trim());
  if (!capability) {
    throw new CapabilityError(
      "NOT_FOUND",
      404,
      `Capability '${id}' is not registered.`
    );
  }
  return capability;
}

export function hasCapability(id: string): boolean {
  return registry.has(String(id ?? "").trim());
}

export function listCapabilities(pack?: string): CapabilityDefinition[] {
  const all = [...registry.values()];
  return all
    .filter((capability) => !pack || capability.pack === pack)
    .sort((left, right) => left.id.localeCompare(right.id));
}

/** Test helper. Not used by the runtime. */
export function clearCapabilities(): void {
  registry.clear();
}
