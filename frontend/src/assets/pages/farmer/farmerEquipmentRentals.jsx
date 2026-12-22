import { useEffect, useRef, useState } from 'react'
import {
  BadgeCheck,
  CalendarDays,
  Factory,
  IndianRupee,
  MapPin,
  PackageCheck,
  Ruler,
  Sprout,
  Trash2,
  Warehouse,
} from 'lucide-react'
import machineryImage from '../../images/Agricultural Machinery.png'
import { resolveUploadedFileUrl, uploadImage } from '../../../services/api.js'
import { AUTH_CHANGE_EVENT, getCurrentUser, initAuthSession } from '../../../services/authSession.js'
import {
  BUSINESS_LISTING_UPDATED_EVENT,
  addBusinessListing,
  deleteBusinessListing,
  getBusinessListings,
  syncBusinessListingsFromBackend,
} from '../../../services/businessListings.js'

const fieldClass =
  'w-full rounded-xl border border-[#d7e0e6] bg-white px-4 py-3 text-sm text-[#17243a] outline-none transition placeholder:text-[#8b9bb3] focus:border-green-700 focus:ring-2 focus:ring-green-100'

const machineTypes = [
  'Tractor',
  'Mini Tractor',
  'Power Tiller',
  'Rotavator',
  'Cultivator',
  'Disc Plough',
  'Mouldboard Plough',
  'Harrow',
  'Seed Drill',
  'Seed Planter',
  'Paddy Transplanter',
  'Fertilizer Spreader',
  'Water Pump',
  'Diesel Pump Set',
  'Sprinkler System',
  'Drip Irrigation Equipment',
  'Power Sprayer',
  'Battery Sprayer',
  'Knapsack Sprayer',
  'Tractor Mounted Sprayer',
  'Drone Sprayer',
  'Combine Harvester',
  'Reaper',
  'Paddy Harvester',
  'Maize Harvester',
  'Sugarcane Harvester',
  'Thresher',
  'Grain Cleaner',
  'Winnowing Machine',
  'Rice Mill',
  'Flour Mill',
  'Chaff Cutter',
  'Maize Sheller',
  'Tractor Trailer',
  'Farm Trolley',
  'Power Carrier',
  'Other',
]

const saplingTypes = [
  'Rice seedlings (Paddy)',
  'Mango sapling',
  'Banana plant',
  'Sweet orange sapling (Battayi)',
  'Lemon sapling',
  'Guava sapling',
  'Papaya sapling',
  'Pomegranate sapling',
  'Coconut sapling',
  'Sapota sapling (Chikoo)',
  'Grape vine',
  'Cashew sapling',
]

const saplingUnits = ['Saplings', 'Tray', 'Bundle']

const inventoryCategories = [
  'Machinery rental',
  'Seeds',
  'Fertilizers',
  'Agricultural tools',
]

const itemTypesByCategory = {
  'Machinery rental': machineTypes,
  Seeds: ['Cereal seeds', 'Pulses', 'Oilseeds', 'Vegetable seeds', 'Fruit seeds', 'Other'],
  Fertilizers: ['Organic manure', 'Compost', 'Bio-fertilizer', 'NPK fertilizer', 'Urea', 'Micronutrients', 'Other'],
  'Agricultural tools': ['Hand tools', 'Sprayers', 'Irrigation tools', 'Harvesting tools', 'Protective equipment', 'Other'],
}

const unitsByCategory = {
  Seeds: ['kg', 'bag', 'packet', 'quintal'],
  Fertilizers: ['kg', 'bag', 'litre', 'packet'],
  'Agricultural tools': ['piece', 'set', 'box'],
}

const storageTypes = [
  'Cold Storage (0-4°C)',
  'Dry Godown / Warehouse',
  'Grain Silo',
  'Vegetable Pre-Cooling Chamber',
]
const capacityUnits = ['Metric Tons', 'Quintals', 'Bags']
const weightUnits = ['Per Kg', 'Per Bag', 'Per Quintal', 'Per Metric Ton']
const rentalDurations = ['Per Day', 'Per Week', 'Per Month', 'Per Season', 'Per Year']

function getSavedListingsState() {
  try {
    return {
      inventory: getBusinessListings('inventory'),
      storage: getBusinessListings('storageFacilities'),
      valueAddition: getBusinessListings('valueAddition'),
      message: '',
    }
  } catch (error) {
    console.error('Unable to load saved service listings.', error)
    return {
      inventory: [],
      storage: [],
      valueAddition: [],
      message: 'Your saved service listings could not be loaded.',
    }
  }
}

function getListingOwnerName() {
  try {
    const user = getCurrentUser()
    return user?.businessName || user?.companyName || user?.fullName || user?.name || 'Local Farmer'
  } catch (error) {
    console.error('Unable to read the farmer profile for the service listing.', error)
    return 'Local Farmer'
  }
}

function normalizePhoneDigits(phone) {
  const digits = String(phone || '').replace(/\D/g, '')
  return digits.length > 10 ? digits.slice(-10) : digits
}

function filterListingsByOwner(listings, user) {
  const userId = user?.id ? String(user.id).trim() : ''
  const userPhone = normalizePhoneDigits(user?.mobile || user?.phone)
  if (!userId && !userPhone) return []

  return listings.filter((listing) =>
    (userId && String(listing.farmerId || '').trim() === userId) ||
    (userPhone && normalizePhoneDigits(listing.farmerPhone) === userPhone)
  )
}

function formatRupees(value) {
  const amount = Number(value)
  return Number.isFinite(amount) ? `₹${amount.toLocaleString('en-IN')}` : 'Price on request'
}

function formatListingDate(value) {
  const date = value ? new Date(value) : new Date()
  return Number.isNaN(date.getTime())
    ? 'Recently'
    : date.toLocaleDateString('en-IN', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      })
}

function InventoryListingCard({ listing, expanded, onToggle, onDelete, isDeleting, cardRef }) {
      const isRental = listing.category === 'Machinery rental'
      const isSapling = listing.category === 'Saplings'
      const detailsId = `equipment-listing-details-${listing.id}`
      const quantity = Number(listing.quantity)
      const rentalDays = Number(listing.duration || 1)
      const estimatedValue =
        Number(listing.price) * quantity * (isRental ? rentalDays : 1)
      const quantityLabel = isRental
        ? `${quantity.toLocaleString('en-IN')} machines`
        : `${listing.quantity} ${listing.unit || ''}`.trim()
      const metrics = isRental
        ? [
            ['Equipment type', listing.type || 'Not provided'],
            ['Available machines', quantityLabel],
            ['Rent duration', listing.duration ? `${listing.duration} days` : 'Not provided'],
            ['Rent price', `${formatRupees(listing.price)} ${listing.priceBasis || 'per day'}`],
          ]
        : isSapling
        ? [
            ['Sapling type', listing.type || 'Not provided'],
            ['Available quantity', quantityLabel],
            ['Variety / name', listing.brand || listing.name || 'Not specified'],
            ['Price', `${formatRupees(listing.price)} ${listing.priceBasis || ''}`.trim()],
          ]
        : [
            ['Product type', listing.type || 'Not provided'],
            ['Available quantity', quantityLabel],
            ['Brand / variety', listing.brand || 'Not specified'],
            ['Price', `${formatRupees(listing.price)} ${listing.priceBasis || ''}`.trim()],
          ]

      return (
        <article
          className="w-full max-w-[500px] overflow-hidden rounded-2xl border border-[#dce7df] bg-white shadow-[0_4px_18px_rgba(27,72,43,0.08)]"
          ref={cardRef}
        >
          <div className="relative">
            <img
              alt={`${listing.name || listing.type} ${isSapling ? 'saplings' : 'equipment'}`}
              className="h-40 w-full bg-[#f3f7f3] object-cover sm:h-48"
              src={resolveUploadedFileUrl(listing.image || listing.imageUrl) || machineryImage}
            />
            <span className="absolute left-4 top-4 rounded-full bg-white/95 px-3 py-1 text-xs font-semibold text-[#167333]">
              {listing.category}
            </span>
            <span className="absolute right-4 top-4 rounded-full bg-white/95 px-3 py-1 text-xs font-semibold text-[#526258]">
              <BadgeCheck aria-hidden="true" className="mr-1 inline h-3.5 w-3.5 text-[#16894f]" />
              Saved temporarily
            </span>
          </div>

          <div className="p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-[#748276]">
              <span className="inline-flex items-center gap-1.5 font-semibold text-[#183b27]">
                <Sprout className="h-4 w-4 text-[#16894f]" />
                {listing.company || 'Local Farmer'}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CalendarDays className="h-3.5 w-3.5" />
                Listed {formatListingDate(listing.createdAt)}
              </span>
            </div>

            <h2 className="mt-3 break-words text-lg font-bold text-[#183b27] sm:text-xl">
              {isSapling
                ? `${listing.name || listing.type || 'Sapling'} for sale`
                : isRental
                  ? `${listing.type || 'Equipment'} rental · ${listing.name || 'Farm equipment'}`
                  : `${listing.name || listing.type || 'Farm product'} · ${listing.type || listing.category}`}
            </h2>
            <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-[#657368]">
              <MapPin className="h-4 w-4 shrink-0 text-[#16894f]" />
              {listing.location || 'Location not provided'}
              <span aria-hidden="true">|</span>
              {listing.category}
            </p>

            <dl className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {metrics.map(([label, value], index) => (
                <div className="min-w-0 rounded-xl bg-[#f4f8f5] p-2" key={label}>
                  <dt className="text-[11px] font-medium text-[#748276]">{label}</dt>
                  <dd className={`mt-1 break-words text-xs font-bold sm:text-sm ${index === 3 ? 'text-[#16894f]' : 'text-[#26352a]'}`}>
                    {index === 0 && <Ruler className="mr-1 inline h-3.5 w-3.5 text-[#16894f]" />}
                    {value}
                  </dd>
                </div>
              ))}
            </dl>

            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-[#dcecdf] bg-[#f7fbf7] px-3 py-2 text-sm text-[#526258]">
              <span className="inline-flex items-center gap-1.5">
                <IndianRupee className="h-4 w-4 shrink-0 text-[#16894f]" />
                {isRental ? 'Estimated rental value:' : 'Estimated inventory value:'}
              </span>
              <strong className="break-all text-[#183b27]">
                {formatRupees(estimatedValue)}
              </strong>
            </div>

            {expanded && (
              <dl
                className="mt-3 grid gap-3 rounded-xl bg-[#f8faf8] p-3 text-sm sm:grid-cols-2"
                id={detailsId}
              >
                {[
                  [isSapling ? 'Sapling name / variety' : 'Name / model', listing.name],
                  [isSapling ? 'Sapling type' : 'Type', listing.type],
                  [isRental ? 'Available machines' : 'Available quantity', quantityLabel],
                  [isRental ? 'Rental duration' : 'Brand / variety', isRental ? `${listing.duration} days` : listing.brand],
                  ['Price', `${formatRupees(listing.price)} ${listing.priceBasis || ''}`.trim()],
                  ['Photo file', listing.photo],
                  ['Description', listing.description],
                  ['Location', listing.location],
                ].map(([label, value]) => (
                  <div key={label}>
                    <dt className="text-xs font-medium text-[#748276]">{label}</dt>
                    <dd className="mt-1 break-words font-semibold text-[#26352a]">{value || 'Not provided'}</dd>
                  </div>
                ))}
              </dl>
            )}

            <div className="mt-3 flex justify-between border-t border-[#e7eee8] pt-3">
              <button
                className="inline-flex min-h-9 items-center gap-2 rounded-lg border border-red-200 px-4 text-sm font-bold text-red-700 transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-60"
                disabled={isDeleting}
                onClick={onDelete}
                type="button"
              >
                <Trash2 aria-hidden="true" className="h-4 w-4" />
                {isDeleting ? 'Deleting…' : 'Delete'}
              </button>
              <button
                aria-controls={expanded ? detailsId : undefined}
                aria-expanded={expanded}
                className="inline-flex min-h-9 items-center gap-2 rounded-lg bg-[#16894f] px-4 text-sm font-bold text-white transition hover:bg-[#117541]"
                onClick={onToggle}
                type="button"
              >
                {expanded ? 'Hide details' : 'View details'}
              </button>
            </div>
          </div>
        </article>
      )
}

function FacilityListingCard({ listing, serviceType, expanded, onToggle, onDelete, isDeleting, cardRef }) {
  const isStorage = serviceType === 'Storage'
  const detailsId = `facility-listing-details-${listing.id}`
  const metrics = isStorage
    ? [
        ['Storage type', listing.storageType],
        ['Available capacity', `${listing.availableCapacity} ${listing.capacityUnit}`],
        ['Rental rate', `${formatRupees(listing.rentalPrice)} ${listing.weightUnit} ${listing.rentalDuration}`],
        ['Suitable crops', listing.suitableCrops],
      ]
    : [
        ['Processing category', listing.facilityType],
        ['Processing capacity', `${listing.capacity} ${listing.unit}`],
        ['Facility location', listing.location],
        ['Contact number', listing.contact],
      ]
  const details = isStorage
    ? [
        ['Storage type', listing.storageType],
        ['Total capacity', `${listing.totalCapacity} ${listing.capacityUnit}`],
        ['Available capacity', `${listing.availableCapacity} ${listing.capacityUnit}`],
        ['Suitable crops', listing.suitableCrops],
        ['Rental rate', `${formatRupees(listing.rentalPrice)} ${listing.weightUnit} ${listing.rentalDuration}`],
        ['Location', listing.location],
        ['Contact', listing.contact],
        ['Description', listing.description],
      ]
    : [
        ['Processing category', listing.facilityType],
        ['Processing capacity', `${listing.capacity} ${listing.unit}`],
        ['Location', listing.location],
        ['Contact number', listing.contact],
        ['Services or details', listing.details],
      ]

  return (
    <article
      className="w-full max-w-[500px] overflow-hidden rounded-2xl border border-[#dce7df] bg-white shadow-[0_4px_18px_rgba(27,72,43,0.08)]"
      ref={cardRef}
    >
      <div className="relative flex h-40 items-center justify-center bg-gradient-to-br from-[#e7f5e9] to-[#d3ebd8] sm:h-48">
        {isStorage ? (
          <Warehouse aria-hidden="true" className="h-16 w-16 text-[#16894f]" />
        ) : (
          <Factory aria-hidden="true" className="h-16 w-16 text-[#16894f]" />
        )}
        <span className="absolute left-4 top-4 rounded-full bg-white/95 px-3 py-1 text-xs font-semibold text-[#167333]">
          {isStorage ? 'Storage Service' : 'Value Addition & Processing'}
        </span>
        <span className="absolute right-4 top-4 rounded-full bg-white/95 px-3 py-1 text-xs font-semibold text-[#526258]">
          <BadgeCheck aria-hidden="true" className="mr-1 inline h-3.5 w-3.5 text-[#16894f]" />
          Saved temporarily
        </span>
      </div>

      <div className="p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-[#748276]">
          <span className="inline-flex items-center gap-1.5 font-semibold text-[#183b27]">
            <Sprout className="h-4 w-4 text-[#16894f]" />
            {listing.company || 'Local Farmer'}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <CalendarDays className="h-3.5 w-3.5" />
            Listed {formatListingDate(listing.createdAt)}
          </span>
        </div>

        <h2 className="mt-3 break-words text-lg font-bold text-[#183b27] sm:text-xl">
          {listing.facilityName || (isStorage ? 'Storage facility' : 'Processing facility')}
        </h2>
        <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-[#657368]">
          <MapPin className="h-4 w-4 shrink-0 text-[#16894f]" />
          {listing.location || 'Location not provided'}
        </p>

        <dl className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {metrics.map(([label, value]) => (
            <div className="min-w-0 rounded-xl bg-[#f4f8f5] p-2" key={label}>
              <dt className="text-[11px] font-medium text-[#748276]">{label}</dt>
              <dd className="mt-1 break-words text-xs font-bold text-[#26352a] sm:text-sm">
                {value || 'Not provided'}
              </dd>
            </div>
          ))}
        </dl>

        {expanded && (
          <dl className="mt-3 grid gap-3 rounded-xl bg-[#f8faf8] p-3 text-sm sm:grid-cols-2" id={detailsId}>
            {details.map(([label, value]) => (
              <div key={label}>
                <dt className="text-xs font-medium text-[#748276]">{label}</dt>
                <dd className="mt-1 break-words font-semibold text-[#26352a]">{value || 'Not provided'}</dd>
              </div>
            ))}
          </dl>
        )}

        <div className="mt-3 flex justify-between border-t border-[#e7eee8] pt-3">
          <button
            className="inline-flex min-h-9 items-center gap-2 rounded-lg border border-red-200 px-4 text-sm font-bold text-red-700 transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-60"
            disabled={isDeleting}
            onClick={onDelete}
            type="button"
          >
            <Trash2 aria-hidden="true" className="h-4 w-4" />
            {isDeleting ? 'Deleting…' : 'Delete'}
          </button>
          <button
            aria-controls={expanded ? detailsId : undefined}
            aria-expanded={expanded}
            className="inline-flex min-h-9 items-center gap-2 rounded-lg bg-[#16894f] px-4 text-sm font-bold text-white transition hover:bg-[#117541]"
            onClick={onToggle}
            type="button"
          >
            {expanded ? 'Hide details' : 'View details'}
          </button>
        </div>
      </div>
    </article>
  )
}

export default function FarmerEquipmentRentals({ initialService = 'Machinery' }) {
  const [currentUser, setCurrentUser] = useState(() => getCurrentUser())
  const [isFormOpen, setIsFormOpen] = useState(false)
  const [deletingListingKey, setDeletingListingKey] = useState('')
  const [deleteConfirmation, setDeleteConfirmation] = useState(null)
  const [deleteToast, setDeleteToast] = useState(null)
  const [serviceType, setServiceType] = useState(initialService)
  const [inventoryCategory, setInventoryCategory] = useState('Machinery rental')
  const [photo, setPhoto] = useState(null)
  const [isPhotoUploading, setIsPhotoUploading] = useState(false)
  const [initialListingState] = useState(() =>
    getSavedListingsState(),
  )
  const [message, setMessage] = useState(initialListingState.message)
  const [inventoryListings, setInventoryListings] = useState(initialListingState.inventory)
  const [storageListings, setStorageListings] = useState(initialListingState.storage)
  const [valueAdditionListings, setValueAdditionListings] = useState(initialListingState.valueAddition)
  const [expandedListingId, setExpandedListingId] = useState('')
  const [shouldScrollToListing, setShouldScrollToListing] = useState(false)
  const listingRef = useRef(null)
  const isSaplingService = serviceType === 'Saplings'
  const isInventoryService = serviceType === 'Machinery' || isSaplingService
  const isMachineryService = serviceType === 'Machinery'
  const isMachineryRental = isMachineryService && inventoryCategory === 'Machinery rental'
  const isStorageService = serviceType === 'Storage'
  const isValueAdditionService = serviceType === 'Value Addition'
  const ownedInventoryListings = filterListingsByOwner(inventoryListings, currentUser)
  const ownedStorageListings = filterListingsByOwner(storageListings, currentUser)
  const ownedValueAdditionListings = filterListingsByOwner(valueAdditionListings, currentUser)
  const currentServiceListings = [
    ...ownedInventoryListings.map((listing) => ({ listing, displayType: 'inventory', listingType: 'inventory' })),
    ...ownedStorageListings.map((listing) => ({ listing, displayType: 'Storage', listingType: 'storageFacilities' })),
    ...ownedValueAdditionListings.map((listing) => ({ listing, displayType: 'Value Addition', listingType: 'valueAddition' })),
  ]

  useEffect(() => {
    if (!deleteToast) return undefined
    const timeoutId = window.setTimeout(() => setDeleteToast(null), 3500)
    return () => window.clearTimeout(timeoutId)
  }, [deleteToast])

  useEffect(() => {
    if (!shouldScrollToListing) return
    listingRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    setShouldScrollToListing(false)
  }, [shouldScrollToListing])

  useEffect(() => {
    let active = true;
    function syncSavedListings() {
      if (!active) return
      const savedState = getSavedListingsState()
      setInventoryListings(savedState.inventory)
      setStorageListings(savedState.storage)
      setValueAdditionListings(savedState.valueAddition)
      setMessage(savedState.message)
    }

    function fetchAllFromBackend() {
      Promise.all([
        syncBusinessListingsFromBackend('inventory'),
        syncBusinessListingsFromBackend('storageFacilities'),
        syncBusinessListingsFromBackend('valueAddition'),
      ])
        .then(syncSavedListings)
        .catch(() => {})
    }

    function handleAuthChange(event) {
      const user = event?.detail !== undefined ? event.detail : getCurrentUser()
      setCurrentUser(user || null)
      fetchAllFromBackend()
    }

    syncSavedListings()
    fetchAllFromBackend()
    initAuthSession().then((user) => {
      if (active) {
        setCurrentUser(user || getCurrentUser())
        fetchAllFromBackend()
      }
    })

    window.addEventListener(AUTH_CHANGE_EVENT, handleAuthChange)
    window.addEventListener(BUSINESS_LISTING_UPDATED_EVENT, syncSavedListings)
    return () => {
      active = false
      window.removeEventListener(AUTH_CHANGE_EVENT, handleAuthChange)
      window.removeEventListener(BUSINESS_LISTING_UPDATED_EVENT, syncSavedListings)
    }
  }, [])

  async function handlePhotoChange(event) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return

    if (!file.type.startsWith('image/')) {
      setMessage('Choose an image file for the listing photo.')
      return
    }

    if (file.size > 700 * 1024) {
      setMessage('Choose an image smaller than 700 KB so it can be saved with your listing.')
      return
    }

    setIsPhotoUploading(true)
    setMessage('Uploading photo...')
    try {
      const imageUrl = await uploadImage(file)
      setPhoto({ name: file.name, preview: imageUrl })
      setMessage('')
    } catch (error) {
      console.error('Unable to upload the inventory photo.', error)
      setMessage(error?.message || 'Unable to upload that photo. Please choose another one.')
    } finally {
      setIsPhotoUploading(false)
    }
  }

  function resetForm(form) {
    form.reset()
    form.querySelector('#service-type').value = serviceType
    const categoryField = form.querySelector('#inventory-category')
    if (categoryField) categoryField.value = inventoryCategory
  }

  async function handleDeleteListing() {
    if (!deleteConfirmation || deletingListingKey) return
    const { listingType, listing } = deleteConfirmation
    const listingKey = `${listingType}:${listing.id}`

    setDeletingListingKey(listingKey)
    try {
      await deleteBusinessListing(listingType, listing.id)
      setDeleteToast({ type: 'success', message: 'Listing deleted successfully.' })
    } catch (error) {
      console.error('Unable to delete the service listing.', error)
      setDeleteToast({ type: 'error', message: 'Unable to delete this listing. Please try again.' })
    } finally {
      setDeletingListingKey('')
      setDeleteConfirmation(null)
    }
  }

  async function handleSubmit(event) {
    event.preventDefault()
    const form = event.currentTarget

    if (isStorageService) {
      const formData = new FormData(form)
      try {
        await addBusinessListing('storageFacilities', {
          facilityName: formData.get('facilityName'),
          company: getListingOwnerName(),
          storageType: formData.get('storageType'),
          totalCapacity: formData.get('totalCapacity'),
          availableCapacity: formData.get('availableCapacity'),
          capacityUnit: formData.get('capacityUnit'),
          suitableCrops: formData.get('suitableCrops'),
          rentalPrice: formData.get('rentalPrice'),
          weightUnit: formData.get('weightUnit'),
          rentalDuration: formData.get('rentalDuration'),
          location: formData.get('facilityLocation'),
          contact: formData.get('contact'),
          description: formData.get('facilityDescription'),
        })
        setStorageListings(getBusinessListings('storageFacilities'))
        setShouldScrollToListing(true)
        setMessage('')
        resetForm(form)
        setIsFormOpen(false)
      } catch (error) {
        console.error('Unable to save the storage facility.', error)
        setMessage('Unable to save your storage facility. Please try again.')
      }
      return
    }

    if (isValueAdditionService) {
      const formData = new FormData(form)
      try {
        await addBusinessListing('valueAddition', {
          facilityType: formData.get('facilityType'),
          facilityName: formData.get('valueFacilityName'),
          company: getListingOwnerName(),
          capacity: formData.get('processingCapacity'),
          unit: formData.get('processingUnit'),
          location: formData.get('valueLocation'),
          contact: formData.get('valueContact'),
          details: formData.get('details'),
        })
        setValueAdditionListings(getBusinessListings('valueAddition'))
        setShouldScrollToListing(true)
        setMessage('')
        resetForm(form)
        setIsFormOpen(false)
      } catch (error) {
        console.error('Unable to save the processing facility listing.', error)
        setMessage('Unable to save your facility details. Please try again.')
      }
      return
    }

    if (!photo) {
      setMessage('Upload a photo before adding the listing.')
      return
    }
    if (isPhotoUploading) return

    const formData = new FormData(form)
    const itemType = formData.get('itemType')
    const listingOwner = currentUser || getCurrentUser()
    const newListing = {
      category: isSaplingService ? 'Saplings' : inventoryCategory,
      type: itemType,
      itemType,
      name: formData.get('itemName'),
      quantity: formData.get('quantity'),
      unit: formData.get('unit'),
      duration: formData.get('duration'),
      price: formData.get('price'),
      priceBasis: isMachineryRental ? 'per day' : `per ${formData.get('unit')}`,
      brand: isSaplingService ? formData.get('itemName') : formData.get('brand'),
      location: formData.get('location'),
      description: formData.get('description'),
      photo: photo.name,
      image: photo.preview,
      company: getListingOwnerName(),
      farmerId: listingOwner?.id ? String(listingOwner.id) : '',
      farmerPhone: listingOwner?.mobile || listingOwner?.phone || '',
      farmerName: listingOwner?.fullName || listingOwner?.name || '',
      listingSource: 'Farmer',
    }
    try {
      await addBusinessListing('inventory', newListing)
      setInventoryListings(getBusinessListings('inventory'))
      setShouldScrollToListing(true)
      setExpandedListingId('')
      setMessage('')
      resetForm(form)
      setPhoto(null)
      setIsFormOpen(false)
    } catch (error) {
      console.error('Unable to save the inventory listing.', error)
      setMessage('Unable to save your listing. Please try again.')
    }
  }

  return (
    <main className="min-h-[calc(100vh-76px)] bg-[#f5f8f5] px-5 py-7 max-[760px]:min-h-[calc(100vh-110px)] max-[760px]:px-4">
      <div className="mx-auto max-w-[1180px]">
        <a
          className="inline-flex items-center gap-2 text-sm font-semibold text-[#183b27] transition hover:text-[#267444]"
          href="/farmer"
        >
          <svg aria-hidden="true" className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="m15 18-6-6 6-6M9 12h12" />
          </svg>
          Back to Services
        </a>

        <section className="relative mt-5 overflow-hidden rounded-2xl bg-gradient-to-r from-[#f0f8e9] via-[#f5faef] to-[#e6f4d7]">
          <img
            alt=""
            className="absolute inset-y-0 right-0 h-full w-[55%] object-cover object-center opacity-30 mix-blend-multiply sm:w-[42%] sm:opacity-70"
            src={machineryImage}
          />
          <div className="relative flex min-h-36 items-center gap-5 p-6 sm:min-h-40 sm:px-8">
            <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-[#d8f6c7] text-[#087b2d]">
              {isSaplingService ? (
                <Sprout aria-hidden="true" className="h-9 w-9" />
              ) : isMachineryService ? (
                <svg aria-hidden="true" className="h-9 w-9" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">
                  <path d="M3 16h18l-1.5-6H14l-2-4H7l-2 5H3v5Zm3 0a2.5 2.5 0 1 0 5 0m4 0a2.5 2.5 0 1 0 5 0M8 6v5m6-1V6h3l2 4" />
                </svg>
              ) : isStorageService ? (
                <Warehouse aria-hidden="true" className="h-9 w-9" />
              ) : (
                <Factory aria-hidden="true" className="h-9 w-9" />
              )}
            </span>
            <div className="max-w-xl">
              <h1 className="text-2xl font-bold tracking-tight text-[#183b27] sm:text-3xl">
                {isSaplingService
                  ? 'Sell Saplings & Seedlings (Natlu)'
                  : isMachineryService
                  ? 'Agri-Inputs & Equipment Rentals'
                  : isStorageService
                    ? 'Provide Storage Facility'
                    : 'Value Addition & Processing'}
              </h1>
              <p className="mt-2 text-sm text-[#405247] sm:text-base">
                {isSaplingService
                  ? 'List saplings and seedlings for sale with their variety, available quantity, price, and location.'
                  : isMachineryService
                  ? 'Post machinery rentals, seeds, fertilizers, and agricultural tools for other farmers.'
                  : isStorageService
                    ? 'List your warehouse, cold storage, or grain facility and set rental rates for nearby farmers.'
                    : 'Register a post-harvest, dairy, poultry, or packaging facility and its processing capacity.'}
              </p>
            </div>
          </div>
        </section>

        <div className="mt-5 flex justify-end">
          <button
            aria-controls="service-listing-form"
            aria-expanded={isFormOpen}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#087b2d] px-6 py-2.5 text-sm font-bold text-white transition hover:bg-[#066323] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green-800"
            onClick={() => setIsFormOpen((open) => !open)}
            type="button"
          >
            {isFormOpen ? 'Close form' : 'Add New Listing'}
          </button>
        </div>

        {isFormOpen && (
        <form
          className="mt-5 rounded-2xl border border-[#edf1ed] bg-white p-6 shadow-[0_8px_28px_rgba(27,45,65,0.06)] max-[600px]:p-4"
          id="service-listing-form"
          onSubmit={handleSubmit}
        >
          <div className="grid gap-x-5 sm:grid-cols-2">
            <label className="block text-sm font-semibold text-[#27364b]" htmlFor="service-type">
              Service <span className="text-red-600">*</span>
              <select
                className={`${fieldClass} mt-2`}
                id="service-type"
                onChange={(event) => {
                  const nextServiceType = event.target.value
                  setServiceType(nextServiceType)
                  setMessage('')
                  setShouldScrollToListing(false)
                  setExpandedListingId('')
                  setPhoto(null)
                }}
                value={serviceType}
              >
                <option value="Machinery">Machinery / Agri-Input Service</option>
                <option value="Saplings">Sapling Sales & Planting (Natlu)</option>
                <option value="Storage">Storage Service</option>
                <option value="Value Addition">Value Addition & Processing</option>
              </select>
            </label>
          </div>

          <h2 className="mt-5 text-xl font-bold text-[#183b27]">
            {isSaplingService
              ? 'Sapling listing details'
              : isMachineryService
              ? 'Inventory details'
              : isStorageService
                ? 'Facility details'
                : 'Processing facility details'}
          </h2>
          <p className="mt-1 text-xs text-[#64748b]">Fields marked with * are required</p>

          {isStorageService && (
            <div className="mt-5 grid gap-x-5 gap-y-4 sm:grid-cols-2">
              <label className="block text-sm font-semibold text-[#27364b]" htmlFor="storage-facility-name">
                Facility name <span className="text-red-600">*</span>
                <input
                  className={`${fieldClass} mt-2`}
                  id="storage-facility-name"
                  name="facilityName"
                  placeholder="e.g. Green Valley Cold Storage"
                  required
                  type="text"
                />
              </label>
              <label className="block text-sm font-semibold text-[#27364b]" htmlFor="storage-type">
                Storage type <span className="text-red-600">*</span>
                <select className={`${fieldClass} mt-2`} defaultValue={storageTypes[0]} id="storage-type" name="storageType">
                  {storageTypes.map((type) => <option key={type}>{type}</option>)}
                </select>
              </label>
              <label className="block text-sm font-semibold text-[#27364b]" htmlFor="storage-total-capacity">
                Total capacity <span className="text-red-600">*</span>
                <input className={`${fieldClass} mt-2`} id="storage-total-capacity" min="1" name="totalCapacity" placeholder="Total capacity" required type="number" />
              </label>
              <label className="block text-sm font-semibold text-[#27364b]" htmlFor="storage-available-capacity">
                Available capacity <span className="text-red-600">*</span>
                <input className={`${fieldClass} mt-2`} id="storage-available-capacity" min="1" name="availableCapacity" placeholder="Capacity available for booking" required type="number" />
              </label>
              <label className="block text-sm font-semibold text-[#27364b]" htmlFor="storage-capacity-unit">
                Capacity unit <span className="text-red-600">*</span>
                <select className={`${fieldClass} mt-2`} defaultValue={capacityUnits[0]} id="storage-capacity-unit" name="capacityUnit">
                  {capacityUnits.map((unit) => <option key={unit}>{unit}</option>)}
                </select>
              </label>
              <label className="block text-sm font-semibold text-[#27364b]" htmlFor="storage-crops">
                Suitable crops / produce <span className="text-red-600">*</span>
                <input className={`${fieldClass} mt-2`} id="storage-crops" name="suitableCrops" placeholder="e.g. Paddy, chilli, vegetables" required type="text" />
              </label>
              <label className="block text-sm font-semibold text-[#27364b]" htmlFor="storage-rental-price">
                Rental rate (₹) <span className="text-red-600">*</span>
                <input className={`${fieldClass} mt-2`} id="storage-rental-price" min="1" name="rentalPrice" placeholder="Enter your rental rate" required type="number" />
              </label>
              <label className="block text-sm font-semibold text-[#27364b]" htmlFor="storage-weight-unit">
                Rate per <span className="text-red-600">*</span>
                <select className={`${fieldClass} mt-2`} defaultValue="Per Bag" id="storage-weight-unit" name="weightUnit">
                  {weightUnits.map((unit) => <option key={unit}>{unit}</option>)}
                </select>
              </label>
              <label className="block text-sm font-semibold text-[#27364b]" htmlFor="storage-duration">
                Billing period <span className="text-red-600">*</span>
                <select className={`${fieldClass} mt-2`} defaultValue="Per Month" id="storage-duration" name="rentalDuration">
                  {rentalDurations.map((duration) => <option key={duration}>{duration}</option>)}
                </select>
              </label>
              <label className="block text-sm font-semibold text-[#27364b]" htmlFor="storage-location">
                Location <span className="text-red-600">*</span>
                <input className={`${fieldClass} mt-2`} id="storage-location" name="facilityLocation" placeholder="Village, mandal, district" required type="text" />
              </label>
              <label className="block text-sm font-semibold text-[#27364b]" htmlFor="storage-contact">
                Contact number <span className="text-red-600">*</span>
                <input className={`${fieldClass} mt-2`} id="storage-contact" name="contact" pattern={'[0-9+\\(\\)\\s\\-]{8,20}'} placeholder="Enter phone number" required type="tel" />
              </label>
              <label className="block text-sm font-semibold text-[#27364b] sm:col-span-2" htmlFor="storage-description">
                Facility details <span className="font-normal text-[#64748b]">(Optional)</span>
                <textarea className={`${fieldClass} mt-2 min-h-16 resize-y`} id="storage-description" name="facilityDescription" placeholder="Describe storage conditions, security, loading access, or other services" rows={3} />
              </label>
            </div>
          )}

          {isValueAdditionService && (
            <div className="mt-5 grid gap-x-5 gap-y-4 sm:grid-cols-2">
              <label className="block text-sm font-semibold text-[#27364b]" htmlFor="value-facility-type">
                Processing category <span className="text-red-600">*</span>
                <select
                  className={`${fieldClass} mt-2`}
                  defaultValue=""
                  id="value-facility-type"
                  name="facilityType"
                  required
                >
                  <option disabled value="">Select a category</option>
                  <option>Post-harvest processing</option>
                  <option>Dairy</option>
                  <option>Poultry</option>
                  <option>Packaging</option>
                </select>
              </label>
              <label className="block text-sm font-semibold text-[#27364b]" htmlFor="value-facility-name">
                Facility or service name <span className="text-red-600">*</span>
                <input
                  className={`${fieldClass} mt-2`}
                  id="value-facility-name"
                  name="valueFacilityName"
                  placeholder="e.g. Village grain cleaning unit"
                  required
                  type="text"
                />
              </label>
              <label className="block text-sm font-semibold text-[#27364b]" htmlFor="value-capacity">
                Processing capacity <span className="text-red-600">*</span>
                <input
                  className={`${fieldClass} mt-2`}
                  id="value-capacity"
                  min="1"
                  name="processingCapacity"
                  placeholder="Enter capacity"
                  required
                  type="number"
                />
              </label>
              <label className="block text-sm font-semibold text-[#27364b]" htmlFor="value-unit">
                Capacity unit <span className="text-red-600">*</span>
                <select
                  className={`${fieldClass} mt-2`}
                  defaultValue="Quintals per day"
                  id="value-unit"
                  name="processingUnit"
                  required
                >
                  <option>Quintals per day</option>
                  <option>Litres per day</option>
                  <option>Birds per batch</option>
                  <option>Packages per day</option>
                </select>
              </label>
              <label className="block text-sm font-semibold text-[#27364b]" htmlFor="value-location">
                Location <span className="text-red-600">*</span>
                <input
                  className={`${fieldClass} mt-2`}
                  id="value-location"
                  name="valueLocation"
                  placeholder="Village, mandal, district"
                  required
                  type="text"
                />
              </label>
              <label className="block text-sm font-semibold text-[#27364b]" htmlFor="value-contact">
                Contact number <span className="text-red-600">*</span>
                <input
                  className={`${fieldClass} mt-2`}
                  id="value-contact"
                  name="valueContact"
                  pattern={'[0-9+\\(\\)\\s\\-]{8,20}'}
                  placeholder="Enter contact number"
                  required
                  type="tel"
                />
              </label>
              <label className="block text-sm font-semibold text-[#27364b] sm:col-span-2" htmlFor="value-details">
                Services or facility details <span className="font-normal text-[#64748b]">(Optional)</span>
                <textarea
                  className={`${fieldClass} mt-2 min-h-24 resize-y`}
                  id="value-details"
                  name="details"
                  placeholder="Describe the crops or products handled, equipment, and available services"
                  rows={3}
                />
              </label>
            </div>
          )}

          {isSaplingService && (
            <div className="mt-5 grid gap-x-5 gap-y-4 sm:grid-cols-2">
              <label className="block text-sm font-semibold text-[#27364b]" htmlFor="sapling-type">
                Sapling type <span className="text-red-600">*</span>
                <select className={`${fieldClass} mt-2`} defaultValue="" id="sapling-type" name="itemType" required>
                  <option disabled value="">Select a sapling type</option>
                  {saplingTypes.map((type) => <option key={type} value={type}>{type}</option>)}
                </select>
              </label>
              <label className="block text-sm font-semibold text-[#27364b]" htmlFor="sapling-variety">
                Variety / name <span className="text-red-600">*</span>
                <input
                  className={`${fieldClass} mt-2`}
                  id="sapling-variety"
                  name="itemName"
                  placeholder="e.g. Alphonso mango sapling"
                  required
                  type="text"
                />
              </label>
              <label className="block text-sm font-semibold text-[#27364b]" htmlFor="sapling-quantity">
                Available quantity <span className="text-red-600">*</span>
                <input
                  className={`${fieldClass} mt-2`}
                  id="sapling-quantity"
                  min="1"
                  name="quantity"
                  placeholder="Enter quantity available"
                  required
                  type="number"
                />
              </label>
              <label className="block text-sm font-semibold text-[#27364b]" htmlFor="sapling-unit">
                Quantity unit <span className="text-red-600">*</span>
                <select className={`${fieldClass} mt-2`} defaultValue="Saplings" id="sapling-unit" name="unit" required>
                  {saplingUnits.map((unit) => <option key={unit} value={unit}>{unit}</option>)}
                </select>
              </label>
              <label className="block text-sm font-semibold text-[#27364b]" htmlFor="sapling-price">
                Price per unit (₹) <span className="text-red-600">*</span>
                <input
                  className={`${fieldClass} mt-2`}
                  id="sapling-price"
                  min="1"
                  name="price"
                  placeholder="Enter price per sapling, tray, or bundle"
                  required
                  type="number"
                />
              </label>
              <label className="block text-sm font-semibold text-[#27364b]" htmlFor="sapling-location">
                Location <span className="text-red-600">*</span>
                <input
                  className={`${fieldClass} mt-2`}
                  id="sapling-location"
                  name="location"
                  placeholder="Village, mandal, district"
                  required
                  type="text"
                />
              </label>
              <label className="block text-sm font-semibold text-[#27364b] sm:col-span-2" htmlFor="sapling-description">
                Sapling details <span className="font-normal text-[#64748b]">(Optional)</span>
                <textarea
                  className={`${fieldClass} mt-2 min-h-16 resize-y`}
                  id="sapling-description"
                  name="description"
                  placeholder="Add growing method, age, rootstock, or delivery information"
                  rows={3}
                />
              </label>
            </div>
          )}

          {isMachineryService && (
          <div className="mt-5 grid gap-x-5 gap-y-4 sm:grid-cols-2">
            <label className="block text-sm font-semibold text-[#27364b]" htmlFor="inventory-category">
              Inventory category <span className="text-red-600">*</span>
              <select
                className={`${fieldClass} mt-2`}
                id="inventory-category"
                onChange={(event) => {
                  const nextCategory = event.target.value
                  setInventoryCategory(nextCategory)
                  setMessage('')
                  setPhoto(null)
                }}
                value={inventoryCategory}
              >
                {inventoryCategories.map((category) => (
                  <option key={category} value={category}>{category}</option>
                ))}
              </select>
            </label>

            <label className="block text-sm font-semibold text-[#27364b]" htmlFor="inventory-item-type">
              {isMachineryRental ? 'Select Machine' : 'Select Item Type'} <span className="text-red-600">*</span>
              <select
                className={`${fieldClass} mt-2`}
                defaultValue=""
                id="inventory-item-type"
                key={inventoryCategory}
                name="itemType"
                required
              >
                <option disabled value="">Select an item type</option>
                {itemTypesByCategory[inventoryCategory].map((type) => (
                  <option key={type} value={type}>{type}</option>
                ))}
              </select>
            </label>

            <label className="block text-sm font-semibold text-[#27364b]" htmlFor="inventory-item-name">
              {isMachineryRental ? 'Machine Name / Model' : 'Product or Tool Name'} <span className="text-red-600">*</span>
              <input
                className={`${fieldClass} mt-2`}
                id="inventory-item-name"
                name="itemName"
                placeholder={isMachineryRental ? 'e.g. Mahindra 575 DI' : 'Enter product or tool name'}
                required
                type="text"
              />
            </label>

            <label className="block text-sm font-semibold text-[#27364b]" htmlFor="inventory-quantity">
              {isMachineryRental ? 'Available Machines' : 'Available Quantity'} <span className="text-red-600">*</span>
              <input
                className={`${fieldClass} mt-2`}
                id="inventory-quantity"
                min="1"
                name="quantity"
                placeholder={isMachineryRental ? 'Number of machines' : 'Enter available quantity'}
                required
                type="number"
              />
            </label>

            {!isMachineryRental && (
              <>
                <label className="block text-sm font-semibold text-[#27364b]" htmlFor="inventory-unit">
                  Quantity unit <span className="text-red-600">*</span>
                  <select
                    className={`${fieldClass} mt-2`}
                    defaultValue={unitsByCategory[inventoryCategory][0]}
                    id="inventory-unit"
                    key={`unit-${inventoryCategory}`}
                    name="unit"
                    required
                  >
                    {unitsByCategory[inventoryCategory].map((unit) => (
                      <option key={unit} value={unit}>{unit}</option>
                    ))}
                  </select>
                </label>
                <label className="block text-sm font-semibold text-[#27364b]" htmlFor="inventory-brand">
                  Brand / Variety
                  <input
                    className={`${fieldClass} mt-2`}
                    id="inventory-brand"
                    name="brand"
                    placeholder="Enter brand or variety"
                    type="text"
                  />
                </label>
              </>
            )}

            {isMachineryRental && (
              <label className="block text-sm font-semibold text-[#27364b]" htmlFor="machine-duration">
                Rent Duration (No. of Days) <span className="text-red-600">*</span>
                <div className="relative mt-2">
                  <input
                    className={`${fieldClass} pr-16`}
                    id="machine-duration"
                    min="1"
                    name="duration"
                    placeholder="Number of days"
                    required
                    type="number"
                  />
                  <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 rounded-md bg-[#f1f4f6] px-2 py-1 text-sm text-[#64748b]">Days</span>
                </div>
              </label>
            )}

            <label className="block text-sm font-semibold text-[#27364b]" htmlFor="inventory-price">
              {isMachineryRental ? 'Rent Price (Per Day)' : `Price (Per ${unitsByCategory[inventoryCategory][0]})`} <span className="text-red-600">*</span>
              <div className="relative mt-2">
                <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-lg font-semibold text-[#267444]">₹</span>
                <input
                  className={`${fieldClass} pl-10`}
                  id="inventory-price"
                  min="1"
                  name="price"
                  placeholder={isMachineryRental ? 'Enter daily rent' : 'Enter price'}
                  required
                  type="number"
                />
              </div>
            </label>

            <label className="block text-sm font-semibold text-[#27364b]" htmlFor="inventory-location">
              Location <span className="text-red-600">*</span>
              <input
                className={`${fieldClass} mt-2`}
                id="inventory-location"
                name="location"
                placeholder="Village, mandal, district"
                required
                type="text"
              />
            </label>
          </div>
          )}

          {isMachineryService && (
          <label className="mt-4 block text-sm font-semibold text-[#27364b]" htmlFor="inventory-description">
            Description <span className="font-normal text-[#64748b]">(Optional)</span>
            <textarea
              className={`${fieldClass} mt-2 min-h-16 resize-y`}
              id="inventory-description"
              name="description"
              placeholder={isMachineryRental ? "Describe the machine's condition and suitable uses" : 'Add quality, usage, or storage details'}
              rows={2}
            />
          </label>
          )}

          {isInventoryService && (
          <div className="mt-4">
            <p className="text-sm font-semibold text-[#27364b]">
              Upload {isSaplingService ? 'Sapling' : isMachineryRental ? 'Machine' : 'Item'} Photo <span className="text-red-600">*</span>
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-4">
              {photo && (
                <div className="relative">
                  <img
                    alt="Inventory item preview"
                    className="h-20 w-36 rounded-xl object-cover shadow-sm"
                    src={photo.preview}
                  />
                  <button
                    aria-label="Remove listing photo"
                    className="absolute -right-2 -top-2 flex h-6 w-6 items-center justify-center rounded-full bg-[#334155] text-sm font-bold text-white shadow hover:bg-[#17243a]"
                    onClick={() => setPhoto(null)}
                    type="button"
                  >
                    ×
                  </button>
                </div>
              )}
              <div>
                <label
                  className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-[#16843a] px-5 py-2.5 text-sm font-semibold text-[#16843a] transition hover:bg-[#f0faf2] focus-within:ring-2 focus-within:ring-green-200"
                  htmlFor="inventory-photo"
                >
                  <svg aria-hidden="true" className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M12 16V4m0 0L7 9m5-5 5 5M4 16v4h16v-4" />
                  </svg>
                  {photo ? 'Change Photo' : 'Upload Photo'}
                  <input
                    accept="image/jpeg,image/png"
                    className="sr-only"
                    id="inventory-photo"
                    onChange={handlePhotoChange}
                    type="file"
                  />
                </label>
                <p className="mt-1.5 text-xs text-[#64748b]">JPG, PNG (Max 700 KB)</p>
              </div>
            </div>
          </div>
          )}

          {message && (
            <p className="mt-4 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900" role="alert">
              {message}
            </p>
          )}

          <div className="mt-5 flex flex-wrap justify-end gap-3 border-t border-[#edf1ed] pt-4">
            <a
              className="inline-flex min-h-11 items-center justify-center rounded-xl border border-[#16843a] px-6 py-2.5 text-sm font-semibold text-[#183b27] transition hover:bg-[#f0faf2]"
              href="/farmer"
            >
              Cancel
            </a>
            <button
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#087b2d] px-6 py-2.5 text-sm font-bold text-white transition hover:bg-[#066323] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green-800"
              disabled={isPhotoUploading}
              type="submit"
            >
              {isInventoryService ? (
                <svg aria-hidden="true" className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M12 5v14m-7-7h14" />
                </svg>
              ) : isStorageService ? (
                <Warehouse aria-hidden="true" className="h-5 w-5" />
              ) : (
                <PackageCheck aria-hidden="true" className="h-5 w-5" />
              )}
              {isSaplingService
                ? (isPhotoUploading ? 'Uploading Photo...' : 'Publish Sapling Listing')
                : isMachineryService
                ? (isPhotoUploading ? 'Uploading Photo...' : 'Add Listing')
                : isStorageService
                  ? 'Publish Storage Facility'
                  : 'Save Facility Details'}
            </button>
          </div>
        </form>
        )}

        {currentServiceListings.length > 0 && (
          <section
            aria-live="polite"
            aria-label="Your added service listings"
            className="mt-5 grid gap-4 sm:grid-cols-2 md:grid-cols-3"
            id="submitted-inventory-listing"
          >
            {currentServiceListings.map(({ listing: serviceListing, displayType, listingType }, index) => {
              const listingKey = `${listingType}:${serviceListing.id}`
              const cardProps = {
                cardRef: index === currentServiceListings.length - 1 ? listingRef : undefined,
                expanded: expandedListingId === serviceListing.id,
                isDeleting: deletingListingKey === listingKey,
                listing: serviceListing,
                onDelete: () => setDeleteConfirmation({ listingType, listing: serviceListing }),
                onToggle: () =>
                  setExpandedListingId((currentId) =>
                    currentId === serviceListing.id ? '' : serviceListing.id,
                  ),
              }

              return displayType === 'inventory' ? (
                <InventoryListingCard key={`${displayType}-${serviceListing.id}`} {...cardProps} />
              ) : (
                <FacilityListingCard key={`${displayType}-${serviceListing.id}`} {...cardProps} serviceType={displayType} />
              )
            })}
          </section>
        )}
      </div>
      {deleteConfirmation && (
        <div
          className="fixed inset-0 z-[130] flex items-center justify-center bg-black/50 px-4 py-6"
          onClick={(event) => {
            if (event.target === event.currentTarget && !deletingListingKey) {
              setDeleteConfirmation(null)
            }
          }}
        >
          <section
            aria-describedby="delete-listing-description"
            aria-labelledby="delete-listing-title"
            aria-modal="true"
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl"
            role="alertdialog"
          >
            <h2 className="text-xl font-bold text-[#183b27]" id="delete-listing-title">
              Delete this listing?
            </h2>
            <p className="mt-2 text-sm leading-6 text-[#526258]" id="delete-listing-description">
              This will permanently remove “{deleteConfirmation.listing.name || deleteConfirmation.listing.facilityName || deleteConfirmation.listing.title || 'this listing'}” from your listings and other pages. This action cannot be undone.
            </p>
            <div className="mt-6 flex justify-end gap-3">
              <button
                autoFocus
                className="min-h-10 rounded-xl border border-[#d5ded7] px-4 text-sm font-semibold text-[#334238] transition hover:bg-[#f5f8f5] disabled:cursor-not-allowed disabled:opacity-60"
                disabled={Boolean(deletingListingKey)}
                onClick={() => setDeleteConfirmation(null)}
                type="button"
              >
                Cancel
              </button>
              <button
                className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-red-700 px-4 text-sm font-bold text-white transition hover:bg-red-800 disabled:cursor-not-allowed disabled:opacity-60"
                disabled={Boolean(deletingListingKey)}
                onClick={handleDeleteListing}
                type="button"
              >
                <Trash2 aria-hidden="true" className="h-4 w-4" />
                {deletingListingKey ? 'Deleting…' : 'Delete listing'}
              </button>
            </div>
          </section>
        </div>
      )}
      {deleteToast && (
        <div
          aria-live={deleteToast.type === 'error' ? 'assertive' : 'polite'}
          className={`fixed bottom-5 right-5 z-[120] max-w-sm rounded-xl px-4 py-3 text-sm font-semibold text-white shadow-xl ${
            deleteToast.type === 'error' ? 'bg-rose-700' : 'bg-emerald-700'
          }`}
          role={deleteToast.type === 'error' ? 'alert' : 'status'}
        >
          {deleteToast.message}
        </div>
      )}
    </main>
  )
}
