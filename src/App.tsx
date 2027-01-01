import { lazy, Suspense } from "react";
import { BrowserRouter, Link, Route, Routes } from "react-router";
import { AuthProvider } from "./context/AuthContext";
import { CartProvider } from "./context/CartContext";
import { Layout } from "./components/Layout";
import { Home } from "./pages/Home";
import { CustomDesignPage } from "./pages/CustomDesignPage";
import { DesignPage } from "./pages/DesignPage";
import { CartPage } from "./pages/CartPage";
import { CheckoutSuccess } from "./pages/CheckoutSuccess";
import { ForgotPassword } from "./pages/ForgotPassword";
import { Login } from "./pages/Login";
import { MyDesigns } from "./pages/MyDesigns";
import { NewPassword } from "./pages/NewPassword";
import { Account } from "./pages/Account";
import { Addresses } from "./pages/account/Addresses";
import { Cards } from "./pages/account/Cards";
import { Orders } from "./pages/account/Orders";
import { PersonalData } from "./pages/account/PersonalData";
import { Loading } from "./components/Status";

const Payment = lazy(() => import("./pages/Payment").then((m) => ({ default: m.Payment })));
// Customers never download the admin panel.
const Admin = lazy(() => import("./pages/Admin").then((m) => ({ default: m.Admin })));
const AdminOrders = lazy(() => import("./pages/admin/AdminOrders").then((m) => ({ default: m.AdminOrders })));
const AdminDesigns = lazy(() => import("./pages/admin/AdminDesigns").then((m) => ({ default: m.AdminDesigns })));
const AdminCustomDesigns = lazy(() => import("./pages/admin/AdminCustomDesigns").then((m) => ({ default: m.AdminCustomDesigns })));
const AdminProducts = lazy(() => import("./pages/admin/AdminProducts").then((m) => ({ default: m.AdminProducts })));

function NotFound() {
  return (
    <p className="py-20 text-center">
      Página no encontrada. <Link to="/" className="text-link">Volver a la tienda</Link>
    </p>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <CartProvider>
        <BrowserRouter>
          <Routes>
            <Route element={<Layout />}>
              <Route index element={<Home />} />
              <Route path="diseno/:slug" element={<DesignPage />} />
              <Route path="personalizar" element={<MyDesigns />} />
              <Route path="personalizar/:id" element={<CustomDesignPage />} />
              <Route path="carrito" element={<CartPage />} />
              <Route path="pagar" element={<Suspense fallback={<Loading />}><Payment /></Suspense>} />
              <Route path="checkout/exito" element={<CheckoutSuccess />} />
              <Route path="entrar" element={<Login />} />
              <Route path="recuperar" element={<ForgotPassword />} />
              <Route path="nueva-contrasena" element={<NewPassword />} />
              <Route path="cuenta" element={<Account />}>
                <Route index element={<Orders />} />
                <Route path="datos" element={<PersonalData />} />
                <Route path="direcciones" element={<Addresses />} />
                <Route path="tarjetas" element={<Cards />} />
              </Route>
              <Route path="admin" element={<Suspense fallback={<Loading />}><Admin /></Suspense>}>
                <Route index element={<AdminOrders />} />
                <Route path="disenos" element={<AdminDesigns />} />
                <Route path="personalizados" element={<AdminCustomDesigns />} />
                <Route path="productos" element={<AdminProducts />} />
              </Route>
              <Route path="*" element={<NotFound />} />
            </Route>
          </Routes>
        </BrowserRouter>
      </CartProvider>
    </AuthProvider>
  );
}
