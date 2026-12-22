import { useEffect, useState } from 'react'
import LandingPage from './assets/pages/landingpage.jsx'
import ResultPage from './assets/pages/result.jsx'
import AboutUsPage from './assets/pages/about.jsx'
import SchemesPage from './assets/pages/schemes.jsx'
import Footer from './assets/pages/footer.jsx'
import Login from './assets/pages/login.jsx'
import Navbar from './assets/pages/navbar.jsx'
import Register from './assets/pages/register.jsx'
import FarmerProject from './assets/pages/farmer/farmerproject.jsx'
import FarmerSidebar from './assets/pages/farmer/sidebar.jsx'
import CropDisease from './assets/pages/farmer/cropdisease.jsx'
import YourOrders from './assets/pages/farmer/yourorders.jsx'
import CropHelpProgress from './assets/pages/farmer/cropHelpProgress.jsx'
import SellCrop from './assets/pages/farmer/sellCrop.jsx'
import ProfilePage from './assets/pages/profilePage.jsx'
import FarmerEquipmentRentals from './assets/pages/farmer/farmerEquipmentRentals.jsx'
import Notifications from './assets/pages/notifications.jsx'
import Messages from './assets/pages/messages.jsx'
import SoilTesterDashboard, {
  AddReports,
  FarmerRequests,
  SaveReports,
} from './assets/pages/tester/tester.jsx'
import AgentDashboard from './assets/pages/agent/agentdashboard.jsx'
import AgentRequests from './assets/pages/agent/requests.jsx'
import VendorManagement from './assets/pages/agent/vendormanagement.jsx'
import VendorMatching from './assets/pages/agent/vendormatching.jsx'
import {
  AgentDailyUpdatesPage,
  CompletedRequestsPage,
  FarmerProfilesPage,
  VendorDataPage,
  VendorProfilePage,
} from './assets/pages/agent/workspace.jsx'
import StorageProvider from './assets/pages/vendor/storageprovider.jsx'
import ServiceProvider from './assets/pages/vendor/ServiceProvider.jsx'
import FarmLabour from './assets/pages/vendor/FarmLabour.jsx'
import TrainingVendor from './assets/pages/vendor/TrainingVendor.jsx'
import FencingVendorPage from './assets/pages/vendor/FencingVendor.jsx'
import IrrigationVendor from './assets/pages/vendor/IrrigationVendor.jsx'
import FinanceInsuranceVendorPage from './assets/pages/vendor/FinanceInsuranceVendor.jsx'
import Machinery from './assets/pages/vendor/machinerys.jsx'
import TenantFarmer from './assets/pages/farmer/tenentfarmer.jsx'
import Landlord from './assets/pages/farmer/landlord.jsx'
import Buyer from './assets/pages/vendor/Buyer.jsx'
import AgriculturalExpert from './assets/pages/vendor/agri expert/AgriculturalExpert.jsx'
import BusinessDashboard from './assets/pages/farmer/businessDashboard.jsx'
import AdminPannel from './assets/pages/adminpannel.jsx'
import { getUserHomePath } from './assets/pages/common/userHomePath.js'
import {
  AUTH_CHANGE_EVENT,
  getCurrentUser,
  initAuthSession,
} from './services/authSession.js'

function handleInternalNavigation(event) {
  if (
    event.defaultPrevented ||
    event.button !== 0 ||
    event.metaKey ||
    event.ctrlKey ||
    event.shiftKey ||
    event.altKey
  ) {
    return
  }

  const anchor = event.target instanceof Element
    ? event.target.closest('a[href]')
    : null

  if (
    !anchor ||
    !anchor.closest('header, aside') ||
    anchor.hasAttribute('download') ||
    (anchor.target && anchor.target !== '_self')
  ) {
    return
  }

  const destination = new URL(anchor.href, window.location.href)
  if (destination.origin !== window.location.origin) return

  if (
    destination.pathname === window.location.pathname &&
    destination.search === window.location.search &&
    destination.hash &&
    destination.hash !== window.location.hash
  ) {
    return
  }

  event.preventDefault()

  const nextUrl = `${destination.pathname}${destination.search}${destination.hash}`
  const currentUrl = `${window.location.pathname}${window.location.search}${window.location.hash}`
  if (nextUrl === currentUrl) return

  window.history.pushState({}, '', nextUrl)
  window.dispatchEvent(new PopStateEvent('popstate'))
}

function App() {
  const [user, setUser] = useState(() => getCurrentUser())
  const [authReady, setAuthReady] = useState(false)
  const [activePage, setActivePage] = useState(
    () => window.location.pathname.replace(/\/+$/, '') || '/',
  )

  useEffect(() => {
    let active = true

    function syncUser(event) {
      const eventUser = event?.detail?.user ?? event?.detail
      setUser(eventUser ?? getCurrentUser())
    }

    window.addEventListener(AUTH_CHANGE_EVENT, syncUser)
    syncUser()
    initAuthSession().then((currentUser) => {
      if (active) {
        setUser(currentUser)
        setAuthReady(true)
      }
    })

    return () => {
      active = false
      window.removeEventListener(AUTH_CHANGE_EVENT, syncUser)
    }
  }, [])

  useEffect(() => {
    function syncPage() {
      setActivePage(window.location.pathname.replace(/\/+$/, '') || '/')
    }

    window.addEventListener('popstate', syncPage)
    return () => window.removeEventListener('popstate', syncPage)
  }, [])

  useEffect(() => {
    if (activePage === '/agent/bookings') {
      window.location.replace('/agent')
    }
  }, [activePage])

  const isAgentUser =
    typeof user?.role === 'string' && user.role.trim().toLowerCase() === 'agent'
  const isAgentRoute =
    activePage === '/agent' || activePage.startsWith('/agent/')

  useEffect(() => {
    if (!isAgentRoute || !authReady || isAgentUser) return

    if (user) {
      window.location.replace(getUserHomePath(user))
      return
    }

    const returnTo = `${window.location.pathname}${window.location.search}${window.location.hash}`
    const params = new URLSearchParams({ role: 'Agent', returnTo })
    window.location.replace(`/login?${params.toString()}`)
  }, [authReady, isAgentRoute, isAgentUser, user])

  useEffect(() => {
    if (!authReady || activePage !== '/' || !user) return

    const homePath = getUserHomePath(user)
    if (homePath !== '/') {
      window.location.replace(homePath)
    }
  }, [activePage, authReady, user])

  const farmDetailMatch = activePage.match(/^\/farm\/([^/]+)$/)
  const farmDetailId = farmDetailMatch ? farmDetailMatch[1] : ''
  const isFarmVisitsPage = activePage === '/farm-visits'
  const isFarmDetailPage = Boolean(farmDetailId)
  const isAboutPage = activePage === '/about'
  const isSchemesPage = activePage === '/schemes'
  const isLoginPage = activePage === '/login'
  const isRegisterPage = activePage === '/register'
  const isResultsPage = activePage === '/results'
  const isBuyerPage = activePage === '/buyer'
  const isAgriculturalExpertPage = activePage === '/agricultural-expert'
  const isFarmerDashboardPage = activePage === '/farmer'
  const isFarmerProjectPage = activePage === '/farmerproject'
  const isCropDiseasePage = activePage === '/cropdisease'
  const isYourOrdersPage = activePage === '/yourorders'
  const isCropHelpProgressPage = activePage === '/crop-help-progress'
  const isSellCropPage = activePage === '/sellcrop'
  const isProfilePage = activePage === '/profile'
  const isFarmerEquipmentRentalsPage = ['/farmermachine', '/farmer-storage', '/value-addition'].includes(activePage)
  const isNotificationsPage = activePage === '/notifications'
  const isMessagesPage = activePage === '/messages'
  const isSoilTesterDashboardPage = activePage === '/soil-tester'
  const isFarmerRequestsPage = activePage === '/soil-tester/requests'
  const isAddReportsPage = activePage === '/soil-tester/add-reports'
  const isSaveReportsPage = activePage === '/soil-tester/save-reports'
  const isAgentDashboardPage = activePage === '/agent'
  const isAgentRequestsPage = activePage === '/agent/requests'
  const isAgentFarmerProfilesPage = activePage === '/agent/farmer-profiles'
  const isAgentVendorProfilePage = activePage === '/agent/vendor-profile'
  const isAgentVendorsPage = activePage === '/agent/vendors'
  const isAgentVendorDataPage = activePage === '/agent/vendor-data'
  const isAgentVendorMatchingPage = activePage === '/agent/vendor-matching'
  const isAgentDailyUpdatesPage = activePage === '/agent/daily-updates'
  const isAgentCompletedPage = activePage === '/agent/completed'
  const isStorageProviderPage = activePage === '/storage-provider'
  const isFarmLabourProviderPage = activePage === '/farm-labour-provider'
  const isTrainingProviderPage = activePage === '/training-provider'
  const isServiceProviderPage = activePage === '/service-provider'
  const isMachinesProviderPage = activePage === '/machines-provider'
  const isMachineryPage = activePage === '/machinery'
  const isFencingProviderPage = activePage === '/fencing-provider'
  const isIrrigationProviderPage = activePage === '/irrigation-provider'
  const isFinanceInsuranceProviderPage = activePage === '/finance-insurance-provider'
  const isTenantFarmerPage = activePage === '/tenant-farmer'
  const isLandlordPage = activePage === '/landlord'
  const isBusinessDashboardPage = activePage === '/business-dashboard'
  const isAdminPage = activePage === '/admin' || activePage.startsWith('/admin/')
  const isFarmerArea =
    isFarmerDashboardPage ||
    isFarmerProjectPage ||
    isCropDiseasePage ||
    isYourOrdersPage ||
    isCropHelpProgressPage ||
    isSellCropPage ||
    isFarmerEquipmentRentalsPage ||
    isBusinessDashboardPage
  const isKnownPage =
    isAboutPage ||
    isSchemesPage ||
    isResultsPage ||
    isFarmVisitsPage ||
    isFarmDetailPage ||
    isFarmerDashboardPage ||
    isFarmerProjectPage ||
    isCropDiseasePage ||
    isYourOrdersPage ||
    isCropHelpProgressPage ||
    isSellCropPage ||
    isProfilePage ||
    isFarmerEquipmentRentalsPage ||
    isNotificationsPage ||
    isMessagesPage ||
    isSoilTesterDashboardPage ||
    isFarmerRequestsPage ||
    isAddReportsPage ||
    isSaveReportsPage ||
    isAgentDashboardPage ||
    isAgentRequestsPage ||
    isAgentFarmerProfilesPage ||
    isAgentVendorProfilePage ||
    isAgentVendorsPage ||
    isAgentVendorDataPage ||
    isAgentVendorMatchingPage ||
    isAgentDailyUpdatesPage ||
    isAgentCompletedPage ||
    isStorageProviderPage ||
    isFarmLabourProviderPage ||
    isTrainingProviderPage ||
    isServiceProviderPage ||
    isMachinesProviderPage ||
    isMachineryPage ||
    isFencingProviderPage ||
    isIrrigationProviderPage ||
    isFinanceInsuranceProviderPage ||
    isTenantFarmerPage ||
    isLandlordPage ||
    isBusinessDashboardPage ||
    isAdminPage ||
    isBuyerPage ||
    isAgriculturalExpertPage
  const isPublicPage =
    activePage === '/' ||
    isAboutPage ||
    isSchemesPage ||
    isLoginPage ||
    isRegisterPage
  const requiresAuthentication = isKnownPage && !isPublicPage && !isAdminPage

  useEffect(() => {
    if (!requiresAuthentication || isAgentRoute || !authReady || user) return

    window.history.replaceState({}, '', '/login')
    window.dispatchEvent(new PopStateEvent('popstate'))
  }, [authReady, isAgentRoute, requiresAuthentication, user])

  const pageContent = isLoginPage ? (
    <Login />
  ) : isRegisterPage ? (
    <Register />
  ) : isFarmVisitsPage ? (
    <ResultPage showFarmVisits />
  ) : isFarmDetailPage ? (
    <ResultPage detailId={farmDetailId} />
  ) : isResultsPage ? (
    <ResultPage />
  ) : isBuyerPage ? (
    <Buyer />
  ) : isAdminPage ? (
    <AdminPannel />
  ) : isAgriculturalExpertPage ? (
    <AgriculturalExpert />
  ) : isFarmerDashboardPage ? (
    <FarmerProject />
  ) : isFarmerProjectPage ? (
    <FarmerProject />
  ) : isCropDiseasePage ? (
    <CropDisease />
  ) : isYourOrdersPage ? (
    <YourOrders authReady={authReady} user={user} />
  ) : isCropHelpProgressPage ? (
    <CropHelpProgress authReady={authReady} user={user} />
  ) : isSellCropPage ? (
    <SellCrop />
  ) : isProfilePage ? (
    <ProfilePage />
  ) : isFarmerEquipmentRentalsPage ? (
    <FarmerEquipmentRentals
      initialService={
        activePage === '/farmer-storage'
          ? 'Storage'
          : activePage === '/value-addition'
            ? 'Value Addition'
            : 'Machinery'
      }
    />
  ) : isNotificationsPage ? (
    <Notifications user={user} />
  ) : isMessagesPage ? (
    <Messages />
  ) : isSoilTesterDashboardPage ? (
    <SoilTesterDashboard />
  ) : isFarmerRequestsPage ? (
    <FarmerRequests />
  ) : isAddReportsPage ? (
    <AddReports />
  ) : isSaveReportsPage ? (
    <SaveReports />
  ) : isAgentDashboardPage ? (
    <AgentDashboard />
  ) : isAgentRequestsPage ? (
    <AgentRequests />
  ) : isAgentFarmerProfilesPage ? (
    <FarmerProfilesPage />
  ) : isAgentVendorProfilePage ? (
    <VendorProfilePage />
  ) : isAgentVendorsPage ? (
    <VendorManagement />
  ) : isAgentVendorDataPage ? (
    <VendorDataPage />
  ) : isAgentVendorMatchingPage ? (
    <VendorMatching />
  ) : isAgentDailyUpdatesPage ? (
    <AgentDailyUpdatesPage />
  ) : isAgentCompletedPage ? (
    <CompletedRequestsPage />
  ) : isStorageProviderPage ? (
    <StorageProvider />
  ) : isFarmLabourProviderPage ? (
    <FarmLabour />
  ) : isTrainingProviderPage ? (
    <TrainingVendor />
  ) : isServiceProviderPage ? (
    <ServiceProvider />
  ) : isMachinesProviderPage ? (
    <ServiceProvider />
  ) : isMachineryPage ? (
    <Machinery />
  ) : isTenantFarmerPage ? (
    <TenantFarmer />
  ) : isLandlordPage ? (
    <Landlord />
  ) : isBusinessDashboardPage ? (
    <BusinessDashboard />
  ) : isFencingProviderPage ? (
    <FencingVendorPage />
  ) : isIrrigationProviderPage ? (
    <IrrigationVendor />
  ) : isFinanceInsuranceProviderPage ? (
    <FinanceInsuranceVendorPage />
  ) : isSchemesPage ? (
    <SchemesPage />
  ) : isAboutPage ? (
    <AboutUsPage />
  ) : (
    <LandingPage />
  )

  if (requiresAuthentication && !authReady) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#f6f8f6] text-sm text-[#526057]">
        Checking your sign-in...
      </main>
    )
  }

  if (requiresAuthentication && !user) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#f6f8f6] text-sm text-[#526057]">
        Redirecting...
      </main>
    )
  }

  return (
    <div
      className={`min-h-screen min-w-[320px] bg-white font-sans text-[#26352a] antialiased ${isAdminPage ? '' : 'pt-[76px] max-[760px]:pt-[110px]'}`}
      onClick={handleInternalNavigation}
    >
      {!isAdminPage && (
        <Navbar
          activePage={isKnownPage ? activePage : '/'}
          authReady={authReady}
          user={user}
        />
      )}
      {isFarmerArea ? (
        <div className="flex min-h-[calc(100vh-76px)] flex-col md:flex-row max-[760px]:min-h-[calc(100vh-110px)]">
          <FarmerSidebar activePage={activePage} />
          <main className="min-w-0 flex-1">{pageContent}</main>
        </div>
      ) : pageContent}
      {!isAdminPage && !isAgentUser && <Footer />}
    </div>
  )
}

export default App
