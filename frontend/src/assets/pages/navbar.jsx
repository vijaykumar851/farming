import { useEffect, useRef, useState } from 'react'
import {
  ChevronDown,
  Factory,
  LandPlot,
  LayoutDashboard,
  Search,
  ShoppingBasket,
  Tractor,
  UsersRound,
} from 'lucide-react'
import logo from '../images/Logo.png'
import { getUserVendorTypes, getVendorDestination } from './common/vendorTypes.js'
import { getUserHomePath } from './common/userHomePath.js'
import { logoutUser } from '../../services/authSession.js'
import { notificationMessageApi } from '../../services/api.js'
import {
  getNotificationUserKeys,
  isNotificationForUser,
  isUserFacingNotification,
} from '../../services/notificationRecipients.js'

function getApiItems(response) {
  if (Array.isArray(response?.data)) return response.data
  return Array.isArray(response) ? response : []
}

const navigationItems = [
  { label: 'Home', path: '/' },
  { label: 'Schemes', path: '/schemes' },
  { label: 'About Us', path: '/about' },
]
const businessItems = [
  {
    label: 'Landlord',
    description: 'Farmland leasing and tenant farmer management',
    path: '/landlord',
    icon: LandPlot,
    links: [],
  },
  {
    label: 'Tenant Farmer',
    description: 'Find farmland and manage your lease applications',
    path: '/tenant-farmer',
    icon: UsersRound,
    links: [],
  },
  {
    label: 'Agriculture Help',
    description: 'Browse farming information and local farm listings',
    path: '/results?source=agriculture-help',
    icon: Search,
    links: [],
  },
  {
    label: 'Sell Crop',
    description: 'List produce, compare quintal prices, and reach buyers',
    path: '/sellcrop',
    icon: ShoppingBasket,
    links: [],
  },
  {
    label: 'Agri-Inputs & Equipment Rentals',
    description: 'Post machinery, storage, and value-addition services',
    path: '/farmermachine',
    icon: Tractor,
    links: [],
  },
]
const languages = [
  { value: 'English', label: 'English' },
  { value: 'Telugu', label: 'తెలుగు' },
  { value: 'Hindi', label: 'हिन्दी' },
  { value: 'Tamil', label: 'தமிழ்' },
  { value: 'Kannada', label: 'ಕನ್ನಡ' },
]

function Navbar({ activePage, authReady, user }) {
  const [language, setLanguage] = useState('English')
  const [unreadNotificationCount, setUnreadNotificationCount] = useState(0)
  const [isProfileMenuOpen, setIsProfileMenuOpen] = useState(false)
  const [isBusinessMenuOpen, setIsBusinessMenuOpen] = useState(false)
  const profileMenuRef = useRef(null)
  const businessMenuRef = useRef(null)
  const profileName = user?.fullName || user?.name || (user?.mobile ? `+91 ${user.mobile}` : 'My profile')
  const vendorTypes = getUserVendorTypes(user)
  const homePath = vendorTypes.some(
    (vendorType) => getVendorDestination(vendorType) === activePage,
  )
    ? activePage
    : getUserHomePath(user)
  const activeVendorType =
    vendorTypes.find((vendorType) => getVendorDestination(vendorType) === activePage) ||
    user?.vendorType ||
    ''
  const isAgentUser =
    typeof user?.role === 'string' && user.role.trim().toLowerCase() === 'agent'
  const visibleUnreadNotificationCount = activePage === '/notifications'
    ? 0
    : unreadNotificationCount

  function navigateWithinApp(path) {
    const destination = new URL(path, window.location.href)

    if (destination.origin !== window.location.origin) {
      window.location.assign(destination.href)
      return
    }

    const nextUrl = `${destination.pathname}${destination.search}${destination.hash}`
    const currentUrl = `${window.location.pathname}${window.location.search}${window.location.hash}`

    if (nextUrl === currentUrl) return

    window.history.pushState({}, '', nextUrl)
    window.dispatchEvent(new PopStateEvent('popstate'))
  }

  useEffect(() => {
    function resetUnreadNotificationCount() {
      setUnreadNotificationCount(0)
    }

    window.addEventListener('raithanna-auth-change', resetUnreadNotificationCount)
    return () => {
      window.removeEventListener('raithanna-auth-change', resetUnreadNotificationCount)
    }
  }, [])

  useEffect(() => {
    let active = true
    let latestRequest = 0
    async function refreshUnreadNotifications() {
      if (activePage === '/notifications') return

      const requestNumber = ++latestRequest
      const userKeys = getNotificationUserKeys(user)

      if (userKeys.length === 0) {
        setUnreadNotificationCount(0)
        return
      }

      try {
        const responses = await Promise.all(
          userKeys.map((key) => notificationMessageApi.getNotifications(key, user?.role)),
        )
        const notificationsById = new Map()
        responses.flatMap(getApiItems).forEach((notification) => {
          if (
            notification?.id &&
            isNotificationForUser(notification, user) &&
            isUserFacingNotification(notification)
          ) {
            notificationsById.set(String(notification.id), notification)
          }
        })

        if (active && requestNumber === latestRequest) {
          const unreadCount = [...notificationsById.values()].filter(
            (notification) => !notification.isRead,
          ).length
          setUnreadNotificationCount(unreadCount)
        }
      } catch (error) {
        console.error('Could not load the unread notification count.', error)
      }
    }

    if (activePage !== '/notifications') {
      refreshUnreadNotifications()
      const refreshInterval = window.setInterval(refreshUnreadNotifications, 5000)
      window.addEventListener('focus', refreshUnreadNotifications)
      window.addEventListener('raithanna-notifications-updated', refreshUnreadNotifications)
      return () => {
        active = false
        window.clearInterval(refreshInterval)
        window.removeEventListener('focus', refreshUnreadNotifications)
        window.removeEventListener('raithanna-notifications-updated', refreshUnreadNotifications)
      }
    }

    return () => {
      active = false
    }
  }, [activePage, user])

  useEffect(() => {
    if (!isProfileMenuOpen) return undefined

    function handlePointerDown(event) {
      if (!profileMenuRef.current?.contains(event.target)) {
        setIsProfileMenuOpen(false)
      }
    }

    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        setIsProfileMenuOpen(false)
      }
    }

    document.addEventListener('pointerdown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)

    return () => {
      document.removeEventListener('pointerdown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [isProfileMenuOpen])

  useEffect(() => {
    if (!isBusinessMenuOpen) return undefined

    function handlePointerDown(event) {
      if (!businessMenuRef.current?.contains(event.target)) {
        setIsBusinessMenuOpen(false)
      }
    }

    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        setIsBusinessMenuOpen(false)
      }
    }

    document.addEventListener('pointerdown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)

    return () => {
      document.removeEventListener('pointerdown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [isBusinessMenuOpen])

  function handleLogout() {
    logoutUser().finally(() => {
      navigateWithinApp('/')
    })
  }

  return (
    <header className="fixed inset-x-0 top-0 z-50 w-full border-b border-[#dfe5df] bg-white shadow-[0_1px_5px_rgb(21_48_30_/_8%)]">
      <div className={`grid min-h-[76px] w-full items-center px-5 max-[760px]:flex max-[760px]:min-h-[68px] max-[760px]:flex-wrap max-[760px]:gap-x-[18px] max-[760px]:gap-y-0 max-[760px]:px-[14px] max-[760px]:py-2 max-[380px]:gap-x-2 max-[380px]:px-[10px] ${
        isAgentUser
          ? 'grid-cols-[auto_minmax(0,1fr)_auto] gap-6'
          : 'grid-cols-[1fr_auto_1fr] gap-[30px]'
      }`}>
        <a
          className="flex items-center justify-self-start max-[760px]:basis-[155px] max-[380px]:basis-[125px]"
          href={homePath}
          aria-label="Raithanna home"
        >
          <img
            className="block h-[68px] w-[220px] object-contain max-[760px]:h-[52px] max-[760px]:w-[155px] max-[380px]:w-[125px]"
            src={logo}
            alt="Raithanna"
          />
        </a>

        <nav
          className={`flex h-full items-center gap-[clamp(18px,2.5vw,36px)] ${
            isAgentUser
              ? 'w-full justify-self-stretch justify-start'
              : 'justify-self-center justify-center'
          } max-[760px]:order-1 max-[760px]:min-h-[42px] max-[760px]:w-full max-[760px]:justify-between max-[760px]:gap-[14px] max-[760px]:overflow-x-auto`}
          aria-label="Main navigation"
        >
          {isAgentUser && (
            <form
              action="/results"
              className="flex h-10 w-full max-w-[450px] items-center rounded-full border border-[#edf0f7] bg-white px-3 shadow-[0_3px_8px_rgba(54,85,154,0.12)] transition focus-within:border-[#c5d2f2] focus-within:ring-2 focus-within:ring-[#829fe8]/20"
              method="get"
              role="search"
            >
              <label className="sr-only" htmlFor="agent-farming-search">
                Search farm listings by farming type
              </label>
              <button
                aria-label="Search farm listings"
                className="mr-2 inline-flex h-8 w-8 shrink-0 items-center justify-center text-[#737b8a] transition-colors hover:text-[#2e7950] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2e7950]"
                type="submit"
              >
                <Search aria-hidden="true" className="h-5 w-5" />
              </button>
              <input
                autoComplete="off"
                className="h-full min-w-0 flex-1 bg-transparent text-sm text-[#26352a] outline-none"
                id="agent-farming-search"
                name="farmingType"
                required
                type="search"
              />
            </form>
          )}
          {!isAgentUser && navigationItems.map((item) => {
            const path = item.label === 'Home' ? homePath : item.path

            return (
              <a
                className={`relative flex h-full items-center whitespace-nowrap text-[15px] font-medium text-[#26352a] no-underline transition-all duration-200 ease-out hover:-translate-y-0.5 hover:text-[#267444] after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:origin-left after:scale-x-0 after:bg-[#39895b] after:transition-transform after:duration-200 after:content-[""] hover:after:scale-x-100 max-[760px]:min-h-[42px] max-[760px]:text-[13px] ${
                activePage === path
                  ? 'text-[#267444] after:scale-x-100'
                  : ''
              }`}
                href={path}
                key={item.path}
                aria-current={activePage === path ? 'page' : undefined}
              >
                {item.path === '/about' && user ? 'Contact Person' : item.label}
              </a>
            )
          })}
          {!isAgentUser && user?.role === 'Farmer' && (
            <>
              <div className="relative flex h-full shrink-0 items-center" ref={businessMenuRef}>
                <button
                  aria-controls="business-menu"
                  aria-expanded={isBusinessMenuOpen}
                  aria-haspopup="menu"
                  className={`flex h-10 shrink-0 cursor-pointer items-center gap-2 whitespace-nowrap rounded-lg border px-3 text-sm font-semibold transition duration-200 hover:-translate-y-0.5 hover:shadow-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2e7950] max-[760px]:min-h-[42px] max-[760px]:px-2 max-[760px]:text-[13px] ${
                    isBusinessMenuOpen
                      ? 'border-[#b9d9c1] bg-[#eff8ef] text-[#267444]'
                      : 'border-transparent bg-transparent text-[#26352a] hover:border-[#d6dfd7] hover:bg-[#f1f7f2] hover:text-[#267444]'
                  }`}
                  onClick={() => setIsBusinessMenuOpen((isOpen) => !isOpen)}
                  type="button"
                >
                  <Factory aria-hidden="true" className="h-[17px] w-[17px]" />
                  My Business
                  <ChevronDown
                    aria-hidden="true"
                    className={`h-3.5 w-3.5 transition-transform ${isBusinessMenuOpen ? 'rotate-180' : ''}`}
                  />
                </button>
                {isBusinessMenuOpen && (
                  <div
                    className="absolute right-0 top-full z-[60] mt-2 w-[min(24rem,calc(100vw-2rem))] overflow-hidden rounded-xl border border-[#dfe5df] bg-white p-2 shadow-xl max-[760px]:fixed max-[760px]:left-3 max-[760px]:right-3 max-[760px]:top-[110px] max-[760px]:mt-0 max-[760px]:w-auto"
                    id="business-menu"
                    role="menu"
                  >
                    {businessItems.map(({ label, description, path, icon: Icon, links }) => (
                      <section
                        className="border-b border-[#edf1ed] py-1.5 last:border-0"
                        key={label}
                      >
                        <a
                          className="flex items-start gap-3 rounded-lg px-2.5 py-2 text-[#26352a] no-underline transition hover:bg-[#f1f7f2] focus-visible:outline-2 focus-visible:outline-[#2e7950]"
                          href={path}
                          onClick={() => setIsBusinessMenuOpen(false)}
                          role="menuitem"
                        >
                          <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#edf7ef] text-[#267444]">
                            <Icon aria-hidden="true" className="h-[18px] w-[18px]" />
                          </span>
                          <span className="min-w-0">
                            <span className="block text-sm font-semibold">{label}</span>
                            <span className="mt-0.5 block text-xs leading-5 text-[#68766c]">
                              {description}
                            </span>
                          </span>
                        </a>
                        {links.length > 0 && (
                          <div className="ml-[3.55rem] flex flex-wrap gap-x-3 gap-y-1 px-2.5 pb-1">
                            {links.map((link) => (
                              <a
                                className="text-xs font-medium text-[#39895b] no-underline hover:text-[#185c32] hover:underline focus-visible:outline-2 focus-visible:outline-[#2e7950]"
                                href={link.path}
                                key={link.path}
                                onClick={() => setIsBusinessMenuOpen(false)}
                                role="menuitem"
                              >
                                {link.label}
                              </a>
                            ))}
                          </div>
                        )}
                      </section>
                    ))}
                    <a
                      className="mt-2 flex items-center gap-2 rounded-lg bg-[#f1f7f2] px-3 py-2.5 text-sm font-semibold text-[#216b3d] no-underline transition hover:bg-[#e6f4e9] focus-visible:outline-2 focus-visible:outline-[#2e7950]"
                      href="/business-dashboard"
                      onClick={() => setIsBusinessMenuOpen(false)}
                      role="menuitem"
                    >
                      <LayoutDashboard aria-hidden="true" className="h-4 w-4" />
                      View My Business Dashboard
                    </a>
                  </div>
                )}
              </div>
            </>
          )}
          {!isAgentUser && vendorTypes.length > 1 && (
            <label className="flex h-10 shrink-0 items-center rounded-lg border border-[#d6dfd7] bg-white px-2 text-sm text-[#26352a] focus-within:ring-2 focus-within:ring-[#2e7950]/30">
              <span className="sr-only">Switch vendor page</span>
              <select
                aria-label="Switch vendor page"
                className="max-w-[180px] cursor-pointer bg-transparent text-sm font-medium outline-none max-[760px]:max-w-[125px]"
                onChange={(event) => {
                  navigateWithinApp(getVendorDestination(event.target.value))
                }}
                value={activeVendorType}
              >
                {vendorTypes.map((vendorType) => (
                  <option key={vendorType} value={vendorType}>
                    {vendorType}
                  </option>
                ))}
              </select>
            </label>
          )}
        </nav>

        <div className="flex flex-none items-center gap-[14px] justify-self-end max-[760px]:ml-auto max-[760px]:gap-2 max-[380px]:gap-1">
          {user && (
            <div className="flex items-center gap-2">
              <a
                aria-label={visibleUnreadNotificationCount
                  ? `Notifications, ${visibleUnreadNotificationCount} unread`
                  : 'Notifications'}
                aria-current={activePage === '/notifications' ? 'page' : undefined}
                className={`relative flex h-10 w-10 items-center justify-center rounded-lg border transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2e7950] ${
                  activePage === '/notifications'
                    ? 'border-[#b9d9c1] bg-[#eff8ef] text-[#267444]'
                    : 'border-[#d6dfd7] bg-white text-[#405247] hover:border-[#9bbca5] hover:text-[#267444]'
                }`}
                href="/notifications"
                title="Notifications"
              >
                <svg aria-hidden="true" className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">
                  <path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9Zm-8 12h4" />
                </svg>
                {visibleUnreadNotificationCount > 0 && (
                  <span className="absolute -right-1 -top-1 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold text-white">
                    {visibleUnreadNotificationCount > 99 ? '99+' : visibleUnreadNotificationCount}
                  </span>
                )}
              </a>
              <a
                aria-label="Messages"
                aria-current={activePage === '/messages' ? 'page' : undefined}
                className={`flex h-10 w-10 items-center justify-center rounded-lg border transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2e7950] ${
                  activePage === '/messages'
                    ? 'border-[#b9d9c1] bg-[#eff8ef] text-[#267444]'
                    : 'border-[#d6dfd7] bg-white text-[#405247] hover:border-[#9bbca5] hover:text-[#267444]'
                }`}
                href="/messages"
                title="Messages"
              >
                <svg aria-hidden="true" className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">
                  <path d="M20 11.5a7.5 7.5 0 0 1-7.5 7.5H6l-3 2v-6.5A7.5 7.5 0 1 1 20 11.5Z" />
                  <path d="M8 11h8m-8 3h5" />
                </svg>
              </a>
            </div>
          )}
          <label className="relative inline-flex h-10 w-[132px] cursor-pointer items-center justify-start gap-2 rounded-md border border-[#d6dfd7] bg-white px-3 text-[14px] text-[#26352a] transition-colors hover:border-[#2e7950] focus-within:ring-2 focus-within:ring-[#2e7950]/30">
            <svg
              aria-hidden="true"
              className="h-[17px] w-[17px] shrink-0"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.7"
            >
              <circle cx="12" cy="12" r="9" />
              <path d="M3.5 9h17M3.5 15h17M12 3c2.2 2.4 3.3 5.4 3.3 9s-1.1 6.6-3.3 9c-2.2-2.4-3.3-5.4-3.3-9S9.8 5.4 12 3Z" />
            </svg>
            <span className="sr-only">Select language</span>
            <select
              className="absolute inset-0 z-10 h-full w-full cursor-pointer opacity-0"
              value={language}
              onChange={(event) => setLanguage(event.target.value)}
              aria-label="Select language"
            >
              {languages.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
            <span className="whitespace-nowrap">
              {languages.find((option) => option.value === language)?.label}
            </span>
            <svg
              aria-hidden="true"
              className="pointer-events-none ml-auto h-3 w-3 shrink-0"
              viewBox="0 0 12 12"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
            >
              <path d="m2 4 4 4 4-4" />
            </svg>
          </label>
          {user ? (
            <div className="relative" ref={profileMenuRef}>
              <button
                aria-label={`Open account menu for ${profileName}`}
                aria-expanded={isProfileMenuOpen}
                aria-haspopup="menu"
                aria-controls="profile-menu"
                className="flex min-h-11 max-w-[220px] cursor-pointer items-center gap-2 rounded-xl border border-[#dfe5df] bg-white px-2.5 py-1.5 text-left shadow-sm transition duration-200 hover:-translate-y-0.5 hover:scale-[1.02] hover:border-[#9bbca5] hover:bg-[#f8fbf8] hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2e7950] max-[760px]:max-w-[180px] max-[380px]:max-w-[150px]"
                onClick={() => setIsProfileMenuOpen((isOpen) => !isOpen)}
                type="button"
              >
                {user.profileImage ? (
                  <img
                    alt=""
                    className="h-9 w-9 shrink-0 rounded-full border border-[#bfe8cc] object-cover"
                    src={user.profileImage}
                  />
                ) : (
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#bfe8cc] bg-[#e9fbef] text-base font-bold text-[#167333]">
                    {profileName.charAt(0).toUpperCase()}
                  </span>
                )}
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-xs font-semibold text-[#26352a]">
                    {profileName}
                  </span>
                  <span className="block truncate text-xs text-[#68766c]">
                    {user.role}
                  </span>
                </span>
                <svg aria-hidden="true" className="h-4 w-4 shrink-0 text-[#68766c]" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5">
                  <path d="m3.5 6 4.5 4 4.5-4" />
                </svg>
              </button>
              {isProfileMenuOpen && (
                <div
                  className="absolute right-0 top-full z-[60] mt-2 w-44 overflow-hidden rounded-xl border border-[#dfe5df] bg-white p-1.5 shadow-lg"
                  id="profile-menu"
                  role="menu"
                >
                  <a
                    className="block rounded-lg px-3 py-2.5 text-sm font-medium text-[#26352a] no-underline transition hover:bg-[#f1f7f2] hover:text-[#267444] focus-visible:outline-2 focus-visible:outline-[#2e7950]"
                    href="/profile"
                    onClick={() => setIsProfileMenuOpen(false)}
                    role="menuitem"
                  >
                    Profile
                  </a>
                  <button
                    className="block w-full rounded-lg px-3 py-2.5 text-left text-sm font-medium text-[#a12d2d] transition hover:bg-red-50 focus-visible:outline-2 focus-visible:outline-[#a12d2d]"
                    onClick={handleLogout}
                    role="menuitem"
                    type="button"
                  >
                    Log out
                  </button>
                </div>
              )}
            </div>
          ) : authReady ? (
            <a
              className="inline-flex min-h-10 items-center justify-center whitespace-nowrap rounded-md border border-[#2e7950] bg-[#2e7950] px-[17px] text-[14px] font-semibold text-white transition-colors hover:bg-[#24633f] max-[760px]:px-[11px] max-[380px]:px-2 max-[380px]:text-xs"
              href="/login"
            >
              Login / Register
            </a>
          ) : (
            <span
              aria-hidden="true"
              className="h-10 w-[132px] animate-pulse rounded-md bg-gray-100 max-[380px]:w-[110px]"
            />
          )}
        </div>
      </div>
    </header>
  )
}

export default Navbar