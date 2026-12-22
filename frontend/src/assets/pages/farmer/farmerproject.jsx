import { useEffect, useRef, useState } from 'react'
import { MapPin, ShieldCheck, SunMedium, Users } from 'lucide-react'
import { getCurrentUser, AUTH_CHANGE_EVENT, initAuthSession } from '../../../services/authSession.js'
import {
  agentApi,
  vendorServiceApi,
  businessListingApi,
  buyerOrderApi,
  notificationMessageApi,
  resolveUploadedFileUrl,
} from '../../../services/api.js'
import { memoryStore } from '../../../services/dataStore.js'
import {
  getAgentRequestsFromStorage,
  getFarmerCropNeedsFromStorage,
  mergeFarmerCropNeeds,
  saveAgentRequestsToStorage,
  saveFarmerCropNeedsToStorage,
} from '../applicationStore.js'
import { plantCropSubcategories } from './farmingTypes.js'
import {
  BUSINESS_LISTING_UPDATED_EVENT,
  getBusinessListings,
} from '../../../services/businessListings.js'
import {
  FENCING_SERVICES_STORAGE_KEY,
  FENCING_SERVICES_UPDATED_EVENT,
  getFencingServices,
} from '../../../services/fencingServices.js'
import {
  getLabourServices,
  LABOUR_SERVICES_STORAGE_PREFIX,
  LABOUR_SERVICES_UPDATED_EVENT,
} from '../../../services/labourServices.js'
import {
  getIrrigationServices,
  IRRIGATION_SERVICES_STORAGE_KEY,
  IRRIGATION_SERVICES_UPDATED_EVENT,
  IRRIGATION_SERVICE_IMAGE_URL,
} from '../../../services/irrigationServices.js'
import {
  getSeedVendorProducts,
  SEED_VENDOR_PRODUCTS_STORAGE_KEY,
  SEED_VENDOR_PRODUCTS_UPDATED_EVENT,
} from '../../../services/seedVendorProducts.js'
import farmLabourImage from '../../images/FarmLabour.png'
import seedImage from '../../images/seeds.png'
import { IrrigationServiceListingCard } from '../vendor/IrrigationServiceListingCard.jsx'

const farmProductImages = {
  powerTiller:
    'https://thumb.wikimedia.org/wikipedia/commons/thumb/e/e8/Old_Rotavator_-_geograph.org.uk_-_1754960.jpg/960px-Old_Rotavator_-_geograph.org.uk_-_1754960.jpg',
  seedDrill:
    'https://thumb.wikimedia.org/wikipedia/commons/thumb/2/23/Seed_Drill_Penn_Farm_History_Center_Texas_2025.jpg/960px-Seed_Drill_Penn_Farm_History_Center_Texas_2025.jpg',
  paddySeeds:
    'https://images.unsplash.com/photo-1560493676-04071c5f467b?auto=format&fit=crop&w=900&q=85',
  cottonSeeds:
    'https://thumb.wikimedia.org/wikipedia/commons/thumb/4/42/CSIRO_ScienceImage_1366_Cotton_boll.jpg/960px-CSIRO_ScienceImage_1366_Cotton_boll.jpg',
  neemOil:
    'https://thumb.wikimedia.org/wikipedia/commons/thumb/3/3c/Starr-060928-0470-Azadirachta_indica-leaves_and_fruit-County_Nursery_Kahului-Maui_%2824238388594%29.jpg/960px-Starr-060928-0470-Azadirachta_indica-leaves_and_fruit-County_Nursery_Kahului-Maui_%2824238388594%29.jpg',
  cropGuard:
    'https://thumb.wikimedia.org/wikipedia/commons/thumb/1/1e/Sulawesi_farmer_rice_agrochemical_2.jpg/960px-Sulawesi_farmer_rice_agrochemical_2.jpg',
  fencing:
    'https://images.pexels.com/photos/36721050/pexels-photo-36721050.jpeg?auto=compress&cs=tinysrgb&w=1200',
}
const storageFacilityImage =
  'https://images.pexels.com/photos/39432831/pexels-photo-39432831/free-photo-of-industrial-warehouse-storage-racks-in-burlington.jpeg?auto=compress&cs=tinysrgb&w=1200'

const benefits = [
  { icon: '🌱', title: 'Add Crop', subtitle: 'Details' },
  { icon: '▥', title: 'Track', subtitle: 'Growth' },
  { icon: '✳', title: 'Get Expert', subtitle: 'Advice' },
  { icon: '₹', title: 'Improve', subtitle: 'Yield & Income' },
]

const cropNeedQuestions = [
  { name: 'soilTest', question: 'Do you need a soil test?' },
  { name: 'waterTesting', question: 'Do you need water treatments?' },
  { name: 'funding', question: 'Do you need funding?' },
  { name: 'fencing', question: 'Do you need fencing?' },
  { name: 'machines', question: 'Do you need farm machines?' },
  { name: 'training', question: 'Do you need farming training?' },
  { name: 'manpower', question: 'Do you need manpower?' },
  { name: 'seeds', question: 'Do you need seeds?' },
  { name: 'fertilizers', question: 'Do you need fertilizers?' },
  { name: 'pesticides', question: 'Do you need pesticides?' },
  { name: 'feeding', question: 'Do you need feeding support?' },
  { name: 'support', question: 'Do you need other farming support?' },
  { name: 'insurance', question: 'Do you need insurance?' },
  { name: 'production', question: 'Do you need production support?' },
  { name: 'marketing', question: 'Do you need marketing support?' },
  { name: 'exporting', question: 'Do you need exporting support?' },
  { name: 'storage', question: 'Do you need storage?' },
]
const cropStageNeedNames = {
  'Starting stage': [
    'soilTest',
    'waterTesting',
    'funding',
    'fencing',
    'machines',
    'seeds',
  ],
  'Middle stage': [
    'training',
    'manpower',
    'fertilizers',
    'pesticides',
    'feeding',
    'support',
    'insurance',
  ],
  'Ending stage': ['production', 'marketing', 'exporting', 'storage'],
}
const CROP_NEEDS_STORAGE_KEY = 'raithanna-farmer-crop-needs'

const allCropNames = [
  ...new Set(plantCropSubcategories.flatMap((category) => category.crops)),
]

const landSizeSuggestions = [
  'Below 1 acre',
  '1 acre',
  '2 acres',
  '3 acres',
  '4 acres',
  '5 acres',
  '3–5 acres',
  '5–10 acres',
  'Above 10 acres',
  'Not sure',
]

const soilTypeSuggestions = [
  'Alluvial soil',
  'Black soil',
  'Clay soil',
  'Desert soil',
  'Laterite soil',
  'Loamy soil',
  'Mountain / forest soil',
  'Peaty / marshy soil',
  'Red soil',
  'Saline / alkaline soil',
  'Sandy soil',
  'Silty soil',
  'Mixed soil',
  'Not sure',
]

const cropStages = ['Starting stage', 'Middle stage', 'Ending stage']

const farmProducts = []

function readInventoryData() {
  try {
    return {
      listings: [
        ...getBusinessListings('inventory').map((listing) => ({
          ...listing,
          listingType: 'inventory',
        })),
        ...getBusinessListings('storageFacilities').map((listing) => ({
          ...listing,
          listingType: 'storageFacilities',
        })),
        ...getBusinessListings('valueAddition').map((listing) => ({
          ...listing,
          listingType: 'valueAddition',
        })),
        ...getFencingServices()
          .filter((service) => service.serviceCategory === 'FENCING' && service.serviceName)
          .map((service) => ({
            ...service,
            listingType: 'fencingServices',
          })),
        ...getLabourServices(),
        ...getIrrigationServices().map((service) => ({
          ...service,
          listingType: 'irrigation',
        })),
        ...getSeedVendorProducts().map((product) => ({
          ...product,
          listingType: 'agroProduct',
        })),
      ],
      error: '',
    }
  } catch (error) {
    console.error('Unable to load service and farm-store listings.', error)
    return {
      listings: [],
      error: 'Some saved service and farm-store listings could not be loaded.',
    }
  }
}

function getServiceProduct(listing) {
  const isStorage = listing.listingType === 'storageFacilities'
  const rentalPrice = Number(listing.rentalPrice)
  const storagePrice = Number.isFinite(rentalPrice)
    ? `₹${rentalPrice.toLocaleString('en-IN')}`
    : 'Price on request'
  const serviceCategory = isStorage ? 'Storage Service' : 'Value Addition & Processing'
  const serviceName = listing.facilityName || (isStorage ? 'Storage facility' : 'Processing facility')
  const serviceDetails = isStorage
    ? [
        listing.storageType,
        listing.availableCapacity && `${listing.availableCapacity} ${listing.capacityUnit} available`,
        listing.suitableCrops && `Suitable for ${listing.suitableCrops}`,
      ].filter(Boolean).join(' · ')
    : [
        listing.facilityType,
        listing.capacity && `Capacity: ${listing.capacity} ${listing.unit}`,
      ].filter(Boolean).join(' · ')

  return {
    id: listing.id,
    name: serviceName,
    category: serviceCategory,
    description: listing.description || listing.details || serviceDetails || 'Contact this provider for service details.',
    company: listing.company || 'Local Farmer',
    price: isStorage
      ? `${storagePrice} ${listing.weightUnit || ''} ${listing.rentalDuration || ''}`.trim()
      : 'Contact for pricing',
    location: listing.location || 'Location not provided',
    image: farmProductImages.paddySeeds,
    imageAlt: `${serviceName} offered by ${listing.company || 'a local farmer'}`,
  }
}

function getFencingProduct(listing) {
  const priceValue = listing.price ?? listing.basePrice
  const priceNumber = Number(priceValue)
  const formattedPrice = listing.priceOrQuotation ||
    (priceValue !== undefined && priceValue !== null && Number.isFinite(priceNumber)
      ? `₹${priceNumber.toLocaleString('en-IN')} / ${listing.priceUnit || 'Running Ft'}`
      : 'Contact for pricing')
  const fencingType = listing.fencingType || listing.serviceType || 'Fencing'
  const serviceName = listing.serviceName || fencingType || 'Fencing service'
  const company = listing.businessName || listing.company || 'Local Fencing Provider'
  const materialSpecs = listing.materialSpecs || [
    listing.wireGauge,
    listing.postType,
    listing.postSpacing,
    listing.coatingType,
    listing.solarSpecs && `Solar: ${listing.solarSpecs}`,
  ].filter(Boolean).join(', ')
  const fencingListing = {
    ...listing,
    serviceName,
    fencingType,
    price: priceValue,
    priceUnit: listing.priceUnit || listing.unit || 'Running Ft',
    priceOrQuotation: formattedPrice,
    materialSpecs,
    serviceCoverage: listing.serviceCoverage || listing.serviceArea || listing.location || '',
    company,
    location: listing.location || listing.serviceCoverage || 'Location not provided',
    imageUrl: listing.imageUrl || farmProductImages.fencing,
  }

  return {
    id: listing.id,
    name: serviceName,
    category: 'Fencing Services',
    description: listing.description || '',
    company,
    price: formattedPrice,
    location: fencingListing.location,
    image: fencingListing.imageUrl,
    imageAlt: `${serviceName} offered by ${company}`,
    rawItem: { ...fencingListing, listingType: 'fencingServices' },
    fencingListing,
  }
}

function FarmerFencingListingCard({ item, footer }) {
  const image = resolveUploadedFileUrl(item.imageUrl) || farmProductImages.fencing
  const price = item.priceOrQuotation ||
    (item.price !== undefined && item.price !== null
      ? `₹${Number(item.price).toLocaleString('en-IN')} / ${item.priceUnit || 'Running Ft'}`
      : 'Contact for pricing')
  const materialSpecs = item.materialSpecs || [
    item.wireGauge,
    item.postType,
    item.postSpacing,
    item.coatingType,
    item.solarSpecs && `Solar: ${item.solarSpecs}`,
  ].filter(Boolean).join(', ')

  return (
    <article className="flex h-full flex-col justify-between overflow-hidden rounded-2xl border border-[#e0ece2] bg-white shadow-[0_3px_12px_rgba(27,72,43,0.04)]">
      <div>
        <div className="relative h-44 w-full overflow-hidden bg-[#f3f7f3]">
          <img
            alt={item.serviceName || 'Fencing service'}
            className="h-full w-full object-cover"
            onError={(event) => {
              event.currentTarget.onerror = null
              event.currentTarget.src = farmProductImages.fencing
            }}
            src={image}
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-black/20" />
          <div className="absolute inset-x-2.5 top-2.5 flex flex-wrap items-start justify-between gap-1">
            <span className="max-w-full whitespace-normal break-words rounded-full bg-white/95 px-2.5 py-0.5 text-xs font-bold text-[#167333] shadow-xs">
              {item.fencingType || 'Fencing'}
            </span>
            {item.warrantyPeriod && (
              <span className="flex max-w-full items-center whitespace-normal break-words rounded-full bg-white/95 px-2 py-0.5 text-xs font-semibold text-[#167333] shadow-xs">
                <ShieldCheck aria-hidden="true" className="mr-1 h-3.5 w-3.5 shrink-0 text-[#087a31]" />
                {item.warrantyPeriod}
              </span>
            )}
          </div>
          <p className="absolute bottom-2 left-3 text-xs font-medium text-emerald-100">
            Fencing &amp; Boundary Solutions
          </p>
        </div>

        <div className="space-y-3 p-4">
          <h3 className="break-words text-base font-bold leading-snug text-[#18271e]">
            {item.serviceName || 'Fencing service'}
          </h3>
          <div className="rounded-xl border border-emerald-100 bg-emerald-50/70 p-3">
            <span className="block text-xs text-gray-500">Pricing Basis</span>
            <span className="block whitespace-normal break-words text-base font-extrabold text-emerald-900">
              {price}
            </span>
          </div>
          {materialSpecs && (
            <p className="whitespace-pre-wrap break-words text-xs text-[#526057]">
              <strong>Specs:</strong> {materialSpecs}
            </p>
          )}
          {item.postType && (
            <p className="whitespace-pre-wrap break-words text-xs text-[#526057]">
              <strong>Poles:</strong> {item.postType}
            </p>
          )}
          <div className="space-y-1 text-xs text-[#526057]">
            <p className="flex items-start gap-1">
              <MapPin aria-hidden="true" className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#087a31]" />
              <span className="break-words">
                Coverage: {item.serviceCoverage || item.location || 'Location not provided'}
              </span>
            </p>
            {item.installationTurnaround && (
              <p className="break-words">
                <strong>Turnaround:</strong> {item.installationTurnaround}
              </p>
            )}
            {item.warrantyPeriod && (
              <p className="flex items-start gap-1">
                <ShieldCheck aria-hidden="true" className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#087a31]" />
                <span className="break-words">Warranty: {item.warrantyPeriod}</span>
              </p>
            )}
          </div>
          {item.description && (
            <p className="whitespace-pre-wrap break-words rounded-lg border border-gray-100 bg-gray-50 p-2.5 text-xs text-gray-600">
              {item.description}
            </p>
          )}
        </div>
      </div>
      {footer}
    </article>
  )
}

function FarmerStorageListingCard({ item, footer }) {
  const image = resolveUploadedFileUrl(item.imageUrl || item.image) || storageFacilityImage
  const rentalPrice = item.rentalPrice ?? item.basePrice
  const hasRentalPrice =
    rentalPrice !== undefined &&
    rentalPrice !== null &&
    rentalPrice !== '' &&
    Number.isFinite(Number(rentalPrice))
  const price = item.priceOrQuotation ||
    (hasRentalPrice
      ? `₹${Number(rentalPrice).toLocaleString('en-IN')} / ${item.weightUnit || 'Per Bag'} / ${item.rentalDuration || 'Per Month'}`
      : 'Contact for pricing')

  return (
    <article className="flex h-full flex-col justify-between overflow-hidden rounded-2xl border border-[#e0ece2] bg-white shadow-[0_3px_12px_rgba(27,72,43,0.04)]">
      <div>
        <div className="relative h-44 w-full overflow-hidden bg-[#f3f7f3]">
          <img
            alt={item.serviceName || 'Storage facility'}
            className="h-full w-full object-cover"
            onError={(event) => {
              event.currentTarget.onerror = null
              event.currentTarget.src = storageFacilityImage
            }}
            src={image}
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-black/20" />
          <div className="absolute inset-x-2.5 top-2.5 flex flex-wrap items-start justify-between gap-1">
            <span className="max-w-full whitespace-normal break-words rounded-full bg-white/95 px-2.5 py-0.5 text-xs font-bold text-[#167333] shadow-xs">
              {item.storageType || item.serviceType || 'Storage Facility'}
            </span>
            {item.storageCapacity && (
              <span className="max-w-full whitespace-normal break-words rounded-full bg-white/95 px-2.5 py-0.5 text-xs font-semibold text-[#167333] shadow-xs">
                {item.storageCapacity}
              </span>
            )}
          </div>
          <p className="absolute bottom-2 left-3 text-xs font-medium text-emerald-100">
            Storage Providers
          </p>
        </div>

        <div className="space-y-3 p-4">
          <h3 className="break-words text-base font-bold leading-snug text-[#18271e]">
            {item.serviceName || 'Storage facility'}
          </h3>
          <div className="rounded-xl border border-emerald-100 bg-emerald-50/70 p-3">
            <span className="block text-xs text-gray-500">Storage Rent</span>
            <span className="block whitespace-normal break-words text-base font-extrabold text-emerald-900">
              {price}
            </span>
          </div>
          <div className="space-y-1 text-xs text-[#526057]">
            {item.storageType && (
              <p className="break-words"><strong>Storage Facility:</strong> {item.storageType}</p>
            )}
            {item.buyerTargetCrops && (
              <p className="break-words"><strong>Suitable Crops:</strong> {item.buyerTargetCrops}</p>
            )}
            {item.availableCapacity && (
              <p className="break-words"><strong>Available Capacity:</strong> {item.availableCapacity}</p>
            )}
            <p className="flex items-start gap-1">
              <MapPin aria-hidden="true" className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#087a31]" />
              <span className="break-words">{item.location || 'Location not provided'}</span>
            </p>
          </div>
          {item.description && (
            <p className="whitespace-pre-wrap break-words rounded-lg border border-gray-100 bg-gray-50 p-2.5 text-xs text-gray-600">
              {item.description}
            </p>
          )}
        </div>
      </div>
      {footer}
    </article>
  )
}

function getLabourProduct(listing) {
  const maleWage = Number(listing.maleWage)
  const femaleWage = Number(listing.femaleWage)
  const price = Number.isFinite(maleWage) && Number.isFinite(femaleWage)
    ? `₹${maleWage.toLocaleString('en-IN')} / day (men), ₹${femaleWage.toLocaleString('en-IN')} / day (women)`
    : 'Contact for pricing'
  const workerCounts = [
    listing.maleCount && `${listing.maleCount} men`,
    listing.femaleCount && `${listing.femaleCount} women`,
  ].filter(Boolean).join(', ')
  const description =
    listing.description ||
    [listing.workSpecialisation, workerCounts].filter(Boolean).join(' · ') ||
    'Contact this provider for team details.'
  const labourListing = {
    ...listing,
    serviceName: listing.serviceName || listing.serviceType || 'Farm labour team',
    businessName: listing.businessName || listing.company || 'Local Labour Provider',
    labourCapacity:
      listing.labourCapacity ||
      (Number(listing.maleCount) || 0) + (Number(listing.femaleCount) || 0),
    description,
    location: listing.mandal || listing.location || 'Location not provided',
    imageUrl: listing.imageUrl || farmLabourImage,
  }

  return {
    id: `labour-${listing.id}`,
    name: labourListing.serviceName,
    category: 'Farm Labour',
    description,
    company: labourListing.businessName,
    price,
    location: labourListing.location,
    image: labourListing.imageUrl,
    imageAlt: `${labourListing.serviceName} available for farm work`,
    rawItem: { ...listing, listingType: 'labour' },
    labourListing,
  }
}

function formatLabourWage(value) {
  if (value === undefined || value === null || value === '') return 'Contact for wage'
  const amount = Number(value)
  return Number.isFinite(amount) ? `₹${amount.toLocaleString('en-IN')}` : String(value)
}

function FarmerLabourListingCard({ item, footer }) {
  const maleCount = Number(item.maleCount) || 0
  const femaleCount = Number(item.femaleCount) || 0
  const totalWorkers = Number(item.labourCapacity) || maleCount + femaleCount
  const image = resolveUploadedFileUrl(item.imageUrl) || farmLabourImage
  const workers = [
    {
      label: 'Male Crew',
      count: maleCount,
      wage: item.maleWage ?? item.dailyWagePerWorker,
      hours: item.maleWorkingHours,
      startTime: item.maleStartTime,
      endTime: item.maleEndTime,
    },
    {
      label: 'Female Crew',
      count: femaleCount,
      wage: item.femaleWage ?? item.dailyWagePerWorker,
      hours: item.femaleWorkingHours,
      startTime: item.femaleStartTime,
      endTime: item.femaleEndTime,
    },
  ]
  return (
    <article className="flex h-full flex-col justify-between overflow-hidden rounded-2xl border border-[#e0ece2] bg-white shadow-[0_3px_12px_rgba(27,72,43,0.04)]">
      <div>
        <div className="relative h-44 w-full overflow-hidden bg-[#f3f7f3]">
          <img
            alt={item.serviceName || 'Farm labour team'}
            className="h-full w-full object-cover"
            onError={(event) => {
              event.currentTarget.onerror = null
              event.currentTarget.src = farmLabourImage
            }}
            src={image}
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-black/20" />
          <div className="absolute inset-x-2.5 top-2.5 flex flex-wrap items-start justify-between gap-1">
            <span className="max-w-full whitespace-normal break-words rounded-full bg-white/95 px-2.5 py-0.5 text-xs font-bold text-[#167333] shadow-xs">
              {item.serviceType || 'Farm Labour'}
            </span>
            <span className="flex max-w-full items-center gap-1 rounded-full bg-white/95 px-2 py-0.5 text-xs font-semibold text-[#167333] shadow-xs">
              <Users aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-[#087a31]" />
              {totalWorkers} Total Workers
            </span>
          </div>
          <p className="absolute bottom-2 left-3 text-xs font-medium text-emerald-100">
            Farm Labour &amp; Manpower Providers
          </p>
        </div>

        <div className="space-y-3 p-4">
          <div>
            <h3 className="break-words text-base font-bold leading-snug text-[#18271e]">
              {item.serviceName || 'Farm labour team'}
            </h3>
          </div>

          <div className="rounded-xl border border-emerald-100 bg-emerald-50/70 p-3">
            <span className="block text-xs text-gray-500">Daily Wage Details</span>
            <span className="block whitespace-normal break-words text-sm font-extrabold text-emerald-900">
              {item.priceOrQuotation ||
                `${formatLabourWage(item.maleWage)} (Male) / ${formatLabourWage(item.femaleWage)} (Female)`}
            </span>
          </div>

          <div className="grid gap-2 sm:grid-cols-2">
            {workers.map((worker) => (
              <div className="rounded-xl border border-emerald-100 bg-emerald-50/70 p-3" key={worker.label}>
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-sm font-bold text-emerald-900">{worker.label}</h4>
                  <span className="rounded bg-emerald-200 px-2 py-0.5 text-xs font-extrabold text-emerald-950">
                    {worker.count}
                  </span>
                </div>
                <p className="mt-1 text-sm font-extrabold text-emerald-800">
                  {formatLabourWage(worker.wage)}
                  <span className="ml-1 text-xs font-normal text-emerald-700">/day</span>
                </p>
                <p className="mt-1 flex items-start gap-1 text-xs text-emerald-700">
                  <SunMedium aria-hidden="true" className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>
                    {worker.hours ? `${worker.hours}h` : 'Hours not specified'}
                    {(worker.startTime || worker.endTime) && ` (${worker.startTime || '—'}–${worker.endTime || '—'})`}
                  </span>
                </p>
              </div>
            ))}
          </div>

          {item.workSpecialisation && (
            <p className="break-words text-xs text-[#526057]">
              <strong>Specialisation:</strong> {item.workSpecialisation}
            </p>
          )}
          <div className="space-y-1 text-xs text-[#526057]">
            <p className="flex items-start gap-1">
              <MapPin aria-hidden="true" className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#087a31]" />
              <span className="break-words">Location: {item.location || 'Location not provided'}</span>
            </p>
          </div>

          {item.description && (
            <p className="whitespace-pre-wrap break-words rounded-lg border border-gray-100 bg-gray-50 p-2.5 text-xs text-gray-600">
              {item.description}
            </p>
          )}
        </div>
      </div>
      {footer}
    </article>
  )
}

function getIrrigationProduct(listing) {
  const basePrice = Number(listing.basePrice)
  const price = listing.basePrice !== null && listing.basePrice !== ''
    && Number.isFinite(basePrice)
    ? `₹${basePrice.toLocaleString('en-IN')}`
    : listing.priceOrQuotation || 'Contact for pricing'
  return {
    id: `irrigation-${listing.id}`,
    name: listing.serviceName || listing.serviceType || 'Irrigation service',
    category: 'Irrigation Services',
    description: listing.description || '',
    company: listing.businessName || 'Local Irrigation Provider',
    price,
    location: listing.serviceCoverage || 'Location not provided',
    image: listing.imageUrl || IRRIGATION_SERVICE_IMAGE_URL,
    imageAlt: `${listing.serviceName || 'Irrigation service'} offered by ${listing.businessName || 'a local provider'}`,
    rawItem: { ...listing, listingType: 'irrigation' },
    irrigationListing: listing,
  }
}

function getAgroProduct(listing) {
  const price = Number(listing.price)
  const productCategory = listing.productCategory || listing.mainCategory || 'Farm product'
  const priceLabel = Number.isFinite(price)
    ? `₹${price.toLocaleString('en-IN')}${listing.packSize || listing.unit ? ` / ${listing.packSize || listing.unit}` : ''}`
    : 'Price on request'
  const details = [
    productCategory,
    listing.cropSuitability && `Suitable for ${listing.cropSuitability}`,
    listing.quantityAvailable && `${listing.quantityAvailable} ${listing.unit || 'units'} available`,
    listing.availabilityStatus,
  ].filter(Boolean).join(' · ')

  return {
    id: `agro-${listing.id}`,
    name: listing.productName || 'Agro product',
    category: listing.mainCategory || productCategory,
    description: listing.description || details,
    company: listing.businessName || listing.brand || 'Local Agro Supplier',
    price: priceLabel,
    location: listing.mandal || listing.location || 'Location not provided',
    image: listing.imageUrl || farmProductImages.cropGuard,
    imageAlt: `${listing.productName || productCategory} offered by ${listing.businessName || listing.brand || 'a local supplier'}`,
    rawItem: { ...listing, serviceType: 'SEEDS', listingType: 'agroProduct' },
    agroInputListing: listing,
  }
}

function FarmerAgroInputListingCard({ item, footer }) {
  const category = item.productCategory || item.mainCategory || 'Agro input'
  const price = Number(item.price)
  const hasPrice = item.price !== undefined && item.price !== null && item.price !== '' && Number.isFinite(price)
  const quantity = item.quantityAvailable ?? item.quantity
  const hasQuantity = quantity !== undefined && quantity !== null && quantity !== ''
  const savedImage = item.imageUrl || item.image || ''
  const isDefaultSeedImage =
    savedImage === seedImage ||
    (typeof savedImage === 'string' && /(^|[\\/])seeds\.png(?:[?#]|$)/i.test(savedImage))
  const image = resolveUploadedFileUrl(
    isDefaultSeedImage ? farmProductImages.cropGuard : savedImage || farmProductImages.cropGuard,
  )

  return (
    <article className="flex h-full flex-col overflow-hidden rounded-2xl border border-[#e0ece2] bg-white shadow-[0_3px_12px_rgba(27,72,43,0.04)]">
      <div className="relative h-44 bg-[#f3f7f3]">
        <img
          alt={item.productName || item.name || 'Agro-input product'}
          className="h-full w-full object-cover"
          loading="lazy"
          onError={(event) => {
            event.currentTarget.onerror = null
            event.currentTarget.src = seedImage
          }}
          src={image}
        />
        <span className="absolute left-3 top-3 max-w-[85%] truncate rounded-full bg-white/95 px-3 py-1 text-xs font-semibold text-[#167333]">
          {category}
        </span>
      </div>
      <div className="flex grow flex-col gap-3 p-4">
        <h3 className="text-base font-bold leading-snug text-[#18271e]">
          {item.productName || item.name || 'Agro-input product'}
        </h3>
        {(item.location || item.mandal) && (
          <p className="flex items-center gap-1 text-xs text-[#526057]">
            <MapPin aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
            <span>{item.location || item.mandal}</span>
          </p>
        )}
        <div className="rounded-xl border border-emerald-100 bg-emerald-50/70 p-2.5 text-xs">
          <div className="flex items-center justify-between gap-3">
            <div>
              <span className="block text-gray-500">Selling Price</span>
              <span className="text-base font-extrabold text-emerald-800">
                {hasPrice ? `₹${price.toLocaleString('en-IN')}` : 'Contact for pricing'}
              </span>
              {hasPrice && <span className="ml-1 text-gray-500">/ {item.unit || 'bag'}</span>}
            </div>
            {hasQuantity && (
              <div className="text-right">
                <span className="block text-gray-500">Available Qty</span>
                <span className="text-base font-bold text-gray-800">
                  {quantity} {item.unit || 'units'}
                </span>
              </div>
            )}
          </div>
          <div className="mt-2 border-t border-emerald-100 pt-2">
            <span className="rounded-full bg-blue-700 px-2.5 py-0.5 text-xs font-bold text-white">
              {item.organicChemical || 'Standard'}
            </span>
          </div>
        </div>
      </div>
      {footer}
    </article>
  )
}

function getListingDetails(listing) {
  if (typeof listing.extraDataJson !== 'string') return listing

  try {
    const extraData = JSON.parse(listing.extraDataJson)
    if (extraData && typeof extraData === 'object' && !Array.isArray(extraData)) {
      return { ...extraData, ...listing }
    }
  } catch (error) {
    console.warn('[FarmStore] Could not read saved listing details.', error)
  }

  return listing
}

function formatAvailabilityTime(value) {
  if (!value) return ''

  const [hours, minutes = '0'] = value.split(':')
  const hourNumber = Number(hours)
  const minuteNumber = Number(minutes)
  if (!Number.isFinite(hourNumber) || !Number.isFinite(minuteNumber)) return value

  const date = new Date()
  date.setHours(hourNumber, minuteNumber, 0, 0)
  return new Intl.DateTimeFormat('en-IN', {
    hour: 'numeric',
    minute: '2-digit',
  }).format(date)
}

function getInventoryProduct(listing) {
  const details = getListingDetails(listing)
  const categoryByInventory = {
    'Machinery rental': 'Machines',
    Machines: 'Machines',
    Seeds: 'Seeds',
    Fertilizers: 'Fertilizers',
    'Agricultural tools': 'Agricultural tools',
    Pesticides: 'Pesticides',
  }
  const category = categoryByInventory[details.category] || categoryByInventory[details.mainCategory] || 'Machines'
  const fallbackImages = {
    Machines: farmProductImages.powerTiller,
    Seeds: farmProductImages.paddySeeds,
    Fertilizers: farmProductImages.cropGuard,
    'Agricultural tools': farmProductImages.powerTiller,
    Pesticides: farmProductImages.cropGuard,
  }
  const price = Number(details.price)
  const formattedPrice = Number.isFinite(price)
    ? `₹${price.toLocaleString('en-IN')}`
    : (details.price || 'Price on request')

  const displayName = details.name || details.itemName || details.machineName || details.productName || details.facilityName || details.title || (category === 'Machines' ? 'Farm Machine' : 'Farm Product')
  const displayCompany = details.company || details.brand || details.farmerName || details.vendorName || (details.listingSource === 'Vendor' ? 'Agri Vendor' : 'Local Farmer')
  const displayPrice = details.priceBasis
    ? `${formattedPrice} ${details.priceBasis}`
    : (details.unit ? `${formattedPrice} / ${details.unit}` : formattedPrice)
  const image = details.image || details.imageUrl || fallbackImages[category] || farmProductImages.powerTiller
  const agroInputListing = ['Seeds', 'Fertilizers', 'Pesticides'].includes(category)
    ? {
        ...details,
        productName: details.productName || displayName,
        mainCategory: category,
        productCategory: details.productCategory || details.subCategory || category,
        imageUrl: details.imageUrl || details.image || farmProductImages.cropGuard,
      }
    : null

  return {
    id: listing.id,
    name: displayName,
    category,
    description:
      details.description ||
      `${displayName} available${details.duration ? ` for ${details.duration} days` : ''}.`,
    company: displayCompany,
    price: displayPrice,
    location: details.location || 'Location not provided',
    image: resolveUploadedFileUrl(image),
    imageAlt: `${displayName} listed by ${displayCompany}`,
    rawItem: details,
    agroInputListing,
  }
}

function getVendorServiceProduct(service) {
  const rawItem = getListingDetails(service)
  const type = (service.serviceType || '').toUpperCase()

  if (['SEEDS', 'FERTILIZERS', 'PESTICIDES'].includes(type)) {
    const categoryText = [
      service.mainCategory,
      service.category,
      rawItem.mainCategory,
      rawItem.productCategory,
      rawItem.category,
    ].filter(Boolean).join(' ').toLowerCase()
    const mainCategory = type === 'FERTILIZERS' || /fertiliz|nutrient|manure/.test(categoryText)
      ? 'Fertilizers'
      : type === 'PESTICIDES' || /pesticide|insecticide|fungicide|herbicide|weedicides?/.test(categoryText)
        ? 'Pesticides'
        : 'Seeds'
    const productCategory =
      rawItem.productCategory ||
      service.productCategory ||
      service.category ||
      mainCategory
    const name = service.productName || rawItem.productName || service.serviceName || service.title || 'Agro Inputs'
    const company =
      service.company ||
      service.brand ||
      service.vendorName ||
      rawItem.businessName ||
      'Registered Vendor'
    const location =
      service.location ||
      service.serviceArea ||
      rawItem.location ||
      rawItem.mandal ||
      'Location not provided'
    const agroInputListing = {
      ...rawItem,
      ...service,
      productName: name,
      mainCategory,
      productCategory,
      organicChemical: service.organicChemical || rawItem.organicChemical || 'Standard',
      quantityAvailable:
        service.quantityAvailable ??
        rawItem.quantityAvailable ??
        service.quantity ??
        rawItem.quantity,
      location,
      imageUrl:
        service.imageUrl ||
        rawItem.imageUrl ||
        rawItem.image ||
        farmProductImages.cropGuard,
    }
    const priceValue = agroInputListing.price ?? agroInputListing.rate
    const priceNumber = Number(priceValue)
    const price = priceValue !== undefined && priceValue !== null && priceValue !== '' && Number.isFinite(priceNumber)
      ? `₹${priceNumber.toLocaleString('en-IN')}${agroInputListing.unit ? ` / ${agroInputListing.unit}` : ''}`
      : agroInputListing.priceOrQuotation || 'Contact for pricing'

    return {
      id: service.id,
      name,
      category: mainCategory,
      description: service.description || rawItem.description || '',
      company,
      price,
      location,
      image: resolveUploadedFileUrl(agroInputListing.imageUrl),
      imageAlt: `${name} offered by ${company}`,
      rawItem: { ...agroInputListing, serviceType: type, listingType: 'agroProduct' },
      agroInputListing,
      isVendorService: true,
    }
  }

  if (type === 'IRRIGATION') {
    const irrigationType =
      service.category ||
      rawItem.displayServiceType ||
      rawItem.serviceType ||
      rawItem.category ||
      'Irrigation service'
    const basePriceValue = [
      rawItem.basePrice,
      service.basePrice,
      service.price,
      service.rate,
    ].find((value) => value !== undefined && value !== null && value !== '')
    const basePrice = Number(basePriceValue)
    const hasBasePrice =
      basePriceValue !== undefined && Number.isFinite(basePrice)
    const installationCharges = Number(
      rawItem.installationCharges ?? service.installationCharges ?? 0,
    )
    const price = hasBasePrice
      ? `₹${basePrice.toLocaleString('en-IN')}`
      : rawItem.priceOrQuotation || 'Contact for pricing'
    const company =
      service.company ||
      service.brand ||
      service.vendorName ||
      rawItem.businessName ||
      'Registered Irrigation Provider'
    const serviceCoverage =
      rawItem.serviceCoverage ||
      service.serviceCoverage ||
      service.serviceArea ||
      service.location ||
      ''
    const irrigationListing = {
      ...rawItem,
      ...service,
      serviceName: service.serviceName || rawItem.serviceName || service.title || 'Irrigation service',
      serviceType: irrigationType,
      basePrice: hasBasePrice ? basePrice : null,
      priceOrQuotation: rawItem.priceOrQuotation || service.priceOrQuotation || 'Contact for pricing',
      installationCharges,
      equipmentOffered: rawItem.equipmentOffered || service.equipmentOffered || '',
      serviceCoverage,
      warrantyPeriod: rawItem.warrantyPeriod || service.warrantyPeriod || '',
      businessName: company,
      imageUrl: service.imageUrl || rawItem.imageUrl || IRRIGATION_SERVICE_IMAGE_URL,
    }
    const irrigationDetails = {
      ...irrigationListing,
      serviceType: type,
      displayServiceType: irrigationType,
      listingType: 'irrigation',
    }

    return {
      id: service.id,
      name: irrigationListing.serviceName,
      category: 'Irrigation Services',
      description: rawItem.description || '',
      company,
      price,
      location: serviceCoverage || 'Location not provided',
      image: service.imageUrl || IRRIGATION_SERVICE_IMAGE_URL,
      imageAlt: `${irrigationType} offered by ${service.vendorName || service.company || 'a local provider'}`,
      rawItem: { ...irrigationDetails, serviceType: type },
      irrigationListing,
      isVendorService: true,
    }
  }

  if (type === 'FENCING') {
    const fencingType =
      service.category ||
      rawItem.fencingType ||
      rawItem.displayServiceType ||
      'Fencing'
    const serviceName =
      service.serviceName || rawItem.serviceName || service.title || fencingType
    const priceValue =
      rawItem.basePrice ??
      service.basePrice ??
      service.price ??
      service.rate ??
      rawItem.price
    const priceNumber = Number(priceValue)
    const priceUnit =
      service.priceUnit ||
      service.unit ||
      rawItem.priceUnit ||
      rawItem.unit ||
      'Running Ft'
    const priceOrQuotation =
      rawItem.priceOrQuotation ||
      service.priceOrQuotation ||
      (priceValue !== undefined && priceValue !== null && Number.isFinite(priceNumber)
        ? `₹${priceNumber.toLocaleString('en-IN')} / ${priceUnit}`
        : 'Contact for pricing')
    const company =
      rawItem.businessName ||
      service.company ||
      service.brand ||
      service.vendorName ||
      rawItem.company ||
      'Registered Fencing Provider'
    const serviceCoverage =
      rawItem.serviceCoverage ||
      service.serviceCoverage ||
      service.serviceArea ||
      rawItem.serviceArea ||
      service.location ||
      rawItem.location ||
      ''
    const materialSpecs = rawItem.materialSpecs || [
      rawItem.wireGauge,
      rawItem.postType,
      rawItem.postSpacing,
      rawItem.coatingType,
      rawItem.solarSpecs && `Solar: ${rawItem.solarSpecs}`,
    ].filter(Boolean).join(', ')
    const fencingListing = {
      ...rawItem,
      ...service,
      serviceName,
      fencingType,
      price: priceValue,
      priceUnit,
      priceOrQuotation,
      materialSpecs,
      serviceCoverage,
      installationTurnaround:
        rawItem.installationTurnaround || service.installationTurnaround || '',
      warrantyPeriod: rawItem.warrantyPeriod || service.warrantyPeriod || '',
      description: service.description || rawItem.description || '',
      businessName: company,
      location: serviceCoverage || 'Location not provided',
      imageUrl: service.imageUrl || rawItem.imageUrl || rawItem.image || farmProductImages.fencing,
    }

    return {
      id: service.id,
      name: serviceName,
      category: 'Fencing Services',
      description: fencingListing.description,
      company,
      price: priceOrQuotation,
      location: fencingListing.location,
      image: fencingListing.imageUrl,
      imageAlt: `${serviceName} offered by ${company}`,
      rawItem: { ...fencingListing, serviceType: type, listingType: 'fencingServices' },
      fencingListing,
      isVendorService: true,
    }
  }

  if (type === 'LABOUR') {
    const capacity = Number(service.quantity ?? rawItem.labourCapacity) || 0
    const maleCount = rawItem.maleCount ?? Math.floor(capacity / 2)
    const femaleCount = rawItem.femaleCount ?? Math.ceil(capacity / 2)
    const maleWage = rawItem.maleWage ?? rawItem.dailyWagePerWorker ?? service.price ?? service.rate
    const femaleWage = rawItem.femaleWage ?? rawItem.dailyWagePerWorker ?? service.price ?? service.rate
    const teamType = service.category || rawItem.displayServiceType || rawItem.serviceType || 'Farm Labour'
    const serviceName = service.serviceName || rawItem.serviceName || service.title || teamType
    const company =
      rawItem.businessName ||
      service.company ||
      service.vendorName ||
      rawItem.company ||
      'Registered Labour Provider'
    const vendorName = service.vendorName || rawItem.vendorName || company
    const vendorPhone =
      service.vendorPhone ||
      service.contactNumber ||
      rawItem.vendorPhone ||
      rawItem.contactNumber ||
      ''
    const location =
      service.location ||
      service.serviceArea ||
      rawItem.location ||
      rawItem.mandal ||
      'Location not provided'
    const priceValue = service.price ?? service.rate ?? rawItem.dailyWagePerWorker
    const priceNum = Number(priceValue)
    const labourListing = {
      ...rawItem,
      ...service,
      serviceName,
      serviceType: teamType,
      maleCount,
      maleWage,
      maleWorkingHours: rawItem.maleWorkingHours ?? 0,
      maleStartTime: rawItem.maleStartTime || '',
      maleEndTime: rawItem.maleEndTime || '',
      femaleCount,
      femaleWage,
      femaleWorkingHours: rawItem.femaleWorkingHours ?? 0,
      femaleStartTime: rawItem.femaleStartTime || '',
      femaleEndTime: rawItem.femaleEndTime || '',
      labourCapacity: capacity || Number(maleCount) + Number(femaleCount),
      dailyWagePerWorker: rawItem.dailyWagePerWorker ?? priceValue,
      priceOrQuotation:
        rawItem.priceOrQuotation ||
        service.priceOrQuotation ||
        `${formatLabourWage(maleWage)} (Male) / ${formatLabourWage(femaleWage)} (Female)`,
      workSpecialisation: rawItem.workSpecialisation || '',
      transportationAvailable: rawItem.transportationAvailable,
      description: service.description || rawItem.description || '',
      businessName: company,
      vendorName,
      vendorPhone,
      location,
      imageUrl: service.imageUrl || rawItem.imageUrl || farmLabourImage,
    }

    return {
      id: service.id,
      name: serviceName,
      category: 'Farm Labour',
      description: labourListing.description,
      company,
      price: Number.isFinite(priceNum) && priceNum > 0
        ? `₹${priceNum.toLocaleString('en-IN')} / day`
        : 'Contact for pricing',
      location,
      image: labourListing.imageUrl,
      imageAlt: `${serviceName} offered by ${vendorName}`,
      rawItem: { ...labourListing, serviceType: type, listingType: 'labour' },
      labourListing,
      isVendorService: true,
    }
  }

  if (type === 'STORAGE') {
    const priceValue = [
      rawItem.rentalPrice,
      rawItem.basePrice,
      service.price,
      service.rate,
    ].find((value) => value !== undefined && value !== null && value !== '')
    const priceNumber = Number(priceValue)
    const weightUnit = service.unit || rawItem.weightUnit || 'Per Bag'
    const rentalDuration = service.priceUnit || rawItem.rentalDuration || 'Per Month'
    const priceOrQuotation =
      rawItem.priceOrQuotation ||
      service.priceOrQuotation ||
      (priceValue !== undefined && Number.isFinite(priceNumber)
        ? `₹${priceNumber.toLocaleString('en-IN')} / ${weightUnit} / ${rentalDuration}`
        : 'Contact for pricing')
    const company =
      service.company ||
      service.brand ||
      service.vendorName ||
      rawItem.businessName ||
      rawItem.company ||
      'Registered Storage Provider'
    const storageListing = {
      ...rawItem,
      ...service,
      serviceName: service.serviceName || rawItem.serviceName || service.title || 'Storage facility',
      serviceType: service.category || rawItem.serviceType || 'Cold Storage',
      storageType:
        service.subCategory ||
        rawItem.storageType ||
        rawItem.subCategory ||
        '',
      storageCapacity: service.capacity || rawItem.storageCapacity || '',
      availableCapacity: rawItem.availableCapacity || service.availableCapacity || '',
      buyerTargetCrops:
        rawItem.buyerTargetCrops ||
        rawItem.suitableCrops ||
        service.buyerTargetCrops ||
        service.suitableCrops ||
        '',
      rentalPrice: priceValue,
      basePrice: priceValue,
      weightUnit,
      rentalDuration,
      priceOrQuotation,
      location: service.location || service.serviceArea || rawItem.location || 'Location not provided',
      businessName: company,
      imageUrl:
        service.imageUrl ||
        rawItem.imageUrl ||
        rawItem.image ||
        storageFacilityImage,
      description: service.description || rawItem.description || '',
    }

    return {
      id: service.id,
      name: storageListing.serviceName,
      category: 'Storage Service',
      description: storageListing.description,
      company,
      price: priceOrQuotation,
      location: storageListing.location,
      image: storageListing.imageUrl,
      imageAlt: `${storageListing.serviceName} storage facility`,
      rawItem: { ...storageListing, serviceType: type, listingType: 'storage' },
      storageListing,
      isVendorService: true,
    }
  }

  let category = 'Machines'
  let fallbackImg = farmProductImages.powerTiller
  let name = service.machineName || service.productName || service.serviceName || service.title || 'Farm Service'

  if (type === 'MACHINERY') {
    category = 'Machines'
    fallbackImg = farmProductImages.powerTiller
    name = service.machineName || service.serviceName || service.title || 'Farm Machinery'
  } else if (type === 'SEEDS') {
    const cat = service.category || service.mainCategory || 'Seeds'
    if (/fertiliz/i.test(cat)) {
      category = 'Fertilizers'
      fallbackImg = farmProductImages.cropGuard
    } else if (/pesticid/i.test(cat)) {
      category = 'Pesticides'
      fallbackImg = farmProductImages.cropGuard
    } else {
      category = 'Seeds'
      fallbackImg = farmProductImages.paddySeeds
    }
    name = service.productName || service.serviceName || service.title || 'Agro Inputs'
  } else if (type === 'FENCING') {
    category = 'Fencing Services'
    fallbackImg = farmProductImages.fencing
    name = service.serviceName || service.title || 'Fencing Service'
  } else if (type === 'LABOUR') {
    category = 'Farm Labour'
    fallbackImg = farmLabourImage
    name = service.serviceName || service.title || 'Farm Labour'
  } else if (type === 'IRRIGATION') {
    category = 'Irrigation Services'
    fallbackImg = IRRIGATION_SERVICE_IMAGE_URL
    name = service.serviceName || service.title || 'Irrigation Service'
  } else if (type === 'STORAGE') {
    category = 'Storage Service'
    fallbackImg = farmProductImages.paddySeeds
    name = service.serviceName || service.title || 'Storage Facility'
  } else if (type === 'VALUE_ADDITION') {
    category = 'Value Addition & Processing'
    fallbackImg = farmProductImages.paddySeeds
    name = service.serviceName || service.title || 'Processing Facility'
  } else if (type === 'TRAINING') {
    category = 'Agricultural tools'
    fallbackImg = farmProductImages.powerTiller
    name = service.serviceName || service.title || 'Farmer Training'
  }

  const priceNum = Number(service.price ?? service.rate)
  const unitStr = service.unit || service.priceUnit || ''
  const formattedPrice = Number.isFinite(priceNum) && priceNum > 0
    ? `₹${priceNum.toLocaleString('en-IN')}${unitStr ? ' / ' + unitStr : ''}`
    : (service.rate ? `₹${service.rate}` : 'Contact for pricing')

  const company = service.company || service.brand || service.vendorName || 'Registered Vendor'
  const location = service.location || service.serviceArea || 'Telangana'

  return {
    id: service.id,
    name,
    category,
    description: service.description || `${name} offered by ${company}.`,
    company,
    price: formattedPrice,
    location,
    image: service.imageUrl || fallbackImg,
    imageAlt: `${name} offered by ${company}`,
    rawItem,
    isVendorService: true,
  }
}

function formatNeedLabel(question) {
  const normalized = question
    .replace(/^Do you need /i, '')
    .replace(/\?$/, '')
    .trim()
    .toLowerCase()

  const labels = {
    'a soil test': 'Soil Testing',
    'water treatments': 'Water Treatment',
    'funding': 'Funding',
    'fencing': 'Fencing',
    'farm machines': 'Farm Machines',
    'farming training': 'Farming Training',
    'manpower': 'Manpower',
    'seeds': 'Seeds',
    'fertilizers': 'Fertilizers',
    'pesticides': 'Pesticides',
    'feeding support': 'Feeding Support',
    'other farming support': 'Other Farming Support',
    'insurance': 'Insurance',
    'production support': 'Production Support',
    'marketing support': 'Marketing Support',
    'exporting support': 'Exporting Support',
    'storage': 'Storage',
  }

  return labels[normalized] || normalized.replace(/^./, (letter) => letter.toUpperCase())
}

async function persistCropNeedToAgentRequests(cropNeedForm, cropNeedId, existingRequestId) {
  if (typeof window === 'undefined') {
    return null
  }

  const requirements = cropNeedQuestions
    .filter(({ name }) => cropNeedForm.needs[name] === 'Yes')
    .map(({ question }) => formatNeedLabel(question))
  const selectedRequirementNames =
    requirements.length > 0 ? requirements : ['General Support']

  let savedUser = null
  try {
    savedUser = getCurrentUser()
  } catch (error) {
    console.error('Unable to read the saved farmer profile.', error)
  }

  const farmerName = savedUser?.fullName || savedUser?.name || ''
  const farmerMobile = savedUser?.mobile || ''
  const farmerLocation = [
    savedUser?.village,
    savedUser?.mandal,
    savedUser?.district,
    savedUser?.state,
  ]
    .filter(Boolean)
    .join(', ')

  try {
    const savedRequests = getAgentRequestsFromStorage()

    const existingIndex = savedRequests.findIndex(
      (request) =>
        request.farmerCropNeedId === cropNeedId ||
        request.id === existingRequestId,
    )
    const existingRequest =
      existingIndex >= 0 ? savedRequests[existingIndex] : null
    const previousRequirements = existingRequest?.requirements ?? []
    const requirementsChanged =
      previousRequirements.length !== selectedRequirementNames.length ||
      selectedRequirementNames.some(
        (requirement) => !previousRequirements.includes(requirement),
      )
    const updatedRequest = {
      ...existingRequest,
      id:
        existingRequest?.id ??
        `REQ-${Date.now().toString().slice(-4)}-${cropNeedId}`,
      farmerCropNeedId: cropNeedId,
      farmerId: savedUser?.id ? String(savedUser.id) : (existingRequest?.farmerId || ''),
      farmer: farmerName,
      farmerName: farmerName,
      phone: farmerMobile,
      farmerPhone: farmerMobile,
      crop: cropNeedForm.cropName.trim() || 'Crop need',
      requirements: selectedRequirementNames,
      needKeysByRequirement: Object.fromEntries(
        cropNeedQuestions
          .filter(({ name }) => cropNeedForm.needs[name] === 'Yes')
          .map(({ name, question }) => [formatNeedLabel(question), name]),
      ),
      location: farmerLocation,
      status: existingRequest?.status ?? 'New',
      machine: '',
      farmSize: cropNeedForm.landSize.trim() || '',
      requestedDate:
        existingRequest?.requestedDate ??
        new Date().toLocaleDateString('en-GB', {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
        }),
      duration: existingRequest?.duration ?? '',
      budget: existingRequest?.budget ?? '',
      category: 'Crop Support',
      progress: {
        ...existingRequest?.progress,
        agentNotified: requirementsChanged
          ? false
          : (existingRequest?.progress?.agentNotified ?? false),
        needStatuses: requirementsChanged
          ? {}
          : Object.fromEntries(
              selectedRequirementNames
                .filter((requirement) => requirement !== 'General Support')
                .map((requirement) => [
                  requirement,
                  existingRequest?.progress?.needStatuses?.[requirement] ??
                    false,
                ]),
            ),
        completed: requirementsChanged
          ? false
          : (existingRequest?.progress?.completed ?? false),
      },
    }

    await agentApi.createRequest(updatedRequest)

    const nextRequests =
      existingIndex >= 0
        ? savedRequests.map((request, index) =>
            index === existingIndex ? updatedRequest : request,
          )
        : [updatedRequest, ...savedRequests]
    saveAgentRequestsToStorage(nextRequests)

    return updatedRequest.id
  } catch (error) {
    console.error('Unable to save crop need request.', error)
    throw error
  }
}

function FarmerProject() {
  const [currentUser, setCurrentUser] = useState(() => getCurrentUser())
  const [productSearch, setProductSearch] = useState('')
  const [productCategory, setProductCategory] = useState('All categories')
  const [inventoryData, setInventoryData] = useState(readInventoryData)
  const [vendorServices, setVendorServices] = useState([])
  const [dbListings, setDbListings] = useState([])
  const [orderModalProduct, setOrderModalProduct] = useState(null)
  const [orderForm, setOrderForm] = useState({
    quantity: '1',
    requiredDate: '',
    notes: '',
    location: '',
  })
  const [orderSuccessToast, setOrderSuccessToast] = useState('')
  const [orderSubmitError, setOrderSubmitError] = useState('')
  const [orderSubmitting, setOrderSubmitting] = useState(false)
  const [isCropNeedFormOpen, setIsCropNeedFormOpen] = useState(false)
  const [isCropNeedOptionsOpen, setIsCropNeedOptionsOpen] = useState(false)
  const cropNeedNameRef = useRef(null)
  const [isLandSizeOptionsOpen, setIsLandSizeOptionsOpen] = useState(false)
  const landSizeRef = useRef(null)
  const [isSoilTypeOptionsOpen, setIsSoilTypeOptionsOpen] = useState(false)
  const soilTypeRef = useRef(null)
  const [cropNeeds, setCropNeeds] = useState(() => {
    try {
      const u = getCurrentUser()
      return getFarmerCropNeedsFromStorage(u?.id)
    } catch (error) {
      console.error('Unable to load saved crop needs.', error)
      return []
    }
  })
  const [submittingCropNeedIds, setSubmittingCropNeedIds] = useState(() => new Set())
  const submittingCropNeedIdsRef = useRef(new Set())
  const loadedCropNeedsUserId = useRef('')
  const [editingCropNeedId, setEditingCropNeedId] = useState(null)
  const [cropNeedToDelete, setCropNeedToDelete] = useState(null)
  const [cropNeedForm, setCropNeedForm] = useState(() => ({
    cropName: '',
    landSize: '',
    soil: '',
    stage: '',
    needs: Object.fromEntries(cropNeedQuestions.map(({ name }) => [name, ''])),
  }))
  const [cropNeedError, setCropNeedError] = useState('')

  useEffect(() => {
    function handleAuthChange(event) {
      const user = event?.detail || getCurrentUser()
      setCurrentUser(user)
    }
    window.addEventListener(AUTH_CHANGE_EVENT, handleAuthChange)
    if (!currentUser) {
      initAuthSession().then((u) => {
        if (u) setCurrentUser(u)
      })
    }
    return () => {
      window.removeEventListener(AUTH_CHANGE_EVENT, handleAuthChange)
    }
  }, [])

  useEffect(() => {
    function syncInventoryListings() {
      setInventoryData(readInventoryData())
    }

    window.addEventListener(BUSINESS_LISTING_UPDATED_EVENT, syncInventoryListings)
    window.addEventListener(FENCING_SERVICES_UPDATED_EVENT, syncInventoryListings)
    window.addEventListener(LABOUR_SERVICES_UPDATED_EVENT, syncInventoryListings)
    window.addEventListener(IRRIGATION_SERVICES_UPDATED_EVENT, syncInventoryListings)
    window.addEventListener(SEED_VENDOR_PRODUCTS_UPDATED_EVENT, syncInventoryListings)
    return () => {
      window.removeEventListener(BUSINESS_LISTING_UPDATED_EVENT, syncInventoryListings)
      window.removeEventListener(FENCING_SERVICES_UPDATED_EVENT, syncInventoryListings)
      window.removeEventListener(LABOUR_SERVICES_UPDATED_EVENT, syncInventoryListings)
      window.removeEventListener(IRRIGATION_SERVICES_UPDATED_EVENT, syncInventoryListings)
      window.removeEventListener(SEED_VENDOR_PRODUCTS_UPDATED_EVENT, syncInventoryListings)
    }
  }, [])

  useEffect(() => {
    let isSubscribed = true

    async function loadFarmStoreBackendData() {
      try {
        const vRes = await vendorServiceApi.getServices()
        const vList = Array.isArray(vRes?.data) ? vRes.data : (Array.isArray(vRes) ? vRes : [])
        if (isSubscribed) setVendorServices(vList)
      } catch (err) {
        console.warn('[FarmStore] Vendor services fetch notice:', err?.message)
      }

      try {
        const [invRes, storRes, valRes] = await Promise.all([
          businessListingApi.getListings('inventory'),
          businessListingApi.getListings('storageFacilities'),
          businessListingApi.getListings('valueAddition'),
        ])
        const invList = (Array.isArray(invRes?.data) ? invRes.data : (Array.isArray(invRes) ? invRes : []))
          .map((item) => ({ ...item, listingType: 'inventory' }))
        const storList = (Array.isArray(storRes?.data) ? storRes.data : (Array.isArray(storRes) ? storRes : []))
          .map((item) => ({ ...item, listingType: 'storageFacilities' }))
        const valList = (Array.isArray(valRes?.data) ? valRes.data : (Array.isArray(valRes) ? valRes : []))
          .map((item) => ({ ...item, listingType: 'valueAddition' }))

        if (isSubscribed) setDbListings([...invList, ...storList, ...valList])
      } catch (err) {
        console.warn('[FarmStore] Database listings fetch notice:', err?.message)
      }
    }

    loadFarmStoreBackendData()
    const interval = setInterval(loadFarmStoreBackendData, 3500)
    window.addEventListener(BUSINESS_LISTING_UPDATED_EVENT, loadFarmStoreBackendData)
    window.addEventListener(FENCING_SERVICES_UPDATED_EVENT, loadFarmStoreBackendData)
    window.addEventListener(LABOUR_SERVICES_UPDATED_EVENT, loadFarmStoreBackendData)
    window.addEventListener(IRRIGATION_SERVICES_UPDATED_EVENT, loadFarmStoreBackendData)
    window.addEventListener(SEED_VENDOR_PRODUCTS_UPDATED_EVENT, loadFarmStoreBackendData)

    return () => {
      isSubscribed = false
      clearInterval(interval)
      window.removeEventListener(BUSINESS_LISTING_UPDATED_EVENT, loadFarmStoreBackendData)
      window.removeEventListener(FENCING_SERVICES_UPDATED_EVENT, loadFarmStoreBackendData)
      window.removeEventListener(LABOUR_SERVICES_UPDATED_EVENT, loadFarmStoreBackendData)
      window.removeEventListener(IRRIGATION_SERVICES_UPDATED_EVENT, loadFarmStoreBackendData)
      window.removeEventListener(SEED_VENDOR_PRODUCTS_UPDATED_EVENT, loadFarmStoreBackendData)
    }
  }, [])

  function handleOpenOrderModal(product) {
    const user = currentUser || getCurrentUser()
    const loc = [user?.village, user?.mandal, user?.district].filter(Boolean).join(', ') || user?.location || 'Telangana'
    setOrderSubmitError('')
    setOrderForm({
      quantity: '1',
      requiredDate: new Date(Date.now() + 86400000).toISOString().slice(0, 10),
      notes: '',
      location: loc,
    })
    setOrderModalProduct(product)
  }

  async function handleOrderSubmit(e) {
    e.preventDefault()
    if (!orderModalProduct) return
    setOrderSubmitting(true)
    setOrderSubmitError('')
    const user = currentUser || getCurrentUser()
    const buyerName = user?.fullName || user?.name || 'Farmer User'
    const buyerPhone = user?.mobile || user?.phone || ''
    const buyerId = user?.id ? String(user.id) : buyerPhone

    const priceNum = Number(String(orderModalProduct.price || '').replace(/[^0-9.]/g, '')) || 0
    const qty = Number(orderForm.quantity) || 1
    const total = priceNum * qty
    const listing = orderModalProduct.rawItem || {}
    const isMachineryOrder =
      String(listing.serviceType || '').toUpperCase() === 'MACHINERY' ||
      listing.category === 'Machinery rental' ||
      (listing.listingSource === 'Vendor' && Boolean(listing.type))
    const isAgroInputOrder = ['SEEDS', 'FERTILIZERS', 'PESTICIDES'].includes(
      String(listing.serviceType || '').toUpperCase(),
    )
    const isIrrigationOrder =
      String(listing.serviceType || '').toUpperCase() === 'IRRIGATION' ||
      listing.listingType === 'irrigation'
    const isLabourOrder =
      String(listing.serviceType || '').toUpperCase() === 'LABOUR' ||
      listing.listingType === 'labour'
    const isStorageOrder =
      String(listing.serviceType || '').toUpperCase() === 'STORAGE' ||
      listing.listingType === 'storage'
    const isFencingOrder =
      String(listing.serviceType || '').toUpperCase() === 'FENCING' ||
      listing.listingType === 'fencingServices'
    const vendorId =
      listing.vendorId ||
      listing.vendorUserId ||
      listing.providerId ||
      listing.vendorProfileId ||
      (listing.listingSource === 'Vendor' ? listing.farmerId : '')
    const vendorPhone =
      listing.vendorPhone ||
      listing.contactNumber ||
      listing.phone ||
      (listing.listingSource === 'Vendor' ? listing.farmerPhone : '')
    const vendorRecipientId = vendorId || vendorPhone

    if ((isMachineryOrder || isAgroInputOrder || isIrrigationOrder || isLabourOrder || isStorageOrder || isFencingOrder) && !vendorRecipientId) {
      setOrderSubmitError('This vendor listing does not have vendor contact information for order requests.')
      setOrderSubmitting(false)
      return
    }
    if ((isMachineryOrder || isAgroInputOrder || isIrrigationOrder || isLabourOrder || isStorageOrder || isFencingOrder) && !buyerId) {
      setOrderSubmitError('Sign in before ordering so the vendor can send a response to your account.')
      setOrderSubmitting(false)
      return
    }

    const orderPayload = {
      buyerName,
      buyerPhone,
      listingId: orderModalProduct.id,
      cropName: orderModalProduct.name,
      quantity: qty,
      unit: orderModalProduct.rawItem?.unit || 'unit',
      totalPrice: total > 0 ? total : priceNum,
      orderDate: orderForm.requiredDate || new Date().toISOString().slice(0, 10),
      deliveryAddress: orderForm.location || 'Farm Location',
      status: 'Pending',
    }

    try {
      if (isMachineryOrder) {
        const requestId = `machinery-order-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
        const request = {
          requestId,
          productId: orderModalProduct.id,
          productName: orderModalProduct.name,
          machineName: listing.machineName || orderModalProduct.name,
          machineryType: listing.type || listing.category || orderModalProduct.category,
          description: orderForm.notes,
          quantity: qty,
          unit: listing.unit || 'unit',
          totalPrice: total > 0 ? total : priceNum,
          date: orderForm.requiredDate,
          location: orderForm.location || 'Farm Location',
          farmerName: buyerName,
          farmerPhone: buyerPhone,
          buyerId,
          buyerNotificationId: buyerPhone || buyerId,
          buyerRole: user?.role || 'Farmer',
          vendorId: String(vendorId || ''),
          vendorPhone: String(vendorPhone || ''),
          vendorRecipientId: String(vendorRecipientId),
          vendorName: orderModalProduct.company || 'Machinery vendor',
          status: 'Pending',
          createdAt: new Date().toISOString(),
        }

        await notificationMessageApi.createNotification({
          userId: String(vendorRecipientId),
          userRole: 'Vendor',
          title: `New order request: ${request.productName}`,
          message: JSON.stringify(request),
          type: 'machinery-order-request',
          isRead: false,
        })

        let orderHistorySaved = true
        try {
          await buyerOrderApi.createOrder(orderPayload)
        } catch (error) {
          orderHistorySaved = false
          console.warn('[Order] The vendor request was sent, but order history could not be saved.', error)
        }

        window.dispatchEvent(new Event('raithanna-notifications-updated'))
        setOrderSuccessToast(
          orderHistorySaved
            ? `Order request sent to ${request.vendorName}. You will be notified when they respond.`
            : `Order request sent to ${request.vendorName}, but it could not be added to order history.`,
        )
      } else if (isAgroInputOrder) {
        const requestId = `agro-input-order-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
        const request = {
          requestId,
          productId: orderModalProduct.id,
          productName: orderModalProduct.name,
          description: `${qty} ${listing.unit || 'unit'} requested for ${orderForm.requiredDate || 'the requested date'}.`,
          quantity: qty,
          unit: listing.unit || 'unit',
          totalPrice: total > 0 ? total : priceNum,
          date: orderForm.requiredDate,
          location: orderForm.location || 'Farm Location',
          farmerName: buyerName,
          farmerPhone: buyerPhone,
          buyerId,
          buyerNotificationId: buyerPhone || buyerId,
          buyerRole: user?.role || 'Farmer',
          vendorId: String(vendorId || ''),
          vendorPhone: String(vendorPhone || ''),
          vendorRecipientId: String(vendorRecipientId),
          vendorName: orderModalProduct.company || listing.vendorName || 'Agro-input vendor',
          status: 'Pending',
          createdAt: new Date().toISOString(),
        }

        await notificationMessageApi.createNotification({
          userId: String(vendorRecipientId),
          userRole: 'Vendor',
          title: `New agro-input request: ${request.productName}`,
          message: JSON.stringify(request),
          type: 'agro-input-order-request',
          isRead: false,
        })

        let orderHistorySaved = true
        try {
          await buyerOrderApi.createOrder(orderPayload)
        } catch (error) {
          orderHistorySaved = false
          console.warn('[Order] The vendor request was sent, but order history could not be saved.', error)
        }

        window.dispatchEvent(new Event('raithanna-notifications-updated'))
        setOrderSuccessToast(
          orderHistorySaved
            ? `Request sent to ${request.vendorName}. You will be notified when they respond.`
            : `Request sent to ${request.vendorName}, but it could not be added to order history.`,
        )
      } else if (isFencingOrder) {
        const requestId = `fencing-order-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
        const request = {
          requestId,
          productId: String(listing.id || orderModalProduct.id),
          productName: orderModalProduct.name,
          serviceName: listing.serviceName || orderModalProduct.name,
          fencingType: listing.fencingType || listing.serviceType || listing.category || '',
          materialSpecs: listing.materialSpecs || '',
          description: orderForm.notes,
          quantity: qty,
          unit: listing.priceUnit || listing.unit || 'service',
          totalPrice: total > 0 ? total : priceNum,
          date: orderForm.requiredDate,
          location: orderForm.location || 'Farm Location',
          farmerName: buyerName,
          farmerPhone: buyerPhone,
          buyerId,
          buyerNotificationId: buyerPhone || buyerId,
          buyerRole: user?.role || 'Farmer',
          vendorId: String(vendorId || ''),
          vendorPhone: String(vendorPhone || ''),
          vendorRecipientId: String(vendorRecipientId),
          vendorName: orderModalProduct.company || listing.vendorName || 'Fencing vendor',
          status: 'Pending',
          createdAt: new Date().toISOString(),
        }

        await notificationMessageApi.createNotification({
          userId: String(vendorRecipientId),
          userRole: 'Vendor',
          title: `New fencing order request: ${request.productName}`,
          message: JSON.stringify(request),
          type: 'fencing-order-request',
          isRead: false,
        })

        let orderHistorySaved = true
        try {
          await buyerOrderApi.createOrder(orderPayload)
        } catch (error) {
          orderHistorySaved = false
          console.warn('[Order] The fencing request was sent, but order history could not be saved.', error)
        }

        window.dispatchEvent(new Event('raithanna-notifications-updated'))
        setOrderSuccessToast(
          orderHistorySaved
            ? `Fencing request sent to ${request.vendorName}. You will be notified when they respond.`
            : `Fencing request sent to ${request.vendorName}, but it could not be added to order history.`,
        )
      } else if (isStorageOrder) {
        const requestId = `storage-order-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
        const request = {
          requestId,
          productId: String(listing.id || orderModalProduct.id),
          productName: orderModalProduct.name,
          serviceName: listing.serviceName || orderModalProduct.name,
          storageType: listing.storageType || listing.category || '',
          description: orderForm.notes,
          quantity: qty,
          unit: listing.weightUnit || listing.unit || 'unit',
          totalPrice: total > 0 ? total : priceNum,
          date: orderForm.requiredDate,
          location: orderForm.location || 'Farm Location',
          farmerName: buyerName,
          farmerPhone: buyerPhone,
          buyerId,
          buyerNotificationId: buyerPhone || buyerId,
          buyerRole: user?.role || 'Farmer',
          vendorId: String(vendorId || ''),
          vendorPhone: String(vendorPhone || ''),
          vendorRecipientId: String(vendorRecipientId),
          vendorName: orderModalProduct.company || listing.vendorName || 'Storage provider',
          status: 'Pending',
          createdAt: new Date().toISOString(),
        }

        await notificationMessageApi.createNotification({
          userId: String(vendorRecipientId),
          userRole: 'Vendor',
          title: `New storage order request: ${request.productName}`,
          message: JSON.stringify(request),
          type: 'storage-order-request',
          isRead: false,
        })

        let orderHistorySaved = true
        try {
          await buyerOrderApi.createOrder(orderPayload)
        } catch (error) {
          orderHistorySaved = false
          console.warn('[Order] The storage request was sent, but order history could not be saved.', error)
        }

        window.dispatchEvent(new Event('raithanna-notifications-updated'))
        setOrderSuccessToast(
          orderHistorySaved
            ? `Storage request sent to ${request.vendorName}. You will be notified when they respond.`
            : `Storage request sent to ${request.vendorName}, but it could not be added to order history.`,
        )
      } else if (isIrrigationOrder) {
        const requestId = `irrigation-order-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
        const request = {
          requestId,
          productId: String(listing.id || orderModalProduct.id),
          productName: orderModalProduct.name,
          serviceName: listing.serviceName || orderModalProduct.name,
          description: orderForm.notes,
          quantity: qty,
          unit: listing.unit || 'service',
          totalPrice: total > 0 ? total : priceNum,
          date: orderForm.requiredDate,
          location: orderForm.location || 'Farm Location',
          farmerName: buyerName,
          farmerPhone: buyerPhone,
          buyerId,
          buyerNotificationId: buyerPhone || buyerId,
          buyerRole: user?.role || 'Farmer',
          vendorId: String(vendorId || ''),
          vendorPhone: String(vendorPhone || ''),
          vendorRecipientId: String(vendorRecipientId),
          vendorName: orderModalProduct.company || listing.vendorName || 'Irrigation vendor',
          status: 'Pending',
          createdAt: new Date().toISOString(),
        }

        await notificationMessageApi.createNotification({
          userId: String(vendorRecipientId),
          userRole: 'Vendor',
          title: `New irrigation order request: ${request.productName}`,
          message: JSON.stringify(request),
          type: 'irrigation-order-request',
          isRead: false,
        })

        let orderHistorySaved = true
        try {
          await buyerOrderApi.createOrder(orderPayload)
        } catch (error) {
          orderHistorySaved = false
          console.warn('[Order] The irrigation request was sent, but order history could not be saved.', error)
        }

        window.dispatchEvent(new Event('raithanna-notifications-updated'))
        setOrderSuccessToast(
          orderHistorySaved
            ? `Irrigation request sent to ${request.vendorName}. You will be notified when they respond.`
            : `Irrigation request sent to ${request.vendorName}, but it could not be added to order history.`,
        )
      } else if (isLabourOrder) {
        const requestId = `farm-labour-order-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
        const request = {
          requestId,
          productId: String(listing.id || orderModalProduct.id),
          productName: orderModalProduct.name,
          serviceName: listing.serviceName || orderModalProduct.name,
          serviceType: listing.serviceType || listing.category || 'Farm Labour',
          description: orderForm.notes,
          quantity: qty,
          unit: 'team',
          totalPrice: total > 0 ? total : priceNum,
          date: orderForm.requiredDate,
          location: orderForm.location || 'Farm Location',
          farmerName: buyerName,
          farmerPhone: buyerPhone,
          buyerId,
          buyerNotificationId: buyerPhone || buyerId,
          buyerRole: user?.role || 'Farmer',
          vendorId: String(vendorId || ''),
          vendorPhone: String(vendorPhone || ''),
          vendorRecipientId: String(vendorRecipientId),
          vendorName: orderModalProduct.company || listing.vendorName || 'Farm labour vendor',
          status: 'Pending',
          createdAt: new Date().toISOString(),
        }

        await notificationMessageApi.createNotification({
          userId: String(vendorRecipientId),
          userRole: 'Vendor',
          title: `New farm labour request: ${request.productName}`,
          message: JSON.stringify(request),
          type: 'farm-labour-order-request',
          isRead: false,
        })

        let orderHistorySaved = true
        try {
          await buyerOrderApi.createOrder(orderPayload)
        } catch (error) {
          orderHistorySaved = false
          console.warn('[Order] The farm labour request was sent, but order history could not be saved.', error)
        }

        window.dispatchEvent(new Event('raithanna-notifications-updated'))
        setOrderSuccessToast(
          orderHistorySaved
            ? `Farm labour request sent to ${request.vendorName}. You will be notified when they respond.`
            : `Farm labour request sent to ${request.vendorName}, but it could not be added to order history.`,
        )
      } else {
        await buyerOrderApi.createOrder(orderPayload)
        setOrderSuccessToast(`Order placed successfully for ${orderModalProduct.name}!`)
      }
      setOrderModalProduct(null)
      setTimeout(() => setOrderSuccessToast(''), 4500)
    } catch (error) {
      console.error('[Order] Could not submit the order request.', error)
      setOrderSubmitError('Could not send your order request. Please try again.')
    } finally {
      setOrderSubmitting(false)
    }
  }

  useEffect(() => {
    try {
      const u = currentUser || getCurrentUser()
      if (
        u?.id &&
        String(u.id) === loadedCropNeedsUserId.current
      ) {
        saveFarmerCropNeedsToStorage(cropNeeds, String(u.id))
      }
    } catch (error) {
      console.error('Unable to save crop needs.', error)
      setCropNeedError('Unable to save your crop needs. Please try again.')
    }
  }, [cropNeeds, currentUser?.id])

  // Load and isolate crop needs based strictly on logged-in user's unique ID
  useEffect(() => {
    let isMounted = true
    const user = currentUser || getCurrentUser()
    if (!user || !user.id) {
      loadedCropNeedsUserId.current = ''
      setCropNeeds([])
      return
    }

    const userId = String(user.id)
    const mobile = user.mobile || ''

    agentApi
      .getFarmerCropNeeds(userId, mobile)
      .then((res) => {
        if (!isMounted) return
        const remoteNeeds = Array.isArray(res?.data)
          ? res.data
          : Array.isArray(res)
            ? res
            : null
        if (remoteNeeds) {
          const mergedNeeds = mergeFarmerCropNeeds(
            getFarmerCropNeedsFromStorage(userId),
            remoteNeeds,
          )
          loadedCropNeedsUserId.current = userId
          saveFarmerCropNeedsToStorage(mergedNeeds, userId)
          setCropNeeds(mergedNeeds)
        } else {
          loadedCropNeedsUserId.current = userId
          setCropNeeds(getFarmerCropNeedsFromStorage(userId))
        }
      })
      .catch((err) => {
        console.warn('Could not load user crop needs:', err?.message)
        if (isMounted) {
          loadedCropNeedsUserId.current = userId
          setCropNeeds(getFarmerCropNeedsFromStorage(userId))
        }
      })

    return () => {
      isMounted = false
    }
  }, [currentUser?.id, currentUser?.mobile])

  useEffect(() => {
    function syncSavedCropNeeds(event) {
      const user = currentUser || getCurrentUser()
      if (
        event?.detail?.userId &&
        user?.id &&
        String(event.detail.userId) !== String(user.id)
      ) {
        return // Ignore events belonging to other user accounts
      }

      try {
        const savedCropNeeds = getFarmerCropNeedsFromStorage(user?.id)
        setCropNeeds((current) =>
          JSON.stringify(current) === JSON.stringify(savedCropNeeds)
            ? current
            : savedCropNeeds,
        )
      } catch (error) {
        console.error('Unable to sync saved crop needs.', error)
        setCropNeedError('Unable to refresh your crop needs. Please try again.')
      }
    }

    window.addEventListener(
      'raithanna-agent-requests-updated',
      syncSavedCropNeeds,
    )
    window.addEventListener(
      'raithanna-farmer-crop-needs-updated',
      syncSavedCropNeeds,
    )
    return () => {
      window.removeEventListener(
        'raithanna-agent-requests-updated',
        syncSavedCropNeeds,
      )
      window.removeEventListener(
        'raithanna-farmer-crop-needs-updated',
        syncSavedCropNeeds,
      )
    }
  }, [currentUser?.id])

  useEffect(() => {
    if (
      !isCropNeedOptionsOpen &&
      !isLandSizeOptionsOpen &&
      !isSoilTypeOptionsOpen
    ) {
      return undefined
    }

    function closeOptionsOnOutsideClick(event) {
      if (
        isCropNeedOptionsOpen &&
        !cropNeedNameRef.current?.contains(event.target)
      ) {
        setIsCropNeedOptionsOpen(false)
      }
      if (
        isLandSizeOptionsOpen &&
        !landSizeRef.current?.contains(event.target)
      ) {
        setIsLandSizeOptionsOpen(false)
      }
      if (
        isSoilTypeOptionsOpen &&
        !soilTypeRef.current?.contains(event.target)
      ) {
        setIsSoilTypeOptionsOpen(false)
      }
    }

    document.addEventListener('pointerdown', closeOptionsOnOutsideClick)
    return () =>
      document.removeEventListener('pointerdown', closeOptionsOnOutsideClick)
  }, [
    isCropNeedOptionsOpen,
    isLandSizeOptionsOpen,
    isSoilTypeOptionsOpen,
  ])

  function openCropNeedForm(cropNeed = null) {
    setEditingCropNeedId(cropNeed?.id ?? null)
    setCropNeedError('')
    setIsCropNeedOptionsOpen(false)
    setCropNeedForm({
      cropName: cropNeed?.crop ?? '',
      landSize: cropNeed?.landSize ?? '',
      soil: cropNeed?.soil ?? '',
      stage: cropNeed?.stage ?? '',
      needs: Object.fromEntries(
        cropNeedQuestions.map(({ name }) => [
          name,
          cropNeed?.needs?.[name] ?? '',
        ]),
      ),
    })
    setIsCropNeedFormOpen(true)
  }

  async function addCropNeed(event) {
    event.preventDefault()
    const existingCrop = cropNeeds.find(
      (crop) => crop.id === editingCropNeedId,
    )
    const selectedNeedNames = Object.entries(cropNeedForm.needs)
      .filter(([, answer]) => answer === 'Yes')
      .map(([name]) => name)
    const previousNeedStatuses = existingCrop?.progress?.needStatuses ?? {}
    const previousNeedNames = Object.keys(previousNeedStatuses)
    const needsChanged =
      selectedNeedNames.length !== previousNeedNames.length ||
      selectedNeedNames.some((name) => !previousNeedNames.includes(name))
    const cropNeedId = editingCropNeedId ?? Date.now()

    const savedFarmer = currentUser || getCurrentUser()
    const currentUserId = savedFarmer?.id ? String(savedFarmer.id) : ''
    const currentMobile = savedFarmer?.mobile || savedFarmer?.phone || ''
    const currentName = savedFarmer?.fullName || savedFarmer?.name || ''

    const updatedCropNeed = {
      crop: cropNeedForm.cropName.trim(),
      cropName: cropNeedForm.cropName.trim(),
      landSize: cropNeedForm.landSize.trim(),
      soil: cropNeedForm.soil.trim(),
      stage: cropNeedForm.stage,
      id: String(cropNeedId),
      agentRequestId: existingCrop?.agentRequestId,
      needs: cropNeedForm.needs,
      farmerName: currentName,
      farmerMobile: currentMobile,
      farmerId: currentUserId,
      progress: {
        submitted: existingCrop?.progress?.submitted ?? false,
        agentNotified: needsChanged
          ? false
          : (existingCrop?.progress?.agentNotified ?? false),
        needStatuses: Object.fromEntries(
          selectedNeedNames.map((name) => [
            name,
            needsChanged ? false : (previousNeedStatuses[name] ?? false),
          ]),
        ),
        completed: needsChanged
          ? false
          : (existingCrop?.progress?.completed ?? false),
      },
    }

    const persistedNeed = updatedCropNeed
    setCropNeeds((current) => {
      const next = existingCrop
        ? current.map((crop) =>
            crop.id === editingCropNeedId ? persistedNeed : crop,
          )
        : [persistedNeed, ...current]
      if (currentUserId) {
        saveFarmerCropNeedsToStorage(next, currentUserId)
      }
      return next
    })
    setCropNeedError('')
    setEditingCropNeedId(null)
    setIsCropNeedFormOpen(false)
  }

  async function submitCropNeed(cropId) {
    const cropNeedKey = String(cropId)
    if (submittingCropNeedIdsRef.current.has(cropNeedKey)) return

    const savedFarmer = currentUser || getCurrentUser()
    const currentUserId = savedFarmer?.id ? String(savedFarmer.id) : ''
    const target = cropNeeds.find((cropNeed) => String(cropNeed.id) === cropNeedKey)
    if (!target || target.progress?.submitted) return

    submittingCropNeedIdsRef.current.add(cropNeedKey)
    setSubmittingCropNeedIds((current) => new Set(current).add(cropNeedKey))

    try {
      const agentRequestId = await persistCropNeedToAgentRequests(
        {
          cropName: target.cropName || target.crop,
          landSize: target.landSize,
          soil: target.soil,
          stage: target.stage,
          needs: target.needs,
        },
        cropId,
        target.agentRequestId,
      )
      const updated = {
        ...target,
        agentRequestId: agentRequestId ?? target.agentRequestId,
        progress: {
          ...target.progress,
          submitted: true,
          agentNotified: false,
        },
      }
      const savedRes = await agentApi.createFarmerCropNeed(updated)
      const persisted = savedRes?.data || updated
      setCropNeeds((current) => {
        const next = current.map((cropNeed) => (cropNeed.id === cropId ? persisted : cropNeed))
        if (currentUserId) {
          saveFarmerCropNeedsToStorage(next, currentUserId)
        }
        return next
      })
      window.dispatchEvent(new Event('raithanna-agent-requests-updated'))
      setCropNeedError('')
    } catch (err) {
      console.error('Unable to submit crop need.', err)
      setCropNeedError(err?.message || 'Unable to submit crop need. Please try again.')
    } finally {
      submittingCropNeedIdsRef.current.delete(cropNeedKey)
      setSubmittingCropNeedIds((current) => {
        const next = new Set(current)
        next.delete(cropNeedKey)
        return next
      })
    }
  }

  function deleteCropNeed(cropId) {
    const target = cropNeeds.find((cropNeed) => String(cropNeed.id) === String(cropId))
    if (!target || target.progress?.submitted || submittingCropNeedIdsRef.current.has(String(cropId))) return

    setCropNeedToDelete(target)
  }

  function confirmDeleteCropNeed() {
    if (!cropNeedToDelete) return

    const cropId = cropNeedToDelete.id
    const target = cropNeeds.find((cropNeed) => String(cropNeed.id) === String(cropId))
    if (!target || target.progress?.submitted || submittingCropNeedIdsRef.current.has(String(cropId))) {
      setCropNeedToDelete(null)
      return
    }

    const savedFarmer = currentUser || getCurrentUser()
    const currentUserId = savedFarmer?.id ? String(savedFarmer.id) : ''
    if (!currentUserId) {
      setCropNeedError('Sign in again before deleting this crop request.')
      setCropNeedToDelete(null)
      return
    }

    try {
      const next = cropNeeds.filter((cropNeed) => String(cropNeed.id) !== String(cropId))
      saveFarmerCropNeedsToStorage(next, currentUserId)
      setCropNeeds(next)
      setCropNeedError('')
      setCropNeedToDelete(null)
      if (String(editingCropNeedId) === String(cropId)) {
        setEditingCropNeedId(null)
        setIsCropNeedFormOpen(false)
      }
    } catch (error) {
      console.error('Unable to delete the draft crop request.', error)
      setCropNeedError('Unable to delete this draft. Please try again.')
      setCropNeedToDelete(null)
    }
  }

  const filteredCropNeedNames = allCropNames.filter((cropName) =>
    cropName.toLowerCase().includes(cropNeedForm.cropName.trim().toLowerCase()),
  )
  const visibleCropNeedQuestions = cropNeedQuestions.filter(({ name }) =>
    cropStageNeedNames[cropNeedForm.stage]?.includes(name),
  )
  function isDuplicateVendorMachineryInventory(listing) {
    if (listing.listingType !== 'inventory') return false

    const details = getListingDetails(listing)
    const category = String(details.category || details.mainCategory || '').trim().toLowerCase()
    if (category !== 'machinery rental' && details.listingSource !== 'Vendor') return false

    const normalize = (value) => String(value || '').trim().toLowerCase().replace(/\s+/g, ' ')
    const listingName = normalize(
      details.machineName || details.name || details.itemName || details.title,
    )
    const listingLocation = normalize(details.location)
    if (!listingName || !listingLocation) return false

    return vendorServices.some((service) => {
      if (String(service.serviceType || '').toUpperCase() !== 'MACHINERY') return false

      const serviceDetails = getListingDetails(service)
      const serviceName = normalize(
        serviceDetails.machineName || serviceDetails.serviceName || serviceDetails.title,
      )
      const serviceLocation = normalize(serviceDetails.location || serviceDetails.serviceArea)
      if (listingName !== serviceName || listingLocation !== serviceLocation) return false

      const listingOwner = details.vendorId || details.farmerId
      const serviceOwner = serviceDetails.vendorId || serviceDetails.vendorUserId
      if (listingOwner && serviceOwner && String(listingOwner) !== String(serviceOwner)) {
        return false
      }

      const listingPhone = details.vendorPhone || details.farmerPhone
      const servicePhone = serviceDetails.vendorPhone || serviceDetails.contactNumber
      return !listingPhone || !servicePhone || String(listingPhone) === String(servicePhone)
    })
  }
  const combinedMap = new Map()

  // 1. Add vendor services from backend (Machinery, Seeds, Fertilizers, Pesticides, Fencing, Labour, Irrigation, Storage)
  vendorServices.forEach((service) => {
    if (service && service.id) {
      const isAgroInput = ['SEEDS', 'FERTILIZERS', 'PESTICIDES'].includes(
        String(service.serviceType || '').toUpperCase(),
      )
      if (isAgroInput && String(service.status || '').toLowerCase() !== 'submitted') {
        return
      }
      combinedMap.set(service.id, getVendorServiceProduct(service))
    }
  })

  // 2. Add database business listings (Farmer equipment rentals, inventory, storage, value addition)
  dbListings.forEach((listing) => {
    if (listing && listing.id) {
      if (isDuplicateVendorMachineryInventory(listing)) return

      const prod = listing.listingType === 'inventory'
        ? getInventoryProduct(listing)
        : getServiceProduct(listing)
      combinedMap.set(listing.id, prod)
    }
  })

  // 3. Merge any local memoryStore listings not yet in DB
  inventoryData.listings.forEach((listing) => {
    if (listing && listing.id && !combinedMap.has(listing.id)) {
      if (isDuplicateVendorMachineryInventory(listing)) return

      const prod = listing.listingType === 'inventory'
        ? getInventoryProduct(listing)
        : listing.listingType === 'fencingServices'
          ? getFencingProduct(listing)
          : listing.listingType === 'labour'
            ? getLabourProduct(listing)
            : listing.listingType === 'irrigation'
              ? getIrrigationProduct(listing)
              : listing.listingType === 'agroProduct'
                ? getAgroProduct(listing)
                : getServiceProduct(listing)
      combinedMap.set(listing.id, prod)
    }
  })

  const products = Array.from(combinedMap.values())
  const filteredProducts = products.filter((product) => {
    const matchesCategory =
      productCategory === 'All categories' ||
      product.category === productCategory
    const searchTerm = productSearch.trim().toLowerCase()
    const matchesSearch =
      !searchTerm ||
      `${product.name} ${product.category} ${product.description} ${product.location}`
        .toLowerCase()
        .includes(searchTerm)
    return matchesCategory && matchesSearch
  })

  return (
    <main className="bg-[#f8faf8] pb-15">
      <section className="border-b border-[#e7eee8] bg-white">
        <div className="mx-auto grid max-w-[1440px] items-center gap-8 px-6 py-7 md:grid-cols-[1.15fr_0.85fr] md:gap-10 md:px-10 md:py-10 xl:gap-14 xl:px-12 xl:py-12">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.12em] text-[#167333]">
              Crop Management
            </p>
            <h1 className="mt-2 text-[clamp(2.4rem,4.8vw,3.4rem)] font-extrabold leading-[1.08] tracking-tight text-[#12231a]">
              Add &amp; Manage
              <span className="block text-[#08732d]">Your Crop Information</span>
            </h1>
            <p className="mt-4 max-w-[580px] text-base leading-7 text-[#344139]">
              Keep your farm updated by adding new crop types, tracking crop
              details, and getting expert support for better yield and profit.
            </p>
            <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {benefits.map((benefit) => (
                <div className="flex items-center gap-2" key={benefit.title}>
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#eaf6eb] text-lg font-bold text-[#08732d]">
                    {benefit.icon}
                  </span>
                  <span className="text-xs font-semibold leading-tight text-[#24342a]">
                    {benefit.title}
                    <span className="block">{benefit.subtitle}</span>
                  </span>
                </div>
              ))}
            </div>
          </div>
          <img
            className="h-[230px] w-full rounded-[24px] object-cover object-center shadow-sm sm:h-[270px] lg:h-[310px] xl:h-[340px]"
            src="https://images.unsplash.com/photo-1625246333195-78d9c38ad449?auto=format&fit=crop&w=1200&q=85"
            alt="Farmer checking crops in a green field"
          />
        </div>
      </section>

      <section className="mx-auto max-w-[1200px] px-6 pt-7 sm:pt-9">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.1em] text-[#167333]">
              Your Farming Profile
            </p>
            <h2 className="mt-1 text-2xl font-extrabold tracking-tight text-[#18271e] sm:text-[28px]">
              Farm Profile Status
            </h2>
            <p className="mt-1 text-sm text-[#526057]">
              Keep your farm details organized and find the right support on
              Raithanna.
            </p>
          </div>
          <button
            className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-[#087a31] px-4 text-sm font-bold text-white shadow-[0_3px_10px_rgba(27,72,43,0.16)] transition hover:bg-[#066326] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#087a31]"
            type="button"
            onClick={openCropNeedForm}
          >
            <span aria-hidden="true">＋</span> Add Crop Need
          </button>
        </div>

        <div className="mt-5 flex min-h-[250px] flex-col items-center justify-center rounded-[20px] border border-[#e0ece2] bg-white px-5 py-8 text-center shadow-[0_3px_12px_rgba(27,72,43,0.04)] sm:min-h-[270px]">
          {!cropNeeds.length && (
            <>
              <div
                aria-hidden="true"
                className="relative flex h-16 w-16 items-center justify-center rounded-full border border-[#c8efd5] bg-[#e9fbef] text-3xl shadow-[0_5px_18px_rgba(22,115,51,0.12)]"
              >
                🌱
                <span className="absolute -right-1 bottom-0 flex h-5 w-5 items-center justify-center rounded-full border-2 border-white bg-[#16813b] text-[10px] font-bold text-white">
                  ✓
                </span>
              </div>
              <h3 className="mt-4 text-lg font-extrabold text-[#18271e]">
                Your farm profile is ready to grow
              </h3>
              <p className="mt-2 max-w-[460px] text-sm leading-6 text-[#526057]">
                Add crop needs and support requests to keep your farm
                information organized and get the right support for your work.
              </p>
            </>
          )}
          {cropNeeds.length > 0 && (
            <div className="mt-4 grid w-full gap-3 text-left">
              {cropNeeds.slice(0, 3).map((crop) => {
                const isCropNeedSubmitting = submittingCropNeedIds.has(String(crop.id))
                return (
                <article
                  className="rounded-xl border border-[#dfe5e1] bg-white p-4 text-left sm:p-5"
                  key={crop.id}
                >
                  <div className="flex items-start justify-between gap-4">
                    <h4 className="text-lg font-bold text-[#1d3024]">
                      {crop.crop}
                    </h4>
                    {!crop.progress?.submitted && !isCropNeedSubmitting && (
                      <div className="flex shrink-0 flex-col items-stretch gap-2">
                        <button
                          className="min-h-10 rounded-lg border border-[#16813b] px-4 text-sm font-semibold text-[#116b31] transition hover:bg-[#eff8ef] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#087a31]"
                          type="button"
                          onClick={() => openCropNeedForm(crop)}
                        >
                          Edit
                        </button>
                      </div>
                    )}
                  </div>
                  {(crop.landSize || crop.soil) && (
                    <dl className="mt-3 grid gap-2 sm:grid-cols-2">
                      {crop.landSize && (
                        <div>
                          <dt className="text-sm font-medium text-[#526057]">
                            Land size
                          </dt>
                          <dd className="mt-0.5 text-base text-[#26352a]">
                            {crop.landSize}
                          </dd>
                        </div>
                      )}
                      {crop.soil && (
                        <div>
                          <dt className="text-sm font-medium text-[#526057]">
                            Soil type
                          </dt>
                          <dd className="mt-0.5 text-base text-[#26352a]">
                            {crop.soil}
                          </dd>
                        </div>
                      )}
                    </dl>
                  )}
                  {cropNeedQuestions.some(
                    ({ name }) => crop.needs[name] === 'Yes',
                  ) && (
                    <dl className="mt-3 grid gap-x-6 gap-y-2 sm:grid-cols-2 lg:grid-cols-4">
                      {cropNeedQuestions
                        .filter(({ name }) => crop.needs[name] === 'Yes')
                        .map(({ name, question }) => (
                          <div key={name}>
                            <dt className="text-sm font-medium text-[#526057]">
                              {question
                                .replace(/^Do you need /, '')
                                .replace(/\?$/, '')
                                .replace(/^./, (letter) =>
                                  letter.toUpperCase(),
                                )}
                            </dt>
                              <dd className="mt-0.5 text-base text-[#26352a]">
                              Yes
                            </dd>
                          </div>
                        ))}
                    </dl>
                  )}
                  <div className="mt-3 flex items-center justify-between gap-2">
                    {!crop.progress?.submitted && !isCropNeedSubmitting && (
                      <button
                        className="min-h-10 rounded-lg border border-red-200 px-4 text-sm font-semibold text-red-700 transition hover:bg-red-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
                        type="button"
                        onClick={() => deleteCropNeed(crop.id)}
                      >
                        Delete
                      </button>
                    )}
                    <div className="ml-auto flex justify-end gap-2">
                      {crop.progress?.submitted ? (
                        <a
                          className="inline-flex min-h-10 items-center rounded-lg border border-[#16813b] px-4 text-sm font-semibold text-[#116b31] no-underline transition hover:bg-[#eff8ef] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#087a31]"
                          href={`/crop-help-progress?cropNeedId=${encodeURIComponent(crop.id)}`}
                        >
                          View Progress
                        </a>
                      ) : (
                        <button
                          className="min-h-10 rounded-lg bg-[#087a31] px-4 text-sm font-semibold text-white transition hover:bg-[#066326] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#087a31]"
                          disabled={isCropNeedSubmitting}
                          type="button"
                          onClick={() => submitCropNeed(crop.id)}
                        >
                          {isCropNeedSubmitting ? 'Submitting…' : 'Submit'}
                        </button>
                      )}
                    </div>
                  </div>
                </article>
                )
              })}
            </div>
          )}
          <button
            className="mt-5 inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-[#168b43] px-5 text-sm font-bold text-white shadow-[0_4px_12px_rgba(22,115,51,0.2)] transition hover:bg-[#087a31] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#087a31]"
            type="button"
            onClick={openCropNeedForm}
          >
            <span aria-hidden="true">＋</span>
            {cropNeeds.length === 0
              ? 'Add Crop Need'
              : 'Add Another Crop Need'}
          </button>
        </div>
      </section>

      <section
        aria-labelledby="farm-products-title"
        className="mx-auto max-w-[1200px] px-6 pb-10 pt-8 sm:pb-12 sm:pt-10"
      >
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.1em] text-[#167333]">
              Farm store
            </p>
            <h2
              className="mt-1 text-2xl font-extrabold tracking-tight text-[#18271e] sm:text-[28px]"
              id="farm-products-title"
            >
              Find Farm Products
            </h2>
            <p className="mt-1 text-sm text-[#526057]">
              Search equipment rentals, seeds, fertilizers, tools, farm labour, irrigation, storage, processing, and fencing services for your farm.
            </p>
          </div>
          <div className="grid gap-3 sm:w-[min(100%,620px)] sm:grid-cols-[1fr_220px]">
            <label className="block">
              <span className="sr-only">Search farm products</span>
              <input
                className="min-h-11 w-full rounded-lg border border-[#d5dfd7] bg-white px-4 text-sm outline-none transition placeholder:text-[#89958c] focus:border-[#258047] focus:ring-2 focus:ring-[#258047]/20"
                onChange={(event) => setProductSearch(event.target.value)}
                placeholder="Search products..."
                type="search"
                value={productSearch}
              />
            </label>
            <label className="block">
              <span className="sr-only">Filter products by category</span>
              <select
                className="min-h-11 w-full rounded-lg border border-[#d5dfd7] bg-white px-3 text-sm text-[#344139] outline-none transition focus:border-[#258047] focus:ring-2 focus:ring-[#258047]/20"
                onChange={(event) => setProductCategory(event.target.value)}
                value={productCategory}
              >
                <option>All categories</option>
                <option>Machines</option>
                <option>Seeds</option>
                <option>Fertilizers</option>
                <option>Agricultural tools</option>
                <option>Pesticides</option>
                <option>Farm Labour</option>
                <option>Irrigation Services</option>
                <option>Storage Service</option>
                <option>Value Addition & Processing</option>
                <option>Fencing Services</option>
              </select>
            </label>
          </div>
        </div>

        {inventoryData.error && (
          <p className="mt-4 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900" role="alert">
            {inventoryData.error}
          </p>
        )}

        {filteredProducts.length > 0 ? (
          <div className="mt-5 grid gap-4 sm:grid-cols-2 md:grid-cols-3">
            {filteredProducts.map((product) => {
              const details = product.rawItem || {}
              const availability = [
                details.availableFrom && formatAvailabilityTime(details.availableFrom),
                details.availableTo && formatAvailabilityTime(details.availableTo),
              ]
                .filter(Boolean)
                .join(' - ')

              if (product.fencingListing) {
                return (
                  <FarmerFencingListingCard
                    footer={(
                      <div className="border-t border-gray-100 bg-gray-50 p-3">
                        <button
                          className="min-h-11 w-full rounded-lg bg-[#087a31] px-4 text-sm font-bold text-white transition hover:bg-[#066326] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#087a31]"
                          onClick={() => handleOpenOrderModal(product)}
                          type="button"
                        >
                          Order Now
                        </button>
                      </div>
                    )}
                    item={product.fencingListing}
                    key={product.id || product.name}
                  />
                )
              }

              if (product.labourListing) {
                return (
                  <FarmerLabourListingCard
                    footer={(
                      <div className="border-t border-gray-100 bg-gray-50 p-3">
                        <button
                          className="min-h-11 w-full rounded-lg bg-[#087a31] px-4 text-sm font-bold text-white transition hover:bg-[#066326] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#087a31]"
                          onClick={() => handleOpenOrderModal(product)}
                          type="button"
                        >
                          Order Now
                        </button>
                      </div>
                    )}
                    item={product.labourListing}
                    key={product.id || product.name}
                  />
                )
              }

              if (product.irrigationListing) {
                return (
                  <IrrigationServiceListingCard
                    footer={(
                      <div className="border-t border-gray-100 bg-gray-50 p-3">
                        <button
                          className="min-h-11 w-full rounded-lg bg-[#087a31] px-4 text-sm font-bold text-white transition hover:bg-[#066326] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#087a31]"
                          onClick={() => handleOpenOrderModal(product)}
                          type="button"
                        >
                          Order Now
                        </button>
                      </div>
                    )}
                    item={product.irrigationListing}
                    key={product.id || product.name}
                  />
                )
              }

              if (product.storageListing) {
                return (
                  <FarmerStorageListingCard
                    footer={(
                      <div className="border-t border-gray-100 bg-gray-50 p-3">
                        <button
                          className="min-h-11 w-full rounded-lg bg-[#087a31] px-4 text-sm font-bold text-white transition hover:bg-[#066326] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#087a31]"
                          onClick={() => handleOpenOrderModal(product)}
                          type="button"
                        >
                          Order Now
                        </button>
                      </div>
                    )}
                    item={product.storageListing}
                    key={product.id || product.name}
                  />
                )
              }

              if (product.agroInputListing) {
                return (
                  <FarmerAgroInputListingCard
                    footer={(
                      <div className="border-t border-gray-100 bg-gray-50 p-3">
                        <button
                          className="min-h-11 w-full rounded-lg bg-[#087a31] px-4 text-sm font-bold text-white transition hover:bg-[#066326] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#087a31]"
                          onClick={() => handleOpenOrderModal(product)}
                          type="button"
                        >
                          Order Now
                        </button>
                      </div>
                    )}
                    item={product.agroInputListing}
                    key={product.id || product.name}
                  />
                )
              }

              return (
                <article
                  className="flex flex-col overflow-hidden rounded-2xl border border-[#e0ece2] bg-white shadow-[0_3px_12px_rgba(27,72,43,0.04)]"
                  key={product.id || product.name}
                >
                  <div className="relative h-44 bg-[#f3f7f3]">
                    <img
                      alt={product.imageAlt}
                      className="h-full w-full object-cover"
                      loading="lazy"
                      onError={(event) => {
                        event.currentTarget.hidden = true
                      }}
                      src={product.image}
                    />
                    {product.imageCredit && (
                      <div className="absolute bottom-0 left-0 flex max-w-full items-center gap-1 bg-black/55 px-2 py-1 text-[10px] text-white">
                        <span>Photo:</span>
                        <a
                          className="truncate underline decoration-white/60 underline-offset-2"
                          href={product.imageCredit.sourceUrl}
                          rel="noreferrer"
                          target="_blank"
                        >
                          {product.imageCredit.author}
                        </a>
                        <span aria-hidden="true">·</span>
                        <a
                          className="shrink-0 underline decoration-white/60 underline-offset-2"
                          href={product.imageCredit.licenseUrl}
                          rel="noreferrer"
                          target="_blank"
                        >
                          {product.imageCredit.license}
                        </a>
                      </div>
                    )}
                    <span className="absolute left-3 top-3 max-w-[75%] truncate rounded-full bg-white/95 px-3 py-1 text-xs font-semibold text-[#167333]">
                      {details.displayServiceType ||
                        details.itemType ||
                        (details.type && details.type !== 'inventory'
                          ? details.type
                          : product.category)}
                    </span>
                    {details.warrantyPeriod && (
                      <span className="absolute right-3 top-3 max-w-[45%] truncate rounded-full bg-white/95 px-3 py-1 text-xs font-semibold text-[#167333]">
                        {details.warrantyPeriod}
                      </span>
                    )}
                  </div>
                  <div className="flex grow flex-col gap-3 p-4">
                    <div>
                      <h3 className="text-base font-bold leading-snug text-[#18271e]">
                        {product.name}
                      </h3>
                      <p className="mt-1 text-sm text-[#526057]">
                        {product.company}
                        {details.machineVariant && ` · ${details.machineVariant}`}
                      </p>
                    </div>
                    <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-100 bg-emerald-50/70 p-3">
                      <div>
                        <span className="block text-xs text-gray-500">Price</span>
                        <span className="text-base font-extrabold text-emerald-900">
                          {product.price}
                        </span>
                      </div>
                      {details.condition && (
                        <span className="rounded-md border border-emerald-200 bg-white px-2 py-1 text-xs font-semibold text-emerald-800">
                          {details.condition}
                        </span>
                      )}
                    </div>
                    <div className="space-y-1 text-xs text-[#526057]">
                      <p><span className="font-semibold">Location:</span> {product.location}</p>
                      {details.itemType && (
                        <p>
                          <span className="font-semibold">
                            {details.category === 'Machinery rental' ? 'Machine type:' : 'Product type:'}
                          </span>{' '}
                          {details.itemType}
                        </p>
                      )}
                      {details.quantity !== undefined &&
                        details.quantity !== null &&
                        details.quantity !== '' && (
                          <p>
                            <span className="font-semibold">
                              {details.category === 'Machinery rental'
                                ? 'Available machines:'
                                : 'Available quantity:'}
                            </span>{' '}
                            {details.quantity}
                            {details.unit ? ` ${details.unit}` : ''}
                          </p>
                        )}
                      {details.category === 'Machinery rental' && details.duration && (
                        <p>
                          <span className="font-semibold">Rental duration:</span>{' '}
                          {details.duration}{' '}
                          {Number(details.duration) === 1 ? 'day' : 'days'}
                        </p>
                      )}
                      {details.yearsUsed && (
                        <p><span className="font-semibold">Years used:</span> {details.yearsUsed}</p>
                      )}
                      {availability && (
                        <p><span className="font-semibold">Available:</span> {availability}</p>
                      )}
                      {product.serviceDetails?.map(({ label, value }) => (
                        <p key={label}>
                          <span className="font-semibold">{label}:</span> {value}
                        </p>
                      ))}
                    </div>
                    {product.description && (
                      <p className="line-clamp-3 rounded-lg border border-gray-100 bg-gray-50 p-2.5 text-xs text-gray-600">
                        {product.description}
                      </p>
                    )}
                    <button
                      className="mt-auto min-h-11 w-full rounded-lg bg-[#087a31] px-4 text-sm font-bold text-white transition hover:bg-[#066326] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#087a31]"
                      type="button"
                      onClick={() => handleOpenOrderModal(product)}
                    >
                      Order Now
                    </button>
                  </div>
                </article>
              )
            })}
          </div>
        ) : (
          <p className="mt-5 rounded-xl border border-dashed border-[#cbd8ce] bg-white px-5 py-8 text-center text-sm text-[#526057]">
            No products match your search. Try another name or category.
          </p>
        )}
      </section>

      {orderModalProduct && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-[#102016]/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between border-b border-[#edf1ed] pb-4">
              <div>
                <span className="rounded-full bg-[#e8f5e9] px-2.5 py-0.5 text-xs font-semibold text-[#167333]">
                  {orderModalProduct.category}
                </span>
                <h3 className="mt-1 text-xl font-bold text-[#18271e]">
                  Order / Request: {orderModalProduct.name}
                </h3>
                <p className="text-xs text-[#526057]">
                  Provided by: {orderModalProduct.company} · {orderModalProduct.price}
                </p>
              </div>
              <button
                type="button"
                className="text-2xl text-gray-400 hover:text-gray-600"
                onClick={() => setOrderModalProduct(null)}
              >
                ×
              </button>
            </div>

            <form onSubmit={handleOrderSubmit} className="mt-4 space-y-4">
              {orderSubmitError && (
                <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">
                  {orderSubmitError}
                </p>
              )}
              <div>
                <label className="block text-xs font-semibold text-[#344139]">
                  Quantity / Required Units / Days
                </label>
                <input
                  type="number"
                  min="1"
                  required
                  value={orderForm.quantity}
                  onChange={(e) => setOrderForm({ ...orderForm, quantity: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-[#d5dfd7] px-3 py-2 text-sm outline-none focus:border-[#258047]"
                  placeholder="e.g. 1"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#344139]">
                  Required From / Date
                </label>
                <input
                  type="date"
                  required
                  value={orderForm.requiredDate}
                  onChange={(e) => setOrderForm({ ...orderForm, requiredDate: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-[#d5dfd7] px-3 py-2 text-sm outline-none focus:border-[#258047]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#344139]">
                  Delivery / Farm Location
                </label>
                <input
                  type="text"
                  required
                  value={orderForm.location}
                  onChange={(e) => setOrderForm({ ...orderForm, location: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-[#d5dfd7] px-3 py-2 text-sm outline-none focus:border-[#258047]"
                  placeholder="Village, Mandal, District"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#344139]">
                  Special Instructions or Notes (Optional)
                </label>
                <textarea
                  rows="2"
                  value={orderForm.notes}
                  onChange={(e) => setOrderForm({ ...orderForm, notes: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-[#d5dfd7] px-3 py-2 text-sm outline-none focus:border-[#258047]"
                  placeholder="Specific requirements, preferred timings, etc."
                ></textarea>
              </div>

              <div className="flex gap-3 pt-3">
                <button
                  type="button"
                  onClick={() => setOrderModalProduct(null)}
                  className="w-1/2 rounded-lg border border-gray-300 py-2.5 text-sm font-semibold text-gray-700 hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={orderSubmitting}
                  className="w-1/2 rounded-lg bg-[#087a31] py-2.5 text-sm font-semibold text-white hover:bg-[#066326] disabled:opacity-60"
                >
                  {orderSubmitting ? 'Placing Order...' : 'Confirm Order'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {orderSuccessToast && (
        <div className="fixed bottom-6 right-6 z-[90] max-w-md rounded-xl bg-[#087a31] p-4 text-white shadow-xl">
          <div className="flex items-center justify-between gap-4">
            <p className="text-sm font-semibold">✓ {orderSuccessToast}</p>
            {!orderSuccessToast.includes('could not be added to order history') && (
              <a
                className="shrink-0 rounded-lg bg-white/15 px-3 py-2 text-xs font-bold text-white no-underline hover:bg-white/25"
                href="/yourorders"
              >
                Track order
              </a>
            )}
          </div>
        </div>
      )}

      {cropNeedToDelete && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-[#102016]/60 p-4"
          onClick={(event) => {
            if (event.target === event.currentTarget) setCropNeedToDelete(null)
          }}
        >
          <section
            aria-describedby="delete-crop-need-description"
            aria-labelledby="delete-crop-need-title"
            aria-modal="true"
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl"
            role="alertdialog"
          >
            <h2 className="text-xl font-extrabold text-[#18271e]" id="delete-crop-need-title">
              Delete this draft?
            </h2>
            <p className="mt-2 text-sm leading-6 text-[#526057]" id="delete-crop-need-description">
              Delete the draft crop request for “{cropNeedToDelete.crop || cropNeedToDelete.cropName}”? This cannot be undone.
            </p>
            <div className="mt-6 flex justify-end gap-3">
              <button
                autoFocus
                className="min-h-10 rounded-lg border border-[#d5dfd7] px-4 text-sm font-semibold text-[#415047] transition hover:bg-[#f5f8f5]"
                onClick={() => setCropNeedToDelete(null)}
                type="button"
              >
                Cancel
              </button>
              <button
                className="min-h-10 rounded-lg bg-red-700 px-4 text-sm font-bold text-white transition hover:bg-red-800"
                onClick={confirmDeleteCropNeed}
                type="button"
              >
                Delete draft
              </button>
            </div>
          </section>
        </div>
      )}

          {isCropNeedFormOpen && (
            <div className="fixed inset-0 z-[60] flex items-center justify-center bg-[#102016]/60 p-3 sm:p-6">
              <form
                aria-labelledby="crop-need-form-title"
                aria-modal="true"
                className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-white shadow-2xl"
                onSubmit={addCropNeed}
                role="dialog"
              >
                <div className="sticky top-0 z-10 flex items-start justify-between gap-4 border-b border-[#e5ece6] bg-white px-5 py-4 sm:px-7">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-[0.12em] text-[#167333]">
                      Raithanna Farmer Support
                    </p>
                    <h2
                      className="mt-1 text-xl font-extrabold text-[#18271e] sm:text-2xl"
                      id="crop-need-form-title"
                    >
                      {editingCropNeedId ? 'Edit Crop Need' : 'Add Crop Need'}
                    </h2>
                    <p className="mt-1 text-sm text-[#58665c]">
                      Tell us what support you need for your crop.
                    </p>
                  </div>
                  <button
                    aria-label="Close crop need form"
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-2xl text-[#647268] hover:bg-[#f1f5f1]"
                    type="button"
                    onClick={() => setIsCropNeedFormOpen(false)}
                  >
                    ×
                  </button>
                </div>

                <div className="space-y-5 px-5 py-5 sm:px-7">
                  {cropNeedError && (
                    <p
                      className="rounded-lg border border-red-100 bg-red-50 p-3 text-xs text-red-800"
                      role="alert"
                    >
                      {cropNeedError}
                    </p>
                  )}
                  <label
                    className="block text-sm font-bold text-[#29382e]"
                    htmlFor="crop-need-name"
                  >
                    Crop name
                    <div className="relative mt-1.5" ref={cropNeedNameRef}>
                      <input
                        aria-label="Crop name"
                        aria-expanded={isCropNeedOptionsOpen}
                        aria-autocomplete="list"
                        aria-haspopup="listbox"
                        className="min-h-11 w-full rounded-lg border border-[#d5dfd7] px-3 pr-10 font-normal outline-none focus:border-[#258047] focus:ring-2 focus:ring-[#258047]/20"
                        id="crop-need-name"
                        name="cropName"
                        onChange={(event) => {
                          setCropNeedForm((current) => ({
                            ...current,
                            cropName: event.target.value,
                          }))
                          setIsCropNeedOptionsOpen(true)
                        }}
                        onClick={() => setIsCropNeedOptionsOpen(true)}
                        onKeyDown={(event) => {
                          if (event.key === 'Escape') {
                            setIsCropNeedOptionsOpen(false)
                          }
                          if (event.key === 'ArrowDown') {
                            setIsCropNeedOptionsOpen(true)
                          }
                        }}
                        placeholder="Choose or enter a crop name"
                        required
                        value={cropNeedForm.cropName}
                      />
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-[#526057]"
                      >
                        ▾
                      </span>
                      {isCropNeedOptionsOpen && (
                        <div
                          className="absolute left-0 right-0 top-full z-20 mt-1 max-h-60 w-full overflow-y-auto rounded-lg border border-[#d5dfd7] bg-white p-1 shadow-lg"
                          role="listbox"
                          aria-label="Crop names"
                        >
                          {filteredCropNeedNames.map((cropName) => (
                            <button
                              aria-selected={cropNeedForm.cropName === cropName}
                              className="block min-h-9 w-full rounded-md px-3 py-2 text-left text-sm font-normal text-[#344139] hover:bg-[#eff8ef] focus-visible:bg-[#eff8ef] focus-visible:outline-none"
                              key={cropName}
                              role="option"
                              type="button"
                              onClick={() => {
                                setCropNeedForm((current) => ({
                                  ...current,
                                  cropName,
                                }))
                                setIsCropNeedOptionsOpen(false)
                              }}
                            >
                              {cropName}
                            </button>
                          ))}
                          {filteredCropNeedNames.length === 0 && (
                            <p className="px-3 py-2 text-sm text-[#68766c]">
                              No matching crops. Your typed name will be used.
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  </label>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <label className="block text-sm font-bold text-[#29382e]">
                      Land size
                      <div className="relative mt-1.5" ref={landSizeRef}>
                        <input
                          aria-label="Land size"
                          aria-expanded={isLandSizeOptionsOpen}
                          aria-autocomplete="list"
                          aria-haspopup="listbox"
                          className="min-h-11 w-full rounded-lg border border-[#d5dfd7] px-3 pr-10 font-normal outline-none focus:border-[#258047] focus:ring-2 focus:ring-[#258047]/20"
                          name="landSize"
                          onChange={(event) => {
                            setCropNeedForm((current) => ({
                              ...current,
                              landSize: event.target.value,
                            }))
                            setIsLandSizeOptionsOpen(true)
                          }}
                          onFocus={() => setIsLandSizeOptionsOpen(true)}
                          onClick={() => setIsLandSizeOptionsOpen(true)}
                          onKeyDown={(event) => {
                            if (event.key === 'Escape') {
                              setIsLandSizeOptionsOpen(false)
                            }
                          }}
                          placeholder="Choose or enter land size"
                          value={cropNeedForm.landSize}
                        />
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-[#526057]"
                        >
                          ▾
                        </span>
                        {isLandSizeOptionsOpen && (
                          <div
                            className="absolute left-0 right-0 top-full z-20 mt-1 max-h-60 w-full overflow-y-auto rounded-lg border border-[#d5dfd7] bg-white p-1 shadow-lg"
                            role="listbox"
                            aria-label="Land size suggestions"
                          >
                            {landSizeSuggestions
                              .filter((size) =>
                                size
                                  .toLowerCase()
                                  .includes(
                                    cropNeedForm.landSize.trim().toLowerCase(),
                                  ),
                              )
                              .map((size) => (
                                <button
                                  aria-selected={cropNeedForm.landSize === size}
                                  className="block min-h-9 w-full rounded-md px-3 py-2 text-left text-sm font-normal text-[#344139] hover:bg-[#eff8ef] focus-visible:bg-[#eff8ef] focus-visible:outline-none"
                                  key={size}
                                  role="option"
                                  type="button"
                                  onClick={() => {
                                    setCropNeedForm((current) => ({
                                      ...current,
                                      landSize: size,
                                    }))
                                    setIsLandSizeOptionsOpen(false)
                                  }}
                                >
                                  {size}
                                </button>
                              ))}
                          </div>
                        )}
                      </div>
                    </label>
                    <label className="block text-sm font-bold text-[#29382e]">
                      Soil type
                      <div className="relative mt-1.5" ref={soilTypeRef}>
                        <input
                          aria-label="Soil type"
                          aria-expanded={isSoilTypeOptionsOpen}
                          aria-autocomplete="list"
                          aria-haspopup="listbox"
                          className="min-h-11 w-full rounded-lg border border-[#d5dfd7] px-3 pr-10 font-normal outline-none focus:border-[#258047] focus:ring-2 focus:ring-[#258047]/20"
                          name="soil"
                          onChange={(event) => {
                            setCropNeedForm((current) => ({
                              ...current,
                              soil: event.target.value,
                            }))
                            setIsSoilTypeOptionsOpen(true)
                          }}
                          onFocus={() => setIsSoilTypeOptionsOpen(true)}
                          onClick={() => setIsSoilTypeOptionsOpen(true)}
                          onKeyDown={(event) => {
                            if (event.key === 'Escape') {
                              setIsSoilTypeOptionsOpen(false)
                            }
                          }}
                          placeholder="Choose or enter soil type"
                          value={cropNeedForm.soil}
                        />
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-[#526057]"
                        >
                          ▾
                        </span>
                        {isSoilTypeOptionsOpen && (
                          <div
                            className="absolute left-0 right-0 top-full z-20 mt-1 max-h-60 w-full overflow-y-auto rounded-lg border border-[#d5dfd7] bg-white p-1 shadow-lg"
                            role="listbox"
                            aria-label="Soil type suggestions"
                          >
                            {soilTypeSuggestions
                              .filter((soilType) =>
                                soilType
                                  .toLowerCase()
                                  .includes(
                                    cropNeedForm.soil.trim().toLowerCase(),
                                  ),
                              )
                              .map((soilType) => (
                                <button
                                  aria-selected={cropNeedForm.soil === soilType}
                                  className="block min-h-9 w-full rounded-md px-3 py-2 text-left text-sm font-normal text-[#344139] hover:bg-[#eff8ef] focus-visible:bg-[#eff8ef] focus-visible:outline-none"
                                  key={soilType}
                                  role="option"
                                  type="button"
                                  onClick={() => {
                                    setCropNeedForm((current) => ({
                                      ...current,
                                      soil: soilType,
                                    }))
                                    setIsSoilTypeOptionsOpen(false)
                                  }}
                                >
                                  {soilType}
                                </button>
                              ))}
                          </div>
                        )}
                      </div>
                    </label>
                  </div>

                  <fieldset>
                    <legend className="text-sm font-bold text-[#29382e]">
                      Crop stage
                    </legend>
                    <div className="mt-1.5 grid grid-cols-3 gap-2 sm:gap-3">
                      {cropStages.map((stage) => (
                        <label
                          className={`flex min-h-11 cursor-pointer items-center justify-center rounded-lg border px-2 py-2 text-center text-xs font-semibold transition-colors focus-within:ring-2 focus-within:ring-[#258047]/40 sm:text-sm ${
                            cropNeedForm.stage === stage
                              ? 'border-[#258047] bg-[#eff8ef] text-[#167333]'
                              : 'border-[#d5dfd7] bg-white text-[#526057] hover:border-[#8db99a]'
                          }`}
                          key={stage}
                        >
                          <input
                            checked={cropNeedForm.stage === stage}
                            className="sr-only"
                            name="cropStage"
                            onChange={() =>
                              setCropNeedForm((current) => ({
                                ...current,
                                stage,
                              }))
                            }
                            type="radio"
                            value={stage}
                          />
                          {stage}
                        </label>
                      ))}
                    </div>
                  </fieldset>

                  {cropNeedForm.stage && visibleCropNeedQuestions.length > 0 && (
                    <div className="-mt-2 flex justify-end">
                      <label className="inline-flex cursor-pointer items-center gap-2 text-sm font-semibold text-[#29382e]">
                        <input
                          aria-label={`Select all support options for ${cropNeedForm.stage}`}
                          checked={visibleCropNeedQuestions.every(
                            ({ name }) => cropNeedForm.needs[name] === 'Yes',
                          )}
                          className="h-4 w-4 accent-[#087a31]"
                          onChange={(event) => {
                            const answer = event.target.checked ? 'Yes' : 'No'
                            setCropNeedForm((current) => ({
                              ...current,
                              needs: {
                                ...current.needs,
                                ...Object.fromEntries(
                                  visibleCropNeedQuestions.map(({ name }) => [name, answer]),
                                ),
                              },
                            }))
                          }}
                          type="checkbox"
                        />
                        Select all
                      </label>
                    </div>
                  )}

                  <p className="-mt-3 text-xs text-[#68766c]">
                    Check the box if you need the listed support. Leave it
                    unchecked if you do not.
                  </p>
                  <div className="grid grid-cols-1 gap-3">
                    {!cropNeedForm.stage && (
                      <p className="text-sm text-[#68766c]">
                        Select a crop stage to see its support options.
                      </p>
                    )}
                    {visibleCropNeedQuestions.map(({ name, question }) => (
                      <label
                        className="flex flex-col gap-3 rounded-xl border border-[#e1e9e2] bg-[#fbfdfb] p-3 sm:flex-row sm:items-center sm:justify-between sm:gap-5 sm:px-4"
                        key={name}
                      >
                        <span className="text-sm font-semibold text-[#29382e]">
                          {question}
                        </span>
                        <input
                          aria-label={`${question} Yes, I need this`}
                          checked={cropNeedForm.needs[name] === 'Yes'}
                          className="h-4 w-4 shrink-0 accent-[#087a31]"
                          name={`crop-need-${name}`}
                          onChange={(event) =>
                            setCropNeedForm((current) => ({
                              ...current,
                              needs: {
                                ...current.needs,
                                [name]: event.target.checked ? 'Yes' : 'No',
                              },
                            }))
                          }
                          type="checkbox"
                        />
                      </label>
                    ))}
                  </div>
                </div>

                <div className="sticky bottom-0 flex justify-end gap-2 border-t border-[#e5ece6] bg-white px-5 py-4 sm:px-7">
                  <button
                    className="min-h-10 rounded-lg border border-[#d5dfd7] px-4 text-sm font-semibold text-[#415047] hover:bg-[#f5f8f5]"
                    type="button"
                    onClick={() => setIsCropNeedFormOpen(false)}
                  >
                    Cancel
                  </button>
                  <button
                    className="min-h-10 rounded-lg bg-[#087a31] px-5 text-sm font-bold text-white hover:bg-[#066326]"
                    type="submit"
                  >
                    Continue
                  </button>
                </div>
              </form>
            </div>
      )}

    </main>
  )
}

export default FarmerProject