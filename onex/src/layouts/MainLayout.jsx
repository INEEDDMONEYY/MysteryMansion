import { Outlet } from "react-router-dom";
import Navbar from "@/shared/components/Navbar";
import Footer from "@/shared/components/Footer";
import ScrollToTop from "@/shared/components/ScrollToTop";
import RouteSEO from "@/shared/components/SEO/RouteSEO";
import SiteBanner from "@/shared/components/SiteBanner";
import SitePoll from "@/shared/components/SitePoll";
import NotificationToastHost from "@/shared/components/Notifications/NotificationToastHost";

export default function MainLayout() {
  return (
    <div className="min-h-screen min-h-dvh bg-neutral-950 flex flex-col">
      <ScrollToTop />
      <RouteSEO />
      <NotificationToastHost />
      <Navbar />
      <SiteBanner />
      <SitePoll />
      <main className="flex-1">
        <Outlet />
      </main>
      <Footer />
    </div>
  );
}