import { NavLink, useNavigate } from 'react-router-dom';
import {
  Home,
  Users,
  BarChart2,
  Settings,
  Mail,
  UserPlus,
  LogOut,
  ArrowLeftCircle,
  Crown,
  Megaphone,
  Percent,
  Bell,
  MailCheck,
  Coins,
  HelpCircle,
  Tag,
  PersonStanding,
  ChartArea,
  BookPlus,
  Flag,
  Inbox,
  Image,
} from 'lucide-react';
import { useUser } from '@/context/useUser';

const ADMIN_NAV = [
  { to: '/admin',                 label: 'Dashboard',    icon: Home,      end: true },
  { to: '/admin/analytics',       label: 'Analytics',    icon: BarChart2 },
  { to: '/admin/banners',         label: 'Banners',      icon: Megaphone },
  { to: '/admin/advertisements', label: 'Advertisements', icon: Image },
  { to: '/admin/categories',      label: 'Categories',      icon: Tag },
  { to: '/admin/contact-inquiries', label: 'Contact Inquiries', icon: Inbox },
  { to: '/admin/credit-requests', label: 'Credit Requests', icon: Coins },
  { to: '/admin/credit-packages', label: 'Credit Packages', icon: Coins },
  { to: '/admin/credit-earn-rules', label: 'Earn Rules', icon: Coins },
  { to: '/admin/create-user',     label: 'Create Users', icon: UserPlus },
  { to: '/admin/discounts',       label: 'Discounts',    icon: Percent },
  { to: '/admin/email-users',     label: 'Email Users',     icon: MailCheck },
  { to: '/admin/faqs',            label: 'FAQ',             icon: HelpCircle },
  { to: '/admin/milestones', label: 'Milestones', icon: BookPlus },
  { to: '/admin/messages',        label: 'Messages',     icon: Mail },
  { to: '/admin/notifications',   label: 'Notifications',icon: Bell },
  { to: '/admin/reported-flags', label: 'Reported Flags', icon: Flag },
  { to: '/admin/reported-flags-timeline', label: 'Reported Flags Timeline', icon: Flag },
  { to: '/admin/referrals',       label: 'Referral Analytics',    icon: PersonStanding },
  { to: '/admin/shared-link-analytics', label: 'Shared Link Analytics', icon: ChartArea },
  { to: '/admin/settings',        label: 'Settings',        icon: Settings },
  { to: '/admin/users',           label: 'User Mgmt',    icon: Users },
];

export default function AdminSidebar({
  isOpen,
  onClose,
  unreadMessages = 0,
  pendingCreditRequests = 0,
  newContactInquiries = 0,
}) {
  const navigate = useNavigate();
  const { user } = useUser();

  const profilePicSrc =
    localStorage.getItem('profilePicture') ||
    user?.profilePic ||
    '';

  const handleLogout = () => {
    // The /signout flow calls the shared logout so the navbar updates instantly.
    navigate('/signout');
  };

  return (
    <>
      {/* Mobile Backdrop */}
      {isOpen && (
        <div
          onClick={onClose}
          className="
            fixed inset-0 z-40
            bg-black/60
            backdrop-blur-sm
            lg:hidden
          "
        />
      )}

      <aside
        className={`
          fixed top-0 left-0 z-50
          h-screen h-dvh
          w-[280px]
          bg-neutral-950
          border-r border-neutral-800
          flex flex-col
          px-4 py-6

          transition-transform
          duration-300

          ${isOpen ? 'translate-x-0' : '-translate-x-full'}
          lg:translate-x-0
        `}
      >
        {/* Header */}
        <div className="mb-8">
          <div className="flex items-center gap-3">
            {profilePicSrc ? (
              <img
                src={profilePicSrc}
                alt="Admin"
                className="
                  h-12 w-12
                  rounded-2xl
                  object-cover
                  border border-neutral-800
                "
              />
            ) : (
              <div
                className="
                  h-12 w-12
                  rounded-2xl
                  bg-neutral-900
                  border border-neutral-800
                "
              />
            )}

            <div>
              <h2 className="text-white font-semibold">
                TopEscortNetwork
              </h2>

              <p className="text-xs text-neutral-500">
                Admin Control Center
              </p>
            </div>
          </div>
        </div>

        {/* Navigation + Promo Card — scrollable so footer always stays visible */}
        <div className="flex-1 overflow-y-auto min-h-0 space-y-2 pr-0.5">
        <nav className="space-y-2">
          {ADMIN_NAV.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              onClick={onClose}
              className={({ isActive }) =>
                `
                  group
                  flex items-center
                  gap-3
                  px-4 py-3
                  rounded-xl

                  transition-all
                  duration-200

                  ${
                    isActive
                      ? `
                        bg-neutral-900
                        border border-neutral-800
                        text-white
                      `
                      : `
                        text-neutral-400
                        hover:text-white
                        hover:bg-neutral-900/60
                      `
                  }
                `
              }
            >
              <Icon
                size={18}
                className="shrink-0"
              />

              <span className="text-sm font-medium">
                {label}
              </span>

              {label === 'Credit Requests' &&
                pendingCreditRequests > 0 && (
                  <span
                    className="
                      ml-auto
                      min-w-[22px]
                      h-[22px]
                      px-1

                      rounded-full
                      bg-amber-500
                      text-black
                      text-xs
                      font-semibold

                      flex items-center
                      justify-center
                    "
                    aria-label={`${pendingCreditRequests} pending credit requests`}
                  >
                    {pendingCreditRequests}
                  </span>
                )}

              {label === 'Contact Inquiries' &&
                newContactInquiries > 0 && (
                  <span
                    className="ml-auto min-w-[22px] h-[22px] px-1 rounded-full bg-sky-500 text-black text-xs font-semibold flex items-center justify-center"
                    aria-label={`${newContactInquiries} new contact inquiries`}
                  >
                    {newContactInquiries}
                  </span>
                )}

              {label === 'Messages' &&
                unreadMessages > 0 && (
                  <span
                    className="
                      ml-auto
                      min-w-[22px]
                      h-[22px]

                      rounded-full
                      bg-rose-500
                      text-white
                      text-xs

                      flex items-center
                      justify-center
                    "
                  >
                    {unreadMessages}
                  </span>
                )}
            </NavLink>
          ))}
        </nav>

        {/* Promotion Card */}
        <div className="mt-8">
          <div
            className="
              rounded-3xl
              border border-neutral-800
              bg-neutral-900
              p-5
            "
          >
            <div className="flex items-center gap-2 mb-3">
              <Crown
                size={18}
                className="text-amber-400"
              />

              <span className="text-white font-medium">
                Promotion Center
              </span>
            </div>

            <p className="text-sm text-neutral-400 leading-relaxed">
              Manage featured listings,
              homepage visibility,
              and provider promotion tools.
            </p>

            <button
              type="button"
              className="
                mt-4
                w-full

                rounded-xl
                border border-neutral-700

                bg-neutral-800
                text-white

                px-4 py-2.5
                text-sm

                hover:bg-neutral-700
                transition-colors
              "
            >
              Open Promotions
            </button>
          </div>
        </div>
        </div>{/* end scrollable middle */}

        {/* Footer */}
        <div className="pt-4 space-y-2 border-t border-neutral-800 mt-2">
          <button
            onClick={() => navigate('/')}
            className="
              w-full
              flex items-center
              gap-3

              px-4 py-3
              rounded-xl

              text-neutral-400
              hover:text-white
              hover:bg-neutral-900

              transition-all
            "
          >
            <ArrowLeftCircle size={18} />
            <span>Go To Site</span>
          </button>

          <button
            onClick={handleLogout}
            className="
              w-full
              flex items-center
              gap-3

              px-4 py-3
              rounded-xl

              text-red-400
              hover:bg-red-500/10

              transition-all
            "
          >
            <LogOut size={18} />
            <span>Logout</span>
          </button>
        </div>
      </aside>
    </>
  );
}