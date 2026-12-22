import { useRef } from 'react'
import {
  BadgeCheck,
  BarChart3,
  CloudSun,
  LayoutDashboard,
  Sprout,
  Store,
  UsersRound,
  Warehouse,
} from 'lucide-react'
import agentLogo from '../../images/Logo.png'

const navigationGroups = [
  {
    title: 'Overview',
    items: [
      { label: 'Dashboard', href: '/agent', icon: LayoutDashboard },
    ],
  },
  {
    title: 'People & Vendors',
    items: [
      { label: 'Farmer Profiles', href: '/agent/farmer-profiles', icon: Sprout },
      { label: 'Farmer Requests', href: '/agent/requests', icon: UsersRound },
      { label: 'Vendor Profile', href: '/agent/vendor-profile', icon: Store },
      { label: 'Marketplace Listings', href: '/agent/vendor-data', icon: Warehouse },
      { label: 'Vendor Matching', href: '/agent/vendor-matching', icon: BadgeCheck },
    ],
  },
  {
    title: 'Operations',
    items: [
      { label: 'Daily Updates', href: '/agent/daily-updates', icon: CloudSun },
      { label: 'Request History', href: '/agent/completed', icon: BarChart3 },
    ],
  },
]

export default function AgentSidebar() {
  const activePath = window.location.pathname.replace(/\/+$/, '') || '/'
  const scrollContainerRef = useRef(null)

  return (
    <aside className="fixed bottom-0 left-0 top-[76px] z-40 flex w-[288px] flex-col bg-[#103d2d] text-white max-[760px]:top-[110px] max-[520px]:w-[184px]">
      <div className="flex h-20 shrink-0 items-center gap-3 border-b border-white/10 px-6 max-[520px]:px-3">
        <div className="flex shrink-0 items-center justify-center rounded-xl bg-white px-2 py-1 shadow-sm">
          <img
            src={agentLogo}
            alt="Raithanna"
            className="h-9 w-12 object-contain"
          />
        </div>
        <div className="min-w-0">
          <h1 className="text-xs font-bold tracking-tight sm:text-base">
            Agent Workspace
          </h1>
        </div>
      </div>
      <div ref={scrollContainerRef} className="agent-sidebar-scroll min-h-0 flex-1 overflow-y-auto px-3 py-4">
      <nav aria-label="Agent workspace" className="space-y-5">
        {navigationGroups.map((group) => (
          <section key={group.title}>
            <h2 className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-[0.18em] text-green-200/55">
              {group.title}
            </h2>
            <ul className="space-y-1">
              {group.items.map((item) => {
                const isActive = item.href === activePath
                const Icon = item.icon
                return (
                  <li key={item.label}>
                    <a
                      aria-current={isActive ? 'page' : undefined}
                      className={`flex min-h-11 items-center gap-3 rounded-xl px-4 text-sm font-medium transition ${
                        isActive
                          ? 'bg-green-600 text-white shadow-lg shadow-green-950/20'
                          : 'text-green-100/80 hover:bg-white/10 hover:text-white'
                      }`}
                      href={item.href}
                    >
                      <Icon size={19} className="shrink-0" />
                      <span className="min-w-0 flex-1">{item.label}</span>
                      {isActive && <span className="h-2 w-2 rounded-full bg-lime-300" />}
                    </a>
                  </li>
                )
              })}
            </ul>
          </section>
        ))}
      </nav>
      </div>
      <div className="shrink-0 border-t border-white/10 p-4">
        <div className="rounded-2xl bg-white/5 p-4">
          <div className="flex items-center gap-2 text-xs text-green-100">
            <span className="h-2 w-2 rounded-full bg-lime-400" />
            Platform Status
          </div>
          <p className="mt-2 text-sm font-semibold">Agent Operations</p>
          <p className="mt-1 text-xs text-green-200/60">Raithanna Management</p>
        </div>
      </div>
    </aside>
  )
}
