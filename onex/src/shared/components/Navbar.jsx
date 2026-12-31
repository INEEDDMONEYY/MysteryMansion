import { useEffect, useState } from "react";
import { useNavigate } from "react-router";
import { Link, useLocation } from "react-router-dom";
import Logo from "@/assets/logos/ten-logo-white.jpg";
import { FEATURE_FLAGS } from "@/config/featureFlags.js";
import { useUser } from "@/context/useUser";
import api from "@/shared/utils/api";
import {
  Home,
  User,
  FileUser,
  Flame,
  CircleUser,
  Bell,
  MessageCircle,
  CirclePlus,
  CreditCard,
  BarChart3,
  HandCoins,
  ScrollText,
  Search,
  Rocket,
  WalletCards,
  Cloud,
  Twitter,
  Instagram,
} from "lucide-react";

export default function Navbar() {
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useUser();

  const isAdmin = user?.role === "admin";
  const isProvider =
    user?.role === "user" && user?.accountType === "provider";
  const isClient =
    user?.role === "user" && user?.accountType === "client";

  const profileName = user
    ? user.username || user.displayName || user.name || "Profile"
    : "Sign In";

  // Only ever show a picture for the signed-in user — never a cached one.
  const profilePic = user
    ? user.profilePic ||
      user.profilePicture ||
      (isAdmin ? localStorage.getItem("profilePicture") : "") ||
      ""
    : "";

  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [unreadMessages, setUnreadMessages] = useState(0);

  // Poll unread counts for the role-linked bottom-nav badges (logged-out users skip this).
  useEffect(() => {
    if (!user?._id) {
      setUnreadNotifications(0);
      setUnreadMessages(0);
      return;
    }

    let active = true;
    const notificationsEndpoint = isAdmin
      ? "/notifications"
      : "/notifications/user";

    const fetchCounts = async () => {
      const [notifResult, messagesResult] = await Promise.allSettled([
        api.get(notificationsEndpoint),
        api.get("/messages/unread/count"),
      ]);

      if (!active) return;

      setUnreadNotifications(
        notifResult.status === "fulfilled"
          ? Number(notifResult.value.data?.unreadCount) || 0
          : 0
      );

      setUnreadMessages(
        messagesResult.status === "fulfilled"
          ? Number(messagesResult.value.data?.unreadCount) || 0
          : 0
      );
    };

    fetchCounts();

    const id = setInterval(fetchCounts, 30_000);

    return () => {
      active = false;
      clearInterval(id);
    };
  }, [user?._id, isAdmin]);

  const handleProfileClick = () => {
    const { role, accountType } = user || {};

    if (role === "admin") return navigate("/admin");

    if (role === "user") {
      return navigate(
        accountType === "client"
          ? "/client/dashboard"
          : "/user/dashboard"
      );
    }

    navigate("/signin");
  };

  // Bottom bar items for mobile; desktop keeps the inline header links below.
  let mobileNavItems;

  if (isAdmin) {
    mobileNavItems = [
      {
        key: "home",
        label: "Home",
        icon: Home,
        to: "/",
        match: (p) => p === "/",
      },
      {
        key: "analytics",
        label: "Analytics",
        icon: BarChart3,
        to: "/admin/analytics",
      },
      {
        key: "notifications",
        label: "Notifications",
        icon: Bell,
        to: "/admin/notifications",
        badge: unreadNotifications,
      },
      {
        key: "messages",
        label: "Messages",
        icon: MessageCircle,
        to: "/admin/messages",
        badge: unreadMessages,
      },
      {
        key: "profile",
        label: profileName,
        icon: CircleUser,
        onClick: handleProfileClick,
        match: (p) =>
          p.startsWith("/admin") &&
          !p.startsWith("/admin/analytics") &&
          !p.startsWith("/admin/notifications") &&
          !p.startsWith("/admin/messages"),
      },
    ];
  } else if (isProvider) {
    mobileNavItems = [
      {
        key: "home",
        label: "Home",
        icon: Home,
        to: "/",
        match: (p) => p === "/",
      },
      {
        key: "notifications",
        label: "Notifications",
        icon: Bell,
        to: "/user/notifications",
        badge: unreadNotifications,
      },
      {
        key: "post",
        label: "Post",
        icon: CirclePlus,
        to: "/post",
        center: true,
      },
      {
        key: "messages",
        label: "Messages",
        icon: MessageCircle,
        to: "/user/messages",
        badge: unreadMessages,
      },
      {
        key: "profile",
        label: profileName,
        icon: CircleUser,
        onClick: handleProfileClick,
        match: (p) =>
          p.startsWith("/user") &&
          !p.startsWith("/user/notifications") &&
          !p.startsWith("/user/messages"),
      },
    ];
  } else if (isClient) {
    mobileNavItems = [
      {
        key: "home",
        label: "Home",
        icon: Home,
        to: "/",
        match: (p) => p === "/",
      },
      {
        key: "notifications",
        label: "Notifications",
        icon: Bell,
        to: "/client/notifications",
        badge: unreadNotifications,
      },
      {
        key: "messages",
        label: "Messages",
        icon: MessageCircle,
        to: "/client/messages",
        badge: unreadMessages,
      },
      {
        key: "Forums",
        label: "Forums",
        icon: CreditCard,
        to: "/forum",
      },
      {
        key: "profile",
        label: profileName,
        icon: CircleUser,
        onClick: handleProfileClick,
        match: (p) =>
          p.startsWith("/client") &&
          !p.startsWith("/client/notifications") &&
          !p.startsWith("/client/messages") &&
          !p.startsWith("/client/forum"),
      },
    ];
  } else {
    mobileNavItems = [
      {
        key: "home",
        label: "Home",
        icon: Home,
        to: "/",
        match: (p) => p === "/",
      },
      {
        key: "credits",
        label: "Credits",
        icon: HandCoins,
        to: "/credits/how-it-works",
      },
      {
        key: "Forum",
        label: "Forum",
        icon: ScrollText,
        to: "/forum",
      },
      FEATURE_FLAGS.ENABLE_PROMOTE_ACCOUNT_NAV && {
        key: "locations",
        label: "Locations",
        icon: Search,
        to: "/locations",
      },
      {
        key: "profile",
        label: profileName,
        icon: CircleUser,
        onClick: handleProfileClick,
        match: (p) =>
          p.startsWith("/admin") ||
          p.startsWith("/user") ||
          p.startsWith("/client"),
      },
    ].filter(Boolean);
  }

  return (
    <header className="bg-black text-white flex justify-between items-center px-4 py-3 w-full shadow-md">
      {/* Logo */}
      <Link to="/home" className="flex min-w-0 items-center">
        <img
          src={Logo}
          alt="TopEscortNetwork logo"
          className="h-8 w-auto shrink-0"
        />
      </Link>

      <nav className="ml-auto flex items-center gap-2 sm:gap-3 md:hidden" aria-label="Social media">
        <a
          href="https://bsky.app/profile/topescortnetwork.bsky.social"
          target="_blank"
          rel="noopener noreferrer"
          aria-label="TopEscortNetwork on Bluesky"
          title="Bluesky"
          className="flex items-center gap-1 text-[10px] text-neutral-300 transition-colors hover:text-sky-400"
        >
          <Cloud size={16} />
          <span>Bluesky</span>
        </a>
        <a
          href="https://x.com/TopEscortNW"
          target="_blank"
          rel="noopener noreferrer"
          aria-label="TopEscortNetwork on X"
          title="X"
          className="flex items-center gap-1 text-[10px] text-neutral-300 transition-colors hover:text-white"
        >
          <Twitter size={16} />
          <span>X</span>
        </a>
        <a
          href="https://www.instagram.com/topescortnetwork/"
          target="_blank"
          rel="noopener noreferrer"
          aria-label="TopEscortNetwork on Instagram"
          title="Instagram"
          className="flex items-center gap-1 text-[10px] text-neutral-300 transition-colors hover:text-pink-400"
        >
          <Instagram size={16} />
          <span>Instagram</span>
        </a>
      </nav>

      {/* Navigation Links (desktop) */}
      <nav className="nav-items hidden md:flex gap-5 items-center">
        <Link
          to="/signup"
          className="flex items-center gap-1 hover:text-pink-400"
        >
          <FileUser size={18} />
          Sign Up
        </Link>

        <Link
          to="/membership"
          className="flex items-center gap-1 hover:text-pink-400"
        >
          <Flame size={18} />
          Membership
        </Link>

        <Link
          to="/forum"
          className="flex items-center gap-1 hover:text-pink-400"
        >
          <ScrollText size={18} />
          Forums
        </Link>

        <Link
          to="/credit-packages"
          className="flex items-center gap-1 hover:text-pink-400"
        >
          <HandCoins size={18} />
          Credits
        </Link>

        {/* FEATURE FLAG APPLIED HERE */}
        {FEATURE_FLAGS.ENABLE_PROMOTE_ACCOUNT_NAV && (
          <Link
            to="/locations"
            className="flex items-center gap-1 hover:text-pink-400"
          >
            <Search size={18} />
            Browse By Location
          </Link>
        )}

        <button
          type="button"
          onClick={handleProfileClick}
          className="flex max-w-48 items-center gap-2 hover:text-pink-400"
        >
          {profilePic ? (
            <img
              src={profilePic}
              alt={profileName}
              className="h-8 w-8 shrink-0 rounded-full border border-white/30 object-cover"
            />
          ) : (
            <CircleUser size={20} className="shrink-0" />
          )}

          <span className="truncate text-sm font-medium">
            {profileName}
          </span>
        </button>
      </nav>

      {/* Floating bottom navigation (mobile only) */}
      <nav className="md:hidden fixed inset-x-0 bottom-0 z-50">
        <ul
          className={`grid items-center bg-gradient-to-r from-white to-pink-200 shadow-lg px-2 pt-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))] ${
            { 4: "grid-cols-4", 5: "grid-cols-5" }[
              mobileNavItems.length
            ] || "grid-cols-5"
          }`}
        >
          {mobileNavItems.map(
            ({
              key,
              label,
              icon: Icon,
              to,
              onClick,
              match,
              center,
              badge,
            }) => {
              const active = match
                ? match(location.pathname)
                : location.pathname === to;

              const elevated = center || active;
              const isProfile = key === "profile";

              const badgeLabel =
                badge > 0 ? (badge > 9 ? "9+" : badge) : null;

              const itemBody = (
                <>
                  {elevated ? (
                    <span
                      className={`absolute -top-8 flex h-14 w-14 items-center justify-center rounded-full text-white shadow-lg ring-4 ring-white ${
                        center
                          ? "bg-gradient-to-br from-pink-500 to-fuchsia-600"
                          : "bg-pink-500"
                      }`}
                    >
                      {isProfile && profilePic ? (
                        <img
                          src={profilePic}
                          alt={profileName}
                          className="h-12 w-12 rounded-full border-2 border-white object-cover"
                        />
                      ) : (
                        <Icon size={22} />
                      )}

                      {badgeLabel && (
                        <span className="absolute -top-1 -right-1 h-4 min-w-[16px] px-0.5 flex items-center justify-center rounded-full bg-red-500 text-[10px] font-bold text-white leading-none ring-2 ring-white">
                          {badgeLabel}
                        </span>
                      )}
                    </span>
                  ) : (
                    <span className="relative inline-flex">
                      {isProfile && profilePic ? (
                        <img
                          src={profilePic}
                          alt={profileName}
                          className="h-[18px] w-[18px] rounded-full object-cover ring-1 ring-neutral-300"
                        />
                      ) : (
                        <Icon
                          size={18}
                          className="text-neutral-500"
                        />
                      )}

                      {badgeLabel && (
                        <span className="absolute -top-1.5 -right-2 h-4 min-w-[16px] px-0.5 flex items-center justify-center rounded-full bg-red-500 text-[10px] font-bold text-white leading-none">
                          {badgeLabel}
                        </span>
                      )}
                    </span>
                  )}

                  <span
                    title={label}
                    className={`mt-1 max-w-full truncate px-1 text-[11px] ${
                      elevated
                        ? "font-semibold text-black"
                        : "text-neutral-500"
                    }`}
                  >
                    {label}
                  </span>
                </>
              );

              const itemClass =
                "relative flex h-14 w-full flex-col items-center justify-end gap-0";

              return (
                <li key={key}>
                  {to ? (
                    <Link to={to} className={itemClass}>
                      {itemBody}
                    </Link>
                  ) : (
                    <button
                      type="button"
                      onClick={onClick}
                      className={itemClass}
                    >
                      {itemBody}
                    </button>
                  )}
                </li>
              );
            }
          )}
        </ul>
      </nav>
    </header>
  );
}