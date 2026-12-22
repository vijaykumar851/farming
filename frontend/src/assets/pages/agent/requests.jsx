import { useEffect, useMemo, useState } from 'react'
import AgentSidebar from './sidebar.jsx'
import {
  getAgentRequestsFromStorage,
  saveAgentRequestsToStorage,
} from '../applicationStore.js'
import { addFarmerRequest } from '../tester/tester.jsx'
import { getCurrentUser, AUTH_CHANGE_EVENT, initAuthSession } from '../../../services/authSession.js'
import { agentApi, notificationMessageApi } from '../../../services/api.js'
import {
  MACHINERY_VENDOR_REQUESTS_USER_ID,
  MANPOWER_VENDOR_REQUESTS_USER_ID,
  FENCING_VENDOR_REQUESTS_USER_ID,
  FERTILIZER_VENDOR_REQUESTS_USER_ID,
  AGRO_INPUT_VENDOR_REQUESTS_USER_ID,
} from '../../../services/notificationRecipients.js'

// eslint-disable-next-line react-refresh/only-export-components
export function getAgentRequests() {
  if (typeof window === 'undefined') {
    return agentRequests
  }

  try {
    const savedRequests = getAgentRequestsFromStorage()
    return [
      ...savedRequests,
      ...agentRequests.filter(
        (request) => !savedRequests.some((saved) => saved.id === request.id),
      ),
    ]
  } catch (error) {
    console.error('Unable to load saved requests.', error)
    return [...agentRequests]
  }
}

const agentRequests = []

const statusStyles = {
  New: 'border-blue-100 bg-blue-50 text-blue-700',
  Contacted: 'border-amber-100 bg-amber-50 text-amber-700',
  'Vendor Search': 'border-violet-100 bg-violet-50 text-violet-700',
  'Quotation Received': 'border-purple-100 bg-purple-50 text-purple-700',
  Confirmed: 'border-emerald-100 bg-emerald-50 text-emerald-700',
  Completed: 'border-green-100 bg-green-50 text-green-700',
  Cancelled: 'border-red-100 bg-red-50 text-red-700',
}

const requestStatusOptions = [
  'New',
  'Contacted',
  'Requirement Confirmed',
  'Vendor Search',
  'Vendor Contacted',
  'Waiting for Response',
  'Quotation Received',
  'Confirmed',
  'Completed',
  'Cancelled',
]

function formatRequestTimestamp(value) {
  if (!value) return 'Not provided'
  const timestamp = new Date(value)
  return Number.isNaN(timestamp.getTime())
    ? String(value)
    : timestamp.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
}

function getAcceptedSupplierResponses(notifications) {
  const acceptedVendors = notifications.flatMap((notification) => {
    if (![
      'machinery-order-request-status',
      'farm-labour-order-status',
      'fencing-order-status',
      'agro-input-order-status',
    ].includes(notification?.type)) return []
    try {
      const update = JSON.parse(notification.message || '{}')
      if (update.status !== 'Accepted' || !update.sourceRequestId) return []
      return [{
        ...update,
        supplierType: notification.type === 'farm-labour-order-status'
          ? 'manpower'
          : notification.type === 'fencing-order-status'
            ? 'fencing'
            : notification.type === 'agro-input-order-status'
              ? /seed/i.test(update.productCategory || '')
                ? 'seeds'
                : /pesticid/i.test(update.productCategory || '')
                  ? 'pesticides'
                  : 'fertilizers'
              : 'machinery',
        notificationId: notification.id,
        acceptedAt: notification.createdAt || update.updatedAt,
      }]
    } catch (error) {
      console.warn('Could not read a supplier response.', error)
      return []
    }
  })

  acceptedVendors.sort((left, right) => {
    const leftTime = Date.parse(left.acceptedAt || '') || 0
    const rightTime = Date.parse(right.acceptedAt || '') || 0
    return leftTime - rightTime ||
      String(left.notificationId).localeCompare(String(right.notificationId))
  })

  return acceptedVendors.reduce((vendorsByRequest, vendor) => {
    const requestId = String(vendor.sourceRequestId)
    const suppliers = vendorsByRequest.get(requestId) || {}
    if (!suppliers[vendor.supplierType]) suppliers[vendor.supplierType] = vendor
    vendorsByRequest.set(requestId, suppliers)
    return vendorsByRequest
  }, new Map())
}

function RequestDetails({ request, onBack, onSave, acceptedSuppliers }) {
  const [status, setStatus] = useState(request.status)
  const [machine, setMachine] = useState(request.machine)
  const [notes, setNotes] = useState(request.notes || '')
  const [verified, setVerified] = useState(request.verified || false)
  const [notice, setNotice] = useState('')
  const [savingProgressStep, setSavingProgressStep] = useState('')
  const [savingRequirement, setSavingRequirement] = useState('')
  const [machineItems, setMachineItems] = useState(() => {
    if (Array.isArray(request.machineItems) && request.machineItems.length > 0) {
      return request.machineItems
    }

    const existingDetails =
      request.requirementDetails?.['Farm Machines'] ||
      request.requirementDetails?.['Farm Machinery'] ||
      ''
    return [{ name: existingDetails, cost: '' }]
  })
  const [supplyItems, setSupplyItems] = useState(() =>
    Object.fromEntries(
      request.requirements
        .filter((requirement) => /^(seeds|fertilizers|pesticides)$/i.test(requirement.trim()))
        .map((requirement) => [
          requirement,
          Array.isArray(request.supplyItems?.[requirement]) &&
          request.supplyItems[requirement].length > 0
            ? request.supplyItems[requirement]
            : [{ name: request.requirementDetails?.[requirement] || '', cost: '' }],
        ]),
    ),
  )
  const [requirementDetails, setRequirementDetails] = useState(
    request.requirementDetails || {},
  )
  const [notificationCounts, setNotificationCounts] = useState(
    request.notificationCounts || {},
  )
  const progress = request.progress || {
    agentNotified: false,
    needStatuses: {},
    completed: false,
  }
  const needStatuses = progress.needStatuses || {}
  const progressRequirements = request.requirements.filter(
    (requirement) => requirement !== 'General Support',
  )

  const progressSteps = [
    { name: 'formFilled', label: 'Form filled', done: true, canComplete: false },
    {
      name: 'agentNotified',
      label: 'Agent notified',
      done: progress.agentNotified,
      canComplete: true,
    },
    ...progressRequirements.map((requirement, index) => ({
      name: requirement,
      label: requirement,
      done: Boolean(needStatuses[requirement]),
      canComplete:
        progress.agentNotified &&
        progressRequirements
          .slice(0, index)
          .every((previous) => needStatuses[previous]),
    })),
    {
      name: 'completed',
      label: 'Completed',
      done: progress.completed,
      canComplete:
        progress.agentNotified &&
        progressRequirements.every(
          (requirement) => needStatuses[requirement],
        ),
    },
  ]

  async function markProgressDone(stepName) {
    const updatedProgress =
      stepName === 'agentNotified'
        ? { ...progress, agentNotified: true }
        : stepName === 'completed'
          ? { ...progress, completed: true }
          : {
              ...progress,
              needStatuses: {
                ...needStatuses,
                [stepName]: true,
              },
            }

    setSavingProgressStep(stepName)
    setNotice('')
    try {
      const saved = await onSave(request.id, { progress: updatedProgress })
      if (saved === false) {
        setNotice(`Unable to save ${stepName}. Please try again.`)
        return
      }

      setNotice(
        `${stepName === 'agentNotified' ? 'Agent notified' : stepName} marked done.`,
      )
    } catch (error) {
      console.error(`Unable to save progress for ${stepName}.`, error)
      setNotice(`Unable to save ${stepName}. Please try again.`)
    } finally {
      setSavingProgressStep('')
    }
  }

  function saveUpdates() {
    onSave(request.id, {
      status,
      machine,
      notes,
      verified,
      machineItems,
      supplyItems,
      requirementDetails,
      notificationCounts,
    })
    setNotice('Request details and agent updates saved.')
  }

  async function saveRequirement(requirement) {
    const isMachineRequirement = /farm\s*machines?|machinery/i.test(requirement)
    const isSupplyRequirement = /^(seeds|fertilizers|pesticides)$/i.test(requirement.trim())
    const updates = {
      requirementDetails: {
        ...(request.requirementDetails || {}),
        [requirement]: requirementDetails[requirement] || '',
      },
    }

    if (isMachineRequirement) {
      updates.machine = machine
      updates.machineItems = machineItems
    } else if (isSupplyRequirement) {
      updates.supplyItems = {
        ...(request.supplyItems || {}),
        [requirement]: supplyItems[requirement] || [],
      }
    }

    setSavingRequirement(requirement)
    try {
      const saved = await onSave(request.id, updates)
      setNotice(
        saved === false
          ? `Unable to save ${requirement}. Please try again.`
          : `${requirement} details saved.`,
      )
    } catch (error) {
      console.error(`Unable to save ${requirement} details.`, error)
      setNotice(`Unable to save ${requirement}. Please try again.`)
    } finally {
      setSavingRequirement('')
    }
  }

  function updateRequirementItems(requirement, updateItems) {
    if (/farm\s*machines?|machinery/i.test(requirement)) {
      setMachineItems(updateItems)
      return
    }

    setSupplyItems((current) => ({
      ...current,
      [requirement]: updateItems(current[requirement] || [{ name: '', cost: '' }]),
    }))
  }

  function updateBasicRequirement(requirement, nameField, field, value) {
    setRequirementDetails((current) => {
      const existing = current[requirement]
      const details = existing && typeof existing === 'object' && !Array.isArray(existing)
        ? existing
        : { [nameField]: typeof existing === 'string' ? existing : '', cost: '' }
      return {
        ...current,
        [requirement]: { ...details, [field]: value },
      }
    })
  }

  async function notifySupplier(requirement) {
    if (/farm\s*machines?|machinery/i.test(requirement)) {
      const farmerId = request.farmerId ? String(request.farmerId) : ''
      if (!farmerId) {
        setNotice('Cannot notify machinery vendors because this request has no farmer account ID.')
        return
      }

      const savedMachineItems = machineItems
        .map(({ name, cost }) => ({
          name: String(name || '').trim(),
          cost: String(cost || '').trim(),
        }))
        .filter(({ name, cost }) => name || cost)
      if (
        savedMachineItems.length === 0 ||
        savedMachineItems.some(
          ({ name, cost }) =>
            !name || !cost || !Number.isFinite(Number(cost)) || Number(cost) < 0,
        )
      ) {
        setNotice('Enter both a machine name and its cost for each machine before notifying suppliers.')
        return
      }

      const machineDetails = savedMachineItems
        .map(({ name, cost }) => `${name} — ₹${Number(cost).toLocaleString('en-IN')}`)
        .join('\n')
      const machineName =
        savedMachineItems[0].name ||
        (machine && machine !== 'Other' ? machine : '') ||
        (request.machine && request.machine !== 'Other' ? request.machine : '')
      const requestId = `agent-machinery-${request.id}`
      const machineryRequest = {
        requestId,
        sourceRequestId: request.id,
        broadcastToMachineryVendors: true,
        productId: String(request.farmerCropNeedId || request.id),
        productName: machineName,
        machineName,
        machineryType: machineName,
        machineItems: savedMachineItems,
        description: `${machineDetails}\nRequested for ${request.crop || 'the farmer crop need'}.`,
        quantity: 1,
        unit: 'unit',
        date: request.requestedDate || '',
        location: request.location || '',
        cropName: request.crop || '',
        farmerName: request.farmer || request.farmerName || 'Farmer',
        farmerId,
        buyerId: farmerId,
        buyerNotificationId: farmerId,
        buyerRole: 'Farmer',
        vendorRecipientId: MACHINERY_VENDOR_REQUESTS_USER_ID,
        vendorName: 'Machinery vendors',
        status: 'Pending',
        createdAt: new Date().toISOString(),
      }

      try {
        await notificationMessageApi.createNotification({
          userId: MACHINERY_VENDOR_REQUESTS_USER_ID,
          userRole: 'Vendor',
          title: `New farm machinery request: ${machineName}`,
          message: JSON.stringify(machineryRequest),
          type: 'machinery-order-request',
          isRead: false,
        })
      } catch (error) {
        console.error('Unable to notify machinery vendors.', error)
        setNotice('Could not send this request to Machinery Vendor Requests. Please try again.')
        return
      }

      const updatedCounts = {
        ...notificationCounts,
        [requirement]: (notificationCounts[requirement] || 0) + 1,
      }
      setNotificationCounts(updatedCounts)
      onSave(request.id, {
        machine,
        machineItems: savedMachineItems,
        requirementDetails,
        notificationCounts: updatedCounts,
      })
      window.dispatchEvent(new Event('raithanna-notifications-updated'))
      setNotice('Farm machine request sent to the machinery vendors.')
      return
    }

    if (/^(seeds|fertilizers|pesticides)$/i.test(requirement.trim())) {
      const farmerId = request.farmerId ? String(request.farmerId) : ''
      if (!farmerId) {
        setNotice(`Cannot notify ${requirement.toLowerCase()} suppliers because this request has no farmer account ID.`)
        return
      }

      const productCategory = requirement.trim()
      const agroInputDetails = requirementDetails[requirement]?.trim() || ''
      const hasItemFields = /^(seeds|fertilizers|pesticides)$/i.test(productCategory)
      const savedSupplyItems = hasItemFields
        ? (supplyItems[requirement] || [])
            .map(({ name, cost }) => ({
              name: String(name || '').trim(),
              cost: String(cost || '').trim(),
            }))
            .filter(({ name, cost }) => name || cost)
        : []
      if (
        hasItemFields &&
        (
          savedSupplyItems.length === 0 ||
          savedSupplyItems.some(
            ({ name, cost }) =>
              !name || !cost || !Number.isFinite(Number(cost)) || Number(cost) < 0,
          )
        )
      ) {
        setNotice('Enter both an item name and its cost for each item before notifying suppliers.')
        return
      }

      const itemDetails = savedSupplyItems
        .map(({ name, cost }) => `${name} — ₹${Number(cost).toLocaleString('en-IN')}`)
        .join('\n')
      const productName = hasItemFields
        ? savedSupplyItems[0].name
        : agroInputDetails.split(/[,;\n]/)[0].trim() || `${productCategory} supplies`
      const agroInputRequest = {
        requestId: `agent-agro-input-${productCategory.toLowerCase()}-${request.id}`,
        sourceRequestId: request.id,
        broadcastToAgroInputVendors: true,
        productId: String(request.farmerCropNeedId || request.id),
        productName,
        productCategory,
        supplyItems: savedSupplyItems,
        description: hasItemFields
          ? `${itemDetails}\nRequested for ${request.crop || 'the farmer crop need'}.`
          : agroInputDetails || `${productCategory} requested for ${request.crop || 'the farmer crop need'}.`,
        quantity: 'As requested',
        unit: productCategory.toLowerCase() === 'pesticides'
          ? 'bottle'
          : productCategory.toLowerCase() === 'seeds'
            ? 'bag'
            : 'bag',
        date: request.requestedDate || '',
        location: request.location || '',
        cropName: request.crop || '',
        farmerName: request.farmer || request.farmerName || 'Farmer',
        farmerId,
        buyerId: farmerId,
        buyerNotificationId: farmerId,
        buyerRole: 'Farmer',
        vendorRecipientId: AGRO_INPUT_VENDOR_REQUESTS_USER_ID,
        vendorName: 'Agro-input suppliers',
        status: 'Pending',
        createdAt: new Date().toISOString(),
      }

      try {
        await notificationMessageApi.createNotification({
          userId: AGRO_INPUT_VENDOR_REQUESTS_USER_ID,
          userRole: 'Vendor',
          title: `New ${productCategory} request: ${productName}`,
          message: JSON.stringify(agroInputRequest),
          type: 'agro-input-order-request',
          isRead: false,
        })
      } catch (error) {
        console.error('Unable to notify agro-input suppliers.', error)
        setNotice(`Could not send this ${productCategory} request to the Service Provider page. Please try again.`)
        return
      }

      const updatedCounts = {
        ...notificationCounts,
        [requirement]: (notificationCounts[requirement] || 0) + 1,
      }
      setNotificationCounts(updatedCounts)
      onSave(request.id, {
        supplyItems,
        requirementDetails,
        notificationCounts: updatedCounts,
      })
      window.dispatchEvent(new Event('raithanna-notifications-updated'))
      setNotice(`${productCategory} request sent to the Service Provider page.`)
      return
    }

    if (/fencing/i.test(requirement)) {
      const farmerId = request.farmerId ? String(request.farmerId) : ''
      if (!farmerId) {
        setNotice('Cannot notify fencing suppliers because this request has no farmer account ID.')
        return
      }

      const savedFencingDetails = requirementDetails[requirement]
      const fencingType = typeof savedFencingDetails === 'string'
        ? savedFencingDetails.trim()
        : String(savedFencingDetails?.fencingType || '').trim()
      const fencingCost = typeof savedFencingDetails === 'object' && savedFencingDetails
        ? String(savedFencingDetails.cost || '').trim()
        : ''
      const serviceName = fencingType.split(/[,;\n]/)[0].trim() || 'Fencing service'
      const fencingDescription = [
        fencingType ? `Fencing type: ${fencingType}` : '',
        fencingCost ? `Estimated cost: ₹${fencingCost}` : '',
      ].filter(Boolean).join(' · ')
      const fencingRequest = {
        requestId: `agent-fencing-${request.id}`,
        sourceRequestId: request.id,
        broadcastToFencingVendors: true,
        productId: String(request.farmerCropNeedId || request.id),
        productName: serviceName,
        serviceName,
        fencingType: serviceName,
        description: fencingDescription || `Fencing requested for ${request.crop || 'the farmer crop need'}.`,
        estimatedCost: fencingCost,
        price: Number(fencingCost) || 0,
        quantity: 'As requested',
        unit: 'project',
        date: request.requestedDate || '',
        location: request.location || '',
        cropName: request.crop || '',
        farmerName: request.farmer || request.farmerName || 'Farmer',
        farmerId,
        buyerId: farmerId,
        buyerNotificationId: farmerId,
        buyerRole: 'Farmer',
        vendorRecipientId: FENCING_VENDOR_REQUESTS_USER_ID,
        vendorName: 'Fencing suppliers',
        status: 'Pending',
        createdAt: new Date().toISOString(),
      }

      try {
        await notificationMessageApi.createNotification({
          userId: FENCING_VENDOR_REQUESTS_USER_ID,
          userRole: 'Vendor',
          title: `New fencing request: ${serviceName}`,
          message: JSON.stringify(fencingRequest),
          type: 'fencing-order-request',
          isRead: false,
        })
      } catch (error) {
        console.error('Unable to notify fencing suppliers.', error)
        setNotice('Could not send this request to Fencing suppliers. Please try again.')
        return
      }

      const updatedCounts = {
        ...notificationCounts,
        [requirement]: (notificationCounts[requirement] || 0) + 1,
      }
      setNotificationCounts(updatedCounts)
      onSave(request.id, {
        requirementDetails,
        notificationCounts: updatedCounts,
      })
      window.dispatchEvent(new Event('raithanna-notifications-updated'))
      setNotice('Fencing request sent to the fencing suppliers.')
      return
    }

    if (/manpower|farm\s*labou?r/i.test(requirement)) {
      const farmerId = request.farmerId ? String(request.farmerId) : ''
      if (!farmerId) {
        setNotice('Cannot notify manpower suppliers because this request has no farmer account ID.')
        return
      }

      const manpowerDetails = requirementDetails[requirement]?.trim() || ''
      const serviceName = manpowerDetails.split(/[,;\n]/)[0].trim() || 'Farm labour team'
      const manpowerRequest = {
        requestId: `agent-manpower-${request.id}`,
        sourceRequestId: request.id,
        broadcastToManpowerVendors: true,
        productId: String(request.farmerCropNeedId || request.id),
        productName: serviceName,
        serviceName,
        serviceType: 'Manpower',
        description: manpowerDetails || `Manpower requested for ${request.crop || 'the farmer crop need'}.`,
        quantity: 'As requested',
        unit: 'team',
        date: request.requestedDate || '',
        location: request.location || '',
        cropName: request.crop || '',
        farmerName: request.farmer || request.farmerName || 'Farmer',
        farmerId,
        buyerId: farmerId,
        buyerNotificationId: farmerId,
        buyerRole: 'Farmer',
        vendorRecipientId: MANPOWER_VENDOR_REQUESTS_USER_ID,
        vendorName: 'Manpower suppliers',
        status: 'Pending',
        createdAt: new Date().toISOString(),
      }

      try {
        await notificationMessageApi.createNotification({
          userId: MANPOWER_VENDOR_REQUESTS_USER_ID,
          userRole: 'Vendor',
          title: `New manpower request: ${serviceName}`,
          message: JSON.stringify(manpowerRequest),
          type: 'farm-labour-order-request',
          isRead: false,
        })
      } catch (error) {
        console.error('Unable to notify manpower suppliers.', error)
        setNotice('Could not send this request to Manpower suppliers. Please try again.')
        return
      }

      const updatedCounts = {
        ...notificationCounts,
        [requirement]: (notificationCounts[requirement] || 0) + 1,
      }
      setNotificationCounts(updatedCounts)
      onSave(request.id, {
        requirementDetails,
        notificationCounts: updatedCounts,
      })
      window.dispatchEvent(new Event('raithanna-notifications-updated'))
      setNotice('Manpower request sent to the manpower suppliers.')
      return
    }

    if (/\b(?:soil|water)\b.*\btest(?:ing)?\b/i.test(requirement)) {
      try {
        const testTypes = [
          /\bsoil\b/i.test(requirement) ? 'Soil Testing' : null,
          /\bwater\b/i.test(requirement) ? 'Water Testing' : null,
        ].filter(Boolean)

        await Promise.all(
          testTypes.map((testType) =>
            addFarmerRequest({
              farmerName: request.farmer || request.farmerName || 'Farmer',
              farmerPhone: request.phone || request.farmerPhone || '',
              location: request.location || '',
              crop: request.crop || '',
              requestedOn: request.requestedDate || '',
              sourceRequestId: `${request.id}:${testType.toLowerCase().replace(/\s+/g, '-')}`,
              testType,
              details: requirementDetails[requirement] || '',
            }),
          ),
        )
      } catch (error) {
        console.error('Unable to notify testing providers.', error)
        setNotice(
          'Could not save and notify this request. Please try again.',
        )
        return
      }
    }

    const updatedCounts = {
      ...notificationCounts,
      [requirement]: (notificationCounts[requirement] || 0) + 1,
    }
    setNotificationCounts(updatedCounts)
    onSave(request.id, {
      requirementDetails,
      notificationCounts: updatedCounts,
    })
    setNotice(
      /\b(?:soil|water)\b.*\btest(?:ing)?\b/i.test(requirement)
      ? 'Request saved and notification sent.'
        : `Notification for ${requirement} suppliers recorded. Connect a messaging service to deliver it.`,
    )
  }

  return (
    <div>
      <button
        className="mb-4 inline-flex items-center gap-2 text-xs font-semibold text-[#526057] hover:text-[#167a39]"
        onClick={onBack}
        type="button"
      >
        <span aria-hidden="true">←</span> Back to farmer requests
      </button>

      <header className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#39895b]">
            Request {request.id}
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight">
            Farmer request details
          </h1>
          <p className="mt-1 max-w-3xl text-sm leading-6 text-[#718074]">
            Review each item requested by the farmer, add confirmed details, then save and notify.
          </p>
        </div>
        <span
          className={`mt-1 inline-flex rounded-full border px-2.5 py-1 text-[10px] font-semibold ${statusStyles[status] || 'border-slate-200 bg-slate-50 text-slate-700'}`}
        >
          {status}
        </span>
      </header>

      {notice && (
        <p
          className={`mb-4 rounded-lg border p-3 text-xs ${
            notice.startsWith('Unable to')
              ? 'border-red-100 bg-red-50 text-red-800'
              : 'border-green-100 bg-green-50 text-green-800'
          }`}
          role={notice.startsWith('Unable to') ? 'alert' : 'status'}
        >
          {notice}
        </p>
      )}

      <div className="grid items-start gap-4 xl:grid-cols-[1.45fr_1fr]">
        <div className="space-y-4">
          <section className="rounded-xl border border-[#edf0ed] bg-white p-4 shadow-[0_3px_12px_rgba(27,72,43,0.05)]">
            <h2 className="text-sm font-bold">Farmer information</h2>
            <p className="mt-1 text-xs text-[#718074]">
              Personal and farm details
            </p>
            <dl className="mt-4 grid gap-4 sm:grid-cols-2">
              {[
                ['Farmer name', request.farmer],
                ['Mobile number', request.phone],
                ['Farm location', request.location],
                ['Request created', formatRequestTimestamp(request.createdAt)],
              ].map(([label, value]) => (
                <div key={label}>
                  <dt className="text-[10px] font-semibold uppercase tracking-wide text-[#98a39a]">
                    {label}
                  </dt>
                  <dd className="mt-1 text-xs font-semibold text-[#27382d]">
                    {value}
                  </dd>
                </div>
              ))}
            </dl>
            <div className="mt-4 flex flex-wrap gap-2">
              <a
                className="rounded-lg bg-[#167a39] px-3 py-2 text-[10px] font-semibold text-white hover:bg-[#11682f]"
                href={`tel:${request.phone.replaceAll(' ', '')}`}
              >
                Call farmer
              </a>
              <a
                className="rounded-lg border border-[#dfe5e1] px-3 py-2 text-[10px] font-semibold text-[#405247] hover:bg-[#f5f8f5]"
                href={`https://wa.me/91${request.phone.replaceAll(' ', '')}`}
                rel="noreferrer"
                target="_blank"
              >
                WhatsApp
              </a>
            </div>
          </section>

          <section className="rounded-xl border border-[#edf0ed] bg-white p-4 shadow-[0_3px_12px_rgba(27,72,43,0.05)]">
            <h2 className="text-sm font-bold">Farmer requirements</h2>
            <p className="mt-1 text-xs text-[#718074]">
              Each selected requirement has its own details box
            </p>
            <dl className="mt-4 grid gap-3 sm:grid-cols-2">
              {[
                ['Crop', request.crop],
                ['Farm size', request.farmSize],
                ['Required date', request.requestedDate],
              ].map(([label, value]) => (
                <div key={label}>
                  <dt className="text-[10px] font-semibold uppercase tracking-wide text-[#98a39a]">
                    {label}
                  </dt>
                  <dd className="mt-1 text-xs font-semibold text-[#27382d]">
                    {value}
                  </dd>
                </div>
              ))}
            </dl>

            <div className="mt-4 space-y-3">
              {request.requirements.map((requirement) => {
                const isMachineRequirement = /farm\s*machines?|machinery/i.test(requirement)
                const isWaterTreatment = /^water\s+(?:testing|treatments?)$/i.test(
                  requirement,
                )
                const isFencingRequirement = /fencing/i.test(requirement)
                const basicRequirementNameField = isWaterTreatment
                  ? 'irrigationType'
                  : 'fencingType'
                const displayRequirement = isWaterTreatment
                  ? 'Water Treatments'
                  : requirement
                const hasItemFields =
                  isMachineRequirement || /^(seeds|fertilizers|pesticides)$/i.test(requirement)
                const items = isMachineRequirement
                  ? machineItems
                  : supplyItems[requirement] || [{ name: '', cost: '' }]
                const savedBasicDetails = requirementDetails[requirement]
                const basicDetails = savedBasicDetails &&
                  typeof savedBasicDetails === 'object' &&
                  !Array.isArray(savedBasicDetails)
                  ? savedBasicDetails
                  : {
                      [basicRequirementNameField]: typeof savedBasicDetails === 'string'
                        ? savedBasicDetails
                        : '',
                      cost: '',
                    }

                return (
                  <article
                    className="rounded-lg border border-[#dfe5e1] p-3"
                    key={requirement}
                  >
                  <div className="flex items-start justify-between gap-3">
                    <h3 className="text-xs font-bold text-[#27382d]">
                      {displayRequirement}
                    </h3>
                    {notificationCounts[requirement] > 0 && (
                      <span className="inline-flex shrink-0 items-center gap-1 text-[10px] font-semibold text-[#16813b]">
                        <span
                          aria-hidden="true"
                          className="flex h-3 w-3 items-center justify-center rounded-full border border-current text-[8px]"
                        >
                          ✓
                        </span>
                        Notified ({notificationCounts[requirement]})
                      </span>
                    )}
                  </div>
                  {isWaterTreatment || isFencingRequirement ? (
                    <div className="mt-3 grid gap-2 sm:grid-cols-2">
                      <label className="block text-[10px] font-semibold text-[#526057]">
                        {isWaterTreatment ? 'Irrigation / treatment type' : 'Fencing type'}
                        <input
                          className="mt-1 w-full rounded-lg border border-[#dfe5e1] p-2 text-xs font-normal outline-none focus:border-[#39895b]"
                          onChange={(event) =>
                            updateBasicRequirement(
                              requirement,
                              basicRequirementNameField,
                              basicRequirementNameField,
                              event.target.value,
                            )
                          }
                          placeholder={isWaterTreatment
                            ? 'e.g. Drip irrigation'
                            : 'e.g. Chain-link or barbed-wire fencing'}
                          type="text"
                          value={basicDetails[basicRequirementNameField] || ''}
                        />
                      </label>
                      <label className="block text-[10px] font-semibold text-[#526057]">
                        Cost (₹)
                        <input
                          className="mt-1 w-full rounded-lg border border-[#dfe5e1] p-2 text-xs font-normal outline-none focus:border-[#39895b]"
                          min="0"
                          onChange={(event) =>
                            updateBasicRequirement(
                              requirement,
                              basicRequirementNameField,
                              'cost',
                              event.target.value,
                            )
                          }
                          placeholder="Enter cost"
                          step="0.01"
                          type="number"
                          value={basicDetails.cost || ''}
                        />
                      </label>
                    </div>
                  ) : hasItemFields ? (
                    <div className="mt-3 space-y-2">
                      {items.map((item, index) => (
                        <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(8rem,0.6fr)_auto]" key={index}>
                          <label className="block text-[10px] font-semibold text-[#526057]">
                            {isMachineRequirement ? 'Machine name' : 'Item name'}
                            <input
                              className="mt-1 w-full rounded-lg border border-[#dfe5e1] p-2 text-xs font-normal outline-none focus:border-[#39895b]"
                              onChange={(event) =>
                                updateRequirementItems(requirement, (currentItems) =>
                                  currentItems.map((entry, entryIndex) =>
                                    entryIndex === index
                                      ? { ...entry, name: event.target.value }
                                      : entry,
                                  ),
                                )
                              }
                              placeholder={
                                isMachineRequirement
                                  ? 'Enter machine name'
                                  : `Enter ${requirement.toLowerCase().replace(/s$/, '')} name`
                              }
                              value={item.name || ''}
                            />
                          </label>
                          <label className="block text-[10px] font-semibold text-[#526057]">
                            Cost (₹)
                            <input
                              className="mt-1 w-full rounded-lg border border-[#dfe5e1] p-2 text-xs font-normal outline-none focus:border-[#39895b]"
                              min="0"
                              onChange={(event) =>
                                updateRequirementItems(requirement, (currentItems) =>
                                  currentItems.map((entry, entryIndex) =>
                                    entryIndex === index
                                      ? { ...entry, cost: event.target.value }
                                      : entry,
                                  ),
                                )
                              }
                              placeholder="Enter cost"
                              step="0.01"
                              type="number"
                              value={item.cost || ''}
                            />
                          </label>
                          {items.length > 1 && (
                            <button
                              aria-label={`Remove ${isMachineRequirement ? 'machine' : 'item'} ${index + 1}`}
                              className="self-end rounded-md border border-[#dfe5e1] px-2.5 py-2 text-[10px] font-semibold text-[#526057] hover:bg-[#f5f8f5]"
                              onClick={() =>
                                updateRequirementItems(requirement, (currentItems) =>
                                  currentItems.filter(
                                    (_, entryIndex) => entryIndex !== index,
                                  ),
                                )
                              }
                              type="button"
                            >
                              Remove
                            </button>
                          )}
                        </div>
                      ))}
                      <button
                        className="rounded-md border border-[#dfe5e1] px-2.5 py-1.5 text-[10px] font-semibold text-[#405247] hover:bg-[#f5f8f5]"
                        onClick={() =>
                          updateRequirementItems(requirement, (currentItems) => [
                            ...currentItems,
                            { name: '', cost: '' },
                          ])
                        }
                        type="button"
                      >
                        + Add another {isMachineRequirement ? 'machine' : 'item'}
                      </button>
                    </div>
                  ) : (
                    <>
                      <label
                        className="mt-3 block text-[10px] font-semibold text-[#526057]"
                        htmlFor={`requirement-${request.id}-${requirement}`}
                      >
                        {`${requirement} type, quantity and preferred brand`}
                      </label>
                      <textarea
                        className="mt-1.5 w-full rounded-lg border border-[#dfe5e1] p-2 text-[10px] outline-none focus:border-[#39895b]"
                        id={`requirement-${request.id}-${requirement}`}
                        onChange={(event) =>
                          setRequirementDetails((current) => ({
                            ...current,
                            [requirement]: event.target.value,
                          }))
                        }
                        placeholder={`Enter details for ${displayRequirement.toLowerCase()}`}
                        rows={2}
                        value={requirementDetails[requirement] || ''}
                      />
                    </>
                  )}
                  <div className="mt-3 flex gap-2">
                    <button
                      className="rounded-md border border-[#dfe5e1] px-2 py-1 text-[10px] font-semibold text-[#405247] hover:bg-[#f5f8f5] disabled:cursor-not-allowed disabled:opacity-50"
                      disabled={savingRequirement !== ''}
                      onClick={() => saveRequirement(requirement)}
                      type="button"
                    >
                      {savingRequirement === requirement ? 'Saving…' : 'Save'}
                    </button>
                    <button
                      className="rounded-md border border-indigo-200 bg-indigo-50 px-2 py-1 text-[10px] font-semibold text-indigo-700 hover:bg-indigo-100 disabled:cursor-not-allowed disabled:opacity-50"
                      disabled={savingRequirement !== ''}
                      onClick={() => notifySupplier(requirement)}
                      type="button"
                    >
                      Notify
                    </button>
                  </div>
                  </article>
                )
              })}
            </div>

            {request.requirements.some((item) =>
              item.toLowerCase().includes('machinery'),
            ) && (
              <div className="mt-4 rounded-lg border border-[#dfe5e1] p-3">
                <label
                  className="block text-xs font-semibold text-[#27382d]"
                  htmlFor={`machine-${request.id}`}
                >
                  Confirm machine with farmer
                </label>
                <p className="mt-1 text-[10px] text-[#718074]">
                  Select the exact machine after confirming with the farmer.
                </p>
                <select
                  className="mt-2 min-h-9 w-full rounded-lg border border-[#dfe5e1] bg-white px-2 text-xs outline-none focus:border-[#39895b]"
                  id={`machine-${request.id}`}
                  onChange={(event) => setMachine(event.target.value)}
                  value={machine}
                >
                  <option value="">Select a machine</option>
                  {[
                    'Tractor',
                    'Rotavator',
                    'Paddy Harvester',
                    'Combine Harvester',
                    'Seed Drill',
                    'Sprayer',
                    'Cultivator',
                    'Power Tiller',
                    'Other',
                  ].map((item) => (
                    <option key={item}>{item}</option>
                  ))}
                </select>
              </div>
            )}

            <div className="mt-4 rounded-lg bg-[#f7faf7] p-3 text-[10px] text-[#526057]">
              Service location: {request.location}
            </div>
          </section>

          <section className="rounded-xl border border-[#edf0ed] bg-white p-4 shadow-[0_3px_12px_rgba(27,72,43,0.05)]">
            <h2 className="text-sm font-bold">Agent call notes</h2>
            <p className="mt-1 text-xs text-[#718074]">
              Record what the farmer confirms during your call.
            </p>
            <textarea
              className="mt-3 w-full rounded-lg border border-[#dfe5e1] p-3 text-xs outline-none focus:border-[#39895b]"
              onChange={(event) => setNotes(event.target.value)}
              placeholder="Record quantities, preferred brands, delivery needs or other details..."
              rows={4}
              value={notes}
            />
            <label className="mt-3 flex items-center gap-2 text-[10px] text-[#526057]">
              <input
                checked={verified}
                className="h-4 w-4 accent-[#16813b]"
                onChange={(event) => setVerified(event.target.checked)}
                type="checkbox"
              />
              I have verified the farmer&apos;s requirements
            </label>
          </section>
        </div>

        <div className="space-y-4">
          <section className="rounded-xl border border-[#edf0ed] bg-white p-4 shadow-[0_3px_12px_rgba(27,72,43,0.05)]">
            <h2 className="text-sm font-bold">Update request status</h2>
            <p className="mt-1 text-xs text-[#718074]">
              Keep the request status up to date.
            </p>
            <label
              className="mt-4 block text-[10px] font-semibold text-[#526057]"
              htmlFor={`request-status-${request.id}`}
            >
              Current status
            </label>
            <select
              className="mt-1.5 min-h-10 w-full rounded-lg border border-[#dfe5e1] bg-white px-3 text-xs outline-none focus:border-[#39895b]"
              id={`request-status-${request.id}`}
              onChange={(event) => setStatus(event.target.value)}
              value={status}
            >
              {requestStatusOptions.map((option) => (
                <option key={option}>{option}</option>
              ))}
            </select>
            <button
              className="mt-3 w-full rounded-lg bg-[#167a39] py-2.5 text-xs font-bold text-white hover:bg-[#11682f]"
              onClick={saveUpdates}
              type="button"
            >
              Save updates
            </button>
          </section>

          <section className="rounded-xl border border-[#edf0ed] bg-white p-4 shadow-[0_3px_12px_rgba(27,72,43,0.05)]">
            <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#39895b]">
              Crop support progress
            </p>
            <h2 className="mt-1 text-sm font-bold">{request.crop}</h2>
            <ol className="mt-4 space-y-2">
              {progressSteps.map((step, index) => (
                <li
                  className="flex items-center gap-2 rounded-lg border border-[#e1e9e2] bg-[#fbfdfb] p-2"
                  key={step.name}
                >
                  <span
                    aria-hidden="true"
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                      step.done
                        ? 'bg-[#16813b] text-white'
                        : 'border border-[#cbd8ce] bg-white text-[#68766c]'
                    }`}
                  >
                    {step.done ? '✓' : index + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[10px] font-semibold capitalize text-[#29382e]">
                      {step.label}
                    </p>
                    <p
                      className={`mt-0.5 text-[9px] font-medium ${
                        step.done ? 'text-[#16813b]' : 'text-[#68766c]'
                      }`}
                    >
                      {step.done ? 'Completed' : 'In progress'}
                    </p>
                  </div>
                  {!step.done && step.name !== 'formFilled' && (
                    <button
                      className="min-h-8 shrink-0 rounded-md border border-[#16813b] px-2 text-[9px] font-semibold text-[#116b31] transition hover:bg-[#eff8ef] disabled:cursor-not-allowed disabled:opacity-50"
                      disabled={!step.canComplete || Boolean(savingProgressStep)}
                      onClick={() => markProgressDone(step.name)}
                      type="button"
                    >
                      {savingProgressStep === step.name ? 'Saving…' : 'Mark done'}
                    </button>
                  )}
                </li>
              ))}
            </ol>
          </section>

          <section className="rounded-xl bg-[#16452a] p-4 text-white">
            <h2 className="text-xs font-bold">Follow up on time</h2>
            <p className="mt-1 text-[10px] leading-4 text-green-100">
              Keep the farmer informed while availability and pricing change.
            </p>
          </section>

          {[
            {
              key: 'machinery',
              supplier: acceptedSuppliers?.machinery,
              title: 'Machinery vendor response',
              fallbackName: 'Machinery vendor',
              itemLabel: 'Machine',
              fallbackItem: 'Farm machinery',
            },
            {
              key: 'manpower',
              supplier: acceptedSuppliers?.manpower,
              title: 'Manpower supplier response',
              fallbackName: 'Manpower supplier',
              itemLabel: 'Manpower service',
              fallbackItem: 'Farm labour team',
            },
            {
              key: 'fencing',
              supplier: acceptedSuppliers?.fencing,
              title: 'Fencing supplier response',
              fallbackName: 'Fencing supplier',
              itemLabel: 'Fencing service',
              fallbackItem: 'Fencing service',
            },
            {
              key: 'fertilizers',
              supplier: acceptedSuppliers?.fertilizers,
              title: 'Fertilizer supplier response',
              fallbackName: 'Fertilizer supplier',
              itemLabel: 'Fertilizer product',
              fallbackItem: 'Fertilizer supplies',
            },
            {
              key: 'seeds',
              supplier: acceptedSuppliers?.seeds,
              title: 'Seed supplier response',
              fallbackName: 'Seed supplier',
              itemLabel: 'Seed product',
              fallbackItem: 'Seeds',
            },
            {
              key: 'pesticides',
              supplier: acceptedSuppliers?.pesticides,
              title: 'Pesticide supplier response',
              fallbackName: 'Pesticide supplier',
              itemLabel: 'Pesticide product',
              fallbackItem: 'Pesticides',
            },
          ].filter(({ supplier }) => supplier).map((response) => (
            <section
              className="rounded-xl border border-emerald-200 bg-emerald-50 p-4"
              key={response.key}
            >
              <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-emerald-800">
                {response.title}
              </p>
              <h2 className="mt-1 text-sm font-bold text-emerald-950">
                Accepted first by {response.supplier.vendorName || response.fallbackName}
              </h2>
              <dl className="mt-3 grid gap-2 text-xs sm:grid-cols-2">
                <div>
                  <dt className="font-semibold text-emerald-800">{response.itemLabel}</dt>
                  <dd className="mt-0.5 text-emerald-950">
                    {response.supplier.productName ||
                      response.supplier.machineName ||
                      (response.key === 'machinery' ? machine : '') ||
                      response.fallbackItem}
                  </dd>
                </div>
                <div>
                  <dt className="font-semibold text-emerald-800">Vendor location</dt>
                  <dd className="mt-0.5 text-emerald-950">
                    {response.supplier.vendorLocation || 'Not provided'}
                  </dd>
                </div>
                <div>
                  <dt className="font-semibold text-emerald-800">Accepted</dt>
                  <dd className="mt-0.5 text-emerald-950">
                    {response.supplier.acceptedAt
                      ? new Date(response.supplier.acceptedAt).toLocaleString()
                      : 'Just now'}
                  </dd>
                </div>
              </dl>
            </section>
          ))}
        </div>
      </div>
    </div>
  )
}

export default function AgentRequests() {
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('All statuses')
  const [selectedRequestId, setSelectedRequestId] = useState(() => {
    if (typeof window === 'undefined') return null
    return new URLSearchParams(window.location.search).get('requestId') || null
  })
  const [currentUser, setCurrentUser] = useState(() => getCurrentUser())
  const [requests, setRequests] = useState(() => getAgentRequests(currentUser?.id))
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [detailProgressError, setDetailProgressError] = useState('')
  const [acceptedSupplierResponses, setAcceptedSupplierResponses] = useState(() => new Map())

  useEffect(() => {
    let active = true
    function loadAgentRequests(user) {
      const activeUser = user || getCurrentUser()
      if (activeUser && active) setCurrentUser(activeUser)
      const agentId = activeUser?.id ? String(activeUser.id) : ''
      const mobile = activeUser?.mobile || ''
      const name = activeUser?.fullName || activeUser?.name || ''

      agentApi
        .getRequests(agentId, mobile, name)
        .then((res) => {
          let data = []
          if (res && res.success && Array.isArray(res.data)) {
            data = res.data
          } else if (Array.isArray(res)) {
            data = res
          } else if (res && Array.isArray(res.data)) {
            data = res.data
          }
          if (active) {
            setRequests(data)
            setLoadError('')
            setLoading(false)
          }
          saveAgentRequestsToStorage(data)
        })
        .catch((err) => {
          console.error('Unable to load live agent requests from backend', err)
          if (active) {
            setLoadError(err?.response?.data?.message || err?.message || 'Unable to load farmer requests from the database.')
            setLoading(false)
          }
        })
    }

    loadAgentRequests()
    initAuthSession().then((user) => {
      if (user && active) loadAgentRequests(user)
    })

    function handleAuthChange(event) {
      loadAgentRequests(event.detail)
    }

    function syncRequests() {
      const activeUser = getCurrentUser()
      const cached = getAgentRequests(activeUser?.id)
      if (cached && cached.length > 0 && active) {
        setRequests(cached)
      }
      loadAgentRequests()
    }

    window.addEventListener(AUTH_CHANGE_EVENT, handleAuthChange)
    window.addEventListener('raithanna-agent-requests-updated', syncRequests)
    const interval = setInterval(() => loadAgentRequests(), 4000)
    const handleFocus = () => loadAgentRequests()
    window.addEventListener('focus', handleFocus)
    return () => {
      active = false
      clearInterval(interval)
      window.removeEventListener(AUTH_CHANGE_EVENT, handleAuthChange)
      window.removeEventListener('raithanna-agent-requests-updated', syncRequests)
      window.removeEventListener('focus', handleFocus)
    }
  }, [])

  useEffect(() => {
    let active = true
    async function refreshMachineryAcceptances() {
      try {
        const responses = await Promise.all([
          notificationMessageApi.getNotifications(MACHINERY_VENDOR_REQUESTS_USER_ID, 'Vendor'),
          notificationMessageApi.getNotifications(MANPOWER_VENDOR_REQUESTS_USER_ID, 'Vendor'),
          notificationMessageApi.getNotifications(FENCING_VENDOR_REQUESTS_USER_ID, 'Vendor'),
          notificationMessageApi.getNotifications(FERTILIZER_VENDOR_REQUESTS_USER_ID, 'Vendor'),
          notificationMessageApi.getNotifications(AGRO_INPUT_VENDOR_REQUESTS_USER_ID, 'Vendor'),
        ])
        const notifications = responses.flatMap((response) =>
          Array.isArray(response?.data)
            ? response.data
            : Array.isArray(response)
              ? response
              : [],
        )
        if (active) setAcceptedSupplierResponses(getAcceptedSupplierResponses(notifications))
      } catch (error) {
        console.warn('Could not load supplier responses.', error)
      }
    }

    refreshMachineryAcceptances()
    const interval = window.setInterval(refreshMachineryAcceptances, 5000)
    window.addEventListener('raithanna-notifications-updated', refreshMachineryAcceptances)
    return () => {
      active = false
      window.clearInterval(interval)
      window.removeEventListener('raithanna-notifications-updated', refreshMachineryAcceptances)
    }
  }, [])

  const activeRequests = requests.filter(
    (request) => !['completed', 'cancelled', 'canceled'].includes(
      String(request.status || '').trim().toLowerCase(),
    ),
  )
  const statuses = [...new Set(activeRequests.map((request) => request.status))]
  const selectedRequest = requests.find(
    (request) => request.id === selectedRequestId,
  )
  const filteredRequests = useMemo(
    () =>
      activeRequests.filter((request) => {
        const matchesStatus =
          status === 'All statuses' || request.status === status
        const searchText = [
          request.id,
          request.farmer || request.farmerName,
          request.crop,
          request.location,
          ...(request.requirements || []),
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase()

        return matchesStatus && searchText.includes(query.trim().toLowerCase())
      }),
    [activeRequests, query, status],
  )

  function updateRequest(requestId, updates) {
    const previousRequest = requests.find((request) => request.id === requestId)
    const updatedRequests = requests.map((request) =>
      request.id === requestId ? { ...request, ...updates } : request,
    )
    const updatedRequest = updatedRequests.find(
      (request) => request.id === requestId,
    )
    if (!previousRequest || !updatedRequest) return Promise.resolve(false)

    try {
      saveAgentRequestsToStorage(updatedRequests)
      setRequests(updatedRequests)
    } catch (error) {
      console.error('Unable to save agent request updates.', error)
      return Promise.resolve(false)
    }

    const saveRequest = Object.prototype.hasOwnProperty.call(updates, 'progress')
      ? agentApi.updateRequestProgress(requestId, updatedRequest.progress)
      : agentApi.updateRequest(requestId, updatedRequest)

    return saveRequest
      .then(() => {
        return true
      })
      .catch((error) => {
        console.warn('[Axios API] Agent request update notice:', error?.message)
        const rolledBackRequests = updatedRequests.map((request) =>
          request.id === requestId ? previousRequest : request,
        )
        setRequests(rolledBackRequests)
        try {
          saveAgentRequestsToStorage(rolledBackRequests)
        } catch (storageError) {
          console.error('Unable to restore the previous agent request.', storageError)
        }
        return false
      })
  }

  async function openRequestDetails(request) {
    setSelectedRequestId(request.id)
    setDetailProgressError('')
    if (request.category !== 'Crop Support' || !request.farmerCropNeedId) return

    try {
      const response = await agentApi.getFarmerCropNeeds()
      const cropNeeds = response?.data || (Array.isArray(response) ? response : [])
      if (!Array.isArray(cropNeeds)) {
        throw new Error('The farmer crop needs response was not a list.')
      }

      const cropNeed = cropNeeds.find(
        (need) => String(need.id) === String(request.farmerCropNeedId),
      )
      if (!cropNeed) {
        throw new Error('Could not find the crop need linked to this request.')
      }

      if (!cropNeed.progress?.agentNotified) {
        await agentApi.createFarmerCropNeed({
          ...cropNeed,
          progress: {
            ...cropNeed.progress,
            agentNotified: true,
          },
        })
      }

      if (!request.progress?.agentNotified) {
        const savedRequest = await updateRequest(request.id, {
          progress: {
            ...request.progress,
            agentNotified: true,
          },
        })
        if (!savedRequest) {
          throw new Error('Could not save the agent request progress.')
        }
      }
    } catch (error) {
      console.error('Unable to mark the crop-help request as viewed by an agent.', error)
      setDetailProgressError('Agent notification progress could not be updated. Please try again.')
    }
  }

  return (
    <>
      <AgentSidebar />
      <main className="ml-[288px] min-h-[calc(100vh-76px)] bg-[#f6f8f6] px-4 py-8 text-[#183b27] sm:px-6 lg:px-8 max-[760px]:ml-[288px] max-[760px]:min-h-[calc(100vh-110px)] max-[520px]:ml-[184px]">
        <div className="mx-auto max-w-[1200px]">
          {selectedRequest ? (
            <>
              {detailProgressError && (
                <p className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800" role="alert">
                  {detailProgressError}
                </p>
              )}
              <RequestDetails
                onBack={() => setSelectedRequestId(null)}
                onSave={updateRequest}
                request={selectedRequest}
                acceptedSuppliers={acceptedSupplierResponses.get(String(selectedRequest.id))}
              />
            </>
          ) : (
            <>
          <header>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#39895b]">
                Agent workspace
              </p>
              <h1 className="mt-1 text-2xl font-bold tracking-tight">
                Farmer requests
              </h1>
              <p className="mt-1 max-w-3xl text-sm leading-6 text-[#718074]">
                Review the requirements submitted by each farmer and coordinate
                with the relevant suppliers, service providers and vendors.
              </p>
            </div>
          </header>

          {loadError && (
            <p className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700" role="alert">
              {loadError}
            </p>
          )}

          <section
            aria-label="Farmer request summary"
            className="mt-6 grid gap-3 sm:grid-cols-3"
          >
            {[
              { label: 'Total requests', value: requests.length },
              {
                label: 'Needs attention',
                value: requests.filter(
                  (request) => !['completed', 'cancelled', 'canceled'].includes(
                    String(request.status || '').trim().toLowerCase(),
                  ),
                ).length,
              },
              {
                label: 'Completed',
                value: requests.filter(
                  (request) => request.status === 'Completed',
                ).length,
              },
            ].map((item) => (
              <article
                className="rounded-xl border border-[#edf0ed] bg-white p-4 shadow-[0_3px_12px_rgba(27,72,43,0.05)]"
                key={item.label}
              >
                <p className="text-xs text-[#718074]">{item.label}</p>
                <p className="mt-1 text-2xl font-bold">{item.value}</p>
              </article>
            ))}
          </section>

          <section className="mt-5 overflow-hidden rounded-xl border border-[#edf0ed] bg-white shadow-[0_3px_12px_rgba(27,72,43,0.05)]">
            <div className="flex flex-col gap-3 border-b border-[#edf0ed] p-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-sm font-bold">
                  Recent farmer applications
                  <span className="ml-1.5 text-xs font-medium text-[#718074]">
                    ({filteredRequests.length})
                  </span>
                </h2>
                <p className="mt-1 text-xs text-[#718074]">
                  Farmer-submitted requirements · coordinate each requested item
                </p>
              </div>
              <div className="flex flex-col gap-2 sm:flex-row">
                <label className="sr-only" htmlFor="agent-request-search">
                  Search farmer requests
                </label>
                <input
                  className="min-h-10 w-full rounded-lg border border-[#dfe5e1] px-3 text-xs outline-none focus:border-[#39895b] sm:w-60"
                  id="agent-request-search"
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Search farmer, crop, requirement..."
                  type="search"
                  value={query}
                />
                <label className="sr-only" htmlFor="agent-request-status">
                  Filter requests by status
                </label>
                <select
                  className="min-h-10 rounded-lg border border-[#dfe5e1] bg-white px-3 text-xs text-[#526057] outline-none focus:border-[#39895b]"
                  id="agent-request-status"
                  onChange={(event) => setStatus(event.target.value)}
                  value={status}
                >
                  <option>All statuses</option>
                  {statuses.map((requestStatus) => (
                    <option key={requestStatus}>{requestStatus}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[900px] border-collapse text-left">
                <thead className="bg-[#f8faf8] text-[10px] font-semibold uppercase tracking-wide text-[#849087]">
                  <tr>
                    {[
                      'Farmer',
                      'Project / Crop',
                      'Requirements',
                      'Location',
                      'Status',
                      'Action',
                    ].map((heading) => (
                      <th className="px-4 py-3" key={heading}>
                        {heading}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {filteredRequests.map((request) => (
                      <tr
                        className="border-t border-[#f0f2f0] text-xs"
                        key={request.id}
                      >
                        <td className="px-4 py-3">
                          <p className="font-semibold text-[#27382d]">
                            {request.farmer || request.farmerName || 'Farmer'}
                          </p>
                          <p className="mt-1 text-[10px] text-[#9aa59c]">
                            {request.phone || request.farmerPhone || ''}
                          </p>
                          {['machinery', 'manpower', 'fencing', 'fertilizers', 'seeds', 'pesticides'].map((supplierType) => {
                            const supplier = acceptedSupplierResponses.get(String(request.id))?.[supplierType]
                            if (!supplier) return null
                            return (
                              <p className="mt-2 text-[10px] font-semibold text-emerald-700" key={supplierType}>
                                {supplierType === 'machinery'
                                  ? 'Machinery'
                                  : supplierType === 'manpower'
                                    ? 'Manpower'
                                    : supplierType === 'fencing'
                                      ? 'Fencing'
                                      : supplierType === 'fertilizers'
                                        ? 'Fertilizer'
                                        : supplierType === 'seeds'
                                          ? 'Seeds'
                                          : 'Pesticides'} accepted by {supplier.vendorName || 'Supplier'}
                                {' · '}
                                {supplier.vendorLocation || 'Location not provided'}
                              </p>
                            )
                          })}
                        </td>
                        <td className="px-4 py-3 font-medium text-[#344139]">
                          {request.crop}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex max-w-[230px] flex-wrap gap-1">
                            {(request.requirements || []).map((requirement) => (
                              <span
                                className="rounded-md bg-[#f1f5f7] px-2 py-1 text-[10px] text-[#526057]"
                                key={requirement}
                              >
                                {requirement}
                              </span>
                            ))}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-[#526057]">
                          {request.location}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex rounded-full border px-2 py-1 text-[10px] font-semibold ${statusStyles[request.status] || 'border-slate-200 bg-slate-50 text-slate-700'}`}
                          >
                            {request.status}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <button
                            className="rounded-lg border border-[#dfe5e1] px-3 py-2 text-[10px] font-semibold text-[#405247] hover:bg-[#f5f8f5]"
                            onClick={() => openRequestDetails(request)}
                            type="button"
                          >
                            Details
                          </button>
                        </td>
                      </tr>
                  ))}
                  {filteredRequests.length === 0 && (
                    <tr>
                      <td
                        className="px-4 py-12 text-center text-sm text-[#718074]"
                        colSpan={6}
                      >
                        {loading ? 'Loading farmer requests from database...' : 'No requests match your search.'}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            <div className="border-t border-[#edf0ed] px-4 py-3 text-[10px] text-[#9aa59c]">
              Showing {filteredRequests.length} of {activeRequests.length} requests
            </div>
          </section>
            </>
          )}
        </div>
      </main>
    </>
  )
}
