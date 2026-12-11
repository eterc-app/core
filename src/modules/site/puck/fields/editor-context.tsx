"use client";

import { createContext, useContext } from "react";

export interface EditorCollection {
  name: string;
  label?: string;
}

export interface EditorContextValue {
  collections: EditorCollection[];
  pages: Array<{ id: string; title: string; path: string }>;
}

export const EditorContext = createContext<EditorContextValue>({
  collections: [],
  pages: [],
});

export function useEditorContext(): EditorContextValue {
  return useContext(EditorContext);
}
