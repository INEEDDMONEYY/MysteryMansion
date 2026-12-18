import { StrictMode, Suspense, lazy, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { createBrowserRouter, RouterProvider, Navigate } from "react-router-dom";
import { Toaster } from "react-hot-toast";
import { X } from "lucide-react";
import BrandLoader from "@/shared/components/Loaders/BrandLoader";
import ServerWarmupScreen from "@/shared/components/Loaders/ServerWarmupScreen";

import "./index.css";

// Reload once when a lazy-loaded chunk is missing after a new deployment.
window.addEventListener("unhandledrejection", (e) => {
  const msg = e?.reason?.message || "";
  if (
    msg.includes("Failed to fetch dynamically imported module") ||
    msg.includes("Importing a module script failed") ||
    msg.includes("error loading dynamically imported module")
  ) {
    const reloaded = sessionStorage.getItem("chunk_reload");
    if (!reloaded) {
      sessionStorage.setItem("chunk_reload", "1");
      window.location.reload();
    }
  }
});

// This module executing at all means the load succeeded — clear the guard so a
// later deploy during the same tab session can still trigger one more reload.
sessionStorage.removeItem("chunk_reload");

import { UserProvider } from "@/context/UserContext";
import { MembershipProvider } from "@/features/membership/context/MembershipContext";
import { DevMessageProvider } from "@/context/DevMessageContext";
import { ServerReadyProvider, useServerReady } from "@/context/ServerReadyContext";
import { startAnalyticsTracking } from "@/shared/utils/analyticsTracker";
import ProtectedRoute from "@/shared/components/ProtectedRoute";
import ProviderOnlyRoute from "@/shared/components/ProviderOnlyRoute";

// ── Layouts ──────────────────────────────────────────────────────────────────
import MainLayout from "@/layouts/MainLayout";
import AuthLayout from "@/layouts/AuthLayout";
import UserLayout from "@/layouts/UserLayout";
import AdminLayout from "@/layouts/AdminLayout";
import ClientLayout from "@/layouts/ClientLayout";

// ── Public pages ─────────────────────────────────────────────────────────────
const Home = lazy(() => import("@/features/posts/pages/homePage"));
const CategoryPage = lazy(() => import("@/features/posts/pages/CategoryPage"));
const LocationsIndexPage = lazy(() => import("@/features/locations/pages/LocationsIndexPage"));
const LocationPage = lazy(() => import("@/features/locations/pages/LocationPage"));
const PostDetail = lazy(() => import("@/features/posts/components/PostDetail"));
const PostPage = lazy(() => import("@/features/posts/pages/postPage"));
const UserProfileView = lazy(() => import("@/features/users/pages/UserProfileViewPage"));
const PromoteAccount = lazy(() => import("@/features/promotions/pages/promoteAccount"));
const ReviewsPage = lazy(() => import("@/features/reviews/pages/ReviewsPage"));
const PlatformUpdates = lazy(() => import("@/features/updates/pages/PlatformUpdatesPage"));
const FAQPage = lazy(() => import("@/features/admin/pages/FAQPage"));
const ForumPage = lazy(() => import("@/features/forum/pages/ForumPage"));
const ForumLayout = lazy(() => import("@/features/forum/components/ForumLayout"));
const ForumCategoriesPage = lazy(() => import("@/features/forum/pages/ForumCategoriesPage"));
const ForumActivityPage = lazy(() => import("@/features/forum/pages/ForumActivityPage"));
const ForumFollowedPage = lazy(() => import("@/features/forum/pages/ForumFollowedPage"));
const AllDiscussionsPage = lazy(() => import("@/features/forum/pages/AllDiscussionsPage"));
const ForumCategoryPage = lazy(() => import("@/features/forum/pages/ForumCategoryPage"));
const ForumThreadPage = lazy(() => import("@/features/forum/pages/ForumThreadPage"));
const CreateThreadPage = lazy(() => import("@/features/forum/pages/CreateThreadPage"));
const ContactPage = lazy(() => import("@/features/admin/pages/ContactPage"));
const TermsOfUsePage = lazy(() => import("@/features/company/pages/TermsOfUsePage"));
const PrivacyPolicy = lazy(() => import("@/features/company/pages/PrivacyPolicyPage"));
const BecomeAClientPage = lazy(() => import("@/features/company/pages/BecomeAClientPage"));
const BecomeAProviderPage = lazy(() => import("@/features/company/pages/BecomeAProviderPage"));
const CreditsPage = lazy(() => import("@/features/company/pages/CreditsPage"));
const CreditsHowItWorksPage = lazy(() => import("@/features/company/pages/CreditsHowItWorksPage"));
const CreditsLearnMorePage = lazy(() => import("@/features/company/pages/CreditsLearnMorePage"));
const CreditPackagesPage = lazy(() => import("@/features/company/pages/CreditPackagesPage"));
const CommunityGuidelinesPage = lazy(() => import("@/features/company/pages/CommunityGuidelinesPage"));
const ReviewIncentivesPage = lazy(() => import("@/features/company/pages/ReviewIncentivesPage"));
const ReferralsPage = lazy(() => import("@/features/company/pages/ReferralsPage"));
const ReferralLandingPage = lazy(() => import("@/features/company/components/referrals/pages/ReferralLandingPage"));
const MembershipPage = lazy(() => import("@/features/company/pages/MembershipPage"));
const MyMembershipPage = lazy(() => import("@/features/membership/pages/MyMembershipPage"));


// ── Auth pages ────────────────────────────────────────────────────────────────
const SignIn = lazy(() => import("@/features/auth/pages/SignInPage"));
const SignUp = lazy(() => import("@/features/auth/pages/signUpPage"));
const ForgotPass = lazy(() => import("@/features/auth/pages/forgotPassPage"));
const ResetPassword = lazy(() => import("@/features/auth/pages/resetPasswordPage"));
const Signout = lazy(() => import("@/features/auth/pages/SignoutPage"));

// ── User pages ────────────────────────────────────────────────────────────────
const UserDashboard = lazy(() => import("@/features/users/pages/dashboard"));
const SavedPostsPage = lazy(() => import("@/features/users/pages/SavedPostsPage"));
const LikedPostsPage = lazy(() => import("@/features/users/pages/LikedPostsPage"));
const UserProfileSettings = lazy(() => import("@/features/users/pages/UserProfileSettings"));
const UserMessages = lazy(() => import("@/features/users/pages/UserMessages"));
const ProfilePage = lazy(() => import("@/features/users/pages/ProfilePage"));
const UserActivity = lazy(() => import("@/features/users/pages/UserActivity"));
const UserMilestonesPage = lazy(() => import("@/features/users/pages/UserMilestonesPage"));
const UserReferralsPage = lazy(() => import("@/features/users/pages/UserReferralsPage"));
const UserSettingsPage = lazy(() => import("@/features/users/pages/UserSettingsPage"));
const UserMediaPage = lazy(() => import("@/features/users/pages/UserMediaPage"));
const ClientSettingsPage = lazy(() => import("@/features/clients/pages/ClientSettingsPage"));

// ── Admin pages ───────────────────────────────────────────────────────────────
const AdminDashboard = lazy(() => import("@/features/admin/pages/dashboard"));
const AdminAnalytics = lazy(() => import("@/features/admin/pages/AdminAnalytics"));
const AdminUserManagement = lazy(() => import("@/features/admin/pages/AdminUserManagement"));
const AdminMessages = lazy(() => import("@/features/admin/pages/AdminMessages"));
const AdminSettings = lazy(() => import("@/features/admin/pages/AdminSettings"));
const AdminCreateUserForm = lazy(() => import("@/features/admin/pages/AdminCreateUserForm"));
const AdminNotifications = lazy(() => import("@/features/admin/pages/AdminNotificationsPage"));
const AdminBanners = lazy(() => import("@/features/admin/pages/AdminBannersPage"));
const AdminAdvertisements = lazy(() => import("@/features/admin/pages/AdminAdvertisementsPage"));
const AdminDiscounts = lazy(() => import("@/features/admin/pages/AdminDiscountsPage"));
const AdminEmailUsers = lazy(() => import("@/features/admin/pages/AdminEmailUsersPage"));
const AdminCreditRequests = lazy(() => import("@/features/admin/pages/AdminCreditRequestsPage"));
const AdminContactInquiries = lazy(() => import("@/features/admin/pages/AdminContactInquiriesPage"));
const AdminCreditPackages = lazy(() => import("@/features/admin/pages/AdminCreditPackagesPage"));
const AdminCreditEarnRules = lazy(() => import("@/features/admin/pages/AdminCreditEarnRulesPage"));
const AdminFAQPage = lazy(() => import("@/features/admin/pages/AdminFAQPage"));
const AdminCategoriesPage = lazy(() => import("@/features/admin/pages/AdminCategoriesPage"));
const AdminMilestonesPage = lazy(() => import("@/features/admin/pages/AdminMilestonesPage"));
const AdminReferralsPage = lazy(() => import("@/features/admin/pages/AdminReferralsPage"));
const AdminReportedFlagsPage = lazy(() => import("@/features/admin/pages/AdminReportedFlagsPage"));
const AdminReportedFlagsTimelinePage = lazy(() => import("@/features/admin/pages/AdminReportedFlagsTimelinePage"));
const MyReportsPage = lazy(() => import("@/features/flagging/pages/MyReportsPage"));
const UserNotifications = lazy(() => import("@/features/users/pages/UserNotificationsPage"));
const ClientDashboard = lazy(() => import("@/features/clients/pages/ClientDashboard"));
const ClientProfilePage = lazy(() => import("@/features/clients/pages/ClientProfilePage"));
const ClientCreditsPage = lazy(() => import("@/features/clients/pages/ClientCreditsPage"));
const ClientNotifications = lazy(() => import("@/features/clients/pages/ClientNotificationsPage"));
const MilestonesPage = lazy(() => import("@/features/company/pages/MilestonesPage"));

// ── Shared pages ──────────────────────────────────────────────────────────────
const NotFoundPage = lazy(() => import("@/shared/pages/NotFoundPage"));

// ── Router ────────────────────────────────────────────────────────────────────
const router = createBrowserRouter([
  // ── Public routes — wrapped in MainLayout (Navbar + Footer) ──────────────
  {
    element: <MainLayout />,
    children: [
      { path: "/", element: <Home /> },
      { path: "/category/:categoryName", element: <CategoryPage /> },
      { path: "/locations", element: <LocationsIndexPage /> },
      { path: "/locations/:locationSlug", element: <LocationPage /> },
      { path: "/home", element: <Navigate to="/" replace /> },
      { path: "/post", element: <ProviderOnlyRoute><PostPage /></ProviderOnlyRoute> },
      { path: "/posts/:postId", element: <PostDetail /> },
      { path: "/user/:userId", element: <UserProfileView /> },
      { path: "/user/:userId/:tab", element: <UserProfileView /> },
      { path: "/profile/:username", element: <ProfilePage /> },
      { path: "/profile/:username/:tab", element: <ProfilePage /> },
      { path: "/promote", element: <PromoteAccount /> },
      { path: "/reviews/:userId", element: <ReviewsPage /> },
      { path: "/milestones", element: <MilestonesPage /> },
      { path: "/platform-updates", element: <PlatformUpdates /> },
      { path: "/faq", element: <FAQPage /> },
      {
        path: "/forum",
        element: <ForumLayout />,
        children: [
          { index: true, element: <ForumPage /> },
          { path: "discussions", element: <AllDiscussionsPage /> },
          { path: "categories", element: <ForumCategoriesPage /> },
          { path: "engagement", element: <ForumActivityPage section="engagement" /> },
          { path: "notifications", element: <ForumActivityPage section="notifications" /> },
          { path: "followed", element: <ForumFollowedPage /> },
          { path: "messages", element: <Navigate to="/forum/followed" replace /> },
          { path: "category/:slug", element: <ForumCategoryPage /> },
          { path: "thread/:threadId", element: <ForumThreadPage /> },
          { path: "create", element: <CreateThreadPage /> },
        ],
      },
      { path: "/contact", element: <ContactPage /> },
      { path: "/terms-policy", element: <TermsOfUsePage /> },
      { path: "/privacy-policy", element: <PrivacyPolicy /> },
      { path: "/become-a-client", element: <BecomeAClientPage /> },
      { path: "/become-a-provider", element: <BecomeAProviderPage /> },
      { path: "/credits", element: <CreditsPage /> },
      { path: "/credits/how-it-works", element: <CreditsHowItWorksPage /> },
      { path: "/credits/learn-more", element: <CreditsLearnMorePage /> },
      { path: "/credit-packages", element: <CreditPackagesPage /> },
      { path: "/community-guidelines", element: <CommunityGuidelinesPage /> },
      { path: "/privacy-policy", element: <PrivacyPolicy /> },
      { path: "/terms-of-use", element: <TermsOfUsePage /> },
      { path: "/review-incentives", element: <ReviewIncentivesPage /> },
      { path: "/referrals", element: <ReferralsPage /> },
      { path: "/referral/:referralCode", element: <ReferralLandingPage /> },
      { path: "/membership", element: <MembershipPage /> },
    ],
  },

  // ── Auth routes — wrapped in AuthLayout (centered, no nav) ───────────────
  {
    element: <AuthLayout />,
    children: [
      { path: "/signin", element: <SignIn /> },
      { path: "/signup", element: <SignUp /> },
      { path: "/forgotpass", element: <ForgotPass /> },
      { path: "/reset-password/:token", element: <ResetPassword /> },
      { path: "/signout", element: <Signout /> },
    ],
  },

  // ── User routes — ProtectedRoute → UserLayout ─────────────────────────────
  {
    element: <ProtectedRoute role="user" />,
    children: [
      {
        element: <UserLayout />,
        children: [
          { path: "/user/dashboard", element: <UserDashboard /> },
          { path: "/user/saved-posts", element: <SavedPostsPage /> },
          { path: "/user/profile", element: <UserProfileSettings /> },
          { path: "/user/messages", element: <UserMessages /> },
          { path: "/user/profilepage", element: <ProfilePage /> },
          { path: "/user/profilepage/:tab", element: <ProfilePage /> },
          { path: "/user/activity", element: <UserActivity /> },
          { path: "/user/notifications", element: <UserNotifications /> },
          { path: "/user/liked-posts", element: <LikedPostsPage /> },
          { path: "/user/milestones", element: <UserMilestonesPage /> },
          { path: "/user/credits", element: <ClientCreditsPage /> },
          { path: "/user/membership", element: <MyMembershipPage /> },
          { path: "/user/referrals", element: <UserReferralsPage /> },
          { path: "/user/reports", element: <MyReportsPage /> },
          { path: "/user/settings", element: <UserSettingsPage /> },
          { path: "/user/media", element: <UserMediaPage /> },
        ],
      },
    ],
  },

  // ── Client routes — ProtectedRoute → ClientLayout ────────────────────────
  {
    element: <ProtectedRoute role="user" />,
    children: [
      {
        element: <ClientLayout />,
        children: [
          { path: "/client/dashboard", element: <ClientDashboard /> },
          { path: "/client/liked-posts", element: <LikedPostsPage variant="client" /> },
          { path: "/client/messages", element: <UserMessages /> },
          { path: "/client/profile", element: <ClientProfilePage /> },
          { path: "/client/notifications", element: <ClientNotifications /> },
          { path: "/client/credits", element: <ClientCreditsPage /> },
          { path: "/client/membership", element: <MyMembershipPage /> },
          { path: "/client/milestones", element: <UserMilestonesPage variant="client" /> },
          { path: "/client/reports", element: <MyReportsPage /> },
          { path: "/client/settings", element: <ClientSettingsPage /> }
        ],
      },
    ],
  },

  // ── Admin routes — ProtectedRoute → AdminLayout ───────────────────────────
  {
    element: <ProtectedRoute role="admin" />,
    children: [
      {
        element: <AdminLayout />,
        children: [
          { path: "/admin", element: <AdminDashboard /> },
          { path: "/admin/analytics", element: <AdminAnalytics /> },
          { path: "/admin/users", element: <AdminUserManagement /> },
          { path: "/admin/messages", element: <AdminMessages /> },
          { path: "/admin/settings", element: <AdminSettings /> },
          { path: "/admin/create-user", element: <AdminCreateUserForm /> },
          { path: "/admin/notifications", element: <AdminNotifications /> },
          { path: "/admin/banners", element: <AdminBanners /> },
          { path: "/admin/advertisements", element: <AdminAdvertisements /> },
          { path: "/admin/discounts", element: <AdminDiscounts /> },
          { path: "/admin/email-users", element: <AdminEmailUsers /> },
          { path: "/admin/credit-requests", element: <AdminCreditRequests /> },
          { path: "/admin/contact-inquiries", element: <AdminContactInquiries /> },
          { path: "/admin/credit-packages", element: <AdminCreditPackages /> },
          { path: "/admin/credit-earn-rules", element: <AdminCreditEarnRules /> },
          { path: "/admin/faqs", element: <AdminFAQPage /> },
          { path: "/admin/categories", element: <AdminCategoriesPage /> },
          { path: "/admin/milestones", element: <AdminMilestonesPage /> },
          { path: "/admin/referrals", element: <AdminReferralsPage /> },
          { path: "/admin/reported-flags", element: <AdminReportedFlagsPage /> },
          { path: "/admin/reported-flags-timeline", element: <AdminReportedFlagsTimelinePage /> },
        ],
      },
    ],
  },

  // ── 404 catch-all ─────────────────────────────────────────────────────────
  {
    element: <MainLayout />,
    children: [
      { path: "*", element: <NotFoundPage /> },
    ],
  },
]);


export function AppGate() {
  const serverReady = useServerReady();
  const [emailBannerDismissed, setEmailBannerDismissed] = useState(false);
  const [issueDismissed, setIssueDismissed] = useState(false);
  const [countdown, setCountdown] = useState(80);
  const [emailEnabled, setEmailEnabled] = useState(true);

  // Fetch email enabled state from public settings (no auth needed)
  useEffect(() => {
    fetch('/api/public/settings/flags')
      .then(r => r.json())
      .then(d => setEmailEnabled(d.emailEnabled !== false))
      .catch(() => setEmailEnabled(true));
  }, [serverReady]);

  // Block right-click context menu on all images to prevent
  // browser "Search image / Save image" options.
  useEffect(() => {
    const block = (e) => {
      if (e.target.tagName === 'IMG') e.preventDefault();
    };
    document.addEventListener('contextmenu', block);
    return () => document.removeEventListener('contextmenu', block);
  }, []);

  // Admin can permanently suppress the server-issue banner via localStorage
  const [issueDisabled] = useState(
    () => localStorage.getItem('mm_server_issue_disabled') === 'true'
  );

  useEffect(() => {
    const stop = startAnalyticsTracking();
    return () => stop();
  }, []);

  useEffect(() => {
    if (serverReady) return;
    if (countdown <= 0) return;
    const t = setTimeout(() => setCountdown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [serverReady, countdown]);

  // Server-issue: countdown expired but server still not ready
  const showServerIssue =
    !serverReady && countdown <= 0 && !issueDisabled && !issueDismissed;


  return (
    <>
      {/* ── Server issue banner (fires after 80s with no response) ── */}
      {showServerIssue && (
        <div className="border-b border-red-700 bg-red-950 px-4 py-3 text-red-100 shadow-sm">
          <div className="mx-auto flex max-w-6xl items-start justify-between gap-3 text-sm">
            <div className="flex flex-col gap-1 pr-2">
              <p className="font-semibold">⚠️ Server issue detected</p>
              <p className="text-red-300 text-xs">
                The server has not responded after 80 seconds. We may be experiencing an outage.
                Some platform features — including login, posts, and messaging — may be unavailable.
                Please try refreshing or check back shortly.
              </p>
            </div>
            <div className="flex flex-col gap-1 shrink-0">
              <button
                type="button"
                onClick={() => setIssueDismissed(true)}
                aria-label="Dismiss"
                className="rounded p-1 text-red-300 transition hover:bg-red-800"
              >
                <X size={16} />
              </button>
              <button
                type="button"
                onClick={() => {
                  localStorage.setItem('mm_server_issue_disabled', 'true');
                  setIssueDismissed(true);
                }}
                className="text-[10px] text-red-500 hover:text-red-300 transition whitespace-nowrap"
                title="Disable this warning permanently (admin only)"
              >
                Don't show
              </button>
            </div>
          </div>
        </div>
      )}
      {serverReady && !emailEnabled && !emailBannerDismissed && (
        <div className="border-b border-red-500 bg-gradient-to-r from-red-50 to-red-100 px-4 py-3 text-red-950 shadow-sm">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 text-sm">
            <p className="pr-2">
              <strong>Note:</strong> Email functionality is temporarily paused due to a security incident. No user data has been impacted.
              During this time, users will not receive automated emails such as welcome messages, password reset emails, or platform updates. We are actively working on restoring email services and implementing additional security measures to help prevent this from happening again.
            </p>
            <button
              type="button"
              onClick={() => setEmailBannerDismissed(true)}
              aria-label="Dismiss notice"
              className="shrink-0 rounded p-1 text-red-900 transition hover:bg-red-200"
            >
              <X size={18} />
            </button>
          </div>
        </div>
      )}
      <Toaster position="top-right" toastOptions={{ duration: 6000 }} />
      {serverReady ? (
        <Suspense fallback={<BrandLoader fullScreen delay size="lg" />}>
          <RouterProvider router={router} />
        </Suspense>
      ) : (
        <ServerWarmupScreen />
      )}
    </>
  );
}

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <UserProvider>
      <MembershipProvider>
        <DevMessageProvider>
          <ServerReadyProvider>
            <AppGate />
          </ServerReadyProvider>
        </DevMessageProvider>
      </MembershipProvider>
    </UserProvider>
  </StrictMode>
);