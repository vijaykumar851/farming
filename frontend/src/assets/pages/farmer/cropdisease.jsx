import { useCallback, useEffect, useRef, useState } from 'react'
import {
  addCropDiseaseRequest,
  CROP_DISEASE_REPORTS_STORAGE_KEY,
  CROP_DISEASE_REQUESTS_STORAGE_KEY,
  CROP_DISEASE_UPDATED_EVENT,
  deleteCropDiseaseRequest,
  getCropDiseaseReports,
  getCropDiseaseRequests,
  syncFarmerCropDiseaseData,
} from '../../../services/cropDiseaseRequests.js'
import { uploadImage } from '../../../services/api.js'
import { AUTH_CHANGE_EVENT, getCurrentUser } from '../../../services/authSession.js'

const fieldClass =
  'w-full rounded-xl border border-[#d7e0eb] bg-white px-4 py-3 text-sm text-[#17243a] outline-none placeholder:text-[#8b9bb3] focus:border-green-700 focus:ring-2 focus:ring-green-100'
const MAX_CROP_PHOTO_SIZE = 700 * 1024

function getFarmerDetails() {
  let user = null
  try {
    user = getCurrentUser()
  } catch (error) {
    console.error('Unable to read the farmer profile for the crop disease request.', error)
  }

  const location = [
    user?.village,
    user?.mandal,
    user?.district,
    user?.state,
  ]
    .filter(Boolean)
    .join(', ')

  const mobile = user?.mobile || user?.phone || ''
  const id = user?.id ? String(user.id) : ''

  return {
    farmerKey: mobile ? `farmer-${mobile}` : (id ? `farmer-${id}` : ''),
    farmerPhone: mobile,
    farmerId: id,
    farmerName: user?.fullName || user?.name || (mobile ? `Farmer ${mobile.slice(-4)}` : 'Farmer'),
    location: location || user?.location || user?.address || 'Location not provided',
  }
}

function getFarmerCases(farmerKey) {
  const requests = getCropDiseaseRequests().filter(
    (request) => request.farmerKey === farmerKey || (request.farmerPhone && farmerKey.includes(request.farmerPhone)),
  )
  const requestIds = new Set(requests.map((request) => request.id))
  const reportsByRequestId = new Map(
    getCropDiseaseReports()
      .filter((report) => requestIds.has(report.requestId))
      .map((report) => [report.requestId, report]),
  )

  return requests
    .map((request) => ({
      ...request,
      crop: request.crop || request.cropName,
      photoDataUrl: request.photoDataUrl || request.photoUrl,
      expertReport: reportsByRequestId.get(request.id) || null,
    }))
    .reverse()
}

function readFarmerCaseState(farmerKey) {
  try {
    return { cases: getFarmerCases(farmerKey), error: '' }
  } catch (error) {
    console.error('Unable to load the farmer crop disease requests.', error)
    return {
      cases: [],
      error: 'Could not load your crop disease requests.',
    }
  }
}

export default function CropDisease() {
  const [farmer, setFarmer] = useState(getFarmerDetails)
  const [caseState, setCaseState] = useState(() =>
    readFarmerCaseState(farmer.farmerKey),
  )
  const [message, setMessage] = useState('')
  const [deleteError, setDeleteError] = useState('')
  const [deletingRequestId, setDeletingRequestId] = useState('')
  const [pendingDeleteCase, setPendingDeleteCase] = useState(null)
  const [selectedExpertReport, setSelectedExpertReport] = useState(null)
  const [shouldScrollToNewest, setShouldScrollToNewest] = useState(false)
  const newestRequestRef = useRef(null)

  const fetchLiveCases = useCallback(async (targetFarmerKey) => {
    let key = targetFarmerKey || farmer.farmerKey
    if (!key) {
      const u = getCurrentUser()
      if (u?.mobile) key = `farmer-${u.mobile}`
      else if (u?.id) key = `farmer-${u.id}`
    }
    if (!key) return

    try {
      const { requests, reports } = await syncFarmerCropDiseaseData(key)
      const requestIds = new Set(requests.map((r) => r.id))
      const reportsByRequestId = new Map(
        reports.filter((rep) => requestIds.has(rep.requestId)).map((rep) => [rep.requestId, rep]),
      )

      const mappedCases = requests.map((req) => ({
        ...req,
        crop: req.crop || req.cropName,
        photoDataUrl: req.photoDataUrl || req.photoUrl,
        expertReport: reportsByRequestId.get(req.id) || null,
      }))

      setCaseState({ cases: mappedCases, error: '' })
    } catch (err) {
      console.warn('Could not sync live farmer crop disease data:', err)
    }
  }, [farmer.farmerKey])

  useEffect(() => {
    // Initial fetch from backend
    fetchLiveCases()

    // Real-time polling every 3.5 seconds to display expert diagnoses automatically
    const pollInterval = setInterval(() => {
      fetchLiveCases()
    }, 3500)

    const handleAuthChange = () => {
      const updatedFarmer = getFarmerDetails()
      setFarmer(updatedFarmer)
      fetchLiveCases(updatedFarmer.farmerKey)
    }

    const refreshCases = (event) => {
      if (
        event?.type === CROP_DISEASE_UPDATED_EVENT ||
        event?.key === CROP_DISEASE_REQUESTS_STORAGE_KEY ||
        event?.key === CROP_DISEASE_REPORTS_STORAGE_KEY ||
        !event
      ) {
        setCaseState(readFarmerCaseState(farmer.farmerKey))
      }
    }

    window.addEventListener(CROP_DISEASE_UPDATED_EVENT, refreshCases)
    window.addEventListener(AUTH_CHANGE_EVENT, handleAuthChange)

    return () => {
      clearInterval(pollInterval)
      window.removeEventListener(CROP_DISEASE_UPDATED_EVENT, refreshCases)
      window.removeEventListener(AUTH_CHANGE_EVENT, handleAuthChange)
    }
  }, [farmer.farmerKey, fetchLiveCases])

  useEffect(() => {
    if (!shouldScrollToNewest) return
    newestRequestRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    setShouldScrollToNewest(false)
  }, [caseState.cases, shouldScrollToNewest])

  useEffect(() => {
    if (!pendingDeleteCase || deletingRequestId) return undefined

    function handleDeleteDialogKeyDown(event) {
      if (event.key === 'Escape') {
        setPendingDeleteCase(null)
        setDeleteError('')
      }
    }

    window.addEventListener('keydown', handleDeleteDialogKeyDown)
    return () => window.removeEventListener('keydown', handleDeleteDialogKeyDown)
  }, [pendingDeleteCase, deletingRequestId])

  async function handleSubmit(event) {
    event.preventDefault()
    const form = event.currentTarget
    const formData = new FormData(form)
    const photoFile = formData.get('cropPhoto')

    if (photoFile && photoFile.size > MAX_CROP_PHOTO_SIZE) {
      setMessage('Crop photograph must be 700 KB or smaller.')
      return
    }

    try {
      const currentFarmer = getFarmerDetails()
      const photoUrl = (photoFile && photoFile.size > 0) ? await uploadImage(photoFile) : ''

      const newCaseData = {
        ...currentFarmer,
        crop: String(formData.get('crop') || '').trim(),
        cropName: String(formData.get('crop') || '').trim(),
        dateNoticed: String(formData.get('dateNoticed') || ''),
        affectedArea: String(formData.get('affectedArea') || '').trim(),
        symptoms: String(formData.get('symptoms') || '').trim(),
        photo: photoFile?.name || '',
        photoDataUrl: photoUrl,
        photoUrl,
        status: 'Pending',
        isDemo: false,
      }

      const savedRequest = await addCropDiseaseRequest(newCaseData)

      // Optimistically update case state so the farmer sees the submitted case immediately below
      const formattedSavedCase = {
        ...savedRequest,
        crop: savedRequest.crop || savedRequest.cropName,
        photoDataUrl: savedRequest.photoDataUrl || savedRequest.photoUrl,
        expertReport: null,
      }

      setCaseState((prev) => ({
        cases: [
          formattedSavedCase,
          ...prev.cases.filter((c) => c.id !== formattedSavedCase.id),
        ],
        error: '',
      }))

      form.reset()
      setShouldScrollToNewest(true)
      setMessage('')

      // Sync with backend to ensure persistence
      fetchLiveCases(currentFarmer.farmerKey)
    } catch (error) {
      console.error('Unable to submit the crop disease request.', error)
      setMessage('Could not submit your request. Please try again.')
    }
  }

  async function confirmDeleteRequest() {
    if (!pendingDeleteCase) return
    const requestId = pendingDeleteCase.id
    setDeleteError('')
    setDeletingRequestId(requestId)
    try {
      await deleteCropDiseaseRequest(requestId)
      setPendingDeleteCase(null)
    } catch (error) {
      console.error('Unable to delete the crop disease request.', error)
      setDeleteError('Could not delete this request. Please try again.')
    } finally {
      setDeletingRequestId('')
    }
  }

  return (
    <main className="min-h-[calc(100vh-76px)] bg-[#f5f8f5] px-6 py-8 max-[760px]:min-h-[calc(100vh-110px)] max-[760px]:px-4">
      <div className="mx-auto max-w-[1300px]">
        <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#39895b]">
          Raithanna Portal
        </p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-[#132239]">
          Add Diseased Crop
        </h1>
        <p className="mt-2 text-sm text-[#64748b]">
          Submit crop health concerns and share photographs with an agriculture expert.
        </p>

        <form
          className="mt-6 rounded-2xl bg-white p-6 shadow-[0_8px_28px_rgba(27,45,65,0.06)] max-[600px]:p-4"
          onSubmit={handleSubmit}
        >
          <h2 className="text-sm font-bold text-[#132239]">Request information</h2>
          <p className="mt-1 text-xs text-[#64748b]">Fields marked with * are required</p>

          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <label className="block text-xs font-medium text-[#27364b]" htmlFor="crop-name">
              Select crop *
              <input
                className={`${fieldClass} mt-2`}
                id="crop-name"
                name="crop"
                placeholder="Enter select crop"
                required
                type="text"
              />
            </label>
            <label className="block text-xs font-medium text-[#27364b]" htmlFor="date-noticed">
              Date noticed *
              <input
                className={`${fieldClass} mt-2`}
                id="date-noticed"
                name="dateNoticed"
                required
                type="date"
              />
            </label>
            <label className="block text-xs font-medium text-[#27364b]" htmlFor="affected-area">
              Affected area
              <input
                className={`${fieldClass} mt-2`}
                id="affected-area"
                name="affectedArea"
                placeholder="Enter affected area"
                type="text"
              />
            </label>
          </div>

          <label className="mt-4 block text-xs font-medium text-[#27364b]" htmlFor="symptoms">
            Describe the symptoms
            <textarea
              className={`${fieldClass} mt-2 min-h-20 resize-y`}
              id="symptoms"
              name="symptoms"
              placeholder="Enter describe the symptoms"
              rows={3}
            />
          </label>

          <label className="mt-4 block text-xs font-medium text-[#27364b]" htmlFor="crop-photo">
            Upload crop photograph <span className="font-normal text-[#64748b]">(up to 700 KB)</span>
            <input
              accept="image/*"
              className="mt-2 block w-full cursor-pointer rounded-xl border border-dashed border-[#cbd7e5] bg-white px-4 py-3 text-sm text-[#64748b] file:mr-3 file:cursor-pointer file:border-0 file:bg-transparent file:text-sm file:text-[#64748b]"
              id="crop-photo"
              name="cropPhoto"
              type="file"
            />
          </label>

          <button
            className="mt-4 rounded-xl bg-[#247342] px-5 py-3 text-sm font-bold text-white transition hover:bg-[#1d6036] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green-800"
            type="submit"
          >
            Submit request
          </button>
          {message && (
            <p className="mt-3 text-sm text-red-700" role="alert">
              {message}
            </p>
          )}
        </form>

        {caseState.error && (
          <p className="mt-5 rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-900" role="alert">
            {caseState.error}
          </p>
        )}

        <section
          aria-label="Submitted crop disease requests"
          aria-live="polite"
          className="mt-8 space-y-4"
        >
          <div className="flex items-center justify-between border-b border-gray-200 pb-3">
            <div>
              <h2 className="text-xl font-bold text-gray-900">Your Crop Health Requests</h2>
              <p className="text-xs text-gray-500">Live submissions, diagnosis reports, and expert guidance from Agricultural Experts</p>
            </div>
            <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800">
              {caseState.cases.length} case{caseState.cases.length === 1 ? '' : 's'}
            </span>
          </div>

          {caseState.cases.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-gray-300 bg-white p-8 text-center shadow-sm">
              <span className="text-3xl">🩺</span>
              <h3 className="mt-2 text-sm font-bold text-gray-800">No crop disease requests yet</h3>
              <p className="mt-1 text-xs text-gray-500">
                Submit crop symptoms and photographs above to receive a professional diagnosis and recommendations.
              </p>
            </div>
          ) : (
            caseState.cases.map((cropCase, index) => (
              <article
                className="scroll-mt-24 rounded-2xl border border-gray-200 bg-white p-4 shadow-sm sm:p-5"
                key={cropCase.id}
                ref={index === 0 ? newestRequestRef : undefined}
              >
                <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-bold text-gray-900">{cropCase.farmerName}</h2>
                      <span
                        className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${
                          cropCase.expertReport
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {cropCase.expertReport ? 'Report ready' : 'Awaiting review'}
                      </span>
                    </div>
                    <p className="mt-2 text-xs text-gray-500">
                      <span aria-hidden="true" className="mr-1 text-emerald-600">●</span>
                      {cropCase.location || 'Location not provided'}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    {cropCase.expertReport ? (
                      <button
                        className="inline-flex min-h-10 items-center justify-center rounded-lg border border-emerald-700 px-4 py-2 text-sm font-bold text-emerald-800 hover:bg-emerald-50 cursor-pointer"
                        onClick={() => setSelectedExpertReport(cropCase.expertReport)}
                        type="button"
                      >
                        View Report
                      </button>
                    ) : (
                      <div
                        aria-live="polite"
                        className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-800"
                        role="status"
                      >
                        <span aria-hidden="true" className="relative flex h-2.5 w-2.5">
                          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-amber-500 opacity-50" />
                          <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-amber-600" />
                        </span>
                        In progress
                      </div>
                    )}
                    <button
                      className="inline-flex min-h-10 items-center justify-center rounded-lg border border-red-200 px-4 py-2 text-sm font-semibold text-red-700 transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-60"
                      disabled={Boolean(deletingRequestId)}
                      onClick={() => {
                        setDeleteError('')
                        setPendingDeleteCase(cropCase)
                      }}
                      type="button"
                    >
                      {deletingRequestId === cropCase.id ? 'Deleting…' : 'Delete'}
                    </button>
                  </div>
                </div>

                <div className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
                  <p><strong>Crop:</strong> {cropCase.crop}</p>
                  <p><strong>Date noticed:</strong> {cropCase.dateNoticed || 'Not provided'}</p>
                  {cropCase.affectedArea && (
                    <p><strong>Affected area:</strong> {cropCase.affectedArea}</p>
                  )}
                </div>
                <p className="mt-3 whitespace-pre-wrap rounded-xl bg-slate-50 p-3 text-sm text-gray-700">
                  <strong>Symptoms:</strong> {cropCase.symptoms || 'No symptom description provided.'}
                </p>
                {(cropCase.photoDataUrl || cropCase.photoUrl) && (
                  <img
                    alt={`Crop submitted by ${cropCase.farmerName}`}
                    className="mt-3 max-h-56 rounded-xl border border-gray-200 object-contain"
                    src={cropCase.photoDataUrl || cropCase.photoUrl}
                  />
                )}
              </article>
            ))
          )}
        </section>
      </div>

      {selectedExpertReport && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/50 p-4"
          onClick={() => setSelectedExpertReport(null)}
        >
          <section
            aria-labelledby="crop-expert-report-title"
            aria-modal="true"
            className="my-auto max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl"
            onClick={(event) => event.stopPropagation()}
            role="dialog"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-lg font-bold text-gray-900" id="crop-expert-report-title">
                  Crop Health Report
                </h2>
                <p className="mt-1 text-xs text-gray-500">
                  {selectedExpertReport.crop} · {selectedExpertReport.farmerName}
                </p>
              </div>
              <button
                aria-label="Close crop health report"
                className="rounded-lg px-2 py-1 text-gray-500 hover:bg-gray-100 cursor-pointer"
                onClick={() => setSelectedExpertReport(null)}
                type="button"
              >
                ×
              </button>
            </div>
            <dl className="mt-5 space-y-3 text-sm">
              <div>
                <dt className="font-semibold text-gray-800">
                  Diagnosis{selectedExpertReport.severity ? ` · ${selectedExpertReport.severity}` : ''}
                </dt>
                <dd className="mt-1 whitespace-pre-wrap text-gray-600">{selectedExpertReport.diagnosis}</dd>
              </div>
              <div>
                <dt className="font-semibold text-gray-800">Findings</dt>
                <dd className="mt-1 whitespace-pre-wrap text-gray-600">{selectedExpertReport.findings}</dd>
              </div>
              <div>
                <dt className="font-semibold text-gray-800">Recommended actions</dt>
                <dd className="mt-1 whitespace-pre-wrap text-gray-600">{selectedExpertReport.recommendations}</dd>
              </div>
              {selectedExpertReport.followUp && (
                <div>
                  <dt className="font-semibold text-gray-800">Follow-up</dt>
                  <dd className="mt-1 whitespace-pre-wrap text-gray-600">{selectedExpertReport.followUp}</dd>
                </div>
              )}
            </dl>
            {selectedExpertReport.attachmentDataUrl && (
              <a
                className="mt-5 inline-flex items-center rounded-lg border border-emerald-700 px-3 py-2 text-sm font-bold text-emerald-800 hover:bg-emerald-50"
                download={selectedExpertReport.attachmentName || 'crop-health-report'}
                href={selectedExpertReport.attachmentDataUrl}
              >
                Download {selectedExpertReport.attachmentName || 'attached report'}
              </a>
            )}
          </section>
        </div>
      )}
      {pendingDeleteCase && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm"
          onClick={(event) => {
            if (event.target === event.currentTarget && !deletingRequestId) {
              setPendingDeleteCase(null)
              setDeleteError('')
            }
          }}
        >
          <section
            aria-labelledby="delete-crop-request-title"
            aria-modal="true"
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl"
            role="dialog"
          >
            <h2 className="text-lg font-bold text-gray-900" id="delete-crop-request-title">
              Delete crop disease request?
            </h2>
            <p className="mt-2 text-sm leading-6 text-gray-600">
              This will permanently delete the request for <strong>{pendingDeleteCase.crop || pendingDeleteCase.cropName || 'this crop'}</strong>
              {' '}and its linked expert report, if available.
            </p>
            {deleteError && (
              <p className="mt-3 text-sm text-red-700" role="alert">{deleteError}</p>
            )}
            <div className="mt-6 flex justify-end gap-3">
              <button
                autoFocus
                className="rounded-lg border border-gray-200 px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-60"
                disabled={Boolean(deletingRequestId)}
                onClick={() => {
                  setPendingDeleteCase(null)
                  setDeleteError('')
                }}
                type="button"
              >
                Cancel
              </button>
              <button
                className="rounded-lg bg-red-700 px-4 py-2 text-sm font-semibold text-white hover:bg-red-800 disabled:cursor-not-allowed disabled:opacity-60"
                disabled={Boolean(deletingRequestId)}
                onClick={confirmDeleteRequest}
                type="button"
              >
                {deletingRequestId ? 'Deleting…' : 'Delete request'}
              </button>
            </div>
          </section>
        </div>
      )}
    </main>
  )
}
