"use client";

import { createContext, useContext, type ReactNode } from "react";
import { cms_call } from "../ui";

export type CmsCallFn = <T>(
  method: string,
  payload?: Record<string, unknown>
) => Promise<T>;

const CmsCallContext = createContext<CmsCallFn>(cms_call as CmsCallFn);

export function CmsCallProvider({
  call,
  children,
}: {
  call: CmsCallFn;
  children: ReactNode;
}) {
  return (
    <CmsCallContext.Provider value={call}>{children}</CmsCallContext.Provider>
  );
}

export function useCmsCall(): CmsCallFn {
  return useContext(CmsCallContext);
}
