"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { cart_lines, type CartLine } from "./cart";

interface WidgetRuntimeState {
  state: Record<string, unknown>;
  setValue: (key: string, value: unknown) => void;
  cart: CartLine[];
  addToCart: (item: CartLine) => void;
  setCartQuantity: (productId: string, quantity: number) => void;
  removeFromCart: (productId: string) => void;
  clearCart: () => void;
  overlay: string | null;
  openOverlay: (id: string) => void;
  closeOverlay: () => void;
}

const FALLBACK: WidgetRuntimeState = {
  state: {},
  setValue: () => undefined,
  cart: [],
  addToCart: () => undefined,
  setCartQuantity: () => undefined,
  removeFromCart: () => undefined,
  clearCart: () => undefined,
  overlay: null,
  openOverlay: () => undefined,
  closeOverlay: () => undefined,
};

const WidgetRuntimeContext = createContext<WidgetRuntimeState>(FALLBACK);

export function WidgetStateProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<Record<string, unknown>>({});
  const [overlay, setOverlay] = useState<string | null>(null);

  const setValue = useCallback((key: string, value: unknown) => {
    setState((current) => ({ ...current, [key]: value }));
  }, []);

  const addToCart = useCallback((item: CartLine) => {
    if (!item.product_id) return;
    setState((current) => {
      const lines = cart_lines(current.cart);
      const existing = lines.find(
        (line) => line.product_id === item.product_id
      );
      const next = existing
        ? lines.map((line) =>
            line.product_id === item.product_id
              ? { ...line, quantity: line.quantity + item.quantity }
              : line
          )
        : [...lines, item];
      return { ...current, cart: next };
    });
  }, []);

  const setCartQuantity = useCallback(
    (productId: string, quantity: number) => {
      setState((current) => {
        const lines = cart_lines(current.cart);
        const next = lines
          .map((line) =>
            line.product_id === productId
              ? { ...line, quantity: Math.max(0, quantity) }
              : line
          )
          .filter((line) => line.quantity > 0);
        return { ...current, cart: next };
      });
    },
    []
  );

  const removeFromCart = useCallback((productId: string) => {
    setState((current) => ({
      ...current,
      cart: cart_lines(current.cart).filter(
        (line) => line.product_id !== productId
      ),
    }));
  }, []);

  const clearCart = useCallback(() => {
    // An explicit cart clear starts a new sale, so its idempotency key must not
    // be reused. The checkout keeps the key when a request fails so a retry
    // replays instead of creating a second sale.
    setState((current) => ({
      ...current,
      cart: [],
      sale_idempotency_key: "",
    }));
  }, []);

  const openOverlay = useCallback((id: string) => setOverlay(id), []);
  const closeOverlay = useCallback(() => setOverlay(null), []);

  const cart = useMemo(() => cart_lines(state.cart), [state.cart]);

  const value = useMemo(
    () => ({
      state,
      setValue,
      cart,
      addToCart,
      setCartQuantity,
      removeFromCart,
      clearCart,
      overlay,
      openOverlay,
      closeOverlay,
    }),
    [
      addToCart,
      cart,
      clearCart,
      closeOverlay,
      openOverlay,
      overlay,
      removeFromCart,
      setCartQuantity,
      setValue,
      state,
    ]
  );

  return (
    <WidgetRuntimeContext.Provider value={value}>
      {children}
    </WidgetRuntimeContext.Provider>
  );
}

export function useWidgetState(): WidgetRuntimeState {
  return useContext(WidgetRuntimeContext);
}
