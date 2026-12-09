import { useCallback, useEffect, useRef, useState } from 'react'
import {
  BadgeCheck,
  Building2,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  Eye,
  Factory,
  IndianRupee,
  LayoutDashboard,
  MapPin,
  Package,
  Pencil,
  Plus,
  Ruler,
  Sprout,
  Tractor,
  Trash2,
  Warehouse,
  X,
} from 'lucide-react'
import machineryImage from '../../images/Agricultural Machinery.png'
import marketImage from '../../images/market.png'
import {
  BUSINESS_LISTING_UPDATED_EVENT,
  addBusinessListing,
  deleteBusinessListing,
  getBusinessListings,
  getFarmerBusinessListings,
  fetchFarmerListingsFromBackend,
  updateBusinessListing,
} from '../../../services/businessListings.js'
import { landService } from '../../../services/tenancyService.js'
import { getCurrentUser, AUTH_CHANGE_EVENT, initAuthSession } from '../../../services/authSession.js'
import { resolveUploadedFileUrl, uploadFileToS3 } from '../../../services/api.js'
import {
  FARM_VISIT_REQUESTS_UPDATED_EVENT,
  fetchFarmVisitRequests,
  getFarmVisitRequestsFromStorage,
} from '../applicationStore.js'
import { farmingTypeHierarchy, telanganaMandals } from './farmingTypes.js'

function formatDateForDisplay(value) {
  if (!value) return ''

  const dateOnlyMatch = String(value).match(/^(\d{4})-(\d{2})-(\d{2})$/)
  const date = dateOnlyMatch
    ? new Date(Number(dateOnlyMatch[1]), Number(dateOnlyMatch[2]) - 1, Number(dateOnlyMatch[3]))
    : new Date(value)
  if (Number.isNaN(date.getTime())) return ''

  return date.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  })
}

function getCropOrganicStatus(crop) {
  if (crop.organicStatus) return crop.organicStatus
  if (!crop.additionalDetailsJson) return ''

  try {
    const details = typeof crop.additionalDetailsJson === 'string'
      ? JSON.parse(crop.additionalDetailsJson)
      : crop.additionalDetailsJson
    return typeof details?.organicStatus === 'string' ? details.organicStatus : ''
  } catch (error) {
    console.warn('Could not read the crop organic status.', error)
    return ''
  }
}

function getProjectRecordForEditing(record) {
  const savedDetails = record.additionalDetailsJson || record.additional_details_json
  if (!savedDetails) return record

  try {
    const details = typeof savedDetails === 'string' ? JSON.parse(savedDetails) : savedDetails
    if (!details || typeof details !== 'object' || Array.isArray(details)) {
      throw new Error('Saved project details must be an object.')
    }
    const recordFields = Object.fromEntries(
      Object.entries(record).filter(([key, value]) =>
        key !== 'additionalDetailsJson' &&
        key !== 'additional_details_json' &&
        value !== null &&
        value !== undefined &&
        value !== '',
      ),
    )
    return { ...details, ...recordFields, additionalDetailsJson: savedDetails }
  } catch (error) {
    console.warn('Could not read saved project details for editing.', error)
    return record
  }
}

function formatDateEntry(value) {
  const digits = value.replace(/\D/g, '').slice(0, 8)
  if (digits.length < 2) return digits
  if (digits.length === 2) return `${digits}/`
  if (digits.length < 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`
  if (digits.length === 4) return `${digits.slice(0, 2)}/${digits.slice(2)}/`
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`
}

function parseDateEntry(value) {
  const match = value.match(/^(\d{2})\/(\d{2})\/(\d{4})$/)
  if (!match) return ''

  const [, day, month, year] = match
  const date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)))
  if (
    date.getUTCFullYear() !== Number(year) ||
    date.getUTCMonth() !== Number(month) - 1 ||
    date.getUTCDate() !== Number(day)
  ) {
    return ''
  }
  return `${year}-${month}-${day}`
}

function FormDateInput({
  className,
  defaultValue = '',
  id,
  minDate = '',
  name,
  onDateChange,
  required = false,
}) {
  const [displayValue, setDisplayValue] = useState(() => formatDateForDisplay(defaultValue))
  const inputRef = useRef(null)
  const isoValue = parseDateEntry(displayValue)

  function updateValue(value, input) {
    const iso = parseDateEntry(value)
    const error = value && !iso
      ? 'Enter a valid date in DD/MM/YYYY format.'
      : iso && minDate && iso < minDate
        ? 'Choose a date on or after the minimum date.'
        : ''
    setDisplayValue(value)
    input?.setCustomValidity(error)
    onDateChange?.(error ? '' : iso)
  }

  function handleTextChange(event) {
    const input = event.currentTarget
    const rawValue = input.value
    const digitsBeforeCursor = rawValue
      .slice(0, input.selectionStart ?? rawValue.length)
      .replace(/\D/g, '').length
    const nextValue = formatDateEntry(rawValue)
    updateValue(nextValue, input)
    let cursor = 0
    let digitsSeen = 0
    while (cursor < nextValue.length && digitsSeen < digitsBeforeCursor) {
      if (/\d/.test(nextValue[cursor])) digitsSeen += 1
      cursor += 1
    }
    if (nextValue[cursor] === '/') cursor += 1
    requestAnimationFrame(() => inputRef.current?.setSelectionRange(cursor, cursor))
  }

  return (
    <span className="group/date relative block">
      <input
        autoComplete="off"
        className={`${className} pr-12`}
        id={id}
        inputMode="numeric"
        maxLength={10}
        onChange={handleTextChange}
        onBlur={(event) => {
          if (!event.currentTarget.value) event.currentTarget.setCustomValidity('')
        }}
        pattern="(0[1-9]|[12][0-9]|3[01])/(0[1-9]|1[0-2])/[0-9]{4}"
        placeholder="DD/MM/YYYY"
        ref={inputRef}
        required={required}
        type="text"
        value={displayValue}
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 right-0 flex w-10 items-center justify-center text-gray-500 group-focus-within/date:text-green-700"
      >
        <CalendarDays className="h-4 w-4" />
      </span>
      <input
        aria-label="Choose date from calendar"
        className="absolute inset-y-0 right-0 z-10 h-full w-10 cursor-pointer opacity-0"
        min={minDate || undefined}
        onChange={(event) => {
          const [year, month, day] = event.currentTarget.value.split('-')
          updateValue(year ? `${day}/${month}/${year}` : '', inputRef.current)
        }}
        tabIndex={0}
        type="date"
        value={isoValue}
      />
      <input name={name} type="hidden" value={isoValue} />
    </span>
  )
}

function getLoggedInFarmerInfo() {
  const user = getCurrentUser()
  return {
    farmerId: user?.id ? String(user.id) : (user?.username || ''),
    farmerPhone: user?.mobile || '',
    farmerName: user?.fullName || user?.name || 'Farmer',
  }
}
const PROJECT_FIELDS = [
  { key: 'farmingType', label: 'Farming type', required: true },
  { key: 'cropCategory', label: 'Crop category / sector', required: true },
  { key: 'variety', label: 'Crop / variety', required: true },
  { key: 'district', label: 'District', required: true },
  { key: 'mandal', label: 'Mandal', required: true },
  { key: 'village', label: 'Village' },
  { key: 'cultivatedLand', label: 'Cultivated land (acres)', type: 'number', required: true },
  { key: 'quantity', label: 'Quantity / count', type: 'number', required: true },
  { key: 'quantityUnit', label: 'Quantity unit' },
  { key: 'productionCost', label: 'Cultivation / rearing / feed cost (₹)', type: 'number', required: true },
  { key: 'reportedPrice', label: 'Reported price (₹)', type: 'number', required: true },
  { key: 'priceUnit', label: 'Price unit' },
  { key: 'startDate', label: 'Start date', type: 'date' },
  { key: 'completionDate', label: 'Harvest / completion date', type: 'date' },
  { key: 'description', label: 'Project details', type: 'textarea', required: true },
]
const FARMING_TYPES = farmingTypeHierarchy
  .filter(({ name }) => name !== 'Natural & Organic Farming')
  .map(({ name }) => name)
const DISTRICT_MANDALS = {
  'Ranga Reddy': ['Moinabad', 'Shamshabad', 'Rajendranagar', 'Chevella', 'Maheshwaram', 'Ibrahimpatnam', 'Shabad', 'Serilingampally'],
  'Medchal-Malkajgiri': ['Ghatkesar', 'Medchal', 'Shamirpet', 'Uppal'],
  Warangal: ['Warangal'],
  Hanamkonda: ['Hanamkonda'],
  Karimnagar: ['Karimnagar'],
  Nizamabad: ['Nizamabad'],
  Nalgonda: ['Nalgonda'],
  Khammam: ['Khammam'],
  Siddipet: ['Siddipet'],
  Suryapet: ['Suryapet'],
  Sangareddy: ['Sangareddy'],
  Mahabubnagar: ['Mahabubnagar'],
  Adilabad: ['Adilabad'],
}
const EDIT_FIELDS = {
  crops: [
    { key: 'crop', label: 'Crop name', required: true },
    { key: 'quantity', label: 'Quantity', type: 'number', required: true },
    { key: 'quality', label: 'Quality / grade' },
    { key: 'price', label: 'Expected price (₹)', type: 'number' },
    { key: 'harvestDate', label: 'Harvest date', type: 'date' },
    { key: 'location', label: 'Location' },
  ],
  lands: [
    { key: 'landName', label: 'Land name' },
    { key: 'surveyNumber', label: 'Survey number', required: true },
    { key: 'area', label: 'Area', type: 'number', required: true },
    { key: 'unit', label: 'Area unit' },
    { key: 'village', label: 'Village' },
    { key: 'mandal', label: 'Mandal' },
    { key: 'district', label: 'District' },
    { key: 'proposedRent', label: 'Proposed rent (₹)', type: 'number', required: true },
    { key: 'leaseDuration', label: 'Lease duration' },
  ],
  inventory: [
    { key: 'type', label: 'Item type', required: true },
    { key: 'name', label: 'Item name / model', required: true },
    { key: 'quantity', label: 'Available quantity', type: 'number', required: true },
    { key: 'unit', label: 'Quantity unit' },
    { key: 'duration', label: 'Rental duration (days)', type: 'number' },
    { key: 'price', label: 'Price (₹)', type: 'number', required: true },
    { key: 'priceBasis', label: 'Price basis' },
    { key: 'brand', label: 'Brand / variety' },
    { key: 'location', label: 'Location', required: true },
    { key: 'description', label: 'Description', type: 'textarea' },
  ],
  valueAddition: [
    { key: 'facilityType', label: 'Processing category', required: true },
    { key: 'facilityName', label: 'Facility name', required: true },
    { key: 'capacity', label: 'Capacity', type: 'number', required: true },
    { key: 'unit', label: 'Capacity unit' },
    { key: 'location', label: 'Location', required: true },
    { key: 'contact', label: 'Contact number' },
    { key: 'details', label: 'Services / details', type: 'textarea' },
  ],
  storageFacilities: [
    { key: 'facilityName', label: 'Facility name', required: true },
    { key: 'storageType', label: 'Storage type', required: true },
    { key: 'totalCapacity', label: 'Total capacity', type: 'number', required: true },
    { key: 'availableCapacity', label: 'Available capacity', type: 'number', required: true },
    { key: 'capacityUnit', label: 'Capacity unit' },
    { key: 'suitableCrops', label: 'Suitable crops / produce' },
    { key: 'rentalPrice', label: 'Rental rate (₹)', type: 'number', required: true },
    { key: 'weightUnit', label: 'Rate per' },
    { key: 'rentalDuration', label: 'Billing period' },
    { key: 'location', label: 'Location', required: true },
    { key: 'contact', label: 'Contact number' },
    { key: 'description', label: 'Facility details', type: 'textarea' },
  ],
  projects: PROJECT_FIELDS,
}

function formatDate(value) {
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? 'Date unavailable'
    : formatDateForDisplay(value)
}

function formatLocation(...parts) {
  return parts.filter(Boolean).join(', ') || 'Location not provided'
}

const FALLBACK_CROP_IMAGE_URL =
  'https://images.unsplash.com/photo-1500382017468-9049fed747ef?auto=format&fit=crop&w=1000&q=80&fm=jpg'

function formatCropPrice(value) {
  const amount = Number(value)
  return Number.isFinite(amount)
    ? `₹${amount.toLocaleString('en-IN')}`
    : 'Price on request'
}

function formatAvailableDate(value) {
  if (!value) return ''

  const date = new Date(`${String(value).slice(0, 10)}T00:00:00`)
  return Number.isNaN(date.getTime())
    ? ''
    : `Available from ${date.toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    })}`
}

function getEstimatedCropValue(listing) {
  const quantity = Number(listing.quantity)
  const price = Number(listing.price)
  if (!Number.isFinite(quantity) || !Number.isFinite(price)) return 0

  const quantityInKg = listing.quantityUnit === 'quintals' ? quantity * 100 : quantity
  return Math.round(
    listing.priceUnit === 'per kg' ? quantityInKg * price : (quantityInKg / 100) * price,
  )
}

function getBusinessPostingImage(posting) {
  const record = posting.record || {}
  if (record.image || record.imageUrl || record.photo) {
    return record.image || record.imageUrl || record.photo
  }
  if (posting.sourceType === 'inventory') return machineryImage
  if (posting.sourceType === 'storageFacilities' || posting.sourceType === 'valueAddition') {
    return marketImage
  }
  return FALLBACK_CROP_IMAGE_URL
}

function getBusinessPostingMetrics(posting) {
  const record = posting.record || {}
  const price = (value) => value ? formatCropPrice(value) : 'Not specified'

  if (posting.sourceType === 'storageFacilities') {
    return [
      { label: 'Storage type', value: record.storageType || 'Storage facility' },
      {
        label: 'Available capacity',
        value: record.availableCapacity
          ? `${record.availableCapacity} ${record.capacityUnit || ''}`.trim()
          : 'Not specified',
      },
      {
        label: 'Rental rate',
        value: record.rentalPrice
          ? `${price(record.rentalPrice)} / ${record.weightUnit || 'unit'} / ${record.rentalDuration || 'period'}`
          : 'Not specified',
      },
      {
        label: 'Total capacity',
        value: record.totalCapacity
          ? `${record.totalCapacity} ${record.capacityUnit || ''}`.trim()
          : 'Not specified',
      },
    ]
  }

  if (posting.sourceType === 'inventory') {
    return [
      { label: 'Item type', value: record.type || 'Equipment' },
      {
        label: 'Available quantity',
        value: record.quantity ? `${record.quantity} ${record.unit || 'units'}` : 'Not specified',
      },
      { label: 'Asking price', value: price(record.price) },
      { label: 'Listing category', value: record.category || posting.category },
    ]
  }

  if (posting.sourceType === 'lands') {
    return [
      {
        label: 'Land area',
        value: record.area ? `${record.area} ${record.unit || 'acres'}` : 'Not specified',
      },
      { label: 'Asking rent', value: price(record.proposedRent) },
      { label: 'Lease duration', value: record.leaseDuration || 'Not specified' },
      { label: 'Survey number', value: record.surveyNumber || 'Not specified' },
    ]
  }

  if (posting.sourceType === 'valueAddition') {
    return [
      { label: 'Facility type', value: record.facilityType || 'Processing facility' },
      {
        label: 'Capacity',
        value: record.capacity ? `${record.capacity} ${record.unit || ''}`.trim() : 'Not specified',
      },
      { label: 'Facility name', value: record.facilityName || posting.title },
      { label: 'Location', value: posting.location },
    ]
  }

  if (posting.sourceType === 'projects') {
    return [
      { label: 'Farming type', value: record.farmingType || 'Not specified' },
      { label: 'Crop / category', value: record.cropCategory || record.variety || 'Not specified' },
      {
        label: 'Land cultivated',
        value: record.cultivatedLand ? `${record.cultivatedLand} acres` : 'Not specified',
      },
      {
        label: 'Reported price',
        value: record.reportedPrice ? `${price(record.reportedPrice)} ${record.priceUnit || ''}`.trim() : 'Not specified',
      },
    ]
  }

  return [
    { label: 'Category', value: posting.category },
    { label: 'Location', value: posting.location },
    { label: 'Posted', value: formatDate(posting.date) },
    { label: 'Details', value: posting.description || 'Not specified' },
  ]
}

function createBusinessPostings(crops, lands, inventory, facilities, storageFacilities) {
  return [
    ...crops.map((listing) => ({
      id: listing.id,
      category: 'Sell Crop',
      title: listing.crop || 'Crop listing',
      description: [
        listing.quantity && `Quantity: ${listing.quantity}`,
        listing.quality && `Grade: ${listing.quality}`,
        listing.price && `Expected price: ₹${listing.price}`,
      ].filter(Boolean).join(' · '),
      location: formatLocation(listing.location),
      date: listing.createdAt,
      path: '/sellcrop',
      icon: Sprout,
      sourceType: 'crops',
      record: listing,
    })),
    ...lands.map((land) => ({
      id: land.id,
      category: 'Landlord',
      title: land.landName || `Farmland · Survey ${land.surveyNumber || 'details'}`,
      description: [
        land.area && `${land.area} ${land.unit || 'Acres'}`,
        land.proposedRent && `Rent: ₹${land.proposedRent}`,
        land.leaseDuration && `Lease: ${land.leaseDuration}`,
      ].filter(Boolean).join(' · '),
      location: formatLocation(land.village, land.mandal, land.district, land.location),
      date: land.createdAt,
      path: '/landlord',
      icon: Building2,
      sourceType: 'lands',
      record: land,
    })),
    ...inventory.map((listing) => ({
      id: listing.id,
      category: listing.category || 'Agri-Inputs & Equipment',
      title: listing.name || listing.type || 'Inventory listing',
      description: [
        listing.type,
        listing.quantity && `Quantity: ${listing.quantity} ${listing.unit || 'machines'}`,
        listing.price && `₹${listing.price} ${listing.priceBasis || ''}`,
      ].filter(Boolean).join(' · '),
      location: formatLocation(listing.location),
      date: listing.createdAt,
      path: '/farmermachine',
      icon: Tractor,
      sourceType: 'inventory',
      record: listing,
    })),
    ...facilities.map((listing) => ({
      id: listing.id,
      category: 'Value Addition & Processing',
      title: listing.facilityName || 'Processing facility',
      description: [
        listing.facilityType,
        listing.capacity && `Capacity: ${listing.capacity} ${listing.unit}`,
      ].filter(Boolean).join(' · '),
      location: formatLocation(listing.location),
      date: listing.createdAt,
      path: '/value-addition',
      icon: Factory,
      sourceType: 'valueAddition',
      record: listing,
    })),
    ...storageFacilities.map((listing) => ({
      id: listing.id,
      category: 'Storage Facility',
      title: listing.facilityName || 'Storage facility',
      description: [
        listing.storageType,
        listing.availableCapacity && `${listing.availableCapacity} ${listing.capacityUnit} available`,
        listing.rentalPrice && `₹${listing.rentalPrice} / ${listing.weightUnit} / ${listing.rentalDuration}`,
      ].filter(Boolean).join(' · '),
      location: formatLocation(listing.location),
      date: listing.createdAt,
      path: '/farmer-storage',
      icon: Warehouse,
      sourceType: 'storageFacilities',
      record: listing,
    })),
  ].sort((first, second) => new Date(second.date).getTime() - new Date(first.date).getTime())
}

export default function BusinessDashboard() {
  const [postings, setPostings] = useState([])
  const [requestStats, setRequestStats] = useState({
    totalRequests: 0,
    accepted: 0,
    completed: 0,
  })
  const [error, setError] = useState('')
  const [requestError, setRequestError] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('All')
  const [selectedPosting, setSelectedPosting] = useState(null)
  const [modalMode, setModalMode] = useState('view')
  const [isCreateFormOpen, setIsCreateFormOpen] = useState(false)
  const [createError, setCreateError] = useState('')
  const [projectImageUrl, setProjectImageUrl] = useState('')
  const [projectImageError, setProjectImageError] = useState('')
  const [isProjectImageUploading, setIsProjectImageUploading] = useState(false)
  const [actionError, setActionError] = useState('')
  const [selectedFarmingType, setSelectedFarmingType] = useState(FARMING_TYPES[0])
  const [selectedCropCategory, setSelectedCropCategory] = useState('')
  const [selectedVariety, setSelectedVariety] = useState('')
  const [selectedDistrict, setSelectedDistrict] = useState('')
  const [selectedMandal, setSelectedMandal] = useState('')
  const [selectedStartDate, setSelectedStartDate] = useState('')
  const [projectValues, setProjectValues] = useState({
    cultivatedLand: '',
    quantity: '',
    productionCost: '',
    reportedPrice: '',
  })

  const selectedFarmingHierarchy = farmingTypeHierarchy.find(
    ({ name }) => name === selectedFarmingType,
  )
  const cropCategoryOptions =
    selectedFarmingHierarchy?.subTypes.map(({ name }) => name) ?? []
  const varietyOptions =
    selectedFarmingHierarchy?.subTypes.find(
      ({ name }) => name === selectedCropCategory,
    )?.specificTypes ?? []
  const mandalOptions = (DISTRICT_MANDALS[selectedDistrict] || []).filter((mandal) =>
    telanganaMandals.includes(mandal),
  )
  const isCropProject = selectedFarmingType === 'Crop Farming'
  const isDairyCattleProject =
    selectedFarmingType === 'Dairy & Poultry Farming' &&
    selectedCropCategory === 'Dairy Cattle'
  const quantityLabel = isCropProject
    ? 'Harvest quantity'
    : selectedFarmingType === 'Animal Husbandry' || isDairyCattleProject
      ? 'Animals available'
      : 'Birds available'
  const quantityUnit = isCropProject ? 'quintals' : 'count'
  const priceUnit = isCropProject
    ? 'per quintal'
    : selectedFarmingType === 'Animal Husbandry' || isDairyCattleProject
      ? 'per animal'
      : 'per bird'

  function updateProjectValue(field, value) {
    setProjectValues((current) =>
      /^\d*$/.test(value) ? { ...current, [field]: value } : { ...current },
    )
  }

  async function handleProjectImageChange(event) {
    const file = event.target.files?.[0]
    if (!file) return

    setProjectImageError('')
    setIsProjectImageUploading(true)
    if (!file.type.startsWith('image/')) {
      setProjectImageError('Choose an image file.')
      setIsProjectImageUploading(false)
      event.target.value = ''
      return
    }
    if (file.size > 5 * 1024 * 1024) {
      setProjectImageError('Choose an image that is 5 MB or smaller.')
      setIsProjectImageUploading(false)
      event.target.value = ''
      return
    }

    try {
      const url = await uploadFileToS3(file)
      setProjectImageUrl(resolveUploadedFileUrl(url))
    } catch (uploadError) {
      console.error('Unable to upload the project image to S3.', uploadError)
      setProjectImageError('Unable to upload the selected image. Please try again.')
    } finally {
      setIsProjectImageUploading(false)
    }
  }

  const loadRequestStats = useCallback(async () => {
    try {
      const { farmerId, farmerPhone } = getLoggedInFarmerInfo()
      const farmerPhoneDigits = String(farmerPhone || '').replace(/\D/g, '').slice(-10)
      const allRequests = await fetchFarmVisitRequests().catch(() => getFarmVisitRequestsFromStorage())
      const requests = allRequests.filter((request) => {
        const requestPhoneDigits = String(request.farmerPhone || '').replace(/\D/g, '').slice(-10)
        return (
          (farmerId && request.farmerId && String(request.farmerId) === farmerId) ||
          (farmerPhoneDigits && requestPhoneDigits === farmerPhoneDigits)
        )
      })

      setRequestStats({
        totalRequests: requests.length,
        accepted: requests.filter((request) =>
          ['accepted', 'confirmed'].includes(String(request.status).toLowerCase())
        ).length,
        completed: requests.filter(
          (request) => String(request.status).toLowerCase() === 'completed'
        ).length,
      })
      setRequestError('')
    } catch (loadError) {
      console.error('Unable to load farmer request totals.', loadError)
      setRequestError('Farmer request totals could not be loaded.')
    }
  }, [])

  const loadPostings = useCallback(async () => {
    try {
      const { farmerId, farmerPhone, farmerName } = getLoggedInFarmerInfo()

      async function getFarmerListingsForType(type) {
        try {
          const backendItems = await fetchFarmerListingsFromBackend(type, farmerId, farmerPhone)
          if (Array.isArray(backendItems) && backendItems.length > 0) {
            return backendItems
          }
        } catch (_) {}
        return getFarmerBusinessListings(type, farmerId, farmerPhone, farmerName)
      }

      const [lands, crops, inventory, facilities, storageFacilities, projects] = await Promise.all([
        landService.getOwnerLands(farmerId, farmerPhone),
        getFarmerListingsForType('crops'),
        getFarmerListingsForType('inventory'),
        getFarmerListingsForType('valueAddition'),
        getFarmerListingsForType('storageFacilities'),
        getFarmerListingsForType('projects'),
      ])
      setPostings([
        ...createBusinessPostings(crops, lands, inventory, facilities, storageFacilities),
        ...projects.map((listing) => {
          const project = getProjectRecordForEditing(listing)
          return {
            id: project.id,
            category: 'Project',
            title: project.title || 'Project listing',
            description: [
              project.farmingType,
              project.cropCategory,
              project.variety,
              project.cultivatedLand && `${project.cultivatedLand} acres`,
              project.quantity && `${project.quantity} ${project.quantityUnit}`,
              project.productionCost && `Cost: ₹${project.productionCost}`,
              project.reportedPrice && `Reported price: ₹${project.reportedPrice} ${project.priceUnit}`,
              project.description,
            ].filter(Boolean).join(' · '),
            location: project.location || formatLocation(project.village, project.mandal, project.district),
            date: project.createdAt,
            path: '/business-dashboard',
            icon: LayoutDashboard,
            sourceType: 'projects',
            record: project,
          }
        }),
      ].sort((first, second) => new Date(second.date).getTime() - new Date(first.date).getTime()))
      setError('')
    } catch (loadError) {
      console.error('Unable to load business postings.', loadError)
      setError('Your business listings could not be loaded. Please refresh and try again.')
    }
    loadRequestStats()
  }, [loadRequestStats])

  useEffect(() => {
    Promise.resolve().then(loadPostings)
    initAuthSession().then(() => loadPostings())
    window.addEventListener(AUTH_CHANGE_EVENT, loadPostings)
    window.addEventListener(FARM_VISIT_REQUESTS_UPDATED_EVENT, loadRequestStats)
    window.addEventListener(BUSINESS_LISTING_UPDATED_EVENT, loadPostings)
    window.addEventListener('raithanna-store-updated', loadPostings)
    window.addEventListener('raithanna-agent-requests-updated', loadPostings)
    return () => {
      window.removeEventListener(AUTH_CHANGE_EVENT, loadPostings)
      window.removeEventListener(FARM_VISIT_REQUESTS_UPDATED_EVENT, loadRequestStats)
      window.removeEventListener(BUSINESS_LISTING_UPDATED_EVENT, loadPostings)
      window.removeEventListener('raithanna-store-updated', loadPostings)
      window.removeEventListener('raithanna-agent-requests-updated', loadPostings)
    }
  }, [loadPostings, loadRequestStats])

  const stats = [
    {
      label: 'Total farms uploaded',
      value: postings.filter((posting) => posting.sourceType === 'projects').length,
      icon: Building2,
    },
    { label: 'Total requests', value: requestStats.totalRequests, icon: ClipboardList },
    { label: 'Accepted', value: requestStats.accepted, icon: BadgeCheck },
    { label: 'Completed', value: requestStats.completed, icon: CheckCircle2 },
  ]
  const categories = [
    'All',
    ...new Set([...postings.map((post) => post.category), 'Training & Consultation']),
  ]
  const filteredPostings = categoryFilter === 'All'
    ? postings
    : postings.filter((post) => post.category === categoryFilter)
  function openView(posting) {
    setSelectedPosting(posting)
    setModalMode('view')
    setActionError('')
  }

  function openEdit(posting) {
    setSelectedPosting(
      posting.sourceType === 'projects'
        ? { ...posting, record: getProjectRecordForEditing(posting.record) }
        : posting,
    )
    setModalMode('edit')
    setActionError('')
  }

  async function handleEditSubmit(event) {
    event.preventDefault()
    if (!selectedPosting) return

    const { farmerId } = getLoggedInFarmerInfo()
    const formData = new FormData(event.currentTarget)
    const updates = {}
    for (const field of EDIT_FIELDS[selectedPosting.sourceType]) {
      updates[field.key] = formData.get(field.key)
    }
    if (selectedPosting.sourceType === 'projects') {
      updates.location = formatLocation(updates.village, updates.mandal, updates.district)
      updates.crop = updates.variety.split(/\s*[-–—]\s*/, 1)[0].trim() || updates.cropCategory
      updates.name = updates.crop
      updates.title = updates.crop
      updates.landAcres = String(updates.cultivatedLand)
      updates.price = Number(updates.reportedPrice)
      updates.harvestDate = updates.completionDate
      updates.additionalDetailsJson = JSON.stringify({
        ...getProjectRecordForEditing(selectedPosting.record),
        ...updates,
      })
    }

    try {
      if (selectedPosting.sourceType === 'lands') {
        await landService.updateOwnerLandListing(farmerId, selectedPosting.id, updates)
      } else {
        await updateBusinessListing(selectedPosting.sourceType, selectedPosting.id, updates)
      }
      setSelectedPosting(null)
      await loadPostings()
    } catch (saveError) {
      console.error('Unable to update the business listing.', saveError)
      setActionError('Unable to update this listing. Please try again.')
    }
  }

  async function handleCreateProject(event) {
    event.preventDefault()
    setCreateError('')
    const { farmerId, farmerPhone, farmerName } = getLoggedInFarmerInfo()
    const formData = new FormData(event.currentTarget)
    const project = Object.fromEntries(
      PROJECT_FIELDS.map(({ key }) => [key, String(formData.get(key) || '').trim()]),
    )
    project.location = formatLocation(project.village, project.mandal, project.district)
    project.quantityUnit = isCropProject
      ? String(formData.get('quantityUnit') || 'quintals')
      : 'count'
    project.priceUnit = priceUnit
    const cropName = project.variety.split(/\s*[-–—]\s*/, 1)[0].trim() || project.cropCategory
    project.crop = cropName
    project.name = cropName
    project.title = cropName
    project.imageUrl = projectImageUrl
    project.landAcres = String(project.cultivatedLand)
    project.price = Number(project.reportedPrice)
    project.harvestDate = project.completionDate
    project.additionalDetailsJson = JSON.stringify(project)
    project.farmerId = farmerId
    project.farmerPhone = farmerPhone
    project.farmerName = farmerName

    try {
      await addBusinessListing('projects', project)
      setProjectImageUrl('')
      setProjectImageError('')
      setIsProjectImageUploading(false)
      setIsCreateFormOpen(false)
      await loadPostings()
    } catch (saveError) {
      console.error('Unable to create the business project.', saveError)
      setCreateError('Unable to add your project. Please try again.')
    }
  }

  async function handleDelete(posting) {
    if (!window.confirm(`Delete "${posting.title}"? This cannot be undone.`)) return

    const { farmerId } = getLoggedInFarmerInfo()
    try {
      if (posting.sourceType === 'lands') {
        await landService.deleteOwnerLandListing(farmerId, posting.id)
      } else {
        await deleteBusinessListing(posting.sourceType, posting.id)
      }
      setActionError('')
      await loadPostings()
    } catch (deleteError) {
      console.error('Unable to delete the business listing.', deleteError)
      setActionError('Unable to delete this listing. Please try again.')
    }
  }

  return (
    <main className="min-h-[calc(100vh-76px)] bg-[#f7faf8] px-4 py-8 max-[760px]:min-h-[calc(100vh-110px)] md:px-8">
      <div className="mx-auto max-w-7xl">
        <header className="mb-7 rounded-2xl bg-[#176b3a] p-6 text-white md:p-8">
          <div className="flex items-center gap-3">
            <LayoutDashboard aria-hidden="true" className="h-8 w-8" />
            <h1 className="text-2xl font-bold md:text-3xl">My Business</h1>
          </div>
          <p className="mt-3 max-w-2xl text-sm text-green-100 md:text-base">
            View your posted crop, farmland, equipment, agri-input, and processing listings in one place.
          </p>
        </header>

        <section aria-labelledby="business-overview-title">
          <h2 className="mb-4 text-xl font-bold text-[#183b27]" id="business-overview-title">
            Business overview
          </h2>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {stats.map(({ label, value, icon: Icon }) => (
              <article className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm" key={label}>
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-medium text-gray-600">{label}</h3>
                  <Icon aria-hidden="true" className="h-5 w-5 text-emerald-700" />
                </div>
                <p className="mt-3 text-3xl font-bold text-gray-900">{value}</p>
              </article>
            ))}
          </div>
        </section>

        <section aria-labelledby="business-postings-title" className="mt-8">
          <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="text-xl font-bold text-[#183b27]" id="business-postings-title">
                Your listings
              </h2>
              <p className="mt-1 text-sm text-gray-600">Recent posts from your farmer business activities.</p>
            </div>
            <div className="flex flex-wrap items-center justify-end gap-3">
              <label className="flex items-center gap-2 text-sm font-medium text-gray-700">
                Filter by
                <select
                  className="min-h-10 rounded-lg border border-[#d6dfd7] bg-white px-3 text-sm text-[#26352a] outline-none focus:border-[#2e7950] focus:ring-2 focus:ring-[#2e7950]/20"
                  onChange={(event) => setCategoryFilter(event.target.value)}
                  value={categoryFilter}
                >
                  {categories.map((category) => (
                    <option key={category} value={category}>{category}</option>
                  ))}
                </select>
              </label>
              <button
                className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-[#247342] px-4 text-sm font-semibold text-white transition hover:bg-[#1d6036]"
                onClick={() => {
                  setCreateError('')
                  setSelectedFarmingType(FARMING_TYPES[0])
                  setSelectedCropCategory('')
                  setSelectedVariety('')
                  setSelectedDistrict('')
                  setSelectedMandal('')
                  setSelectedStartDate('')
                  setProjectValues({
                    cultivatedLand: '',
                    quantity: '',
                    productionCost: '',
                    reportedPrice: '',
                  })
                  setIsCreateFormOpen(true)
                }}
                type="button"
              >
                <Plus aria-hidden="true" className="h-4 w-4" />
                Add your project
              </button>
            </div>
          </div>
          <p className="mb-3 text-xs text-gray-500" aria-live="polite">
            Showing {filteredPostings.length} of {postings.length} listings
          </p>

          {error ? (
            <p className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800" role="alert">
              {error}
            </p>
          ) : postings.length === 0 ? (
            <div className="rounded-2xl border border-gray-100 bg-white p-10 text-center shadow-sm">
              <Package aria-hidden="true" className="mx-auto h-10 w-10 text-emerald-700" />
              <h3 className="mt-3 font-semibold text-[#183b27]">No business listings yet</h3>
              <p className="mt-1 text-sm text-gray-600">
                Posts you create for crops, farmland, equipment, or processing will appear here.
              </p>
            </div>
          ) : filteredPostings.length === 0 ? (
            <div className="rounded-2xl border border-gray-100 bg-white p-8 text-center text-sm text-gray-600">
              No listings found for this category.
            </div>
          ) : (
            <div className="grid gap-4 lg:grid-cols-2">
              {filteredPostings.map((posting) => {
                const { id, category, title, description, location, date, icon: Icon } = posting
                if (posting.sourceType === 'crops') {
                  const crop = posting.record || {}
                  const farmerName = crop.farmerName || 'Farmer'
                  const availableDate = formatAvailableDate(crop.harvestDate)
                  const organicStatus = crop.farmingType === 'Crop Farming'
                    ? getCropOrganicStatus(crop)
                    : ''

                  return (
                    <article
                      className="overflow-hidden rounded-2xl border border-[#e0e7e9] bg-white shadow-sm"
                      key={id}
                    >
                      <img
                        alt={`${crop.crop || 'Crop'} crop`}
                        className="h-48 w-full object-cover"
                        src={crop.image || FALLBACK_CROP_IMAGE_URL}
                      />
                      <div className="p-5">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-[#64748b]">
                          <span className="inline-flex items-center gap-1.5 font-semibold text-[#26352a]">
                            <Sprout aria-hidden="true" className="h-4 w-4 text-[#16894f]" />
                            {farmerName}
                          </span>
                          {availableDate && (
                            <span className="inline-flex items-center gap-1.5">
                              <CalendarDays aria-hidden="true" className="h-3.5 w-3.5" />
                              {availableDate}
                            </span>
                          )}
                        </div>
                        <h3 className="mt-3 text-xl font-bold text-[#183b27]">
                          {crop.crop || title} for sale{crop.quality ? ` · ${crop.quality}` : ''}{organicStatus ? ` (${organicStatus.toLowerCase()})` : ''}
                        </h3>
                        <p className="mt-1 flex items-center gap-1.5 text-sm text-[#657368]">
                          <MapPin aria-hidden="true" className="h-4 w-4 text-[#16894f]" />
                          {location}
                          <span className="mx-1 text-[#c2ccc6]">|</span>
                          {crop.farmingType || 'Crop Farming'}
                        </p>
                        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
                          <div className="rounded-xl bg-[#f4f8f5] p-3">
                            <p className="text-[11px] text-[#748276]">Land cultivated</p>
                            <p className="mt-1 flex items-center gap-1 text-sm font-bold text-[#26352a]">
                              <Ruler aria-hidden="true" className="h-3.5 w-3.5 text-[#16894f]" />
                              {crop.landAcres ?? '—'} acres
                            </p>
                          </div>
                          <div className="rounded-xl bg-[#f4f8f5] p-3">
                            <p className="text-[11px] text-[#748276]">Available to sell</p>
                            <p className="mt-1 text-sm font-bold text-[#26352a]">
                              {crop.quantity || '—'} {crop.quantityUnit || 'kg'}
                            </p>
                          </div>
                          <div className="rounded-xl bg-[#f4f8f5] p-3">
                            <p className="text-[11px] text-[#748276]">Asking price</p>
                            <p className="mt-1 text-sm font-bold text-[#16894f]">
                              {formatCropPrice(crop.price)} {crop.priceUnit || 'per quintal'}
                            </p>
                          </div>
                          <div className="rounded-xl bg-[#f4f8f5] p-3">
                            <p className="text-[11px] text-[#748276]">Listing type</p>
                            <p className="mt-1 text-sm font-bold text-[#26352a]">
                              {crop.listingType || 'Direct farmer sale'}
                            </p>
                          </div>
                        </div>
                        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 rounded-xl border border-[#dcecdf] bg-[#f7fbf7] px-3 py-2.5 text-sm">
                          <span className="inline-flex items-center gap-1.5 text-[#526258]">
                            <IndianRupee aria-hidden="true" className="h-4 w-4 text-[#16894f]" />
                            Estimated crop value:
                            <strong className="text-[#183b27]">
                              {formatCropPrice(getEstimatedCropValue(crop))}
                            </strong>
                          </span>
                          <span className="font-semibold text-[#16894f]">Farmer: {farmerName}</span>
                        </div>
                        {crop.description && (
                          <p className="mt-3 border-b border-[#edf0ef] pb-3 text-sm leading-6 text-[#526258]">
                            {crop.description}
                          </p>
                        )}
                        <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                          <div className="flex gap-2">
                            <button
                              aria-label={`Edit ${title}`}
                              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-[#d6dfd7] px-3 py-1.5 text-sm font-semibold text-[#216b3d] transition hover:bg-[#f1f7f2]"
                              onClick={() => openEdit(posting)}
                              type="button"
                            >
                              <Pencil aria-hidden="true" className="h-4 w-4" />
                              Edit
                            </button>
                            <button
                              aria-label={`Delete ${title}`}
                              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-red-200 px-3 py-1.5 text-sm font-semibold text-red-700 transition hover:bg-red-50"
                              onClick={() => handleDelete(posting)}
                              type="button"
                            >
                              <Trash2 aria-hidden="true" className="h-4 w-4" />
                              Delete
                            </button>
                          </div>
                          <button
                            className="inline-flex items-center justify-center rounded-lg bg-[#16894f] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#117541]"
                            onClick={() => openView(posting)}
                            type="button"
                          >
                            View details
                          </button>
                        </div>
                        <a
                          className="mt-3 block text-right text-sm font-semibold text-[#16894f] hover:underline"
                          href="/results?mode=marketing"
                        >
                          View all crops for sale →
                        </a>
                      </div>
                    </article>
                  )
                }

                const metrics = getBusinessPostingMetrics(posting)
                const record = posting.record || {}
                const listingSummary =
                  record.description || record.details || record.suitableCrops || description

                return (
                  <article
                    className="overflow-hidden rounded-2xl border border-[#e0e7e9] bg-white shadow-sm"
                    key={id}
                  >
                    <img
                      alt={`${title} listing`}
                      className="h-48 w-full object-cover"
                      src={getBusinessPostingImage(posting)}
                    />
                    <div className="p-5">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-[#64748b]">
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-green-50 px-2.5 py-1 text-xs font-semibold text-green-800">
                          <Icon aria-hidden="true" className="h-3.5 w-3.5" />
                          {category}
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <CalendarDays aria-hidden="true" className="h-3.5 w-3.5" />
                          {formatDate(date)}
                        </span>
                      </div>
                      <h3 className="mt-3 text-xl font-bold text-[#183b27]">{title}</h3>
                      <p className="mt-1 flex items-center gap-1.5 text-sm text-[#657368]">
                        <MapPin aria-hidden="true" className="h-4 w-4 shrink-0 text-[#16894f]" />
                        {location}
                      </p>
                      <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
                        {metrics.map((metric) => (
                          <div className="min-w-0 rounded-xl bg-[#f4f8f5] p-3" key={metric.label}>
                            <p className="text-[11px] text-[#748276]">{metric.label}</p>
                            <p className="mt-1 break-words text-sm font-bold text-[#26352a]">
                              {metric.value}
                            </p>
                          </div>
                        ))}
                      </div>
                      {listingSummary && (
                        <div className="mt-3 line-clamp-2 rounded-xl border border-[#dcecdf] bg-[#f7fbf7] px-3 py-2.5 text-sm text-[#526258]">
                          {listingSummary}
                        </div>
                      )}
                      <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex gap-2">
                          <button
                            aria-label={`Edit ${title}`}
                            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-[#d6dfd7] px-3 py-1.5 text-sm font-semibold text-[#216b3d] transition hover:bg-[#f1f7f2]"
                            onClick={() => openEdit(posting)}
                            type="button"
                          >
                            <Pencil aria-hidden="true" className="h-4 w-4" />
                            Edit
                          </button>
                          <button
                            aria-label={`Delete ${title}`}
                            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-red-200 px-3 py-1.5 text-sm font-semibold text-red-700 transition hover:bg-red-50"
                            onClick={() => handleDelete(posting)}
                            type="button"
                          >
                            <Trash2 aria-hidden="true" className="h-4 w-4" />
                            Delete
                          </button>
                        </div>
                        {posting.sourceType === 'projects' ? (
                          <a
                            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#16894f] px-4 py-2 text-sm font-semibold text-white no-underline transition hover:bg-[#117541]"
                            href="/farm-visits"
                          >
                            <Eye aria-hidden="true" className="h-4 w-4" />
                            View requests
                          </a>
                        ) : (
                          <button
                            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#16894f] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#117541]"
                            onClick={() => openView(posting)}
                            type="button"
                          >
                            <Eye aria-hidden="true" className="h-4 w-4" />
                            View details
                          </button>
                        )}
                      </div>
                      {posting.sourceType !== 'projects' && (
                        <a
                          className="mt-3 block text-right text-sm font-semibold text-[#16894f] hover:underline"
                          href={posting.path}
                        >
                          View {category.toLowerCase()} listings →
                        </a>
                      )}
                    </div>
                  </article>
                )
              })}
            </div>
          )}
          {actionError && (
            <p className="mt-4 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900" role="alert">
              {actionError}
            </p>
          )}
        </section>
      </div>

      {requestError && (
        <p className="mx-auto mt-4 max-w-7xl px-4 text-sm text-red-700 md:px-8" role="alert">
          {requestError}
        </p>
      )}

      {isCreateFormOpen && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/50 p-4"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setIsCreateFormOpen(false)
          }}
        >
          <section
            aria-labelledby="create-project-title"
            aria-modal="true"
            className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl sm:p-7"
            role="dialog"
          >
            <div className="flex items-start justify-between gap-4 border-b border-gray-100 pb-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700">Business listing</p>
                <h2 className="mt-1 text-xl font-bold text-[#183b27]" id="create-project-title">
                  Add your project
                </h2>
              </div>
              <button
                aria-label="Close project form"
                className="rounded-lg p-2 text-gray-500 hover:bg-gray-100 hover:text-gray-800"
                onClick={() => setIsCreateFormOpen(false)}
                type="button"
              >
                <X aria-hidden="true" className="h-5 w-5" />
              </button>
            </div>
            <form className="mt-5" onSubmit={handleCreateProject}>
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block text-sm font-medium text-gray-700" htmlFor="new-project-farming-type">
                  Farming type *
                  <select
                    className="mt-2 w-full rounded-xl border border-[#d7e0eb] bg-white px-4 py-3 text-sm text-[#17243a] outline-none focus:border-green-700 focus:ring-2 focus:ring-green-100"
                    id="new-project-farming-type"
                    name="farmingType"
                    onChange={(event) => {
                      setSelectedFarmingType(event.target.value)
                      setSelectedCropCategory('')
                      setSelectedVariety('')
                    }}
                    required
                    value={selectedFarmingType}
                  >
                    {FARMING_TYPES.map((farmingType) => (
                      <option key={farmingType} value={farmingType}>{farmingType}</option>
                    ))}
                  </select>
                </label>

                <label className="block text-sm font-medium text-gray-700" htmlFor="new-project-category">
                  Crop category / sector *
                  <select
                    className="mt-2 w-full rounded-xl border border-[#d7e0eb] bg-white px-4 py-3 text-sm text-[#17243a] outline-none focus:border-green-700 focus:ring-2 focus:ring-green-100"
                    id="new-project-category"
                    name="cropCategory"
                    onChange={(event) => {
                      setSelectedCropCategory(event.target.value)
                      setSelectedVariety('')
                    }}
                    required
                    value={selectedCropCategory}
                  >
                    <option value="">Select category / sector</option>
                    {cropCategoryOptions.map((category) => (
                      <option key={category} value={category}>{category}</option>
                    ))}
                  </select>
                </label>

                <label className="block text-sm font-medium text-gray-700" htmlFor="new-project-variety">
                  Crop / variety *
                  <select
                    className="mt-2 w-full rounded-xl border border-[#d7e0eb] bg-white px-4 py-3 text-sm text-[#17243a] outline-none focus:border-green-700 focus:ring-2 focus:ring-green-100"
                    id="new-project-variety"
                    name="variety"
                    onChange={(event) => setSelectedVariety(event.target.value)}
                    required
                    value={selectedVariety}
                  >
                    <option value="">Select specific type</option>
                    {varietyOptions.map((variety) => (
                      <option key={variety} value={variety}>{variety}</option>
                    ))}
                  </select>
                </label>

                <label className="block text-sm font-medium text-gray-700" htmlFor="new-project-district">
                  District *
                  <select
                    className="mt-2 w-full rounded-xl border border-[#d7e0eb] bg-white px-4 py-3 text-sm text-[#17243a] outline-none focus:border-green-700 focus:ring-2 focus:ring-green-100"
                    id="new-project-district"
                    name="district"
                    onChange={(event) => {
                      setSelectedDistrict(event.target.value)
                      setSelectedMandal('')
                    }}
                    required
                    value={selectedDistrict}
                  >
                    <option value="">Select district</option>
                    {Object.keys(DISTRICT_MANDALS).map((district) => (
                      <option key={district} value={district}>{district}</option>
                    ))}
                  </select>
                </label>

                <label className="block text-sm font-medium text-gray-700" htmlFor="new-project-mandal">
                  Mandal *
                  <select
                    className="mt-2 w-full rounded-xl border border-[#d7e0eb] bg-white px-4 py-3 text-sm text-[#17243a] outline-none focus:border-green-700 focus:ring-2 focus:ring-green-100 disabled:cursor-not-allowed disabled:bg-gray-50"
                    disabled={!selectedDistrict}
                    id="new-project-mandal"
                    name="mandal"
                    onChange={(event) => setSelectedMandal(event.target.value)}
                    required
                    value={selectedMandal}
                  >
                    <option value="">Select mandal</option>
                    {mandalOptions.map((mandal) => (
                      <option key={mandal} value={mandal}>{mandal}</option>
                    ))}
                  </select>
                </label>

                <label className="block text-sm font-medium text-gray-700" htmlFor="new-project-village">
                  Village
                  <input
                    className="mt-2 w-full rounded-xl border border-[#d7e0eb] bg-white px-4 py-3 text-sm text-[#17243a] outline-none focus:border-green-700 focus:ring-2 focus:ring-green-100"
                    id="new-project-village"
                    name="village"
                  />
                </label>

                <label className="block text-sm font-medium text-gray-700" htmlFor="new-project-land">
                  Cultivated land (acres) *
                  <input
                    className="mt-2 w-full rounded-xl border border-[#d7e0eb] bg-white px-4 py-3 text-sm text-[#17243a] outline-none focus:border-green-700 focus:ring-2 focus:ring-green-100"
                    id="new-project-land"
                    min="0"
                    name="cultivatedLand"
                    onChange={(event) => updateProjectValue('cultivatedLand', event.target.value)}
                    required
                    step="1"
                    type="number"
                    value={projectValues.cultivatedLand}
                  />
                </label>

                <label className="block text-sm font-medium text-gray-700" htmlFor="new-project-quantity">
                  {quantityLabel} ({isCropProject ? 'kg / quintals' : 'count'}) *
                  <input
                    className="mt-2 w-full rounded-xl border border-[#d7e0eb] bg-white px-4 py-3 text-sm text-[#17243a] outline-none focus:border-green-700 focus:ring-2 focus:ring-green-100"
                    id="new-project-quantity"
                    min="0"
                    name="quantity"
                    onChange={(event) => updateProjectValue('quantity', event.target.value)}
                    required
                    step="1"
                    type="number"
                    value={projectValues.quantity}
                  />
                </label>

                {isCropProject ? (
                  <label className="block text-sm font-medium text-gray-700" htmlFor="new-project-quantity-unit">
                    Quantity unit *
                    <select
                      className="mt-2 w-full rounded-xl border border-[#d7e0eb] bg-white px-4 py-3 text-sm text-[#17243a] outline-none focus:border-green-700 focus:ring-2 focus:ring-green-100"
                      id="new-project-quantity-unit"
                      name="quantityUnit"
                      required
                    >
                      <option value="kg">Kilograms (kg)</option>
                      <option value="quintals">Quintals</option>
                    </select>
                  </label>
                ) : (
                  <input name="quantityUnit" type="hidden" value={quantityUnit} />
                )}

                <label className="block text-sm font-medium text-gray-700" htmlFor="new-project-cost">
                  Cultivation / rearing / feed cost (₹) *
                  <input
                    className="mt-2 w-full rounded-xl border border-[#d7e0eb] bg-white px-4 py-3 text-sm text-[#17243a] outline-none focus:border-green-700 focus:ring-2 focus:ring-green-100"
                    id="new-project-cost"
                    min="0"
                    name="productionCost"
                    onChange={(event) => updateProjectValue('productionCost', event.target.value)}
                    required
                    step="1"
                    type="number"
                    value={projectValues.productionCost}
                  />
                </label>

                <label className="block text-sm font-medium text-gray-700" htmlFor="new-project-price">
                  Reported price (₹ {isCropProject ? '/q' : priceUnit}) *
                  <input
                    className="mt-2 w-full rounded-xl border border-[#d7e0eb] bg-white px-4 py-3 text-sm text-[#17243a] outline-none focus:border-green-700 focus:ring-2 focus:ring-green-100"
                    id="new-project-price"
                    min="0"
                    name="reportedPrice"
                    onChange={(event) => updateProjectValue('reportedPrice', event.target.value)}
                    required
                    step="1"
                    type="number"
                    value={projectValues.reportedPrice}
                  />
                </label>
                <input name="priceUnit" type="hidden" value={priceUnit} />

                <label className="block text-sm font-medium text-gray-700" htmlFor="new-project-start-date">
                  Start date
                  <FormDateInput
                    className="mt-2 w-full rounded-xl border border-[#d7e0eb] bg-white px-4 py-3 text-sm text-[#17243a] outline-none focus:border-green-700 focus:ring-2 focus:ring-green-100"
                    id="new-project-start-date"
                    name="startDate"
                    onDateChange={setSelectedStartDate}
                  />
                </label>

                <label className="block text-sm font-medium text-gray-700" htmlFor="new-project-completion-date">
                  Harvest / completion date
                  <FormDateInput
                    className="mt-2 w-full rounded-xl border border-[#d7e0eb] bg-white px-4 py-3 text-sm text-[#17243a] outline-none focus:border-green-700 focus:ring-2 focus:ring-green-100"
                    id="new-project-completion-date"
                    minDate={selectedStartDate}
                    name="completionDate"
                  />
                </label>

                <label className="block text-sm font-medium text-gray-700 sm:col-span-2" htmlFor="new-project-description">
                  Project details
                  <textarea
                    className="mt-2 min-h-24 w-full rounded-xl border border-[#d7e0eb] bg-white px-4 py-3 text-sm text-[#17243a] outline-none focus:border-green-700 focus:ring-2 focus:ring-green-100"
                    id="new-project-description"
                    name="description"
                    rows={3}
                  />
                </label>

                <div className="sm:col-span-2">
                  <label className="block text-sm font-medium text-gray-700" htmlFor="new-project-image">
                    Project image
                  </label>
                  <input
                    accept="image/*"
                    className="mt-2 w-full rounded-xl border border-[#d7e0eb] bg-white px-4 py-3 text-sm text-[#17243a] outline-none focus:border-green-700 focus:ring-2 focus:ring-green-100"
                    id="new-project-image"
                    onChange={handleProjectImageChange}
                    type="file"
                  />
                  <p className="mt-1 text-xs text-gray-500">Optional. Maximum image size: 5 MB.</p>
                  {projectImageError && (
                    <p className="mt-2 text-sm text-red-700" role="alert">{projectImageError}</p>
                  )}
                  {projectImageUrl && (
                    <img
                      alt="Project preview"
                      className="mt-3 h-36 w-full rounded-xl border border-gray-200 object-cover sm:w-64"
                      src={projectImageUrl}
                    />
                  )}
                </div>
              </div>
              {createError && (
                <p className="mt-4 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900" role="alert">
                  {createError}
                </p>
              )}
              <div className="mt-5 flex justify-end gap-3 border-t border-gray-100 pt-4">
                <button
                  className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50"
                  onClick={() => setIsCreateFormOpen(false)}
                  type="button"
                >
                  Cancel
                </button>
                <button
                  className="rounded-lg bg-[#247342] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1d6036] disabled:cursor-not-allowed disabled:opacity-60"
                  disabled={isProjectImageUploading}
                  type="submit"
                >
                  {isProjectImageUploading ? 'Uploading image...' : 'Add project'}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}

      {selectedPosting && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/50 p-4"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setSelectedPosting(null)
          }}
        >
          <section
            aria-labelledby="business-listing-modal-title"
            aria-modal="true"
            className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl sm:p-7"
            role="dialog"
          >
            <div className="flex items-start justify-between gap-4 border-b border-gray-100 pb-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700">
                  {selectedPosting.category}
                </p>
                <h2 className="mt-1 text-xl font-bold text-[#183b27]" id="business-listing-modal-title">
                  {modalMode === 'edit' ? 'Edit listing' : selectedPosting.title}
                </h2>
              </div>
              <button
                aria-label="Close listing details"
                className="rounded-lg p-2 text-gray-500 hover:bg-gray-100 hover:text-gray-800"
                onClick={() => setSelectedPosting(null)}
                type="button"
              >
                <X aria-hidden="true" className="h-5 w-5" />
              </button>
            </div>

            {modalMode === 'view' ? (
              <dl className="mt-5 grid gap-4 sm:grid-cols-2">
                {Object.entries(selectedPosting.record)
                  .filter(([key, value]) => {
                    const normalizedKey = key.replace(/_/g, '').toLowerCase()
                    const isInternalJson = normalizedKey === 'additionaldetailsjson'
                    const isProjectImageField =
                      selectedPosting.sourceType === 'projects' &&
                      ['image', 'imageurl'].includes(normalizedKey)
                    return (
                      !isInternalJson &&
                      !isProjectImageField &&
                      value !== null &&
                      value !== undefined &&
                      value !== ''
                    )
                  })
                  .map(([key, value]) => (
                    <div className="min-w-0" key={key}>
                      <dt className="text-xs font-semibold capitalize text-gray-500">
                        {key.replace(/([A-Z])/g, ' $1').replace(/_/g, ' ')}
                      </dt>
                      <dd className="mt-1 break-words whitespace-pre-wrap text-sm text-gray-900">
                        {typeof value === 'object' ? JSON.stringify(value) : String(value)}
                      </dd>
                    </div>
                  ))}
              </dl>
            ) : (
              <form className="mt-5" onSubmit={handleEditSubmit}>
                <div className="grid gap-4 sm:grid-cols-2">
                  {EDIT_FIELDS[selectedPosting.sourceType].map((field) => (
                    <label
                      className={`block text-sm font-medium text-gray-700 ${field.type === 'textarea' ? 'sm:col-span-2' : ''}`}
                      htmlFor={`edit-${selectedPosting.id}-${field.key}`}
                      key={field.key}
                    >
                      {field.label}{field.required ? ' *' : ''}
                      {field.type === 'textarea' ? (
                        <textarea
                          className="mt-2 min-h-24 w-full rounded-xl border border-[#d7e0eb] bg-white px-4 py-3 text-sm text-[#17243a] outline-none focus:border-green-700 focus:ring-2 focus:ring-green-100"
                          defaultValue={selectedPosting.record[field.key] ?? ''}
                          id={`edit-${selectedPosting.id}-${field.key}`}
                          name={field.key}
                          required={field.required}
                          rows={3}
                        />
                      ) : field.type === 'date' ? (
                        <FormDateInput
                          className="mt-2 w-full rounded-xl border border-[#d7e0eb] bg-white px-4 py-3 text-sm text-[#17243a] outline-none focus:border-green-700 focus:ring-2 focus:ring-green-100"
                          defaultValue={selectedPosting.record[field.key] ?? ''}
                          id={`edit-${selectedPosting.id}-${field.key}`}
                          name={field.key}
                          required={field.required}
                        />
                      ) : (
                        <input
                          className="mt-2 w-full rounded-xl border border-[#d7e0eb] bg-white px-4 py-3 text-sm text-[#17243a] outline-none focus:border-green-700 focus:ring-2 focus:ring-green-100"
                          defaultValue={selectedPosting.record[field.key] ?? ''}
                          id={`edit-${selectedPosting.id}-${field.key}`}
                          min={field.type === 'number' ? '0' : undefined}
                          name={field.key}
                          required={field.required}
                          step={field.type === 'number' ? '1' : undefined}
                          type={field.type || 'text'}
                        />
                      )}
                    </label>
                  ))}
                </div>
                {actionError && (
                  <p className="mt-4 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900" role="alert">
                    {actionError}
                  </p>
                )}
                <div className="mt-5 flex justify-end gap-3 border-t border-gray-100 pt-4">
                  <button
                    className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50"
                    onClick={() => setSelectedPosting(null)}
                    type="button"
                  >
                    Cancel
                  </button>
                  <button
                    className="rounded-lg bg-[#247342] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1d6036]"
                    type="submit"
                  >
                    Save changes
                  </button>
                </div>
              </form>
            )}
          </section>
        </div>
      )}
    </main>
  )
}
