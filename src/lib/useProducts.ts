import { useOutletContext } from "react-router";
import type { fetchProducts } from "./api";
import type { useAsync } from "./useAsync";

export type ProductsState = ReturnType<typeof useAsync<Awaited<ReturnType<typeof fetchProducts>>>>;

/** Products loaded once by Layout, which also lists them in the navigation. */
export const useProducts = () => useOutletContext<ProductsState>();
