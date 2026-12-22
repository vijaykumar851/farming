import { useEffect, useState } from 'react'
import { AUTH_CHANGE_EVENT, getCurrentUser } from '../../services/authSession.js'
import { helpComplaintApi } from '../../services/api.js'

const RAITHANNA_SUPPORT_PHONE = '+91 98765 43210'
const RAITHANNA_SUPPORT_PHONE_LINK = 'tel:+919876543210'
const RAITHANNA_SUPPORT_EMAIL = 'support@raithanna.com'

export function AboutUsPage() {
  const [user, setUser] = useState(() => {
    try {
      return getCurrentUser()
    } catch (error) {
      console.error('Unable to check login status on the About Us page.', error)
      return null
    }
  })
  const isLoggedIn = Boolean(user)
  const [inquiryName, setInquiryName] = useState('')
  const [inquiryPhone, setInquiryPhone] = useState('')
  const [inquiryTopic, setInquiryTopic] = useState('General Assistance')
  const [inquiryMessage, setInquiryMessage] = useState('')
  const [formSubmitted, setFormSubmitted] = useState(false)
  const [isSubmittingInquiry, setIsSubmittingInquiry] = useState(false)
  const [inquiryError, setInquiryError] = useState('')

  useEffect(() => {
    function syncUser(event) {
      try {
        const eventUser = event?.detail?.user ?? event?.detail
        setUser(eventUser ?? getCurrentUser())
      } catch (error) {
        console.error('Unable to check login status on the About Us page.', error)
        setUser(null)
      }
    }

    window.addEventListener(AUTH_CHANGE_EVENT, syncUser)
    syncUser()
    return () => {
      window.removeEventListener(AUTH_CHANGE_EVENT, syncUser)
    }
  }, [])

  useEffect(() => {
    if (!user) return

    setInquiryName((current) => current || user.fullName || user.name || '')
    setInquiryPhone((current) => current || user.mobile || user.phone || '')
  }, [user])

  useEffect(() => {
    const revealElements = document.querySelectorAll('.about-page .scroll-reveal')
    if (!('IntersectionObserver' in window)) {
      revealElements.forEach((element) => element.classList.add('is-visible'))
      return undefined
    }

    const observer = new IntersectionObserver(
      (entries, currentObserver) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible')
            currentObserver.unobserve(entry.target)
          }
        })
      },
      { threshold: 0.12, rootMargin: '0px 0px -32px 0px' },
    )

    revealElements.forEach((element) => observer.observe(element))
    return () => observer.disconnect()
  }, [isLoggedIn])

  const handleSubmitInquiry = async (e) => {
    e.preventDefault()
    setInquiryError('')
    setIsSubmittingInquiry(true)
    try {
      await helpComplaintApi.submitRequest({
        name: inquiryName.trim(),
        phone: inquiryPhone.trim(),
        topic: inquiryTopic,
        message: inquiryMessage.trim(),
      })
      setFormSubmitted(true)
      setTimeout(() => {
        setInquiryName(user?.fullName || user?.name || '')
        setInquiryPhone(user?.mobile || user?.phone || '')
        setInquiryMessage('')
        setFormSubmitted(false)
      }, 4000)
    } catch (error) {
      console.error('Unable to submit the support request.', error)
      setInquiryError(
        error.response?.data?.message ||
        error.message ||
        'Your support request could not be submitted. Please try again.',
      )
    } finally {
      setIsSubmittingInquiry(false)
    }
  }

  return (
    <main className="about-page min-h-screen bg-[#f8faf8] pb-20 pt-6">
      {/* Top Banner: Local Agent Information (At the Starting as requested) */}
      <section className="scroll-reveal mx-auto max-w-[1200px] px-6 pt-4">
        <div className="overflow-hidden rounded-3xl border border-[#b9d9c1] bg-gradient-to-br from-[#123920] via-[#1a4f2e] to-[#256c3f] p-6 text-white shadow-xl sm:p-10">
          <div className="grid gap-8 lg:grid-cols-12 lg:items-center">
            {/* Left Agent Profile */}
            <div className="lg:col-span-8 space-y-4">
              <div className="inline-flex items-center gap-2 rounded-full border border-emerald-400/30 bg-emerald-950/40 px-3.5 py-1 text-xs font-bold uppercase tracking-wider text-emerald-300">
                <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                Dedicated Field Agricultural Agent Desk
              </div>

              <h1 className="text-2xl font-black tracking-tight sm:text-3xl lg:text-4xl text-white">
                Raithanna Field Support
              </h1>
              <p className="text-sm font-semibold text-emerald-200">
                Agricultural Support & Farmer Services
              </p>

              <p className="text-xs sm:text-sm leading-relaxed text-emerald-100/90 max-w-2xl">
                Contact Raithanna for help connecting with agricultural services, including machinery, soil health testing, crop support, and government schemes.
              </p>

              {/* Agent Quick Facts */}
              <div className="grid grid-cols-1 gap-2 pt-2 sm:grid-cols-3 text-xs">
                <div className="rounded-xl border border-white/10 bg-white/10 p-3 backdrop-blur-xs">
                  <p className="text-[10px] uppercase font-bold text-emerald-300">Direct Helpline</p>
                  <p className="mt-0.5 font-bold text-white">{RAITHANNA_SUPPORT_PHONE}</p>
                </div>
                <div className="rounded-xl border border-white/10 bg-white/10 p-3 backdrop-blur-xs">
                  <p className="text-[10px] uppercase font-bold text-emerald-300">Email Support</p>
                  <p className="mt-0.5 font-bold text-white">{RAITHANNA_SUPPORT_EMAIL}</p>
                </div>
                <div className="rounded-xl border border-white/10 bg-white/10 p-3 backdrop-blur-xs">
                  <p className="text-[10px] uppercase font-bold text-emerald-300">Support Team</p>
                  <p className="mt-0.5 font-bold text-white">Raithanna Field Support</p>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-wrap gap-3 pt-2">
                <a
                  className="inline-flex items-center gap-2 rounded-xl bg-white px-5 py-3 text-xs font-bold text-[#143d23] shadow-md transition hover:bg-emerald-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                  href={RAITHANNA_SUPPORT_PHONE_LINK}
                >
                  <span className="text-base">📞</span>
                  <span>Call Raithanna Support ({RAITHANNA_SUPPORT_PHONE})</span>
                </a>
                <a
                  className="inline-flex items-center gap-2 rounded-xl border border-emerald-300/40 bg-emerald-900/60 px-5 py-3 text-xs font-bold text-white transition hover:bg-emerald-800"
                  href={`mailto:${RAITHANNA_SUPPORT_EMAIL}`}
                >
                  <span className="text-base">✉️</span>
                  <span>Email Raithanna Support</span>
                </a>
              </div>
            </div>

            {/* Right Visual Card */}
            <div className="lg:col-span-4">
              <div className="rounded-2xl border border-white/20 bg-white/10 p-6 backdrop-blur-md text-center">
                <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full border-2 border-emerald-300 bg-emerald-800 text-3xl font-bold text-white shadow-inner">
                  👨‍🌾
                </div>
                <h2 className="mt-3 text-base font-bold text-white">Raithanna Support Network</h2>
                <p className="mt-1 text-xs text-emerald-200">Farmer assistance through Raithanna services</p>
                <div className="mt-4 rounded-xl border border-white/15 bg-black/20 p-3 text-left text-[11px] space-y-1.5 text-emerald-100">
                  <p className="flex items-center gap-1.5">
                    <span className="text-emerald-400">✓</span> On-field Tractor & Harvester Matching
                  </p>
                  <p className="flex items-center gap-1.5">
                    <span className="text-emerald-400">✓</span> Doorstep Soil Sample Collection
                  </p>
                  <p className="flex items-center gap-1.5">
                    <span className="text-emerald-400">✓</span> Direct Grain Buyers Matchmaking
                  </p>
                  <p className="flex items-center gap-1.5">
                    <span className="text-emerald-400">✓</span> PM-KISAN & Rythu Bharosa Help
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {!isLoggedIn && (
        <>
      {/* About Raithanna Section */}
      <section className="scroll-reveal mx-auto max-w-[1200px] px-6 pt-16">
        <div className="grid gap-10 lg:grid-cols-2 lg:items-center">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-[#b9d9c1] bg-[#eef8f1] px-3.5 py-1 text-xs font-bold uppercase tracking-wider text-[#1e6a39]">
              About The Raithanna Platform
            </div>
            <h2 className="mt-3 text-3xl font-extrabold text-[#14341f] sm:text-4xl">
              Rooted in the Soil, Driven by Farmer Prosperity
            </h2>
            <p className="mt-4 text-sm leading-relaxed text-[#516455]">
              <strong className="text-[#14341f]">Raithanna</strong> is an integrated agricultural network purpose-built for Indian farming communities. We unite farmers, local field agents, certified machine owners, soil testing laboratories, and produce buyers into one transparent, reliable platform.
            </p>
            <p className="mt-3 text-sm leading-relaxed text-[#516455]">
              Traditional farming often suffers from broken communication, high middleman commissions, unavailable machinery during critical sowing days, and delayed knowledge of government subsidies. Raithanna solves these bottlenecks by giving farmers direct control right from their phone.
            </p>

            <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3">
              <div className="rounded-2xl border border-[#dfe8e1] bg-white p-4 shadow-sm">
                <p className="text-2xl font-black text-[#1b6d3a]">100%</p>
                <p className="mt-1 text-xs font-semibold text-[#516455]">Direct Farmer Connection</p>
              </div>
              <div className="rounded-2xl border border-[#dfe8e1] bg-white p-4 shadow-sm">
                <p className="text-2xl font-black text-[#1b6d3a]">0%</p>
                <p className="mt-1 text-xs font-semibold text-[#516455]">Middleman Commissions</p>
              </div>
              <div className="rounded-2xl border border-[#dfe8e1] bg-white p-4 shadow-sm">
                <p className="text-2xl font-black text-[#1b6d3a]">24/7</p>
                <p className="mt-1 text-xs font-semibold text-[#516455]">Agent & App Access</p>
              </div>
            </div>
          </div>

          <div className="overflow-hidden rounded-3xl border border-[#dfe8e1] bg-white shadow-lg">
            <img
              alt="Farmers in lush green agricultural field"
              className="h-80 w-full object-cover"
              loading="lazy"
              onError={(e) => {
                e.currentTarget.src =
                  'https://images.unsplash.com/photo-1523348837708-15d4a09cfac2?auto=format&fit=crop&w=1200&q=80'
              }}
              src="https://images.unsplash.com/photo-1523348837708-15d4a09cfac2?auto=format&fit=crop&w=1200&q=80"
            />
            <div className="p-6">
              <p className="text-xs font-bold uppercase tracking-wide text-[#267444]">Our Vision</p>
              <h3 className="mt-1 text-lg font-bold text-[#14341f]">
                Every farmer equipped with modern tools, fair prices, and reliable counsel.
              </h3>
            </div>
          </div>
        </div>
      </section>

      {/* Raithanna Benefits Section */}
      <section className="scroll-reveal mx-auto max-w-[1200px] px-6 pt-16">
        <div className="text-center">
          <span className="inline-block rounded-full bg-[#eef8f1] px-3.5 py-1 text-xs font-bold uppercase tracking-wider text-[#1e6a39]">
            Why Choose Raithanna
          </span>
          <h2 className="mt-2 text-2xl font-extrabold text-[#14341f] sm:text-3xl">
            Core Benefits for Every Farmer
          </h2>
          <p className="mt-2 text-xs sm:text-sm text-[#516455] max-w-2xl mx-auto">
            Practical advantages designed to cut farming expenses, elevate crop yields, and simplify daily agricultural operations.
          </p>
        </div>

        <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          <div className="rounded-2xl border border-[#dfe8e1] bg-white p-6 shadow-sm transition hover:shadow-md">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-green-50 text-xl text-green-700">
              🚫
            </div>
            <h3 className="mt-4 text-base font-bold text-[#14341f]">Zero Middleman Charges</h3>
            <p className="mt-2 text-xs leading-relaxed text-[#516455]">
              Farmers negotiate and book machinery, fertilizers, and seeds directly with certified providers, saving 20% to 35% in unnecessary fees.
            </p>
          </div>

          <div className="rounded-2xl border border-[#dfe8e1] bg-white p-6 shadow-sm transition hover:shadow-md">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-green-50 text-xl text-green-700">
              🚜
            </div>
            <h3 className="mt-4 text-base font-bold text-[#14341f]">Guaranteed Machinery on Time</h3>
            <p className="mt-2 text-xs leading-relaxed text-[#516455]">
              Pre-book tractors, rotavators, and harvesters within your mandal. Avoid crop spoiling during critical sowing and harvesting windows.
            </p>
          </div>

          <div className="rounded-2xl border border-[#dfe8e1] bg-white p-6 shadow-sm transition hover:shadow-md">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-green-50 text-xl text-green-700">
              🧪
            </div>
            <h3 className="mt-4 text-base font-bold text-[#14341f]">Doorstep Soil Testing</h3>
            <p className="mt-2 text-xs leading-relaxed text-[#516455]">
              Get your soil tested for 12 key chemical parameters. Receive tailored fertilizer dosage suggestions that reduce waste and restore soil vitality.
            </p>
          </div>

          <div className="rounded-2xl border border-[#dfe8e1] bg-white p-6 shadow-sm transition hover:shadow-md">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-green-50 text-xl text-green-700">
              🔬
            </div>
            <h3 className="mt-4 text-base font-bold text-[#14341f]">AI Crop Disease Scanner</h3>
            <p className="mt-2 text-xs leading-relaxed text-[#516455]">
              Instantly identify blight, rust, leaf spots, and insect infestations by uploading a photo. Get validated organic and chemical treatment advice.
            </p>
          </div>

          <div className="rounded-2xl border border-[#dfe8e1] bg-white p-6 shadow-sm transition hover:shadow-md">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-green-50 text-xl text-green-700">
              💰
            </div>
            <h3 className="mt-4 text-base font-bold text-[#14341f]">Direct Crop Produce Selling</h3>
            <p className="mt-2 text-xs leading-relaxed text-[#516455]">
              List your harvested paddy, cotton, chilli, or maize directly to millers, food aggregators, and certified bulk buyers for top market rates.
            </p>
          </div>

          <div className="rounded-2xl border border-[#dfe8e1] bg-white p-6 shadow-sm transition hover:shadow-md">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-green-50 text-xl text-green-700">
              🏛️
            </div>
            <h3 className="mt-4 text-base font-bold text-[#14341f]">Government Schemes Navigator</h3>
            <p className="mt-2 text-xs leading-relaxed text-[#516455]">
              Stay informed on Rythu Bharosa, PM-KISAN, PMFBY crop insurance, and equipment subsidies with hands-on assistance from your local agent.
            </p>
          </div>
        </div>
      </section>

      {/* Raithanna Features Section */}
      <section className="scroll-reveal mx-auto max-w-[1200px] px-6 pt-16">
        <div className="rounded-3xl border border-[#e1e9e2] bg-white p-8 sm:p-12 shadow-sm">
          <div className="text-center">
            <span className="inline-block rounded-full bg-[#eef8f1] px-3.5 py-1 text-xs font-bold uppercase tracking-wider text-[#1e6a39]">
              Feature Matrix
            </span>
            <h2 className="mt-2 text-2xl font-extrabold text-[#14341f] sm:text-3xl">
              Powerful Features Inside Raithanna
            </h2>
            <p className="mt-2 text-xs sm:text-sm text-[#516455] max-w-xl mx-auto">
              Every tool a progressive farmer needs across the entire crop cultivation lifecycle.
            </p>
          </div>

          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-gray-100 bg-[#f7faf8] p-4 text-left">
              <span className="text-xl">🚜</span>
              <h3 className="mt-2 text-sm font-bold text-[#14341f]">Machinery Rental</h3>
              <p className="mt-1 text-xs text-[#516455]">Tractors, rotavators, harvesters, and sprayers with verified hourly pricing.</p>
            </div>
            <div className="rounded-xl border border-gray-100 bg-[#f7faf8] p-4 text-left">
              <span className="text-xl">🌱</span>
              <h3 className="mt-2 text-sm font-bold text-[#14341f]">Certified Seeds & Inputs</h3>
              <p className="mt-1 text-xs text-[#516455]">Disease-resistant seeds, bio-fertilizers, and crop protection chemicals.</p>
            </div>
            <div className="rounded-xl border border-gray-100 bg-[#f7faf8] p-4 text-left">
              <span className="text-xl">🧪</span>
              <h3 className="mt-2 text-sm font-bold text-[#14341f]">Soil Testing Portal</h3>
              <p className="mt-1 text-xs text-[#516455]">Track lab testing stages, download digital reports, and view fertilizer advice.</p>
            </div>
            <div className="rounded-xl border border-gray-100 bg-[#f7faf8] p-4 text-left">
              <span className="text-xl">📱</span>
              <h3 className="mt-2 text-sm font-bold text-[#14341f]">AI Disease Scanner</h3>
              <p className="mt-1 text-xs text-[#516455]">Upload photos of damaged crops to get instant diagnostics and organic cures.</p>
            </div>
            <div className="rounded-xl border border-gray-100 bg-[#f7faf8] p-4 text-left">
              <span className="text-xl">🌾</span>
              <h3 className="mt-2 text-sm font-bold text-[#14341f]">Sell Crop Marketplace</h3>
              <p className="mt-1 text-xs text-[#516455]">List harvested crops to multiple buyers and receive bids directly on mobile.</p>
            </div>
            <div className="rounded-xl border border-gray-100 bg-[#f7faf8] p-4 text-left">
              <span className="text-xl">🤝</span>
              <h3 className="mt-2 text-sm font-bold text-[#14341f]">Agent Matchmaking</h3>
              <p className="mt-1 text-xs text-[#516455]">Dedicated agricultural coordinators matching farmers with nearest providers.</p>
            </div>
            <div className="rounded-xl border border-gray-100 bg-[#f7faf8] p-4 text-left">
              <span className="text-xl">🏛️</span>
              <h3 className="mt-2 text-sm font-bold text-[#14341f]">Government Schemes</h3>
              <p className="mt-1 text-xs text-[#516455]">Detailed subsidy amounts, eligibility checks, document checklists, and portals.</p>
            </div>
            <div className="rounded-xl border border-gray-100 bg-[#f7faf8] p-4 text-left">
              <span className="text-xl">📦</span>
              <h3 className="mt-2 text-sm font-bold text-[#14341f]">Storage & Cold Chain</h3>
              <p className="mt-1 text-xs text-[#516455]">Locate certified warehouses and cold storage spaces to store grain safely.</p>
            </div>
          </div>
        </div>
      </section>

      {/* Uses & Workflows Section */}
      <section className="scroll-reveal mx-auto max-w-[1200px] px-6 pt-16">
        <div className="text-center">
          <span className="inline-block rounded-full bg-[#eef8f1] px-3.5 py-1 text-xs font-bold uppercase tracking-wider text-[#1e6a39]">
            How It Works
          </span>
          <h2 className="mt-2 text-2xl font-extrabold text-[#14341f] sm:text-3xl">
            Simple, Transparent Steps for Everyone
          </h2>
        </div>

        <div className="mt-10 grid gap-6 sm:grid-cols-3">
          {/* For Farmers */}
          <div className="rounded-2xl border border-[#dfe8e1] bg-white p-6 shadow-sm">
            <span className="rounded-lg bg-green-100 px-2.5 py-1 text-[11px] font-bold uppercase text-green-800">
              For Farmers
            </span>
            <h3 className="mt-3 text-base font-bold text-[#14341f]">Rent & Access Everything</h3>
            <ol className="mt-3 space-y-2 text-xs text-[#516455]">
              <li className="flex gap-2">
                <span className="font-bold text-[#267444]">1.</span> Log in with your 10-digit mobile number.
              </li>
              <li className="flex gap-2">
                <span className="font-bold text-[#267444]">2.</span> Choose machines, soil testing, or disease diagnosis.
              </li>
              <li className="flex gap-2">
                <span className="font-bold text-[#267444]">3.</span> Connect with nearby verified vendors or agent.
              </li>
              <li className="flex gap-2">
                <span className="font-bold text-[#267444]">4.</span> Enjoy fair pricing and timely farm delivery.
              </li>
            </ol>
          </div>

          {/* For Agents */}
          <div className="rounded-2xl border border-[#dfe8e1] bg-white p-6 shadow-sm">
            <span className="rounded-lg bg-blue-100 px-2.5 py-1 text-[11px] font-bold uppercase text-blue-800">
              For Field Agents
            </span>
            <h3 className="mt-3 text-base font-bold text-[#14341f]">Coordinate & Support</h3>
            <ol className="mt-3 space-y-2 text-xs text-[#516455]">
              <li className="flex gap-2">
                <span className="font-bold text-blue-700">1.</span> View incoming farmer requests in your mandal.
              </li>
              <li className="flex gap-2">
                <span className="font-bold text-blue-700">2.</span> Match requests with verified local equipment.
              </li>
              <li className="flex gap-2">
                <span className="font-bold text-blue-700">3.</span> Assist farmers with government subsidy paperwork.
              </li>
              <li className="flex gap-2">
                <span className="font-bold text-blue-700">4.</span> Monitor satisfaction and resolve field issues.
              </li>
            </ol>
          </div>

          {/* For Vendors */}
          <div className="rounded-2xl border border-[#dfe8e1] bg-white p-6 shadow-sm">
            <span className="rounded-lg bg-amber-100 px-2.5 py-1 text-[11px] font-bold uppercase text-amber-800">
              For Vendors
            </span>
            <h3 className="mt-3 text-base font-bold text-[#14341f]">Grow Your Business</h3>
            <ol className="mt-3 space-y-2 text-xs text-[#516455]">
              <li className="flex gap-2">
                <span className="font-bold text-amber-700">1.</span> Register under any of the vendor categories.
              </li>
              <li className="flex gap-2">
                <span className="font-bold text-amber-700">2.</span> List your machines, seeds, fertilizers, or tests.
              </li>
              <li className="flex gap-2">
                <span className="font-bold text-amber-700">3.</span> Receive direct booking requests from farmers.
              </li>
              <li className="flex gap-2">
                <span className="font-bold text-amber-700">4.</span> Fulfill bookings and receive prompt payments.
              </li>
            </ol>
          </div>
        </div>
      </section>
        </>
      )}

      {/* Support & Inquiry Form Section (Replaces the old contact page functionality) */}
      <section className="scroll-reveal mx-auto max-w-[1200px] px-6 pt-16">
        <div className="rounded-3xl border border-[#dfe8e1] bg-white p-8 shadow-sm lg:p-12">
          <div className="grid gap-8 lg:grid-cols-12">
            <div className="lg:col-span-5 space-y-4">
              <span className="inline-block rounded-full bg-[#eef8f1] px-3.5 py-1 text-xs font-bold uppercase tracking-wider text-[#1e6a39]">
                Get In Touch
              </span>
              <h2 className="text-2xl font-extrabold text-[#14341f] sm:text-3xl">
                Have a Question or Need Field Support?
              </h2>
              <p className="text-xs sm:text-sm text-[#516455] leading-relaxed">
                Whether you need help booking machinery, testing your soil, checking subsidy eligibility, or joining as a vendor, our team is ready to help.
              </p>

              <div className="space-y-3 pt-2 text-xs">
                <div className="flex items-center gap-3 rounded-xl border border-gray-100 bg-[#f7faf8] p-3">
                  <span className="text-lg">📞</span>
                  <div>
                    <p className="font-bold text-[#14341f]">Farmer Toll-Free Helpline</p>
                    <p className="text-[#516455]">{RAITHANNA_SUPPORT_PHONE}</p>
                  </div>
                </div>

                <div className="flex items-center gap-3 rounded-xl border border-gray-100 bg-[#f7faf8] p-3">
                  <span className="text-lg">✉️</span>
                  <div>
                    <p className="font-bold text-[#14341f]">Email Support</p>
                    <p className="text-[#516455]">{RAITHANNA_SUPPORT_EMAIL}</p>
                  </div>
                </div>

                <div className="flex items-center gap-3 rounded-xl border border-gray-100 bg-[#f7faf8] p-3">
                  <span className="text-lg">📍</span>
                  <div>
                    <p className="font-bold text-[#14341f]">Headquarters & Hubs</p>
                    <p className="text-[#516455]">Agri-Tech Center, Hyderabad & Mandal Desks across Telangana</p>
                  </div>
                </div>
              </div>
            </div>

            {/* Inquiry Form */}
            <div className="lg:col-span-7 rounded-2xl border border-gray-200 bg-[#fafcfa] p-6 sm:p-8">
              <h3 className="text-base font-bold text-[#14341f]">Send Us a Message</h3>
              <p className="mt-1 text-xs text-[#516455]">Our field representative will contact you shortly.</p>

              {formSubmitted ? (
                <div className="mt-6 rounded-2xl border border-green-200 bg-green-50 p-6 text-center animate-in fade-in">
                  <span className="text-3xl">✅</span>
                  <h4 className="mt-2 text-sm font-bold text-green-900">Inquiry Received!</h4>
                  <p className="mt-1 text-xs text-green-800">
                    Thank you, {inquiryName || 'Farmer'}. The Raithanna support team will follow up using the contact details you provided.
                  </p>
                </div>
              ) : (
                <form className="mt-5 space-y-4" onSubmit={handleSubmitInquiry}>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-sm font-semibold text-[#183b27]" htmlFor="inquiry-name">
                        Your Full Name <span className="text-black">*</span>
                      </label>
                      <input
                        className="w-full rounded-xl border border-gray-300 bg-white px-3.5 py-2.5 text-sm font-medium text-[#183b27] placeholder:text-[#657368] outline-none transition focus:border-[#267444] focus:ring-2 focus:ring-[#267444]/20"
                        id="inquiry-name"
                        maxLength={120}
                        onChange={(e) => setInquiryName(e.target.value)}
                        placeholder="e.g. Ramesh Kumar"
                        required
                        type="text"
                        value={inquiryName}
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-sm font-semibold text-[#183b27]" htmlFor="inquiry-phone">
                        Mobile Number <span className="text-black">*</span>
                      </label>
                      <input
                        className="w-full rounded-xl border border-gray-300 bg-white px-3.5 py-2.5 text-sm font-medium text-[#183b27] placeholder:text-[#657368] outline-none transition focus:border-[#267444] focus:ring-2 focus:ring-[#267444]/20"
                        id="inquiry-phone"
                        maxLength={10}
                        onChange={(e) => setInquiryPhone(e.target.value)}
                        pattern="[6-9][0-9]{9}"
                        placeholder="10-digit mobile number"
                        required
                        type="tel"
                        value={inquiryPhone}
                      />
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block text-sm font-semibold text-[#183b27]" htmlFor="inquiry-topic">
                      Select Topic <span className="text-black">*</span>
                    </label>
                    <select
                      className="w-full rounded-xl border border-gray-300 bg-white px-3.5 py-2.5 text-sm font-medium text-[#183b27] outline-none transition focus:border-[#267444] focus:ring-2 focus:ring-[#267444]/20"
                      id="inquiry-topic"
                      onChange={(e) => setInquiryTopic(e.target.value)}
                      value={inquiryTopic}
                    >
                      <option value="General Assistance">General Assistance</option>
                      <option value="Application Help">Help with an Application</option>
                      <option value="Machinery Rental Help">Machinery Rental Help</option>
                      <option value="Soil Health Testing">Soil Health Testing</option>
                      <option value="Government Welfare Schemes">Government Welfare Schemes</option>
                      <option value="Crop Disease Inspection">Crop Disease Inspection</option>
                      <option value="Vendor Onboarding">Vendor Onboarding</option>
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block text-sm font-semibold text-[#183b27]" htmlFor="inquiry-message">
                      Your Message / Farm Details <span className="text-black">*</span>
                    </label>
                    <textarea
                      className="w-full rounded-xl border border-gray-300 bg-white p-3.5 text-sm font-medium text-[#183b27] placeholder:text-[#657368] outline-none transition focus:border-[#267444] focus:ring-2 focus:ring-[#267444]/20"
                      id="inquiry-message"
                      onChange={(e) => setInquiryMessage(e.target.value)}
                      placeholder="Please specify your crop, village/mandal, or the service you require..."
                      required
                      maxLength={2000}
                      rows={3}
                      value={inquiryMessage}
                    />
                  </div>

                  {inquiryError && (
                    <p role="alert" className="text-sm text-red-700">{inquiryError}</p>
                  )}

                  <button
                    className="w-full rounded-xl bg-[#267444] py-3 text-xs font-bold text-white shadow-sm transition hover:bg-[#1a5730] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#267444]"
                    disabled={isSubmittingInquiry}
                    type="submit"
                  >
                    {isSubmittingInquiry ? 'Submitting...' : 'Submit Support Request'}
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      </section>
    </main>
  )
}

export default AboutUsPage

