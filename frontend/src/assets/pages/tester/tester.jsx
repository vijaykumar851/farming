import {
  resolveUploadedFileUrl,
  saveSoilReportDocument,
  soilTestingApi,
  uploadFileToS3,
} from '../../../services/api.js';
import { getCurrentUser } from '../../../services/authSession.js';
import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  CheckCircle2,
  ClipboardList,
  FilePlus2,
  FileText,
  FlaskConical,
  MapPin,
} from 'lucide-react'

/* eslint-disable react-refresh/only-export-components */

const inputClass = 'mt-1 w-full rounded-md border border-[#d8e0e5] bg-white px-2.5 py-2 text-xs text-[#24352a] outline-none focus:border-green-700 focus:ring-1 focus:ring-green-100'

function extractList(response) {
  if (Array.isArray(response?.data)) return response.data
  return Array.isArray(response) ? response : []
}

function normalizeReport(report) {
  if (!report || typeof report !== 'object') return report
  return {
    ...report,
    recommendations: report.recommendation ?? report.recommendations ?? '',
    recommendation: report.recommendation ?? report.recommendations ?? '',
  }
}

export async function addFarmerRequest(request) {
  const payload = {
    farmerName: request.farmerName || 'Farmer',
    farmerPhone: request.farmerPhone || '',
    location: request.location || 'Location not provided',
    crop: request.crop || 'Crop not specified',
    requestedOn: request.requestedOn || new Date().toISOString().slice(0, 10),
    status: 'pending',
  }
  const response = await soilTestingApi.createRequest(payload)
  const created = response?.data || response
  window.dispatchEvent(new Event('raithanna-soil-requests-updated'))
  return created
}

export async function acceptFarmerRequest(requestId) {
  const user = getCurrentUser()
  const testerId = user?.id ? String(user.id) : ''
  const response = await soilTestingApi.acceptRequest(requestId, testerId)
  window.dispatchEvent(new Event('raithanna-soil-requests-updated'))
  return response?.data || response
}

export async function rejectFarmerRequest(requestId) {
  const user = getCurrentUser()
  const testerId = user?.id ? String(user.id) : ''
  const response = await soilTestingApi.rejectRequest(requestId, testerId)
  window.dispatchEvent(new Event('raithanna-soil-requests-updated'))
  return response?.data || response
}

function getDocumentValidationError(documentFile) {
  if (documentFile.size > 25 * 1024 * 1024) {
    return 'Choose a soil-test document that is 25 MB or smaller.'
  }
  if (!/\.(pdf|docx?|png|jpe?g)$/i.test(documentFile.name)) {
    return 'Choose a PDF, Word, PNG, or JPEG document.'
  }
  return ''
}

async function uploadSoilReportDocument(documentFile) {
  const uploadedUrl = await uploadFileToS3(documentFile)
  return {
    url: uploadedUrl,
    name: documentFile.name,
  }
}

export async function saveSoilReport(report) {
  const { documentFile, ...reportDetails } = report
  const documentDetails = documentFile?.size > 0
    ? await uploadSoilReportDocument(documentFile)
    : null

  const payload = {
    ...reportDetails,
    requestId: report.acceptedTestId || report.requestId || '',
    recommendation: report.recommendation ?? report.recommendations ?? '',
    ...(documentDetails
      ? {
          documentUrl: documentDetails.url,
          documentName: documentDetails.name,
        }
      : {}),
    status: 'Completed',
  }
  const response = await soilTestingApi.createReport(payload)
  const savedReport = normalizeReport(response?.data || response)
  if (documentDetails) {
    savedReport.documentUrl = resolveUploadedFileUrl(documentDetails.url)
    savedReport.documentName = documentDetails.name
    try {
      saveSoilReportDocument(payload.requestId, documentDetails)
    } catch (error) {
      console.error('Soil report document was saved to the backend, but its browser cache could not be updated.', error)
    }
  }
  window.dispatchEvent(new Event('raithanna-soil-requests-updated'))
  return savedReport
}

export async function attachSoilReportDocument(report, documentFile) {
  const validationError = getDocumentValidationError(documentFile)
  if (validationError) throw new Error(validationError)

  const documentDetails = await uploadSoilReportDocument(documentFile)
  const response = await soilTestingApi.updateReportDocument(report.id, {
    documentUrl: documentDetails.url,
    documentName: documentDetails.name,
  })
  const savedReport = normalizeReport(response?.data || response)
  savedReport.documentUrl = resolveUploadedFileUrl(documentDetails.url)
  savedReport.documentName = documentDetails.name
  try {
    saveSoilReportDocument(report.requestId, documentDetails)
  } catch (error) {
    console.error('Soil report document was saved to the backend, but its browser cache could not be updated.', error)
  }
  window.dispatchEvent(new Event('raithanna-soil-requests-updated'))
  return savedReport
}

function SoilTesterLayout({ children, embedded = false }) {
  if (embedded) {
    return <div className="space-y-4">{children}</div>
  }

  return (
    <main className="mx-auto min-h-[calc(100vh-76px)] w-full max-w-[1200px] bg-[#fbfdfc] px-6 py-8 max-[760px]:min-h-[calc(100vh-110px)] max-[760px]:px-4 max-[760px]:py-6">
      {children}
    </main>
  )
}

const soilTesterHeroImage = 'https://images.pexels.com/photos/8851253/pexels-photo-8851253.jpeg?auto=compress&cs=tinysrgb&w=1200'

export default function SoilTesterDashboard() {
  const [user] = useState(() => {
    try {
      return getCurrentUser()
    } catch (error) {
      console.error('Unable to read the soil tester profile.', error)
      return null
    }
  })
  const [dashboardData, setDashboardData] = useState({
    requests: [],
    acceptedTests: [],
    reports: [],
    loading: true,
    error: '',
  })
  const [activeTab, setActiveTab] = useState('requests')
  const { requests, acceptedTests, reports, error } = dashboardData
  const pendingRequests = requests.filter((r) => (r.status || 'pending').toLowerCase() === 'pending')
  const pendingTests = acceptedTests.filter((test) => (test.status || '').toLowerCase() !== 'completed').length
  const completedTests = acceptedTests.filter((test) => (test.status || '').toLowerCase() === 'completed').length

  const refreshDashboardData = useCallback(async () => {
    try {
      const [reqRes, repRes] = await Promise.all([
        soilTestingApi.getRequests(),
        soilTestingApi.getReports(),
      ])
      const allRequests = extractList(reqRes)
      const allReports = extractList(repRes).map(normalizeReport)
      setDashboardData({
        requests: allRequests.filter((r) => (r.status || 'pending').toLowerCase() === 'pending'),
        acceptedTests: allRequests.filter((r) => {
          const st = (r.status || '').toLowerCase()
          return st === 'accepted' || st === 'completed'
        }),
        reports: allReports,
        loading: false,
        error: '',
      })
    } catch (loadError) {
      console.error('Unable to load soil tester dashboard data:', loadError)
      setDashboardData((current) => ({
        ...current,
        loading: false,
        error: loadError?.message || 'Unable to load soil tester dashboard data from database.',
      }))
    }
  }, [])

  useEffect(() => {
    refreshDashboardData()
    window.addEventListener('raithanna-soil-requests-updated', refreshDashboardData)
    return () => {
      window.removeEventListener('raithanna-soil-requests-updated', refreshDashboardData)
    }
  }, [refreshDashboardData])

  return (
    <div className="flex min-h-screen flex-col justify-between bg-slate-50 font-sans text-gray-800">
      <main className="mx-auto w-full max-w-7xl grow space-y-8 px-4 py-8 sm:px-6 lg:px-8">
        <section className="rounded-3xl border border-gray-200/80 bg-white p-6 shadow-sm sm:p-10">
          <div className="grid grid-cols-1 items-center gap-6 lg:grid-cols-12 lg:gap-4">
            <div className="space-y-5 lg:col-span-6">
              <span className="block min-w-0 max-w-full break-words text-sm font-bold tracking-wide text-emerald-700 sm:text-base">
                {user?.businessName || user?.companyName || 'Company name not set'}
              </span>
              <h1 className="text-3xl font-extrabold leading-tight tracking-tight text-gray-900 sm:text-4xl lg:text-5xl">
                Testing Dashboard
              </h1>
              <p className="text-sm leading-relaxed text-gray-600 sm:text-base">
                Manage soil and water testing requests, record soil test results, and review saved reports.
              </p>
              <div className="grid grid-cols-2 gap-2 pt-1 sm:grid-cols-4">
                <div className="flex items-center gap-2 rounded-xl border border-emerald-100 bg-emerald-50/70 px-3 py-2 text-xs font-semibold text-emerald-900">
                  <MapPin className="h-4 w-4 shrink-0 text-emerald-600" />
                  <span className="truncate">Farmer Services</span>
                </div>
                <div className="flex items-center gap-2 rounded-xl border border-emerald-100 bg-emerald-50/70 px-3 py-2 text-xs font-semibold text-emerald-900">
                  <FileText className="h-4 w-4 shrink-0 text-emerald-600" />
                  <span className="truncate">{pendingRequests.length} Farmer Requests</span>
                </div>
                <div className="flex items-center gap-2 rounded-xl border border-emerald-100 bg-emerald-50/70 px-3 py-2 text-xs font-semibold text-emerald-900">
                  <FlaskConical className="h-4 w-4 shrink-0 text-emerald-600" />
                  <span className="truncate">{pendingTests} Pending Tests</span>
                </div>
                <div className="flex items-center gap-2 rounded-xl border border-emerald-100 bg-emerald-50/70 px-3 py-2 text-xs font-semibold text-emerald-900">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                  <span className="truncate">{reports.length} Saved Reports</span>
                </div>
              </div>
            </div>
            <div className="hidden lg:col-span-1 lg:block" aria-hidden="true" />
            <div className="relative h-64 overflow-hidden rounded-2xl border border-gray-100 shadow-lg sm:h-72 sm:rounded-3xl lg:col-span-5">
              <img
                src={soilTesterHeroImage}
                alt="Scientist examining soil samples in petri dishes"
                className="h-full w-full object-cover"
                loading="lazy"
                referrerPolicy="no-referrer"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-emerald-950/75 via-transparent to-transparent" />
              <div className="absolute bottom-4 left-4 right-4 text-white">
                <span className="rounded-md border border-white/30 bg-white/20 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider backdrop-blur-sm">
                  Soil Testing Services
                </span>
                <p className="mt-2 text-xs font-semibold text-emerald-100">
                  Accurate reports for healthier crops
                </p>
              </div>
            </div>
          </div>
        </section>

        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-5">
            <SoilTesterStatCard title="Farmer Requests" value={pendingRequests.length} subtitle="Requests for testing" icon={FileText} />
            <SoilTesterStatCard title="Accepted Tests" value={acceptedTests.length} subtitle="Tests in your queue" icon={FlaskConical} />
            <SoilTesterStatCard title="Pending Tests" value={pendingTests} subtitle="Awaiting report entry" icon={FilePlus2} />
            <SoilTesterStatCard title="Completed Tests" value={completedTests} subtitle="Reports completed" icon={CheckCircle2} />
            <SoilTesterStatCard title="Saved Reports" value={reports.length} subtitle="Available to review" icon={ClipboardList} />
          </div>

          <div className="flex flex-col items-start justify-between gap-3 border-b border-gray-200 pb-3 sm:flex-row sm:items-center">
            <div className="flex flex-wrap gap-2">
              {[
                { id: 'requests', label: 'Farmer Requests', count: pendingRequests.length, icon: FileText },
                { id: 'add-reports', label: 'Add Reports', count: pendingTests, icon: FlaskConical },
                { id: 'saved-reports', label: 'Saved Reports', count: reports.length, icon: ClipboardList },
              ].map(({ id, label, count, icon: Icon }) => (
                <button
                  aria-pressed={activeTab === id}
                  className={`flex items-center rounded-lg px-4 py-2 text-sm font-bold transition-all ${
                    activeTab === id
                      ? 'bg-emerald-800 text-white shadow-sm'
                      : 'border border-gray-200 bg-white text-gray-700 hover:bg-gray-100'
                  }`}
                  key={id}
                  onClick={() => setActiveTab(id)}
                  type="button"
                >
                  <Icon className="mr-2 h-4 w-4 text-emerald-400" />
                  {label} ({count})
                </button>
              ))}
            </div>
          </div>

          {error && (
            <p className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700" role="alert">
              {error}
            </p>
          )}
          {activeTab === 'requests' && (
            <FarmerRequests embedded onDataChange={refreshDashboardData} />
          )}
          {activeTab === 'add-reports' && (
            <AddReports embedded onDataChange={refreshDashboardData} />
          )}
          {activeTab === 'saved-reports' && <SaveReports embedded />}
        </div>
      </main>
    </div>
  )
}

function SoilTesterStatCard({ title, value, subtitle, icon: Icon }) {
  return (
    <article className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-gray-500">{title}</p>
          <p className="mt-1 text-xl font-bold text-gray-900">{value}</p>
        </div>
        <Icon className="h-5 w-5 text-emerald-600" />
      </div>
      <p className="mt-2 text-xs text-gray-500">{subtitle}</p>
    </article>
  )
}

export function FarmerRequests({ embedded = false, onDataChange }) {
  const [requests, setRequests] = useState([])
  const [loading, setLoading] = useState(true)
  const [submittingId, setSubmittingId] = useState('')
  const [error, setError] = useState('')

  const refreshRequests = useCallback(async () => {
    try {
      const response = await soilTestingApi.getRequests()
      const allRequests = extractList(response)
      setRequests(allRequests.filter((r) => (r.status || 'pending').toLowerCase() === 'pending'))
      setError('')
    } catch (loadError) {
      setError(loadError?.message || 'Unable to load farmer requests from the database.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    Promise.resolve().then(refreshRequests)
    window.addEventListener('raithanna-soil-requests-updated', refreshRequests)
    return () => {
      window.removeEventListener('raithanna-soil-requests-updated', refreshRequests)
    }
  }, [refreshRequests])

  async function handleAccept(id) {
    setSubmittingId(id)
    try {
      await acceptFarmerRequest(id)
      await refreshRequests()
      onDataChange?.()
    } catch (actionError) {
      setError(actionError?.message || 'Unable to accept this request.')
    } finally {
      setSubmittingId('')
    }
  }

  async function handleReject(id) {
    setSubmittingId(id)
    try {
      await rejectFarmerRequest(id)
      await refreshRequests()
      onDataChange?.()
    } catch (actionError) {
      setError(actionError?.message || 'Unable to reject this request.')
    } finally {
      setSubmittingId('')
    }
  }

  return (
    <SoilTesterLayout embedded={embedded}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[#183b27]">Testing Requests</h1>
          <p className="mt-1 text-sm text-[#627266]">Requests from farmers for soil and water testing.</p>
        </div>
        <span className="rounded-full bg-[#dcf8d6] px-3 py-1.5 text-xs font-bold text-[#246433]">
          {requests.length} New Requests
        </span>
      </div>

      {error && <p className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800" role="alert">{error}</p>}

      <div className="mt-5 space-y-3">
        {loading ? (
          <p className="rounded-xl border border-[#e1e9e2] bg-white p-5 text-sm text-[#627266]">Loading testing requests...</p>
        ) : requests.length ? requests.map((request) => (
          <article className="flex flex-wrap items-center gap-4 rounded-xl border border-[#e1e9e2] bg-white p-4 shadow-sm" key={request.id}>
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[#eaf6eb] text-lg font-bold text-[#297445]">
              {String(request.farmerName || 'Farmer').split(' ').map((part) => part[0]).slice(0, 2).join('')}
            </span>
            <div className="min-w-[180px] flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm font-bold text-[#24352a]">{request.farmerName}</h2>
                <span className="rounded-full bg-[#eaf6eb] px-2.5 py-0.5 text-[11px] font-semibold text-[#297445]">
                  {request.testType || 'Soil Testing'}
                </span>
              </div>
              <p className="mt-1 text-xs text-[#64748b]">⌖ &nbsp;{request.location}</p>
              <p className="mt-1 text-xs text-[#64748b]">♧ &nbsp;Crop: {request.crop}</p>
              {request.details && <p className="mt-1 text-xs text-[#64748b]">{request.details}</p>}
            </div>
            <div className="min-w-[130px] border-l border-[#e6ece8] pl-3 text-xs text-[#475569]">
              <p className="font-semibold">▣ Requested On</p>
              <p className="mt-1">{request.requestedOn || 'Date not provided'}</p>
            </div>
            <div className="flex w-full flex-col gap-2 sm:w-auto">
              <button className="rounded-md bg-[#16853b] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0d6c2d] disabled:opacity-60" disabled={submittingId === request.id} onClick={() => handleAccept(request.id)} type="button">
                ✓ Accept
              </button>
              <button className="rounded-md border border-red-500 px-3 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50 disabled:opacity-60" disabled={submittingId === request.id} onClick={() => handleReject(request.id)} type="button">
                × Reject
              </button>
            </div>
          </article>
        )) : (
          <p className="rounded-xl border border-[#e1e9e2] bg-white p-5 text-sm text-[#627266]">No new requests are waiting for review.</p>
        )}
      </div>
    </SoilTesterLayout>
  )
}

function SoilTestReportForm({ test, isSaving, onClose, onSubmit }) {
  return (
    <form className="rounded-xl border border-[#dfe8e2] bg-white p-4 shadow-sm" onSubmit={onSubmit}>
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-sm font-bold text-[#183b27]">Add Soil Test Report</h2>
        <button aria-label="Close report form" className="text-lg text-[#64748b] hover:text-[#183b27]" onClick={onClose} type="button">×</button>
      </div>
      <div className="grid gap-x-3 gap-y-2 sm:grid-cols-2">
        <p className="text-xs text-[#475569]">♙ &nbsp; Farmer: <strong>{test.farmerName}</strong></p>
        <label className="text-xs font-semibold text-[#334155]">Test Date
          <input className={inputClass} name="testDate" required type="date" />
        </label>
        <p className="text-xs text-[#475569]">♧ &nbsp; Crop: <strong>{test.crop}</strong></p>
      </div>
      <h3 className="mb-1 mt-3 text-xs font-bold text-[#334155]">Soil Test Results</h3>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
        {[
          ['soilPh', 'pH'],
          ['nitrogen', 'Nitrogen (N)'],
          ['phosphorus', 'Phosphorus (P)'],
          ['potassium', 'Potassium (K)'],
          ['organicCarbon', 'Organic Carbon'],
        ].map(([name, label]) => (
          <label className="text-[11px] font-semibold text-[#425348]" key={name}>{label}
            <input className={inputClass} name={name} required type="number" step="0.01" />
          </label>
        ))}
      </div>
      <label className="mt-3 block text-xs font-semibold text-[#334155]">Recommendations
        <textarea className={`${inputClass} resize-y`} name="recommendations" required rows={2} />
      </label>
      <label className="mt-3 block text-xs font-semibold text-[#334155]">Report Document (optional)
        <input
          accept=".pdf,.doc,.docx,.png,.jpg,.jpeg"
          className={inputClass}
          name="document"
          type="file"
        />
        <span className="mt-1 block font-normal text-[#64748b]">PDF, Word, PNG, or JPEG; up to 25 MB.</span>
      </label>
      <div className="mt-3 flex justify-end">
        <button className="rounded-md border border-[#238443] px-4 py-2 text-xs font-semibold text-[#176832] hover:bg-[#f1faf2] disabled:opacity-60" disabled={isSaving} type="submit">
          {isSaving ? 'Saving...' : 'Save & Done'}
        </button>
      </div>
    </form>
  )
}

export function AddReports({ embedded = false, onDataChange }) {
  const [tests, setTests] = useState([])
  const [reports, setReports] = useState([])
  const [loading, setLoading] = useState(true)
  const [isSaving, setIsSaving] = useState(false)
  const [uploadingDocumentId, setUploadingDocumentId] = useState('')
  const [selectedId, setSelectedId] = useState('')
  const [activeTab, setActiveTab] = useState('pending')
  const [message, setMessage] = useState('')
  const [showForm, setShowForm] = useState(false)

  const refreshData = useCallback(async () => {
    try {
      const [reqRes, repRes] = await Promise.all([
        soilTestingApi.getRequests(),
        soilTestingApi.getReports(),
      ])
      const allRequests = extractList(reqRes)
      setTests(
        allRequests.filter((r) => {
          const st = (r.status || '').toLowerCase()
          return st === 'accepted' || st === 'completed'
        }),
      )
      setReports(extractList(repRes).map(normalizeReport))
    } catch (error) {
      setMessage(error?.message || 'Unable to load accepted testing data.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    Promise.resolve().then(refreshData)
    window.addEventListener('raithanna-soil-requests-updated', refreshData)
    return () => {
      window.removeEventListener('raithanna-soil-requests-updated', refreshData)
    }
  }, [refreshData])

  const pendingTests = tests.filter(({ status }) => (status || '').toLowerCase() !== 'completed')
  const completedTests = tests.filter(({ status }) => (status || '').toLowerCase() === 'completed')
  const visibleTests = activeTab === 'pending' ? pendingTests : completedTests
  const selectedTest = tests.find(({ id }) => id === selectedId)

  async function handleSave(event) {
    event.preventDefault()
    if (!selectedTest) return
    const formData = new FormData(event.currentTarget)
    const selectedDocument = formData.get('document')
    const documentFile = selectedDocument instanceof File && selectedDocument.size > 0
      ? selectedDocument
      : null
    if (documentFile && documentFile.size > 25 * 1024 * 1024) {
      setMessage('Choose a soil-test document that is 25 MB or smaller.')
      return
    }
    if (documentFile && !/\.(pdf|docx?|png|jpe?g)$/i.test(documentFile.name)) {
      setMessage('Choose a PDF, Word, PNG, or JPEG document.')
      return
    }

    setIsSaving(true)
    try {
      const savedReport = await saveSoilReport({
        acceptedTestId: selectedTest.id,
        farmerName: selectedTest.farmerName,
        location: String(selectedTest.location || '').split(',')[0],
        crop: selectedTest.crop,
        testDate: formData.get('testDate'),
        soilPh: formData.get('soilPh'),
        nitrogen: formData.get('nitrogen'),
        phosphorus: formData.get('phosphorus'),
        potassium: formData.get('potassium'),
        organicCarbon: formData.get('organicCarbon'),
        recommendation: String(formData.get('recommendations') || '').trim(),
        documentFile,
      })
      await refreshData()
      onDataChange?.()
      setActiveTab('completed')
      setShowForm(false)
      setMessage(savedReport.documentWarning || 'Report saved successfully.')
    } catch (error) {
      setMessage(error?.message || 'Unable to save the report.')
    } finally {
      setIsSaving(false)
    }
  }

  async function handleAttachDocument(report, documentFile) {
    if (!documentFile) return

    setUploadingDocumentId(report.id)
    setMessage('')
    try {
      await attachSoilReportDocument(report, documentFile)
      await refreshData()
      onDataChange?.()
      setMessage('Report document uploaded successfully.')
    } catch (error) {
      setMessage(error?.message || 'Unable to upload the report document.')
    } finally {
      setUploadingDocumentId('')
    }
  }

  return (
    <SoilTesterLayout embedded={embedded}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[#183b27]">Accepted Testing Requests</h1>
          <p className="mt-1 text-sm text-[#627266]">Requests you accepted and are pending or in progress.</p>
        </div>
      </div>

      <div className="mt-5 grid grid-cols-2 gap-2 rounded-lg bg-[#edf1f3] p-1">
        <button aria-pressed={activeTab === 'pending'} className={`rounded-md px-3 py-2 text-xs font-semibold ${activeTab === 'pending' ? 'bg-[#d8f8d2] text-[#1f6b32]' : 'text-[#536357]'}`} onClick={() => setActiveTab('pending')} type="button">
          ♧ &nbsp; Pending Tests ({pendingTests.length})
        </button>
        <button aria-pressed={activeTab === 'completed'} className={`rounded-md px-3 py-2 text-xs font-semibold ${activeTab === 'completed' ? 'bg-[#d8f8d2] text-[#1f6b32]' : 'text-[#536357]'}`} onClick={() => setActiveTab('completed')} type="button">
          ◉ &nbsp; Completed ({completedTests.length})
        </button>
      </div>

      {message && <p className="mt-3 text-xs text-[#27653b]" role="status">{message}</p>}

      {activeTab === 'pending' &&
        selectedTest &&
        selectedTest.testType === 'Water Testing' &&
        showForm && (
          <p className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900" role="status">
            This water-testing request is accepted. The report form is only available for soil tests.
          </p>
        )}

      <div className="mt-3 space-y-2">
        {loading ? (
          <p className="rounded-xl border border-[#e1e9e2] bg-white p-4 text-sm text-[#627266]">Loading tests...</p>
        ) : visibleTests.map((test) => {
          const testReport = reports.find((report) => String(report.requestId) === String(test.id))
          return (
            <div className="space-y-2" key={test.id}>
              <article className="flex flex-wrap items-center gap-3 rounded-xl border border-[#e1e9e2] bg-white p-3 shadow-sm">
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#fff0d6] text-sm font-bold text-[#835724]">
                  {String(test.farmerName || 'Farmer').split(' ').map((part) => part[0]).slice(0, 2).join('')}
                </span>
                <div className="min-w-[140px] flex-1">
                  <h2 className="text-sm font-bold text-[#24352a]">{test.farmerName || 'Farmer'}</h2>
                  <p className="mt-1 text-xs font-semibold text-[#475569]">{test.testType || 'Soil Testing'}</p>
                  <p className="mt-1 text-xs text-[#64748b]">⌖ {test.location}</p>
                  <p className="mt-1 text-xs text-[#64748b]">♧ {test.crop}</p>
                </div>
                <span className={`rounded-full px-3 py-1 text-[11px] font-semibold ${(test.status || '').toLowerCase() === 'completed' ? 'bg-[#e7f5eb] text-[#287140]' : 'bg-[#fff1c7] text-[#8a6710]'}`}>
                  {(test.status || '').toLowerCase() === 'completed' ? 'Completed' : 'In Progress'}
                </span>
                {(test.status || '').toLowerCase() !== 'completed' && (
                  <button className="rounded-md border border-[#238443] px-3 py-2 text-xs font-semibold text-[#176832] hover:bg-[#f1faf2]" onClick={() => { setSelectedId(test.id); setShowForm(true); setMessage('') }} type="button">
                    {test.testType === 'Water Testing' ? 'View Water Test' : '▣  Add Report'}
                  </button>
                )}
              </article>
              {activeTab === 'completed' && testReport && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#e1e9e2] bg-white px-3 py-2">
                  <span className="text-xs text-[#475569]">
                    {testReport.documentName || (testReport.documentUrl ? 'Report document attached' : 'No report document attached')}
                  </span>
                  <label className={`cursor-pointer rounded-md border border-[#238443] px-3 py-1.5 text-xs font-semibold text-[#176832] hover:bg-[#f1faf2] ${uploadingDocumentId === testReport.id ? 'pointer-events-none opacity-60' : ''}`}>
                    {uploadingDocumentId === testReport.id
                      ? 'Uploading...'
                      : testReport.documentUrl
                        ? 'Replace document'
                        : 'Attach document'}
                    <input
                      accept=".pdf,.doc,.docx,.png,.jpg,.jpeg"
                      className="sr-only"
                      disabled={uploadingDocumentId === testReport.id}
                      onChange={(event) => {
                        const documentFile = event.target.files?.[0]
                        event.target.value = ''
                        handleAttachDocument(testReport, documentFile)
                      }}
                      type="file"
                    />
                  </label>
                </div>
              )}
              {activeTab === 'pending' &&
                selectedId === test.id &&
                test.testType !== 'Water Testing' &&
                showForm && (
                  <SoilTestReportForm
                    isSaving={isSaving}
                    onClose={() => setShowForm(false)}
                    onSubmit={handleSave}
                    test={test}
                  />
                )}
            </div>
          )
        })}
        {!loading && !visibleTests.length && (
          <p className="rounded-xl border border-[#e1e9e2] bg-white p-4 text-sm text-[#627266]">
            {activeTab === 'pending' ? 'No pending accepted tests.' : 'No completed tests yet.'}
          </p>
        )}
      </div>

      <span className="sr-only">{reports.length} reports saved</span>
    </SoilTesterLayout>
  )
}

export function SaveReports({ embedded = false }) {
  const [reports, setReports] = useState([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [selectedReport, setSelectedReport] = useState(null)
  const [error, setError] = useState('')

  const refreshReports = useCallback(async () => {
    try {
      const response = await soilTestingApi.getReports()
      setReports(extractList(response).map(normalizeReport))
      setError('')
    } catch (loadError) {
      setError(loadError?.message || 'Unable to load saved reports.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    Promise.resolve().then(refreshReports)
    window.addEventListener('raithanna-soil-requests-updated', refreshReports)
    return () => {
      window.removeEventListener('raithanna-soil-requests-updated', refreshReports)
    }
  }, [refreshReports])

  const filteredReports = useMemo(() => {
    const query = search.trim().toLowerCase()
    if (!query) return reports
    return reports.filter((report) =>
      [report.farmerName, report.location, report.crop].some((value) =>
        value?.toLowerCase().includes(query),
      ),
    )
  }, [reports, search])

  function downloadReport(report) {
    const farmerName = String(report.farmerName || 'farmer')
    const content = [
      `Soil Test Report - ${farmerName}`,
      `Location: ${report.location}`,
      `Crop: ${report.crop}`,
      `Test Date: ${report.testDate}`,
      `pH: ${report.soilPh}`,
      `Nitrogen (kg/ha): ${report.nitrogen}`,
      `Phosphorus (kg/ha): ${report.phosphorus}`,
      `Potassium (kg/ha): ${report.potassium}`,
      `Recommendations: ${report.recommendation || report.recommendations || ''}`,
    ].join('\n')
    const url = URL.createObjectURL(new Blob([content], { type: 'text/plain' }))
    const link = document.createElement('a')
    link.href = url
    link.download = `soil-report-${farmerName.toLowerCase().replace(/\s+/g, '-')}.txt`
    link.click()
    URL.revokeObjectURL(url)
  }

  return (
    <SoilTesterLayout embedded={embedded}>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#183b27]">Soil Test Reports</h1>
          <p className="mt-1 text-sm text-[#627266]">All soil testing reports you have completed.</p>
        </div>
        <label className="relative w-full sm:max-w-[300px]">
          <span className="sr-only">Search by farmer name or crop</span>
          <span aria-hidden="true" className="absolute left-3 top-2 text-[#64748b]">⌕</span>
          <input
            className="w-full rounded-lg border border-[#d8e0e5] bg-white py-2 pl-9 pr-3 text-xs outline-none focus:border-green-700"
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search by farmer name or crop..."
            type="search"
            value={search}
          />
        </label>
      </div>

      {error && <p className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800" role="alert">{error}</p>}

      <div className="mt-5 overflow-x-auto rounded-xl border border-[#dbe5dc] bg-white shadow-sm">
        <table className="w-full min-w-[850px] border-collapse text-left text-xs">
          <thead className="bg-[#d9f3d4] text-[#24352a]">
            <tr>
              {['S.No', 'Farmer Name', 'Location', 'Crop', 'Test Date', 'pH', 'N (kg/ha)', 'P (kg/ha)', 'K (kg/ha)', 'Report', 'Action'].map((heading) => (
                <th className="px-3 py-3 font-bold" key={heading}>{heading}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td className="px-4 py-8 text-center text-sm text-[#64748b]" colSpan="11">
                  Loading reports...
                </td>
              </tr>
            ) : filteredReports.map((report, index) => (
              <tr className="border-t border-[#edf1ed] text-[#334155]" key={report.id}>
                <td className="px-3 py-3">{index + 1}</td>
                <td className="whitespace-nowrap px-3 py-3 font-semibold">{report.farmerName}</td>
                <td className="px-3 py-3">{report.location}</td>
                <td className="whitespace-nowrap px-3 py-3"><span className="mr-1 text-[#339149]">♧</span>{report.crop}</td>
                <td className="whitespace-nowrap px-3 py-3">▣ &nbsp;{report.testDate}</td>
                <td className="px-3 py-3">{report.soilPh}</td>
                <td className="px-3 py-3">{report.nitrogen}</td>
                <td className="px-3 py-3">{report.phosphorus}</td>
                <td className="px-3 py-3">{report.potassium}</td>
                <td className="px-3 py-3">
                  <button className="font-semibold text-[#267444] hover:underline" onClick={() => setSelectedReport(report)} type="button">▤ &nbsp;View</button>
                </td>
                <td className="px-3 py-3">
                  <button aria-label={`Download report for ${report.farmerName}`} className="font-bold text-[#267444] hover:text-[#0b5b2b]" onClick={() => downloadReport(report)} type="button">⇩</button>
                </td>
              </tr>
            ))}
            {!loading && !filteredReports.length && (
              <tr>
                <td className="px-4 py-8 text-center text-sm text-[#64748b]" colSpan="11">
                  {search ? 'No reports match your search.' : 'No saved reports yet.'}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {selectedReport && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/40 p-4" onClick={() => setSelectedReport(null)}>
          <section aria-labelledby="report-details-title" aria-modal="true" className="w-full max-w-lg rounded-xl bg-white p-5 shadow-xl" onClick={(event) => event.stopPropagation()} role="dialog">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-[#183b27]" id="report-details-title">Soil Test Report</h2>
              <button aria-label="Close report details" className="text-xl text-[#64748b]" onClick={() => setSelectedReport(null)} type="button">×</button>
            </div>
            <p className="mt-3 text-sm text-[#334155]"><strong>{selectedReport.farmerName}</strong> · {selectedReport.location} · {selectedReport.crop}</p>
            <p className="mt-1 text-xs text-[#64748b]">Test date: {selectedReport.testDate} · pH: {selectedReport.soilPh}</p>
            <p className="mt-4 text-sm font-semibold text-[#334155]">Recommendations</p>
            <p className="mt-1 whitespace-pre-wrap text-sm text-[#5b6b5f]">{selectedReport.recommendation || selectedReport.recommendations}</p>
          </section>
        </div>
      )}
    </SoilTesterLayout>
  )
}
