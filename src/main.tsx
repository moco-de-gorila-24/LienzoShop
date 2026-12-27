import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Link, Route, Routes } from "react-router";
import "./index.css";
import { AuthProvider } from "./context/AuthContext";
import { CartProvider } from "./context/CartContext";
import { Layout } from "./components/Layout";
import { Home } from "./pages/Home";
import { ProductPage } from "./pages/ProductPage";
import { CartPage } from "./pages/CartPage";
import { CheckoutSuccess } from "./pages/CheckoutSuccess";
import { Login } from "./pages/Login";
import { Account } from "./pages/Account";

function NotFound() {
  return (
    <p className="py-20 text-center">
      Página no encontrada. <Link to="/" className="underline">Volver a la tienda</Link>
    </p>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <AuthProvider>
      <CartProvider>
        <BrowserRouter>
          <Routes>
            <Route element={<Layout />}>
              <Route index element={<Home />} />
              <Route path="producto/:slug" element={<ProductPage />} />
              <Route path="carrito" element={<CartPage />} />
              <Route path="checkout/exito" element={<CheckoutSuccess />} />
              <Route path="entrar" element={<Login />} />
              <Route path="cuenta" element={<Account />} />
              <Route path="*" element={<NotFound />} />
            </Route>
          </Routes>
        </BrowserRouter>
      </CartProvider>
    </AuthProvider>
  </StrictMode>,
);
