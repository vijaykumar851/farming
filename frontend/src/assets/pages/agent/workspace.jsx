import { useEffect, useMemo, useState } from 'react'
import { memoryStore } from '../../../services/dataStore.js'
import { FlaskConical, MapPin, Search, ShieldCheck, Sprout, SunMedium, Tag, Users, Warehouse } from 'lucide-react'
import AgentSidebar from './sidebar.jsx'
import { getAgentRequests } from './requests.jsx'
import { getCurrentUser, AUTH_CHANGE_EVENT, initAuthSession } from '../../../services/authSession.js'
import {
  agentApi,
  dailyUpdateApi,
  farmVisitApi,
  resolveUploadedFileUrl,
  soilTestingApi,
  userApi,
  vendorServiceApi,
} from '../../../services/api.js'
import { DailyUpdateCard } from '../notifications.jsx'
import DailyReports from './dailyreports.jsx'
import { IrrigationServiceListingCard } from '../vendor/IrrigationServiceListingCard.jsx'
import {
  DAILY_UPDATES_KEY,
  getDailyUpdateItems,
  mergeDailyUpdates,
  sortDailyUpdates,
} from '../../../services/dailyUpdates.js'
import {
  getSubmittedServiceProviderVendors,
  getSubmittedServiceProviderProducts,
  vendorDirectory,
} from './vendormanagement.jsx'
import {
  getAgentVendorProfiles,
  updateAgentVendorStatus,
  VENDOR_PROFILES_UPDATED_EVENT,
} from './vendorProfileStore.js'
import {
  getBusinessListings,
  BUSINESS_LISTING_UPDATED_EVENT,
} from '../../../services/businessListings.js'
import {
  getLabourServices,
  LABOUR_SERVICES_STORAGE_PREFIX,
  LABOUR_SERVICES_UPDATED_EVENT,
} from '../../../services/labourServices.js'
import {
  getFencingServices,
  FENCING_SERVICES_UPDATED_EVENT,
} from '../../../services/fencingServices.js'
import {
  getIrrigationServices,
  IRRIGATION_SERVICES_UPDATED_EVENT,
} from '../../../services/irrigationServices.js'
import farmLabourImage from '../../images/FarmLabour.png'
import machineryImage from '../../images/Agricultural Machinery.png'
import seedImage from '../../images/seeds.png'

const STORAGE_FACILITY_FALLBACK_IMAGE = 'https://images.pexels.com/photos/39432831/pexels-photo-39432831/free-photo-of-industrial-warehouse-storage-racks-in-burlington.jpeg?auto=compress&cs=tinysrgb&w=1200'
const AGRO_INPUT_FALLBACK_IMAGE = 'https://thumb.wikimedia.org/wikipedia/commons/thumb/1/1e/Sulawesi_farmer_rice_agrochemical_2.jpg/960px-Sulawesi_farmer_rice_agrochemical_2.jpg'

function getListingPostedTime(listing) {
  const dateValues = [
    listing?.createdAt,
    listing?.created_at,
    listing?.submittedAt,
    listing?.postedAt,
  ]

  for (const value of dateValues) {
    if (value === undefined || value === null || value === '') continue
    const numericValue = Number(value)
    const timestamp = Number.isFinite(numericValue) && numericValue > 1000000000
      ? numericValue < 1000000000000
        ? numericValue * 1000
        : numericValue
      : Date.parse(value)
    if (Number.isFinite(timestamp)) return timestamp
  }

  for (const id of [listing?.serviceId, listing?.id]) {
    const idTimestamp = String(id || '').match(/(?:^|[-_])(\d{13})(?:[-_]|$)/)
    if (idTimestamp) return Number(idTimestamp[1])
  }
  return 0
}

function PostedByBadge({ sourceLabel }) {
  if (!sourceLabel) return null

  return (
    <span
      className={`inline-flex shrink-0 rounded-full px-2.5 py-1 text-[10px] font-semibold ${
        sourceLabel === 'Farmer'
          ? 'bg-amber-50 text-amber-800'
          : 'bg-sky-50 text-sky-800'
      }`}
    >
      Posted by {sourceLabel}
    </span>
  )
}

function formatListingTime(value) {
  if (!value) return ''

  const [hours, minutes = '0'] = String(value).split(':')
  const hourNumber = Number(hours)
  const minuteNumber = Number(minutes)
  if (!Number.isFinite(hourNumber) || !Number.isFinite(minuteNumber)) return value

  const date = new Date()
  date.setHours(hourNumber, minuteNumber, 0, 0)
  return date.toLocaleTimeString('en-IN', {
    hour: 'numeric',
    minute: '2-digit',
  })
}

function VendorDataMachineryCard({ listing, sourceLabel, footer }) {
  const image = resolveUploadedFileUrl(listing.imageUrl || listing.image) || machineryImage
  const machineName = listing.machineName || listing.name || 'Machinery'
  const machineType = listing.itemType || listing.category || ''
  const priceValue = Number(listing.price)
  const priceUnit = String(listing.priceUnit || 'Day').replace(/^per\s+/i, '').toLowerCase()
  const price =
    listing.price !== undefined &&
    listing.price !== null &&
    listing.price !== '' &&
    Number.isFinite(priceValue)
      ? `₹${priceValue.toLocaleString('en-IN')} per ${priceUnit}`
      : listing.price || 'Contact for pricing'
  const quantity = listing.quantity ?? listing.availableMachines
  const availability = [
    listing.availableFrom && formatListingTime(listing.availableFrom),
    listing.availableTo && formatListingTime(listing.availableTo),
  ].filter(Boolean).join(' - ')

  return (
    <article className="flex h-full flex-col overflow-hidden rounded-2xl border border-[#dce7df] bg-white shadow-[0_3px_12px_rgba(27,72,43,0.05)]">
      <div className="relative h-44 bg-[#f3f7f3]">
        <img
          alt={machineName}
          className="h-full w-full object-cover"
          loading="lazy"
          onError={(event) => {
            event.currentTarget.onerror = null
            event.currentTarget.src = machineryImage
          }}
          src={image}
        />
        <span className="absolute right-3 top-3">
          <PostedByBadge sourceLabel={sourceLabel} />
        </span>
      </div>
      <div className="flex grow flex-col gap-3 p-4">
        <div>
          <h3 className="text-base font-bold leading-snug text-[#18271e]">{machineName}</h3>
          {listing.company && (
            <p className="mt-1 text-sm text-[#526057]">{listing.company}</p>
          )}
        </div>
        <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-100 bg-emerald-50/70 p-3">
          <div>
            <span className="block text-xs text-gray-500">Price</span>
            <span className="text-base font-extrabold text-emerald-900">{price}</span>
          </div>
          {listing.condition && (
            <span className="rounded-md border border-emerald-200 bg-white px-2 py-1 text-xs font-semibold text-emerald-800">
              {listing.condition}
            </span>
          )}
        </div>
        <div className="space-y-1 text-xs text-[#526057]">
          <p><span className="font-semibold">Location:</span> {listing.location || 'Location not provided'}</p>
          {machineType && (
            <p><span className="font-semibold">Machine type:</span> {machineType}</p>
          )}
          {quantity !== undefined && quantity !== null && quantity !== '' && (
            <p><span className="font-semibold">Available machines:</span> {quantity}</p>
          )}
          {listing.duration && (
            <p>
              <span className="font-semibold">Rental duration:</span>{' '}
              {listing.duration} {Number(listing.duration) === 1 ? 'day' : 'days'}
            </p>
          )}
          {listing.yearsUsed && (
            <p><span className="font-semibold">Years used:</span> {listing.yearsUsed}</p>
          )}
          {availability && (
            <p><span className="font-semibold">Available:</span> {availability}</p>
          )}
        </div>
        {listing.description && (
          <p className="line-clamp-3 rounded-lg border border-gray-100 bg-gray-50 p-2.5 text-xs text-gray-600">
            {listing.description}
          </p>
        )}
        {footer}
      </div>
    </article>
  )
}

function AgentFencingListingCard({ item, footer, sourceLabel }) {
  const image = resolveUploadedFileUrl(item.imageUrl)
  const materialSpecs = item.materialSpecs || [
    item.wireGauge,
    item.postType,
    item.postSpacing,
    item.coatingType,
    item.solarSpecs && `Solar: ${item.solarSpecs}`,
  ].filter(Boolean).join(', ')
  const price = item.priceOrQuotation ||
    (item.price !== undefined && item.price !== ''
      ? `₹${Number(item.price).toLocaleString('en-IN')} / ${item.priceUnit || 'Running Ft'}`
      : 'Quote on request')

  return (
    <div className="flex h-full flex-col justify-between overflow-hidden rounded-2xl border border-[#e0ece2] bg-white shadow-xs transition-all hover:shadow-md">
      <div>
        <div className="relative h-44 w-full overflow-hidden bg-slate-100">
          {image && (
            <img
              alt={item.serviceName || 'Fencing service'}
              className="h-full w-full object-cover"
              onError={(event) => {
                event.currentTarget.hidden = true
              }}
              src={image}
            />
          )}
          {sourceLabel && (
            <div className="absolute right-2.5 top-2.5">
              <PostedByBadge sourceLabel={sourceLabel} />
            </div>
          )}
        </div>

        <div className="space-y-3 p-4">
          <div>
            <h2 className="break-words text-base font-bold leading-snug text-gray-900">
              {item.serviceName || 'Fencing service'}
            </h2>
            <p className="mt-1 text-xs text-gray-500">
              {item.fencingType || item.serviceType || 'Fencing'} · Fencing &amp; Boundary Solutions
            </p>
          </div>

          <div className="rounded-xl border border-emerald-100 bg-emerald-50/70 p-3">
            <span className="block text-xs text-gray-500">Pricing Basis</span>
            <span className="block whitespace-normal break-words text-base font-extrabold text-emerald-900">
              {price}
            </span>
          </div>

          {materialSpecs && (
            <p className="break-words text-xs text-gray-600">
              <strong>Specs:</strong> {materialSpecs}
            </p>
          )}
          <div className="space-y-1 text-xs text-gray-600">
            {item.postType && (
              <p className="break-words"><strong>Poles:</strong> {item.postType}</p>
            )}
            <p className="flex items-start gap-1">
              <MapPin aria-hidden="true" className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
              <span className="break-words">
                Coverage: {item.serviceCoverage || item.location || 'Location not provided'}
              </span>
            </p>
            {item.installationTurnaround && (
              <p className="break-words"><strong>Turnaround:</strong> {item.installationTurnaround}</p>
            )}
            {item.warrantyPeriod && (
              <p className="flex items-start gap-1">
                <ShieldCheck aria-hidden="true" className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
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
    </div>
  )
}

function formatLabourWage(value) {
  if (value === undefined || value === null || value === '') return 'Contact for wage'
  const amount = Number(value)
  return Number.isFinite(amount) ? `₹${amount.toLocaleString('en-IN')}` : String(value)
}

function AgentLabourListingCard({ item, footer, sourceLabel }) {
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
    <div className="flex h-full flex-col justify-between overflow-hidden rounded-2xl border border-[#e0ece2] bg-white shadow-xs transition-all hover:shadow-md">
      <div>
        <div className="relative h-44 w-full overflow-hidden bg-slate-100">
          <img
            alt={item.serviceName || 'Farm labour team'}
            className="h-full w-full object-cover"
            onError={(event) => {
              event.currentTarget.onerror = null
              event.currentTarget.src = farmLabourImage
            }}
            src={image}
          />
          {sourceLabel && (
            <div className="absolute right-2.5 top-2.5">
              <PostedByBadge sourceLabel={sourceLabel} />
            </div>
          )}
        </div>

        <div className="space-y-3 p-4">
          <div>
            <h2 className="break-words text-base font-bold leading-snug text-gray-900">
              {item.serviceName || 'Farm labour team'}
            </h2>
            <p className="mt-1 text-xs text-gray-500">Farm Labour &amp; Manpower Providers</p>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-900">
              {item.serviceType || 'Farm Labour'}
            </span>
            <span className="flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-800">
              <Users aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
              {totalWorkers} Total Workers
            </span>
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
                  <h3 className="text-sm font-bold text-emerald-900">{worker.label}</h3>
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
            <p className="break-words text-xs text-gray-600">
              <strong>Specialisation:</strong> {item.workSpecialisation}
            </p>
          )}
          <div className="space-y-1 text-xs text-gray-600">
            <p className="flex items-start gap-1">
              <MapPin aria-hidden="true" className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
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
    </div>
  )
}

function AgentStorageListingCard({ item, footer, sourceLabel }) {
  const image = resolveUploadedFileUrl(item.imageUrl || item.image) || STORAGE_FACILITY_FALLBACK_IMAGE
  const rentalPrice = item.rentalPrice ?? item.basePrice
  const hasRentalPrice =
    rentalPrice !== undefined &&
    rentalPrice !== null &&
    rentalPrice !== '' &&
    Number.isFinite(Number(rentalPrice))
  const price = item.priceOrQuotation ||
    (hasRentalPrice
      ? `₹${Number(rentalPrice).toLocaleString('en-IN')} / ${item.weightUnit || 'Per Bag'} / ${item.rentalDuration || 'Per Month'}`
      : 'Quote on request')

  return (
    <div className="flex h-full flex-col justify-between overflow-hidden rounded-2xl border border-[#e0ece2] bg-white shadow-xs transition-all hover:shadow-md">
      <div>
        <div className="relative h-44 w-full overflow-hidden bg-emerald-50">
          {image ? (
            <img
              alt={item.serviceName || 'Storage facility'}
              className="h-full w-full object-cover"
              onError={(event) => {
                event.currentTarget.hidden = true
              }}
              src={image}
            />
          ) : (
            <div className="flex h-full items-center justify-center bg-gradient-to-br from-emerald-50 to-green-100">
              <Warehouse aria-hidden="true" className="h-16 w-16 text-emerald-700/50" />
            </div>
          )}
          {sourceLabel && (
            <div className="absolute right-2.5 top-2.5">
              <PostedByBadge sourceLabel={sourceLabel} />
            </div>
          )}
        </div>

        <div className="space-y-3 p-4">
          <h2 className="break-words text-base font-bold leading-snug text-gray-900">
            {item.serviceName || 'Storage facility'}
          </h2>
          <p className="-mt-2 text-xs text-gray-500">Storage Providers</p>

          <div className="rounded-xl border border-emerald-100 bg-emerald-50/70 p-3">
            <span className="block text-xs text-gray-500">Storage Rent</span>
            <span className="block whitespace-normal break-words text-base font-extrabold text-emerald-900">
              {price}
            </span>
          </div>

          <div className="space-y-1 text-xs text-gray-600">
            {item.storageType && (
              <p className="break-words"><strong>Storage Facility:</strong> {item.storageType}</p>
            )}
            {item.storageCapacity && (
              <p className="break-words"><strong>Capacity:</strong> {item.storageCapacity}</p>
            )}
            {item.buyerTargetCrops && (
              <p className="break-words"><strong>Suitable Crops:</strong> {item.buyerTargetCrops}</p>
            )}
            {item.availableCapacity && (
              <p className="break-words"><strong>Available Capacity:</strong> {item.availableCapacity}</p>
            )}
            <p className="flex items-start gap-1">
              <MapPin aria-hidden="true" className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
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
    </div>
  )
}

function AgentAgroInputListingCard({ item, footer, sourceLabel }) {
  const savedImage = resolveUploadedFileUrl(item.imageUrl)
  const isDefaultSeedImage =
    !savedImage ||
    savedImage === seedImage ||
    savedImage.endsWith('/seeds.png') ||
    savedImage.includes('/assets/images/seeds.png')
  const image = isDefaultSeedImage ? AGRO_INPUT_FALLBACK_IMAGE : savedImage
  const category = item.productCategory || item.mainCategory || 'Agro input'
  const normalizedCategory = `${item.mainCategory || ''} ${category}`.toLowerCase()
  const isPesticide = /pesticide|insecticide|fungicide|herbicide|weedicides?/.test(normalizedCategory)
  const isFertilizer = /fertiliz|nutrient|manure/.test(normalizedCategory)
  const detail = isPesticide
    ? [
        ['Target pest', item.problemPestAddressed],
        ['Active ingredient', item.activeIngredient],
        ['Dosage per acre', item.dosagePerAcre],
      ].find(([, value]) => value)
    : isFertilizer
      ? [
          ['NPK composition', item.npkRatio],
          ['Target deficiency', item.targetDeficiency],
          ['Fertilizer form', item.fertilizerForm],
        ].find(([, value]) => value)
      : [
          ['Crop suitability', item.cropSuitability],
          ['Seed variety', item.seedVariety],
          ['Germination rate', item.germinationRate],
        ].find(([, value]) => value)
  const importantDetail = detail || ['Product category', category]
  const price = item.priceOrQuotation ||
    (item.price !== undefined && item.price !== null && item.price !== ''
      ? `₹${Number(item.price).toLocaleString('en-IN')} / ${item.unit || 'bag'}`
      : 'Contact for pricing')
  const quantity = item.quantityAvailable ?? item.quantity
  const hasQuantity = quantity !== undefined && quantity !== null && quantity !== ''

  return (
    <div className="flex h-full flex-col justify-between overflow-hidden rounded-2xl border border-[#e0ece2] bg-white shadow-xs transition-all hover:shadow-md">
      <div>
        <div className="relative h-44 w-full overflow-hidden bg-slate-100">
          <img
            alt={item.productName || 'Agro-input product'}
            className="h-full w-full object-cover"
            onError={(event) => {
              event.currentTarget.onerror = null
              event.currentTarget.src = seedImage
            }}
            src={image}
          />
          {sourceLabel && (
            <div className="absolute right-2.5 top-2.5">
              <PostedByBadge sourceLabel={sourceLabel} />
            </div>
          )}
        </div>

        <div className="space-y-3 p-4">
          <h2 className="break-words text-base font-bold leading-snug text-gray-900">
            {item.productName || item.serviceName || 'Agro-input product'}
          </h2>
          <p className="-mt-2 text-xs text-gray-500">{category}</p>
          {(item.location || item.mandal) && (
            <p className="flex items-center gap-1 text-xs text-gray-500">
              <MapPin aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
              <span className="break-words">{item.location || item.mandal}</span>
            </p>
          )}
          <div className="rounded-xl border border-emerald-100 bg-emerald-50/70 p-3">
            <div className="flex items-center justify-between gap-3">
              <div>
                <span className="block text-xs text-gray-500">Selling Price</span>
                <span className="block whitespace-normal break-words text-base font-extrabold text-emerald-900">
                  {price}
                </span>
              </div>
              {hasQuantity && (
                <div className="text-right">
                  <span className="block text-xs text-gray-500">Available Qty</span>
                  <span className="block whitespace-normal break-words text-sm font-bold text-gray-900">
                    {Number(quantity) > 0 ? `${quantity} ${item.unit || 'units'}` : 'Out of Stock'}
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
          <div className={`flex items-start gap-2 rounded-lg border px-2.5 py-2 text-[11px] ${
            isPesticide
              ? 'border-purple-100 bg-purple-50/80 text-purple-900'
              : isFertilizer
                ? 'border-amber-200 bg-amber-50/80 text-amber-900'
                : 'border-emerald-100 bg-emerald-50/80 text-emerald-900'
          }`}>
            {isPesticide ? (
              <ShieldCheck aria-hidden="true" className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            ) : isFertilizer ? (
              <FlaskConical aria-hidden="true" className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            ) : (
              <Sprout aria-hidden="true" className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            )}
            <span className="break-words"><strong>{importantDetail[0]}:</strong> {importantDetail[1]}</span>
          </div>
          {item.packSize && (
            <p className="flex items-start gap-1 text-xs text-gray-600">
              <Tag aria-hidden="true" className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
              <span><strong>Pack Size:</strong> {item.packSize}</span>
            </p>
          )}
          {item.description && (
            <p className="whitespace-pre-wrap break-words rounded-lg border border-gray-100 bg-gray-50 p-2.5 text-xs text-gray-600">
              {item.description}
            </p>
          )}
        </div>
      </div>
      {footer}
    </div>
  )
}

export function AgentHeader({ title, subtitle, search, onSearch }) {
  return (
    <header className="mb-6 flex flex-wrap items-center justify-between gap-4">
      <div>
        <h1 className="text-2xl font-bold text-[#19364a]">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-[#718074]">{subtitle}</p>}
      </div>
      <div className="flex items-center gap-3">
        {onSearch && (
          <label className="relative hidden w-72 sm:block">
            <Search className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
            <input
              aria-label={`Search ${title}`}
              className="w-full rounded-xl border border-gray-200 bg-gray-50 py-3 pl-11 pr-4 text-sm outline-none focus:border-green-600 focus:ring-4 focus:ring-green-50"
              onChange={(event) => onSearch(event.target.value)}
              placeholder={`Search ${title.toLowerCase()}...`}
              type="search"
              value={search}
            />
          </label>
        )}
      </div>
    </header>
  )
}

export function AgentWorkspace({ title, subtitle, children, search, onSearch }) {
  return (
    <div className="min-h-[calc(100vh-76px)] bg-[#f6f8f6] max-[760px]:min-h-[calc(100vh-110px)]">
      <AgentSidebar />
      <main className="ml-[288px] min-h-[calc(100vh-76px)] px-4 py-6 sm:px-6 lg:px-8 max-[520px]:ml-[184px] max-[760px]:ml-[288px]">
        <div className="mx-auto max-w-[1180px]">
          <AgentHeader title={title} subtitle={subtitle} search={search} onSearch={onSearch} />
          {children}
        </div>
      </main>
    </div>
  )
}

function readKey(key, fallback = []) {
  try {
    const parsed = JSON.parse(memoryStore.getItem(key) || 'null')
    return Array.isArray(parsed) ? parsed : fallback
  } catch {
    return fallback
  }
}

function formatProfileDate(value) {
  if (!value) return 'Not provided'
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? 'Not provided'
    : date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
}

export function FarmerProfilesPage() {
  const [query, setQuery] = useState('')
  const [currentUser, setCurrentUser] = useState(() => getCurrentUser())
  const [farmerProfiles, setFarmerProfiles] = useState([])
  const [requests, setRequests] = useState(() => getAgentRequests(currentUser?.id))
  const [selectedFarmer, setSelectedFarmer] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let isMounted = true

    function loadData(user) {
      const activeUser = user || getCurrentUser()
      if (activeUser) setCurrentUser(activeUser)
      const agentId = activeUser?.id ? String(activeUser.id) : ''
      const mobile = activeUser?.mobile || ''
      const name = activeUser?.fullName || activeUser?.name || ''

      // Fetch official farmer profiles from backend
      agentApi
        .getFarmerProfiles()
        .then((res) => {
          if (!isMounted) return
          let data = []
          if (res && res.success && Array.isArray(res.data)) {
            data = res.data
          } else if (Array.isArray(res)) {
            data = res
          } else if (res && Array.isArray(res.data)) {
            data = res.data
          }
          setFarmerProfiles(data)
          setError('')
        })
        .catch((err) => {
          if (!isMounted) return
          console.warn('Unable to load farmer profiles from backend', err)
          setError('Unable to load farmer profiles from the server. Please check your connection.')
        })
        .finally(() => {
          if (isMounted) setLoading(false)
        })

      // Fetch requests for request count linking
      agentApi
        .getRequests(agentId, mobile, name)
        .then((res) => {
          if (!isMounted) return
          if (res && res.success && Array.isArray(res.data)) {
            setRequests(res.data)
          }
        })
        .catch(() => {
          if (isMounted) setRequests(getAgentRequests(agentId))
        })
    }

    loadData()
    initAuthSession().then((u) => {
      if (u) loadData(u)
    })

    function handleAuthChange(event) {
      loadData(event.detail)
    }

    function syncRequests() {
      const activeUser = getCurrentUser()
      const fallback = getAgentRequests(activeUser?.id)
      if (fallback && fallback.length > 0) {
        setRequests(fallback)
      }
    }

    window.addEventListener(AUTH_CHANGE_EVENT, handleAuthChange)
    window.addEventListener('raithanna-agent-requests-updated', syncRequests)
    const interval = setInterval(() => loadData(), 4000)
    window.addEventListener('focus', () => loadData())
    return () => {
      isMounted = false
      clearInterval(interval)
      window.removeEventListener(AUTH_CHANGE_EVENT, handleAuthChange)
      window.removeEventListener('raithanna-agent-requests-updated', syncRequests)
      window.removeEventListener('focus', () => loadData())
    }
  }, [])

  const profiles = useMemo(() => {
    if (farmerProfiles.length > 0) {
      return farmerProfiles.map((p) => {
        const farmerName = p.farmer || p.farmerName || p.name || 'Farmer'
        const reqCount = p.requestsCount ?? (Array.isArray(requests) ? requests.filter((r) => (r.farmer || r.farmerName) === farmerName).length : 0)
        return {
          id: p.id || p.userId || `${farmerName}-${p.phone || p.mobile || ''}`,
          farmer: farmerName,
          email: p.email || '',
          location: p.location || [p.village, p.mandal, p.district].filter(Boolean).join(', ') || 'Location not provided',
          state: p.state || '',
          district: p.district || '',
          mandal: p.mandal || '',
          village: p.village || '',
          activeCrop: p.activeCrop || p.crop || p.primaryCrop || 'Not specified',
          farmSize: p.farmSize || 'Not specified',
          soil: p.soil || '',
          stage: p.stage || '',
          phone: p.phone || p.mobile || 'Pending',
          createdAt: p.createdAt || '',
          role: p.role || 'Farmer',
          requestsCount: reqCount,
        }
      })
    }

    // Fallback if profiles endpoint is empty but requests exist
    const unique = new Map()
    if (Array.isArray(requests)) {
      requests.forEach((request) => {
        const farmerName = request.farmer || request.farmerName || 'Farmer'
        const key = `${farmerName}-${request.phone || request.farmerPhone || ''}`
        if (!unique.has(key)) {
          unique.set(key, {
            id: key,
            farmer: farmerName,
            email: request.email || '',
            location: request.location || 'Location not provided',
            state: request.state || '',
            district: request.district || '',
            mandal: request.mandal || '',
            village: request.village || '',
            activeCrop: request.activeCrop || request.crop || 'Not specified',
            farmSize: request.farmSize || request.landArea || 'Not specified',
            soil: request.soil || '',
            stage: request.stage || '',
            phone: request.phone || request.farmerPhone || 'Pending',
            createdAt: request.createdAt || '',
            role: 'Farmer',
            requestsCount: requests.filter((r) => (r.farmer || r.farmerName) === farmerName).length,
          })
        }
      })
    }
    return Array.from(unique.values())
  }, [farmerProfiles, requests])

  const filtered = profiles.filter((item) =>
    `${item.farmer || ''} ${item.email || ''} ${item.location || ''} ${item.activeCrop || ''} ${item.phone || ''}`.toLowerCase().includes((query || '').toLowerCase()),
  )

  return (
    <AgentWorkspace title="Farmer Profiles" subtitle="Farmer records and recent agricultural activity." search={query} onSearch={setQuery}>
      {loading && profiles.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-gray-200 bg-white p-12 text-center shadow-sm">
          <div className="h-9 w-9 animate-spin rounded-full border-4 border-green-600 border-t-transparent" />
          <p className="mt-3 text-sm font-medium text-gray-600">Loading farmer profiles from database...</p>
        </div>
      ) : error && profiles.length === 0 ? (
        <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-700" role="alert">
          <p className="font-semibold">Unable to fetch records</p>
          <p className="mt-1">{error}</p>
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-gray-300 bg-white p-12 text-center shadow-sm">
          <p className="text-base font-semibold text-gray-800">No farmer profiles found</p>
          <p className="mt-1 text-sm text-gray-500">
            {query ? 'No farmer profiles match your search filter.' : 'Registered farmers and their submitted crop needs or produce listings will appear here automatically.'}
          </p>
        </div>
      ) : (
        <section className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
          <div className="flex items-center justify-between border-b border-gray-100 px-5 py-4">
            <h2 className="font-semibold text-gray-900">Registered Farmers</h2>
            <span className="text-xs text-gray-500">{filtered.length} farmers</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1050px] text-left">
              <thead className="bg-gray-50 text-[11px] font-semibold uppercase tracking-wide text-gray-500">
                <tr>
                  <th className="px-5 py-3">Farmer</th>
                  <th className="px-5 py-3">Location</th>
                  <th className="px-5 py-3">Active Crop</th>
                  <th className="px-5 py-3">Phone</th>
                  <th className="px-5 py-3">Joined</th>
                  <th className="px-5 py-3">Requests / Needs</th>
                  <th className="px-5 py-3">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((farmer) => (
                  <tr className="border-t border-gray-100" key={farmer.id || farmer.farmer}>
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-3">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-green-100 font-semibold text-green-800">
                          {(farmer.farmer || 'Farmer').charAt(0).toUpperCase()}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-gray-900">{farmer.farmer || 'Farmer'}</p>
                          <p className="truncate text-xs text-gray-500">{farmer.email || farmer.role || 'Farmer profile'}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-5 py-3 text-sm text-gray-600">{farmer.location}</td>
                    <td className="px-5 py-3 text-sm text-gray-600">
                      <span className="block">{farmer.activeCrop}</span>
                      {farmer.farmSize && farmer.farmSize.trim().toLowerCase() !== 'not specified' && (
                        <span className="text-xs text-gray-500">Farm size: {farmer.farmSize}</span>
                      )}
                    </td>
                    <td className="px-5 py-3 text-sm text-gray-600">{farmer.phone}</td>
                    <td className="px-5 py-3 text-sm text-gray-500">{formatProfileDate(farmer.createdAt)}</td>
                    <td className="px-5 py-3 text-sm text-gray-600">{farmer.requestsCount ?? 0}</td>
                    <td className="px-5 py-3">
                      <button
                        className="inline-flex whitespace-nowrap rounded-lg border border-gray-200 px-3 py-2 text-xs font-medium text-gray-700 hover:bg-gray-50"
                        onClick={() => setSelectedFarmer(farmer)}
                        type="button"
                      >
                        View profile
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
      {selectedFarmer && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/50 p-4"
          onClick={() => setSelectedFarmer(null)}
        >
          <section
            aria-labelledby="farmer-profile-title"
            aria-modal="true"
            className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl"
            onClick={(event) => event.stopPropagation()}
            role="dialog"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-xl font-bold text-gray-900" id="farmer-profile-title">
                  {selectedFarmer.farmer}
                </h2>
                <p className="mt-1 text-sm text-gray-500">{selectedFarmer.role} profile</p>
              </div>
              <button
                aria-label="Close farmer profile"
                className="text-2xl leading-none text-gray-400 hover:text-gray-700"
                onClick={() => setSelectedFarmer(null)}
                type="button"
              >
                ×
              </button>
            </div>
            <dl className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
              {[
                ['Phone', selectedFarmer.phone],
                ['Email', selectedFarmer.email],
                ['Village', selectedFarmer.village],
                ['Mandal', selectedFarmer.mandal],
                ['District', selectedFarmer.district],
                ['State', selectedFarmer.state],
                ['Location', selectedFarmer.location],
                ['Active Crop', selectedFarmer.activeCrop],
                ['Farm Size', selectedFarmer.farmSize],
                ['Soil Type', selectedFarmer.soil],
                ['Crop Stage', selectedFarmer.stage],
                ['Requests / Needs', selectedFarmer.requestsCount],
                ['Joined', formatProfileDate(selectedFarmer.createdAt)],
              ]
                .filter(([, value]) => value !== '' && value !== null && value !== undefined)
                .map(([label, value]) => (
                  <div className="min-w-0 rounded-lg bg-gray-50 p-3" key={label}>
                    <dt className="text-xs font-medium text-gray-500">{label}</dt>
                    <dd className="mt-1 break-words text-sm font-medium text-gray-900">{value}</dd>
                  </div>
                ))}
            </dl>
          </section>
        </div>
      )}
    </AgentWorkspace>
  )
}

function vendorProfileId(vendor) {
  const identity = vendor.email || vendor.phone || vendor.name || 'unknown'
  return `vendor-${String(identity).trim().toLowerCase()}`
}

function getVendorProfiles() {
  const registeredProfiles = getAgentVendorProfiles()
  const products = getSubmittedServiceProviderProducts()
  const submittedProfiles = getSubmittedServiceProviderVendors(products).map((vendor) => ({
    ...vendor,
    id: vendorProfileId(vendor),
    businessName: vendor.name,
    status: 'Pending',
    source: 'product-submission',
  }))
  const catalogProfiles = vendorDirectory.map((vendor) => ({
    ...vendor,
    id: vendorProfileId(vendor),
    businessName: vendor.name,
    status: vendor.status || (vendor.verified ? 'Active' : 'Pending'),
    source: 'directory',
  }))
  const profilesById = new Map()
  ;[...catalogProfiles, ...submittedProfiles, ...registeredProfiles].forEach((vendor) => {
    const existing = profilesById.get(vendor.id)
    profilesById.set(vendor.id, { ...existing, ...vendor })
  })
  return Array.from(profilesById.values())
}

function VendorProfileCard({ vendor, showActions = false, onView, onStatus }) {
  const listingCount = vendor.products?.length ||
    (vendor.offerings || vendor.machines || []).length
  const statusStyles = {
    Active: 'bg-green-100 text-green-700',
    Pending: 'bg-amber-100 text-amber-700',
    Rejected: 'bg-gray-100 text-gray-700',
    Blocked: 'bg-red-100 text-red-700',
  }

  return (
    <article className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
      <div className="flex items-center gap-3">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-amber-100 text-lg font-bold text-amber-800">
          {(vendor.name || 'Vendor').charAt(0).toUpperCase()}
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="truncate font-bold text-gray-900">{vendor.name || 'Vendor'}</h2>
          <p className="mt-1 truncate text-xs text-gray-500">{vendor.location || 'Location not provided'}</p>
        </div>
        <span className={`shrink-0 rounded-full px-2 py-1 text-[10px] font-bold ${statusStyles[vendor.status] || statusStyles.Pending}`}>
          {vendor.status || 'Pending'}
        </span>
      </div>
      <dl className="mt-4 grid grid-cols-2 gap-3 text-xs">
        <div><dt className="text-gray-500">Primary service</dt><dd className="mt-1 font-semibold">{vendor.categories?.join(', ') || 'General services'}</dd></div>
        <div><dt className="text-gray-500">Availability</dt><dd className="mt-1 font-semibold">{vendor.availability || 'Pending approval'}</dd></div>
        <div><dt className="text-gray-500">Phone</dt><dd className="mt-1 font-semibold">{vendor.phone || 'Not provided'}</dd></div>
        <div><dt className="text-gray-500">Listings</dt><dd className="mt-1 font-semibold">{listingCount}</dd></div>
        <div><dt className="text-gray-500">Rating</dt><dd className="mt-1 font-semibold">{vendor.rating || 'New'}</dd></div>
        <div><dt className="text-gray-500">Email</dt><dd className="mt-1 truncate font-semibold">{vendor.email || 'Not provided'}</dd></div>
      </dl>
      <div className="mt-4 flex flex-wrap gap-2">
        <button className="rounded-lg border border-gray-200 px-3 py-2 text-xs font-medium text-gray-700 hover:bg-gray-50" onClick={() => onView?.(vendor)} type="button">View</button>
        {showActions && vendor.status === 'Pending' && (
          <>
            <button className="rounded-lg bg-green-600 px-3 py-2 text-xs font-medium text-white hover:bg-green-700" onClick={() => onStatus(vendor, 'Active')} type="button">Approve</button>
            <button className="rounded-lg border border-red-200 px-3 py-2 text-xs font-medium text-red-600 hover:bg-red-50" onClick={() => onStatus(vendor, 'Rejected')} type="button">Reject</button>
          </>
        )}
        {showActions && vendor.status === 'Active' && (
          <button className="rounded-lg border border-red-200 px-3 py-2 text-xs font-medium text-red-600 hover:bg-red-50" onClick={() => onStatus(vendor, 'Blocked')} type="button">Block</button>
        )}
        {showActions && vendor.status === 'Blocked' && (
          <button className="rounded-lg border border-green-200 px-3 py-2 text-xs font-medium text-green-700 hover:bg-green-50" onClick={() => onStatus(vendor, 'Active')} type="button">Unblock</button>
        )}
      </div>
    </article>
  )
}

function getPrimaryVendorType(vendor) {
  if (vendor.categories?.includes(vendor.vendorType)) return vendor.vendorType
  return vendor.categories?.[0] || vendor.vendorType || 'Not provided'
}

function getAdditionalVendorTypes(vendor) {
  const primaryType = getPrimaryVendorType(vendor)
  return [...new Set((vendor.categories || []).filter((type) => type && type !== primaryType))]
}

function VendorDetailsDialog({ vendor, onClose }) {
  if (!vendor) return null
  const isApproved = vendor.status === 'Active' || vendor.status === 'Blocked'
  const fields = vendor.registrationFields || [
    ['Primary Vendor Type', getPrimaryVendorType(vendor)],
    ['Additional Vendor Types', getAdditionalVendorTypes(vendor).join(', ') || 'None'],
    ['Full Name', vendor.name || 'Not provided'],
    ['Role', vendor.role || 'Vendor'],
    ['Mobile', vendor.phone || 'Not provided'],
    ['Email', vendor.email || 'Not provided'],
    ['State', vendor.state || 'Not provided'],
    ['District', vendor.district || 'Not provided'],
    ['Mandal', vendor.mandal || 'Not provided'],
    ['Village', vendor.village || 'Not provided'],
    ['Registration Date', vendor.registrationDate || 'Not provided'],
  ]
  const additionalFields = [
    ['Business Name', vendor.businessName || vendor.name],
    ['Service Area', vendor.serviceArea || vendor.location || 'Not provided'],
    ['Availability', vendor.availability || 'Pending approval'],
    ['Products and Services', [...(vendor.offerings || []), ...(vendor.machines || [])].join(', ') || 'Not provided'],
    ['Experience', vendor.experience || 'Not provided'],
  ]

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/50 p-4" onClick={onClose}>
      <section aria-labelledby="vendor-details-title" aria-modal="true" className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl" onClick={(event) => event.stopPropagation()} role="dialog">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-gray-900" id="vendor-details-title">{isApproved ? vendor.businessName || vendor.name : vendor.name}</h2>
            <p className="mt-1 text-sm text-gray-500">{vendor.name} · {vendor.status}</p>
          </div>
          <button aria-label="Close vendor details" className="text-2xl leading-none text-gray-400 hover:text-gray-700" onClick={onClose} type="button">×</button>
        </div>
        <h3 className="mt-6 text-sm font-bold uppercase tracking-wide text-gray-500">Registration details</h3>
        <dl className="mt-3 grid grid-cols-1 gap-2">
          {fields.map(([label, value]) => (
            <div className="flex flex-col gap-1 rounded-xl border border-gray-100 px-4 py-3" key={label}>
              <dt className="text-xs text-gray-500">{label}</dt>
              <dd className="break-words text-sm font-medium text-gray-900">{value || 'Not provided'}</dd>
            </div>
          ))}
        </dl>
        {isApproved && (
          <>
            <h3 className="mt-6 text-sm font-bold uppercase tracking-wide text-gray-500">Business details</h3>
            <dl className="mt-3 grid grid-cols-1 gap-2">
              {additionalFields.map(([label, value]) => (
                <div className="flex flex-col gap-1 rounded-xl border border-gray-100 px-4 py-3" key={label}>
                  <dt className="text-xs text-gray-500">{label}</dt>
                  <dd className="break-words text-sm font-medium text-gray-900">{value || 'Not provided'}</dd>
                </div>
              ))}
            </dl>
          </>
        )}
        <button className="mt-6 w-full rounded-xl bg-green-700 py-3 text-sm font-semibold text-white hover:bg-green-800" onClick={onClose} type="button">Close details</button>
      </section>
    </div>
  )
}

export function VendorProfilePage() {
  const [query, setQuery] = useState('')
  const [vendors, setVendors] = useState(getVendorProfiles)
  const [selectedVendor, setSelectedVendor] = useState(null)
  const [pendingAction, setPendingAction] = useState(null)
  const [statusError, setStatusError] = useState('')

  useEffect(() => {
    let active = true

    const refresh = () => setVendors(getVendorProfiles())

    const syncBackendVendors = async () => {
      try {
        const response = await userApi.getAllUsers()
        const users = Array.isArray(response?.data) ? response.data : []
        const backendProfiles = users
          .filter((user) => String(user.role || '').toLowerCase() === 'vendor')
          .map((user) => {
            const types = (Array.isArray(user.vendorTypes)
              ? user.vendorTypes
              : String(user.vendorTypes || '').split(',')
            )
              .map((type) => String(type).trim())
              .filter(Boolean)
            const primaryType = String(user.vendorType || types[0] || '').trim()
            const additionalTypes = [...new Set(types.filter((type) => type !== primaryType))]
            const identity = (user.email || user.mobile || user.fullName || 'vendor').trim().toLowerCase()
            const location = [user.village, user.mandal, user.district, user.state].filter(Boolean).join(', ')
            const createdAt = user.createdAt ? new Date(user.createdAt) : null
            const registrationDate = createdAt && !Number.isNaN(createdAt.getTime())
              ? createdAt.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
              : 'Not provided'

            return {
              id: `vendor-${identity}`,
              userId: user.id,
              name: user.fullName || user.name || 'Vendor',
              businessName: user.businessName || user.fullName || user.name || 'Business name not provided',
              email: user.email || '',
              phone: user.mobile || user.phone || '',
              role: 'Vendor',
              vendorType: primaryType || 'Not provided',
              categories: [...new Set([primaryType, ...additionalTypes].filter(Boolean))],
              state: user.state || '',
              district: user.district || 'Not provided',
              mandal: user.mandal || '',
              village: user.village || '',
              location: location || 'Location not provided',
              serviceArea: user.serviceArea || user.district || 'Not provided',
              status: user.vendorApprovalStatus || 'Pending',
              registeredAt: user.createdAt || '',
              registrationDate,
              registrationFields: [
                ['Primary Vendor Type', primaryType || 'Not provided'],
                ['Additional Vendor Types', additionalTypes.join(', ') || 'None'],
                ['Full Name', user.fullName || 'Not provided'],
                ['Role', 'Vendor'],
                ['Mobile', user.mobile || 'Not provided'],
                ['Email', user.email || 'Not provided'],
                ['State', user.state || 'Not provided'],
                ['District', user.district || 'Not provided'],
                ['Mandal', user.mandal || 'Not provided'],
                ['Village', user.village || 'Not provided'],
                ['Registration Date', registrationDate],
              ],
              source: 'backend',
            }
          })

        if (active) {
          const localProfiles = getVendorProfiles()
          const profilesById = new Map(localProfiles.map((profile) => [profile.id, profile]))
          backendProfiles.forEach((profile) => {
            profilesById.set(profile.id, { ...profilesById.get(profile.id), ...profile })
          })
          setVendors(Array.from(profilesById.values()))
        }
      } catch (error) {
        if (active) {
          setStatusError(error?.response?.data?.message || error?.message || 'Could not load registered vendors.')
        }
      }
    }

    refresh()
    syncBackendVendors()
    window.addEventListener(VENDOR_PROFILES_UPDATED_EVENT, refresh)
    return () => {
      active = false
      window.removeEventListener(VENDOR_PROFILES_UPDATED_EVENT, refresh)
    }
  }, [])

  const filtered = vendors.filter((vendor) =>
    `${vendor.name} ${vendor.businessName} ${vendor.location} ${(vendor.categories || []).join(' ')}`
      .toLowerCase()
      .includes(query.toLowerCase()),
  )

  async function updateStatus(vendor, status) {
    if (status === 'Rejected' || status === 'Blocked') {
      setPendingAction({ vendor, status })
      return
    }
    try {
      await updateAgentVendorStatus(vendor, status)
      setVendors((current) => current.map((v) => (v.id === vendor.id ? { ...v, status } : v)))
      setStatusError('')
    } catch (error) {
      setStatusError(error?.message || 'Unable to update vendor status.')
    }
  }

  async function confirmStatusChange() {
    if (!pendingAction) return
    try {
      await updateAgentVendorStatus(pendingAction.vendor, pendingAction.status)
      setVendors((current) =>
        current.map((v) => (v.id === pendingAction.vendor.id ? { ...v, status: pendingAction.status } : v)),
      )
      setStatusError('')
      setPendingAction(null)
    } catch (error) {
      setStatusError(error?.message || 'Unable to update vendor status.')
    }
  }

  return (
    <AgentWorkspace title="Vendor Profiles" subtitle="Review vendor registration requests and manage account approval." search={query} onSearch={setQuery}>
      {statusError && <p className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700" role="alert">{statusError}</p>}
      <section className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-gray-100 px-5 py-4">
          <h2 className="font-semibold text-gray-900">Registered Vendors</h2>
          <span className="text-xs text-gray-500">{filtered.length} vendors</span>
        </div>
        {filtered.length ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[850px] text-left">
              <thead className="bg-gray-50 text-[11px] font-semibold uppercase tracking-wide text-gray-500">
                <tr>
                  <th className="px-5 py-3">Vendor</th>
                  <th className="px-5 py-3">Vendor Type</th>
                  <th className="px-5 py-3">Phone</th>
                  <th className="px-5 py-3">Joined</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((vendor) => (
                  <tr className="border-t border-gray-100" key={vendor.id}>
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-3">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-green-100 font-semibold text-green-800">
                          {(vendor.name || 'Vendor').charAt(0).toUpperCase()}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-gray-900">{vendor.name || 'Vendor'}</p>
                          <p className="truncate text-xs text-gray-500">{vendor.email || vendor.businessName || 'Vendor registration'}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-5 py-3 text-sm text-gray-600">{getPrimaryVendorType(vendor)}</td>
                    <td className="px-5 py-3 text-sm text-gray-600">{vendor.phone || 'Not provided'}</td>
                    <td className="px-5 py-3 text-sm text-gray-500">{vendor.registrationDate || 'Not provided'}</td>
                    <td className="px-5 py-3">
                      <span className={`rounded-full px-3 py-1 text-xs font-medium ${
                        vendor.status === 'Active'
                          ? 'bg-green-100 text-green-700'
                          : vendor.status === 'Pending'
                            ? 'bg-orange-100 text-orange-700'
                            : vendor.status === 'Rejected'
                              ? 'bg-gray-100 text-gray-700'
                              : 'bg-red-100 text-red-700'
                      }`}>
                        {vendor.status}
                      </span>
                    </td>
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-2">
                        <button className="rounded-lg border border-gray-200 px-3 py-2 text-xs font-medium text-gray-700 hover:bg-gray-50" onClick={() => setSelectedVendor(vendor)} type="button">View</button>
                        {vendor.status === 'Pending' && (
                          <>
                            <button className="rounded-lg bg-green-600 px-3 py-2 text-xs font-medium text-white hover:bg-green-700" onClick={() => updateStatus(vendor, 'Active')} type="button">Approve</button>
                            <button className="rounded-lg border border-red-200 px-3 py-2 text-xs font-medium text-red-600 hover:bg-red-50" onClick={() => updateStatus(vendor, 'Rejected')} type="button">Reject</button>
                          </>
                        )}
                        {vendor.status === 'Active' && (
                          <button className="rounded-lg border border-red-200 px-3 py-2 text-xs font-medium text-red-600 hover:bg-red-50" onClick={() => updateStatus(vendor, 'Blocked')} type="button">Block</button>
                        )}
                        {vendor.status === 'Blocked' && (
                          <button className="rounded-lg border border-green-200 px-3 py-2 text-xs font-medium text-green-700 hover:bg-green-50" onClick={() => updateStatus(vendor, 'Active')} type="button">Unblock</button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="p-8 text-center text-sm text-gray-500">No vendor profiles match your search.</p>
        )}
      </section>
      <VendorDetailsDialog vendor={selectedVendor} onClose={() => setSelectedVendor(null)} />
      {pendingAction && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center bg-slate-950/50 p-4">
          <section aria-labelledby="vendor-action-title" aria-modal="true" className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl" role="dialog">
            <h2 className="text-lg font-bold text-gray-900" id="vendor-action-title">
              {pendingAction.status === 'Rejected' ? 'Reject' : 'Block'} {pendingAction.vendor.name}?
            </h2>
            <p className="mt-2 text-sm text-gray-600">
              {pendingAction.status === 'Rejected'
                ? 'This vendor registration will be marked as rejected.'
                : 'This vendor account will be blocked until it is unblocked.'}
            </p>
            <div className="mt-6 flex justify-end gap-3">
              <button className="rounded-lg border border-gray-200 px-4 py-2 text-sm font-semibold text-gray-700" onClick={() => setPendingAction(null)} type="button">Cancel</button>
              <button className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700" onClick={confirmStatusChange} type="button">Confirm</button>
            </div>
          </section>
        </div>
      )}
    </AgentWorkspace>
  )
}

export function VendorDataPage() {
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('All listings')
  const [refreshKey, setRefreshKey] = useState(0)
  const [vendorServices, setVendorServices] = useState([])
  const [vendorServicesLoading, setVendorServicesLoading] = useState(true)
  const [vendorServicesError, setVendorServicesError] = useState('')
  const [registeredVendorProfiles, setRegisteredVendorProfiles] = useState([])
  const [vendorProfilesError, setVendorProfilesError] = useState('')
  const [deletingServiceId, setDeletingServiceId] = useState('')
  const [deleteError, setDeleteError] = useState('')
  const [viewingListing, setViewingListing] = useState(null)
  const [viewingIrrigationListing, setViewingIrrigationListing] = useState(null)
  const [viewingPostedService, setViewingPostedService] = useState(null)
  const [viewingGenericVendor, setViewingGenericVendor] = useState(null)

  function removeServiceFromLocalCaches(serviceId) {
    const cacheKeys = [
      ...memoryStore.keys().filter((key) => key.startsWith(LABOUR_SERVICES_STORAGE_PREFIX)),
      'raithanna-fencing-services',
      'raithanna-irrigation-services',
      'raithanna-storage-market-services',
      'raithanna-seed-vendor-products',
      'vendor_submitted_products',
    ]

    cacheKeys.forEach((key) => {
      try {
        const cached = JSON.parse(memoryStore.getItem(key) || '[]')
        if (Array.isArray(cached)) {
          memoryStore.setItem(
            key,
            JSON.stringify(cached.filter((listing) => String(listing.id) !== String(serviceId))),
          )
        }
      } catch (error) {
        console.error(`Could not remove deleted vendor listing from ${key}.`, error)
      }
    })
  }

  async function deleteVendorListing(vendor) {
    if (!vendor.serviceId || deletingServiceId) return
    const listingName =
      vendor.machineDisplayName ||
      vendor.sourceIrrigationListing?.serviceName ||
      vendor.offerings?.[0] ||
      vendor.name
    if (!window.confirm(`Delete "${listingName}"? It will also be removed from the vendor's listings.`)) return

    setDeletingServiceId(vendor.serviceId)
    setDeleteError('')
    try {
      await vendorServiceApi.deleteService(vendor.serviceId)
      removeServiceFromLocalCaches(vendor.serviceId)
      setVendorServices((current) =>
        current.filter((listing) => String(listing.id) !== String(vendor.serviceId)),
      )
      window.dispatchEvent(new Event(LABOUR_SERVICES_UPDATED_EVENT))
      window.dispatchEvent(new Event(FENCING_SERVICES_UPDATED_EVENT))
      window.dispatchEvent(new Event(IRRIGATION_SERVICES_UPDATED_EVENT))
      window.dispatchEvent(new Event('raithanna-storage-market-services-updated'))
      window.dispatchEvent(new Event('raithanna-seed-vendor-products-updated'))
      window.dispatchEvent(new Event('vendor-submitted-products-updated'))
      setRefreshKey((value) => value + 1)
    } catch (error) {
      console.error('Could not delete the vendor listing.', error)
      setDeleteError('Could not delete this listing. Please try again.')
    } finally {
      setDeletingServiceId('')
    }
  }

  useEffect(() => {
    const refresh = () => setRefreshKey((value) => value + 1)
    const updateEvents = [
      BUSINESS_LISTING_UPDATED_EVENT,
      LABOUR_SERVICES_UPDATED_EVENT,
      FENCING_SERVICES_UPDATED_EVENT,
      IRRIGATION_SERVICES_UPDATED_EVENT,
      'raithanna-storage-market-services-updated',
      'vendor-submitted-products-updated',
      'raithanna-seed-vendor-products-updated',
      VENDOR_PROFILES_UPDATED_EVENT,
    ]
    const refreshWhenVisible = () => {
      if (document.visibilityState === 'visible') refresh()
    }
    updateEvents.forEach((eventName) => window.addEventListener(eventName, refresh))
    window.addEventListener('focus', refresh)
    document.addEventListener('visibilitychange', refreshWhenVisible)
    return () => {
      updateEvents.forEach((eventName) => window.removeEventListener(eventName, refresh))
      window.removeEventListener('focus', refresh)
      document.removeEventListener('visibilitychange', refreshWhenVisible)
    }
  }, [])

  useEffect(() => {
    let active = true

    setVendorServicesLoading(true)
    vendorServiceApi.getServices()
      .then((response) => {
        const services = Array.isArray(response?.data)
          ? response.data
          : Array.isArray(response)
            ? response
            : []
        if (active) {
          setVendorServices(services)
          setVendorServicesError('')
        }
      })
      .catch((error) => {
        console.error('Could not load posted vendor services for the agent workspace.', error)
        if (active) {
          setVendorServicesError('Could not refresh posted vendor services. Showing any saved listings.')
        }
      })
      .finally(() => {
        if (active) setVendorServicesLoading(false)
      })

    return () => {
      active = false
    }
  }, [refreshKey])

  useEffect(() => {
    let active = true

    userApi.getAllUsers()
      .then((response) => {
        const users = Array.isArray(response?.data) ? response.data : []
        const profiles = users
          .filter((user) => String(user.role || '').toLowerCase() === 'vendor')
          .map((user) => {
            const types = (Array.isArray(user.vendorTypes)
              ? user.vendorTypes
              : String(user.vendorTypes || '').split(',')
            )
              .map((type) => String(type).trim())
              .filter(Boolean)
            const primaryType = String(user.vendorType || types[0] || '').trim()
            const identity = (user.email || user.mobile || user.fullName || 'vendor').trim().toLowerCase()

            return {
              id: `vendor-${identity}`,
              userId: user.id,
              name: user.fullName || user.name || 'Vendor',
              businessName: user.businessName || user.fullName || user.name || '',
              phone: user.mobile || user.phone || '',
              email: user.email || '',
              vendorType: primaryType,
              categories: [...new Set([primaryType, ...types].filter(Boolean))],
              location: [user.village, user.mandal, user.district, user.state].filter(Boolean).join(', '),
            }
          })

        if (active) {
          setRegisteredVendorProfiles(profiles)
          setVendorProfilesError('')
        }
      })
      .catch((error) => {
        console.error('Could not load vendor profile types for the agent workspace.', error)
        if (active) {
          setVendorProfilesError('Vendor profile types could not be loaded; published listings are still shown.')
        }
      })

    return () => {
      active = false
    }
  }, [refreshKey])

  const vendors = useMemo(() => {
    const profilesById = new Map(
      getAgentVendorProfiles().map((profile) => [profile.id, profile]),
    )
    registeredVendorProfiles.forEach((profile) => {
      profilesById.set(profile.id, { ...profilesById.get(profile.id), ...profile })
    })
    const profiles = Array.from(profilesById.values())
    const eligibleVendorTypes = new Set([
      'Agricultural Machinery',
      'Seeds , Pesticides',
      'Irrigation and Water Treatment',
      'Farm Labour and Manpower Providers',
      'Fencing Service Providers',
      'Storage Providers',
    ])
    const normalizePhone = (value) => String(value || '').replace(/\D/g, '')
    const findProfile = (listing) => {
      const vendorId = String(listing.vendorId || listing.userId || listing.vendorProfileId || '')
      const phone = normalizePhone(listing.vendorPhone || listing.contactNumber || listing.phone)
      const businessName = String(listing.businessName || listing.company || listing.vendorName || '').trim().toLowerCase()

      return profiles.find((profile) =>
        vendorId && [profile.userId, profile.id].some((id) => id && String(id) === vendorId),
      ) || profiles.find((profile) =>
        phone && normalizePhone(profile.phone) === phone,
      ) || profiles.find((profile) =>
        businessName && (profile.businessName || profile.name || '').trim().toLowerCase() === businessName,
      )
    }
    const profileVendorTypes = (profile) => (
      Array.isArray(profile?.categories)
        ? profile.categories.filter((type) => eligibleVendorTypes.has(type))
        : []
    )
    const toVendorListing = (listing, categoryName, productName, source, profile = findProfile(listing)) => {
      const price = listing.priceOrQuotation ||
        (listing.price !== undefined && listing.price !== ''
          ? `₹${listing.price}${listing.unit || listing.priceUnit ? `/${listing.unit || listing.priceUnit}` : ''}`
          : listing.dailyWagePerWorker
            ? `₹${listing.dailyWagePerWorker}/worker/day`
            : 'Quote on request')

      return {
        id: `${source}-${listing.id}`,
        serviceId: listing.serviceId ? String(listing.serviceId) : '',
        sourceListing: listing.sourceListing || null,
        sourceIrrigationListing: listing.sourceIrrigationListing || null,
        sourceLabourListing: listing.sourceLabourListing || null,
        sourceFencingListing: listing.sourceFencingListing || null,
        sourceStorageListing: listing.sourceStorageListing || null,
        sourceAgroInputListing: listing.sourceAgroInputListing || null,
        name: listing.businessName || listing.company || listing.vendorName || profile?.businessName || 'Vendor',
        location:
          listing.location ||
          listing.mandal ||
          listing.serviceCoverage ||
          profile?.location ||
          'Location not provided',
        phone: listing.phone || listing.vendorPhone || listing.contactNumber || profile?.phone || '',
        createdAt:
          listing.createdAt ||
          listing.created_at ||
          listing.submittedAt ||
          listing.postedAt ||
          '',
        categories: [categoryName],
        machines: [productName],
        offerings: [productName],
        vendorTypes: profileVendorTypes(profile),
        serviceLabel: listing.serviceLabel || '',
        machineCategory: listing.machineCategory || '',
        machineDisplayName: listing.machineDisplayName || '',
        rating: 'New',
        price,
        availability: 'Available',
        verified: false,
        sourceLabel: 'Vendor',
      }
    }

    const serviceTypeCategories = {
      MACHINERY: { category: 'Machine', source: 'machinery' },
      SEEDS: { category: 'Seeds', source: 'agro-input' },
      LABOUR: { category: 'Farm Labour', source: 'labour' },
      FENCING: { category: 'Fencing', source: 'fencing' },
      IRRIGATION: { category: 'Irrigation', source: 'irrigation' },
      STORAGE: { category: 'Storage', source: 'storage' },
    }
    const submittedVendorListings = vendorServices.flatMap((listing) => {
      const serviceType = String(listing.serviceType || '').toUpperCase()
      const serviceConfig = serviceTypeCategories[serviceType]
      if (!serviceConfig) return []

      let details = {}
      try {
        details = listing.extraDataJson ? JSON.parse(listing.extraDataJson) : {}
      } catch (error) {
        console.error('Could not read the extra details for a vendor listing.', error)
      }

      const isPublished = [
        listing.status,
        listing.submissionStatus,
        details.status,
        details.submissionStatus,
      ].some((status) =>
        ['active', 'published', 'submitted'].includes(String(status || '').toLowerCase()),
      )
      if (!isPublished) return []

      let categoryName = serviceConfig.category
      if (serviceType === 'SEEDS') {
        const productCategory = String(
          listing.mainCategory ||
          listing.category ||
          details.productCategory ||
          details.mainCategory ||
          details.type ||
          '',
        ).toLowerCase()
        categoryName = productCategory.includes('fertil')
          ? 'Fertilizers'
          : productCategory.includes('pesticide') ||
              productCategory.includes('insecticide') ||
              productCategory.includes('fungicide') ||
              productCategory.includes('herbicide')
            ? 'Pesticides'
            : 'Seeds'
      }

      const machineCategory = serviceType === 'MACHINERY'
        ? listing.category || details.category || 'Machinery'
        : ''
      const machineDisplayName = serviceType === 'MACHINERY'
        ? listing.machineName || details.machineName || listing.serviceName || listing.title || 'Machinery'
        : ''
      const productName =
        listing.productName ||
        machineDisplayName ||
        listing.serviceName ||
        listing.title ||
        details.productName ||
        details.machineName ||
        details.serviceName ||
        details.name ||
        listing.category ||
        serviceConfig.category

      const profile = findProfile({ ...details, ...listing })
      const sourceListing = serviceType === 'MACHINERY'
        ? {
            ...details,
            ...listing,
            machineName: machineDisplayName,
            company:
              listing.company ||
              details.company ||
              profile?.businessName ||
              profile?.name ||
              listing.vendorName ||
              'Vendor',
            category: machineCategory,
            price: listing.price ?? listing.rate ?? details.price ?? 0,
            priceUnit: listing.priceUnit || listing.unit || details.priceUnit || 'Day',
            imageUrl: listing.imageUrl || details.imageUrl || '',
            condition: listing.condition || details.condition || 'Used',
            status: 'Submitted',
          }
        : null
      const sourceIrrigationListing = serviceType === 'IRRIGATION'
        ? {
            ...details,
            ...listing,
            serviceName: listing.serviceName || details.serviceName || listing.title || productName,
            serviceType: listing.category || details.serviceType || details.category || 'Irrigation',
            basePrice: listing.price ?? details.basePrice ?? null,
            priceOrQuotation: listing.priceOrQuotation || details.priceOrQuotation || 'Quote on request',
            installationCharges: listing.installationCharges ?? details.installationCharges ?? 0,
            equipmentOffered: listing.equipmentOffered || details.equipmentOffered || '',
            serviceCoverage:
              listing.serviceCoverage ||
              details.serviceCoverage ||
              listing.serviceArea ||
              details.serviceArea ||
              listing.location ||
              details.location ||
              '',
            warrantyPeriod: listing.warrantyPeriod || details.warrantyPeriod || '',
            imageUrl: listing.imageUrl || details.imageUrl || listing.image || details.image || '',
            description: listing.description || details.description || '',
            status: 'Submitted',
          }
        : null
      const sourceLabourListing = serviceType === 'LABOUR'
        ? {
            ...details,
            ...listing,
            serviceName: listing.serviceName || details.serviceName || listing.title || productName,
            serviceType: listing.category || details.serviceType || details.displayServiceType || 'Farm Labour',
            maleCount: details.maleCount ?? listing.maleCount ?? 0,
            maleWage: details.maleWage ?? listing.maleWage,
            maleWorkingHours: details.maleWorkingHours ?? listing.maleWorkingHours,
            maleStartTime: details.maleStartTime || listing.maleStartTime || '',
            maleEndTime: details.maleEndTime || listing.maleEndTime || '',
            femaleCount: details.femaleCount ?? listing.femaleCount ?? 0,
            femaleWage: details.femaleWage ?? listing.femaleWage,
            femaleWorkingHours: details.femaleWorkingHours ?? listing.femaleWorkingHours,
            femaleStartTime: details.femaleStartTime || listing.femaleStartTime || '',
            femaleEndTime: details.femaleEndTime || listing.femaleEndTime || '',
            labourCapacity:
              listing.quantity ??
              details.labourCapacity ??
              (Number(details.maleCount) || 0) + (Number(details.femaleCount) || 0),
            dailyWagePerWorker:
              details.dailyWagePerWorker ?? listing.price ?? listing.rate,
            priceOrQuotation:
              details.priceOrQuotation ||
              listing.priceOrQuotation ||
              (Number.isFinite(Number(listing.price ?? listing.rate))
                ? `₹${Number(listing.price ?? listing.rate).toLocaleString('en-IN')} / day`
                : 'Contact for pricing'),
            workSpecialisation: details.workSpecialisation || listing.workSpecialisation || '',
            transportationAvailable:
              details.transportationAvailable ?? listing.transportationAvailable,
            businessName:
              details.businessName ||
              listing.businessName ||
              listing.vendorName ||
              listing.company ||
              'Farm Labour Provider',
            location:
              listing.location ||
              details.location ||
              listing.mandal ||
              details.mandal ||
              '',
            imageUrl:
              listing.imageUrl ||
              details.imageUrl ||
              details.image ||
              '',
            description: listing.description || details.description || '',
            status: 'Submitted',
          }
        : null
      const fencingPriceValue =
        listing.price ?? listing.rate ?? details.price ?? details.basePrice
      const fencingPriceNumber = Number(fencingPriceValue)
      const fencingPriceUnit =
        listing.priceUnit || listing.unit || details.priceUnit || details.unit || 'Running Ft'
      const sourceFencingListing = serviceType === 'FENCING'
        ? {
            ...details,
            ...listing,
            serviceName: listing.serviceName || details.serviceName || listing.title || productName,
            fencingType:
              listing.category ||
              details.fencingType ||
              details.serviceType ||
              listing.fencingType ||
              'Fencing',
            price: fencingPriceValue,
            priceUnit: fencingPriceUnit,
            priceOrQuotation:
              details.priceOrQuotation ||
              listing.priceOrQuotation ||
              (Number.isFinite(fencingPriceNumber) && fencingPriceNumber > 0
                ? `₹${fencingPriceNumber.toLocaleString('en-IN')} / ${fencingPriceUnit}`
                : 'Quote on request'),
            materialSpecs:
              details.materialSpecs ||
              listing.materialSpecs ||
              [
                details.wireGauge || listing.wireGauge,
                details.postType || listing.postType,
                details.postSpacing || listing.postSpacing,
                details.coatingType || listing.coatingType,
                (details.solarSpecs || listing.solarSpecs) &&
                  `Solar: ${details.solarSpecs || listing.solarSpecs}`,
              ].filter(Boolean).join(', '),
            serviceCoverage:
              listing.serviceCoverage ||
              details.serviceCoverage ||
              listing.serviceArea ||
              details.serviceArea ||
              listing.location ||
              details.location ||
              '',
            installationTurnaround:
              details.installationTurnaround || listing.installationTurnaround || '',
            warrantyPeriod: details.warrantyPeriod || listing.warrantyPeriod || '',
            maintenanceDetails:
              details.maintenanceDetails || listing.maintenanceDetails || '',
            imageUrl:
              listing.imageUrl ||
              details.imageUrl ||
              listing.image ||
              details.image ||
              '',
            description: listing.description || details.description || '',
            company:
              details.company ||
              listing.company ||
              listing.vendorName ||
              'Fencing Vendor',
            status: 'Submitted',
          }
        : null
      const storagePriceValue = listing.price ?? details.rentalPrice ?? details.basePrice
      const storagePrice = Number(storagePriceValue)
      const storageWeightUnit = listing.unit || details.weightUnit || 'Per Bag'
      const storageRentalDuration = listing.priceUnit || details.rentalDuration || 'Per Month'
      const sourceStorageListing = serviceType === 'STORAGE'
        ? {
            ...details,
            ...listing,
            serviceName: listing.serviceName || details.serviceName || listing.title || productName,
            serviceType: listing.category || details.serviceType || 'Cold Storage',
            storageType: listing.subCategory || details.storageType || '',
            storageCapacity: listing.capacity || details.storageCapacity || '',
            availableCapacity: details.availableCapacity || listing.availableCapacity || '',
            rentalPrice: storagePriceValue,
            basePrice: storagePriceValue,
            weightUnit: storageWeightUnit,
            rentalDuration: storageRentalDuration,
            priceOrQuotation:
              details.priceOrQuotation ||
              listing.priceOrQuotation ||
              (storagePriceValue !== undefined && storagePriceValue !== '' && Number.isFinite(storagePrice)
                ? `₹${storagePrice.toLocaleString('en-IN')} / ${storageWeightUnit} / ${storageRentalDuration}`
                : 'Contact for pricing'),
            buyerTargetCrops: details.buyerTargetCrops || listing.buyerTargetCrops || '',
            imageUrl: listing.imageUrl || details.imageUrl || listing.image || details.image || '',
            description: listing.description || details.description || '',
            location: listing.location || details.location || '',
            status: 'Submitted',
          }
        : null
      const sourceAgroInputListing = serviceType === 'SEEDS'
        ? {
            ...details,
            ...listing,
            productName:
              listing.productName ||
              details.productName ||
              listing.serviceName ||
              details.serviceName ||
              productName,
            serviceName:
              listing.serviceName ||
              details.serviceName ||
              listing.productName ||
              details.productName ||
              productName,
            mainCategory: categoryName,
            productCategory:
              listing.productCategory ||
              details.productCategory ||
              listing.category ||
              details.category ||
              categoryName,
            brand: listing.brand || details.brand || '',
            organicChemical: listing.organicChemical || details.organicChemical || 'Standard',
            imageUrl:
              listing.imageUrl ||
              details.imageUrl ||
              listing.image ||
              details.image ||
              '',
            price: listing.price ?? listing.rate ?? details.price ?? '',
            unit: listing.unit || listing.priceUnit || details.unit || details.priceUnit || 'unit',
            quantityAvailable:
              listing.quantityAvailable ??
              details.quantityAvailable ??
              listing.quantity ??
              details.quantity ??
              '',
            cropSuitability: listing.cropSuitability || details.cropSuitability || '',
            seedVariety: listing.seedVariety || details.seedVariety || '',
            germinationRate: listing.germinationRate || details.germinationRate || '',
            npkRatio: listing.npkRatio || details.npkRatio || '',
            targetDeficiency: listing.targetDeficiency || details.targetDeficiency || '',
            fertilizerForm: listing.fertilizerForm || details.fertilizerForm || '',
            problemPestAddressed:
              listing.problemPestAddressed || details.problemPestAddressed || '',
            activeIngredient: listing.activeIngredient || details.activeIngredient || '',
            dosagePerAcre: listing.dosagePerAcre || details.dosagePerAcre || '',
            packSize: listing.packSize || details.packSize || '',
            description: listing.description || details.description || '',
            location: listing.location || details.location || '',
            status: 'Submitted',
          }
        : null

      return [toVendorListing(
        {
          ...details,
          ...listing,
          serviceId: listing.id,
          sourceListing,
          sourceIrrigationListing,
          sourceLabourListing,
          sourceFencingListing,
          sourceStorageListing,
          sourceAgroInputListing,
          serviceLabel:
            serviceType === 'MACHINERY'
              ? 'Agricultural Machinery'
              : serviceConfig.category,
          machineCategory:
            machineCategory || listing.category || details.category || '',
          machineDisplayName: machineDisplayName || productName,
        },
        categoryName,
        productName,
        serviceConfig.source,
      )]
    })

    const readStorageListings = () => {
      try {
        const savedListings = memoryStore.getItem('raithanna-storage-market-services')
        const listings = savedListings ? JSON.parse(savedListings) : []
        if (!Array.isArray(listings)) {
          return []
        }
        return listings
      } catch (error) {
        console.error('Could not load submitted storage listings.', error)
        return []
      }
    }

    const readSubmittedProducts = () => {
      try {
        const savedProducts = memoryStore.getItem('vendor_submitted_products')
        const products = savedProducts ? JSON.parse(savedProducts) : []
        if (!Array.isArray(products)) {
          return []
        }
        return products
      } catch (error) {
        console.error('Could not load submitted agro-input products.', error)
        return []
      }
    }

    const serviceListings = []
    try {
      serviceListings.push(
        ...getLabourServices()
          .filter((listing) => listing.status === 'Submitted')
          .map((listing) =>
            toVendorListing(
            { ...listing, sourceLabourListing: listing },
              'Farm Labour',
              listing.serviceName || listing.serviceType || 'Labour service',
              'labour',
            ),
          ),
      )
    } catch (error) {
      console.error('Could not load submitted farm labour listings.', error)
    }

    try {
      serviceListings.push(
        ...getFencingServices()
          .filter((listing) => listing.status === 'Submitted')
          .map((listing) =>
          toVendorListing(
          { ...listing, sourceFencingListing: listing },
            'Fencing',
            listing.serviceName || listing.fencingType || listing.serviceType || 'Fencing service',
            'fencing',
          ),
        ),
      )
    } catch (error) {
      console.error('Could not load fencing listings.', error)
    }

    try {
      serviceListings.push(
        ...getIrrigationServices()
          .filter((listing) => listing.status === 'Submitted')
          .map((listing) =>
            toVendorListing(
              { ...listing, sourceStorageListing: listing },
              'Irrigation',
              listing.serviceName || listing.serviceType || 'Irrigation service',
              'irrigation',
            ),
          ),
      )
    } catch (error) {
      console.error('Could not load submitted irrigation listings.', error)
    }

    serviceListings.push(
      ...readStorageListings()
        .filter(
          (listing) =>
            listing.submissionStatus === 'Submitted' &&
            !listing.buyerPriceOffered &&
            !listing.serviceType?.toLowerCase().includes('buyer'),
        )
        .map((listing) =>
          toVendorListing(
            listing,
            'Storage',
            listing.serviceName || listing.storageType || 'Storage service',
            'storage',
          ),
        ),
    )

    serviceListings.push(
      ...readSubmittedProducts().map((listing) => {
        const categoryText = `${listing.mainCategory || ''} ${listing.productCategory || ''}`.toLowerCase()
        const categoryName = categoryText.includes('fertil')
          ? 'Fertilizers'
          : categoryText.includes('pesticide') ||
              categoryText.includes('insecticide') ||
              categoryText.includes('fungicide') ||
              categoryText.includes('herbicide')
            ? 'Pesticides'
            : 'Seeds'

        return toVendorListing(
          { ...listing, sourceAgroInputListing: listing },
          categoryName,
          listing.productName || listing.productCategory || 'Agro-input product',
          'agro-input',
        )
      }),
    )

    let inventory = []
    try {
      inventory = getBusinessListings('inventory')
    } catch (error) {
      console.error('Could not load published machinery listings.', error)
    }

    const postedMachineryListings = inventory
      .filter((listing) => String(listing.category || '').trim().toLowerCase() === 'machinery rental')
      .map((listing) => {
        const explicitSource = String(listing.listingSource || '').trim().toLowerCase()
        const sourceLabel =
          explicitSource === 'farmer' || (!explicitSource && Boolean(listing.photo))
            ? 'Farmer'
            : 'Vendor'
        const itemType =
          listing.itemType || (listing.type && listing.type !== 'inventory' ? listing.type : '')
        const machineName =
          listing.name || listing.machineName || listing.itemName || listing.title || 'Machinery'
        const priceUnit = String(
          listing.priceUnit || listing.priceBasis || 'per day',
        ).replace(/^per\s+/i, '')
        const sourceListing = {
          ...listing,
          machineName,
          category: itemType || 'Machinery',
          itemType,
          inventoryCategory: listing.category,
          company:
            listing.company ||
            listing.farmerName ||
            listing.vendorName ||
            (sourceLabel === 'Farmer' ? 'Farmer' : 'Vendor'),
          price: listing.price ?? 0,
          priceUnit,
          imageUrl: listing.imageUrl || listing.image || '',
          listingSource: sourceLabel,
        }

        return {
          id: `posted-machine-${sourceLabel.toLowerCase()}-${listing.id || machineName}`,
          serviceId: '',
          name: sourceListing.company,
          sourceLabel,
          location: sourceListing.location || 'Location not provided',
          phone: listing.farmerPhone || listing.vendorPhone || '',
          categories: ['Machine'],
          machines: [machineName],
          offerings: [machineName],
          rating: 'New',
          price: `₹${Number(sourceListing.price).toLocaleString('en-IN')} / ${priceUnit.toLowerCase()}`,
          availability: 'Available',
          verified: false,
          createdAt:
            listing.createdAt ||
            listing.created_at ||
            listing.submittedAt ||
            listing.postedAt ||
            '',
          sourceListing,
        }
      })

    const grouped = new Map()
    inventory
      .filter((listing) => String(listing.category || '').trim().toLowerCase() !== 'machinery rental')
      .forEach((listing) => {
        const name = listing.company || 'Machinery Vendor'
        const sourceLabel =
          listing.listingSource === 'Farmer' || listing.photo
            ? 'Farmer'
            : 'Vendor'
        const key = `${sourceLabel.toLowerCase()}-${name.toLowerCase()}`
        const phone = getAgentVendorProfiles().find((profile) =>
          (profile.businessName || profile.name || '').trim().toLowerCase() === name.toLowerCase(),
        )?.phone
        const existing = grouped.get(key) || {
          id: `posted-${key}`,
          name,
          sourceLabel,
          location: listing.location || 'Location not provided',
          phone: phone || '',
          categories: ['Machine'],
          machines: [],
          offerings: [],
          rating: 'New',
          price: 'Posted listing',
          availability: 'Available',
          verified: false,
        }

        const machineName = listing.name || listing.type || 'Machinery'
        if (!existing.machines.includes(machineName)) existing.machines.push(machineName)
        existing.offerings.push(listing)
        existing.location = listing.location || existing.location
        if (listing.price) existing.price = `₹${listing.price}/day`
        if (getListingPostedTime(listing) > getListingPostedTime(existing)) {
          existing.createdAt =
            listing.createdAt ||
            listing.created_at ||
            listing.submittedAt ||
            listing.postedAt ||
            getListingPostedTime(listing)
        }
        grouped.set(key, existing)
      })

    const allVendors = [
      ...postedMachineryListings,
      ...Array.from(grouped.values()),
      ...serviceListings,
      ...submittedVendorListings,
      ...vendorDirectory.filter((vendor) =>
        category === 'All listings' || vendor.categories.includes(category),
      ),
    ]
    const uniqueVendors = new Map()
    allVendors.forEach((vendor) => {
      const key = vendor.id || `${vendor.name}-${(vendor.offerings || []).join(',')}`
      uniqueVendors.set(String(key), vendor)
    })
    return Array.from(uniqueVendors.values()).sort(
      (first, second) => getListingPostedTime(second) - getListingPostedTime(first),
    )
  }, [category, refreshKey, registeredVendorProfiles, vendorServices])

  const filtered = vendors.filter((vendor) => {
    if (category !== 'All listings' && !vendor.categories?.includes(category)) return false
    const searchText = `${vendor.name} ${vendor.location || ''} ${(vendor.vendorTypes || []).join(' ')} ${(vendor.machines || vendor.offerings || []).map((item) =>
      typeof item === 'string' ? item : item.name || item.type || '',
    ).join(' ')}`.toLowerCase()
    return searchText.includes(query.trim().toLowerCase())
  })
  const renderDeleteButton = (vendor) => vendor.serviceId && (
    <button
      className="rounded-lg border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-700 transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-60"
      disabled={deletingServiceId === vendor.serviceId}
      onClick={() => deleteVendorListing(vendor)}
      type="button"
    >
      {deletingServiceId === vendor.serviceId ? 'Deleting…' : 'Delete listing'}
    </button>
  )

  return (
    <AgentWorkspace title="Marketplace Listings" subtitle="Browse listings shared by farmers and vendors." search={query} onSearch={setQuery}>
      <div className="mb-4 flex items-center justify-end">
        <label className="w-full max-w-[220px]">
          <span className="sr-only">Filter vendors by category</span>
          <select
            className="min-h-11 w-full rounded-xl border border-gray-200 bg-white px-3 text-sm text-gray-700 outline-none focus:border-green-600"
            onChange={(event) => setCategory(event.target.value)}
            value={category}
          >
            <option value="All listings">All posted listings</option>
            {['Machine', 'Farm Labour', 'Seeds', 'Pesticides', 'Fertilizers', 'Fencing', 'Irrigation', 'Storage'].map((item) => (
              <option key={item} value={item}>{item}</option>
            ))}
          </select>
        </label>
      </div>
      {vendorServicesError && (
        <p className="mb-4 rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-800" role="status">
          {vendorServicesError}
        </p>
      )}
      {vendorProfilesError && (
        <p className="mb-4 rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-800" role="status">
          {vendorProfilesError}
        </p>
      )}
      {deleteError && (
        <p className="mb-4 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700" role="alert">
          {deleteError}
        </p>
      )}
      {filtered.length ? (
        <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {filtered.map((vendor) => (
            <div className="h-full space-y-2" key={vendor.id || vendor.name}>
              {vendor.sourceListing ? (
                <VendorDataMachineryCard
                  footer={(
                    <div className="mt-3 flex items-center justify-between gap-2">
                      <button
                        className="rounded-lg border border-gray-300 px-3 py-1.5 text-xs font-semibold text-gray-700 transition hover:bg-gray-50"
                        onClick={() =>
                          setViewingListing({
                            ...vendor.sourceListing,
                            sourceLabel: vendor.sourceLabel || 'Vendor',
                          })
                        }
                        type="button"
                      >
                        View
                      </button>
                      {renderDeleteButton(vendor)}
                    </div>
                  )}
                  listing={vendor.sourceListing}
                  sourceLabel={vendor.sourceLabel || 'Vendor'}
                />
              ) : vendor.sourceIrrigationListing ? (
                <IrrigationServiceListingCard
                  item={vendor.sourceIrrigationListing}
                  sourceLabel={vendor.sourceLabel || 'Vendor'}
                  footer={(
                    <div className="flex items-center justify-between gap-2 border-t border-gray-100 bg-gray-50 p-3">
                      <button
                        className="rounded-lg border border-gray-300 px-3 py-1.5 text-xs font-semibold text-gray-700 transition hover:bg-white"
                        onClick={() => setViewingIrrigationListing(vendor.sourceIrrigationListing)}
                        type="button"
                      >
                        View
                      </button>
                      {renderDeleteButton(vendor)}
                    </div>
                  )}
                />
              ) : vendor.sourceLabourListing ? (
                <AgentLabourListingCard
                  item={vendor.sourceLabourListing}
                  sourceLabel={vendor.sourceLabel || 'Vendor'}
                  footer={(
                    <div className="flex items-center justify-between gap-2 border-t border-gray-100 bg-gray-50 p-3">
                      <button
                        className="rounded-lg border border-gray-300 px-3 py-1.5 text-xs font-semibold text-gray-700 transition hover:bg-white"
                        onClick={() => setViewingPostedService({ type: 'LABOUR', listing: vendor.sourceLabourListing, vendor })}
                        type="button"
                      >
                        View
                      </button>
                      {renderDeleteButton(vendor)}
                    </div>
                  )}
                />
              ) : vendor.sourceFencingListing ? (
                <AgentFencingListingCard
                  item={vendor.sourceFencingListing}
                  sourceLabel={vendor.sourceLabel || 'Vendor'}
                  footer={(
                    <div className="flex items-center justify-between gap-2 border-t border-gray-100 bg-gray-50 p-3">
                      <button
                        className="rounded-lg border border-gray-300 px-3 py-1.5 text-xs font-semibold text-gray-700 transition hover:bg-white"
                        onClick={() => setViewingPostedService({ type: 'FENCING', listing: vendor.sourceFencingListing, vendor })}
                        type="button"
                      >
                        View
                      </button>
                      {renderDeleteButton(vendor)}
                    </div>
                  )}
                />
              ) : vendor.sourceStorageListing ? (
                <AgentStorageListingCard
                  item={vendor.sourceStorageListing}
                  sourceLabel={vendor.sourceLabel || 'Vendor'}
                  footer={(
                    <div className="flex items-center justify-between gap-2 border-t border-gray-100 bg-gray-50 p-3">
                      <button
                        className="rounded-lg border border-gray-300 px-3 py-1.5 text-xs font-semibold text-gray-700 transition hover:bg-white"
                        onClick={() => setViewingPostedService({ type: 'STORAGE', listing: vendor.sourceStorageListing, vendor })}
                        type="button"
                      >
                        View
                      </button>
                      {renderDeleteButton(vendor)}
                    </div>
                  )}
                />
              ) : vendor.sourceAgroInputListing ? (
                <AgentAgroInputListingCard
                  item={vendor.sourceAgroInputListing}
                  sourceLabel={vendor.sourceLabel || 'Vendor'}
                  footer={(
                    <div className="flex items-center justify-between gap-2 border-t border-gray-100 bg-gray-50 p-3">
                      <button
                        className="rounded-lg border border-gray-300 px-3 py-1.5 text-xs font-semibold text-gray-700 transition hover:bg-white"
                        onClick={() => setViewingPostedService({ type: 'SEEDS', listing: vendor.sourceAgroInputListing, vendor })}
                        type="button"
                      >
                        View
                      </button>
                      {renderDeleteButton(vendor)}
                    </div>
                  )}
                />
              ) : (
                <article className="rounded-xl border border-[#edf0ed] bg-white p-5 shadow-[0_3px_12px_rgba(27,72,43,0.05)]">
              <div className="flex items-start justify-between gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-orange-50 text-orange-700" aria-hidden="true">
                  <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.7">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M3 16h13l2-6h3l-1 6h1v3h-2a2 2 0 0 1-4 0H9a2 2 0 0 1-4 0H3v-3Z" />
                    <path strokeLinecap="round" strokeLinejoin="round" d="M5 16V9h8l3 7M8 9V6h4v3M5 19a2 2 0 1 0 4 0m6 0a2 2 0 1 0 4 0" />
                  </svg>
                </span>
                <span className={`rounded-full px-2 py-1 text-[10px] font-semibold ${vendor.availability === 'Available' ? 'bg-green-50 text-green-700' : 'bg-amber-50 text-amber-700'}`}>
                  {vendor.availability || 'Available'}
                </span>
              </div>
              <p className="mt-1 flex items-center gap-1 text-xs text-[#718074]"><span aria-hidden="true">⌖</span>{vendor.location || 'Location not provided'}</p>
              <div className="mt-2">
                <PostedByBadge sourceLabel={vendor.sourceLabel} />
              </div>
              {vendor.serviceLabel ? (
                <div className="mt-3">
                  <p className="text-xs font-semibold text-green-700">{vendor.serviceLabel}</p>
                  <p className="mt-1 text-xs text-[#718074]">{vendor.machineCategory}</p>
                  <div className="mt-2 flex items-center justify-between gap-3">
                    <span className="text-sm font-semibold text-[#27382d]">{vendor.machineDisplayName}</span>
                    <span className="shrink-0 text-sm font-bold text-[#27382d]">{vendor.price}</span>
                  </div>
                </div>
              ) : (
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {(vendor.offerings?.length && typeof vendor.offerings[0] === 'object'
                    ? vendor.machines
                    : (vendor.offerings || vendor.machines || [])
                  ).map((item) => (
                    <span className="rounded-md bg-[#f1f5f7] px-2 py-1 text-[10px] text-[#526057]" key={typeof item === 'string' ? item : item.id}>
                      {typeof item === 'string' ? item : item.name || item.type}
                    </span>
                  ))}
                </div>
              )}
              <div className="mt-3 flex items-center justify-between border-t border-[#edf0ed] pt-3">
                <span className="flex items-center gap-1 text-xs text-[#526057]"><span aria-hidden="true" className="text-amber-400">★</span>{vendor.rating || 'New'}</span>
                {!vendor.serviceLabel && (
                  <span className="text-xs font-bold text-[#27382d]">{vendor.price || 'Posted listing'}</span>
                )}
              </div>
              <p className={`mt-2 text-[10px] font-medium ${vendor.verified ? 'text-green-700' : 'text-amber-700'}`}>
                {vendor.verified ? '✓ Verified vendor' : 'Verification pending'}
              </p>
              <div className="mt-3 flex items-center justify-between gap-2">
                <button
                  className="rounded-lg border border-gray-300 px-3 py-1.5 text-xs font-semibold text-gray-700 transition hover:bg-gray-50"
                  onClick={() => setViewingGenericVendor(vendor)}
                  type="button"
                >
                  View
                </button>
                {renderDeleteButton(vendor)}
              </div>
                </article>
              )}
            </div>
          ))}
        </section>
      ) : vendorServicesLoading ? (
        <p className="rounded-xl bg-white p-8 text-center text-sm text-gray-500">Loading posted vendor listings...</p>
      ) : (
        <p className="rounded-xl bg-white p-8 text-center text-sm text-gray-500">No vendor listings match your search.</p>
      )}
      {viewingListing && (
        <MachineryListingDetailsDialog
          listing={viewingListing}
          onClose={() => setViewingListing(null)}
        />
      )}
      {viewingIrrigationListing && (
        <IrrigationListingDetailsDialog
          listing={viewingIrrigationListing}
          onClose={() => setViewingIrrigationListing(null)}
        />
      )}
      {viewingPostedService && (
        <VendorServiceListingDetailsDialog
          listing={viewingPostedService.listing}
          type={viewingPostedService.type}
          vendor={viewingPostedService.vendor}
          onClose={() => setViewingPostedService(null)}
        />
      )}
      {viewingGenericVendor && (
        <GenericVendorDetailsDialog
          vendor={viewingGenericVendor}
          onClose={() => setViewingGenericVendor(null)}
        />
      )}
    </AgentWorkspace>
  )
}

function MachineryListingDetailsDialog({ listing, onClose }) {
  const fields = [
    ['Posted by', listing.sourceLabel || listing.listingSource || 'Vendor'],
    ['Machine category', listing.category],
    ['Machine name', listing.machineName],
    ['Provider / company', listing.company],
    ['Contact number', listing.vendorPhone || listing.farmerPhone || listing.contactNumber || listing.phone],
    ['Variant', listing.machineVariant],
    ['Machine type', listing.itemType],
    ['Price', `₹${Number(listing.price || 0).toLocaleString('en-IN')} / ${String(listing.priceUnit || 'Day').toLowerCase()}`],
    ['Available machines', listing.quantity],
    ['Rental duration', listing.duration && `${listing.duration} ${Number(listing.duration) === 1 ? 'day' : 'days'}`],
    ['Condition', listing.condition],
    ['Years used', listing.yearsUsed],
    ['Location', listing.location],
    ['Available from', listing.availableFrom],
    ['Available until', listing.availableTo],
    ['Description', listing.description],
  ].filter(([, value]) => value !== undefined && value !== null && String(value).trim() !== '')

  return (
    <div className="fixed inset-0 z-[110] flex items-center justify-center bg-slate-950/50 p-4" onClick={onClose}>
      <section
        aria-labelledby="machinery-listing-details-title"
        aria-modal="true"
        className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl"
        onClick={(event) => event.stopPropagation()}
        role="dialog"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-gray-900" id="machinery-listing-details-title">
              {listing.machineName || 'Machinery listing'}
            </h2>
            <p className="mt-1 text-sm text-gray-500">
              Posted by {listing.sourceLabel || listing.listingSource || 'Vendor'}
            </p>
          </div>
          <button
            aria-label="Close listing details"
            className="text-2xl leading-none text-gray-400 hover:text-gray-700"
            onClick={onClose}
            type="button"
          >
            ×
          </button>
        </div>
        {listing.imageUrl && (
          <img
            alt={listing.machineName || 'Machinery listing'}
            className="mt-5 max-h-64 w-full rounded-xl object-cover"
            onError={(event) => {
              event.currentTarget.hidden = true
            }}
            src={resolveUploadedFileUrl(listing.imageUrl)}
          />
        )}
        <dl className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
          {fields.map(([label, value]) => (
            <div className="rounded-xl border border-gray-100 px-4 py-3" key={label}>
              <dt className="text-xs text-gray-500">{label}</dt>
              <dd className="mt-1 break-words text-sm font-medium text-gray-900">{value}</dd>
            </div>
          ))}
        </dl>
        <button
          className="mt-6 w-full rounded-xl bg-green-700 py-3 text-sm font-semibold text-white hover:bg-green-800"
          onClick={onClose}
          type="button"
        >
          Close details
        </button>
      </section>
    </div>
  )
}

function IrrigationListingDetailsDialog({ listing, onClose }) {
  const fields = [
    ['Service name', listing.serviceName],
    ['Service type', listing.serviceType],
    ['Vendor name', listing.vendorName || listing.businessName || listing.company],
    ['Contact number', listing.vendorPhone || listing.contactNumber || listing.phone],
    ['Pricing basis', listing.priceOrQuotation],
    ['Base price', listing.basePrice ? `₹${Number(listing.basePrice).toLocaleString('en-IN')}` : ''],
    ['Installation charges', listing.installationCharges ? `₹${Number(listing.installationCharges).toLocaleString('en-IN')}` : ''],
    ['Equipment / parts offered', listing.equipmentOffered],
    ['Service coverage', listing.serviceCoverage],
    ['Warranty period', listing.warrantyPeriod],
    ['Description', listing.description],
  ].filter(([, value]) => value !== undefined && value !== null && String(value).trim() !== '')

  return (
    <div className="fixed inset-0 z-[110] flex items-center justify-center bg-slate-950/50 p-4" onClick={onClose}>
      <section
        aria-labelledby="irrigation-listing-details-title"
        aria-modal="true"
        className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl"
        onClick={(event) => event.stopPropagation()}
        role="dialog"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-gray-900" id="irrigation-listing-details-title">
              {listing.serviceName || 'Irrigation listing'}
            </h2>
            <p className="mt-1 text-sm text-gray-500">Posted vendor listing details</p>
          </div>
          <button
            aria-label="Close listing details"
            className="text-2xl leading-none text-gray-400 hover:text-gray-700"
            onClick={onClose}
            type="button"
          >
            ×
          </button>
        </div>
        {listing.imageUrl && (
          <img
            alt={listing.serviceName || 'Irrigation listing'}
            className="mt-5 max-h-64 w-full rounded-xl object-cover"
            onError={(event) => {
              event.currentTarget.hidden = true
            }}
            src={resolveUploadedFileUrl(listing.imageUrl)}
          />
        )}
        <dl className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
          {fields.map(([label, value]) => (
            <div className="rounded-xl border border-gray-100 px-4 py-3" key={label}>
              <dt className="text-xs text-gray-500">{label}</dt>
              <dd className="mt-1 break-words text-sm font-medium text-gray-900">{value}</dd>
            </div>
          ))}
        </dl>
        <button
          className="mt-6 w-full rounded-xl bg-green-700 py-3 text-sm font-semibold text-white hover:bg-green-800"
          onClick={onClose}
          type="button"
        >
          Close details
        </button>
      </section>
    </div>
  )
}

function VendorServiceListingDetailsDialog({ listing, type, vendor, onClose }) {
  const maleHours = listing.maleWorkingHours
    ? `${listing.maleWorkingHours}h (${listing.maleStartTime || '—'}–${listing.maleEndTime || '—'})`
    : ''
  const femaleHours = listing.femaleWorkingHours
    ? `${listing.femaleWorkingHours}h (${listing.femaleStartTime || '—'}–${listing.femaleEndTime || '—'})`
    : ''
  const fields = type === 'LABOUR'
    ? [
        ['Service name', listing.serviceName],
        ['Service type', listing.serviceType],
        ['Daily wage details', listing.priceOrQuotation],
        ['Total workers', listing.labourCapacity],
        ['Male crew', listing.maleCount],
        ['Male wage per day', listing.maleWage],
        ['Male working hours', maleHours],
        ['Female crew', listing.femaleCount],
        ['Female wage per day', listing.femaleWage],
        ['Female working hours', femaleHours],
        ['Work specialisation', listing.workSpecialisation],
        ['Transportation', listing.transportationAvailable === true
          ? 'Transportation provided to field'
          : listing.transportationAvailable === false
            ? 'Transportation not provided'
            : 'Not specified'],
        ['Location', listing.location || vendor.location],
        ['Description', listing.description],
      ]
    : type === 'SEEDS'
      ? [
        ['Product name', listing.productName || listing.serviceName],
        ['Main category', listing.mainCategory],
        ['Product category', listing.productCategory],
        ['Brand', listing.brand],
        ['Classification', listing.organicChemical],
        ['Price', listing.price !== undefined && listing.price !== ''
          ? `₹${Number(listing.price).toLocaleString('en-IN')} / ${listing.unit || 'unit'}`
          : listing.priceOrQuotation],
        ['Available quantity', listing.quantityAvailable],
        ['Pack size', listing.packSize],
        ['Crop suitability', listing.cropSuitability],
        ['Seed variety', listing.seedVariety],
        ['Germination rate', listing.germinationRate],
        ['NPK composition', listing.npkRatio],
        ['Target deficiency', listing.targetDeficiency],
        ['Fertilizer form', listing.fertilizerForm],
        ['Target pest', listing.problemPestAddressed],
        ['Active ingredient', listing.activeIngredient],
        ['Dosage per acre', listing.dosagePerAcre],
        ['Location', listing.location || vendor.location],
        ['Description', listing.description],
      ]
      : type === 'FENCING'
      ? [
        ['Service name', listing.serviceName],
        ['Fencing type', listing.fencingType],
        ['Pricing basis', listing.priceOrQuotation],
        ['Price per unit', listing.price !== undefined ? `₹${Number(listing.price).toLocaleString('en-IN')} / ${listing.priceUnit || 'Running Ft'}` : ''],
        ['Material specifications', listing.materialSpecs],
        ['Wire gauge', listing.wireGauge],
        ['Post type', listing.postType],
        ['Post spacing', listing.postSpacing],
        ['Coating type', listing.coatingType],
        ['Solar specifications', listing.solarSpecs],
        ['Service coverage', listing.serviceCoverage],
        ['Installation turnaround', listing.installationTurnaround],
        ['Warranty period', listing.warrantyPeriod],
        ['Maintenance details', listing.maintenanceDetails],
        ['Description', listing.description],
      ]
      : [
        ['Service name', listing.serviceName],
        ['Service type', listing.serviceType],
        ['Storage facility', listing.storageType],
        ['Total capacity', listing.storageCapacity],
        ['Available capacity', listing.availableCapacity],
        ['Suitable crops', listing.buyerTargetCrops],
        ['Storage rent', listing.priceOrQuotation],
        ['Base price', listing.basePrice !== undefined &&
          listing.basePrice !== null &&
          listing.basePrice !== '' &&
          Number.isFinite(Number(listing.basePrice))
          ? `₹${Number(listing.basePrice).toLocaleString('en-IN')} / ${listing.weightUnit || 'Per Bag'} / ${listing.rentalDuration || 'Per Month'}`
          : ''],
        ['Location', listing.location || vendor.location],
        ['Description', listing.description],
      ]
  const visibleFields = [
    ['Vendor', vendor.name],
    ['Contact number', vendor.phone],
    ...fields,
  ].filter(([, value]) => value !== undefined && value !== null && String(value).trim() !== '')
  const title = type === 'SEEDS'
    ? listing.productName || listing.serviceName || 'Agro-input product'
    : listing.serviceName || (
    type === 'LABOUR'
      ? 'Farm Labour listing'
      : type === 'FENCING'
        ? 'Fencing listing'
        : 'Storage listing'
  )
  const listingImage =
    type === 'SEEDS' &&
    (!listing.imageUrl ||
      listing.imageUrl === seedImage ||
      listing.imageUrl.endsWith('/seeds.png'))
      ? AGRO_INPUT_FALLBACK_IMAGE
      : listing.imageUrl

  return (
    <div className="fixed inset-0 z-[110] flex items-center justify-center bg-slate-950/50 p-4" onClick={onClose}>
      <section
        aria-labelledby="vendor-service-listing-details-title"
        aria-modal="true"
        className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl"
        onClick={(event) => event.stopPropagation()}
        role="dialog"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-gray-900" id="vendor-service-listing-details-title">
              {title}
            </h2>
            <p className="mt-1 text-sm text-gray-500">Posted vendor listing details</p>
          </div>
          <button
            aria-label="Close listing details"
            className="text-2xl leading-none text-gray-400 hover:text-gray-700"
            onClick={onClose}
            type="button"
          >
            ×
          </button>
        </div>
        {listingImage && (
          <img
            alt={title}
            className="mt-5 max-h-64 w-full rounded-xl object-cover"
            onError={(event) => {
              event.currentTarget.hidden = true
            }}
            src={resolveUploadedFileUrl(listingImage)}
          />
        )}
        <dl className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
          {visibleFields.map(([label, value]) => (
            <div className="rounded-xl border border-gray-100 px-4 py-3" key={label}>
              <dt className="text-xs text-gray-500">{label}</dt>
              <dd className="mt-1 whitespace-pre-wrap break-words text-sm font-medium text-gray-900">{value}</dd>
            </div>
          ))}
        </dl>
        <button
          className="mt-6 w-full rounded-xl bg-green-700 py-3 text-sm font-semibold text-white hover:bg-green-800"
          onClick={onClose}
          type="button"
        >
          Close details
        </button>
      </section>
    </div>
  )
}

function GenericVendorDetailsDialog({ vendor, onClose }) {
  const offerings = (vendor.offerings || vendor.machines || [])
    .map((item) => typeof item === 'string' ? item : item.name || item.type || '')
    .filter(Boolean)
  const fields = [
    ['Vendor', vendor.name],
    ['Vendor type', vendor.sourceLabel || 'Vendor'],
    ['Categories', (vendor.categories || []).join(', ')],
    ['Posted offerings', offerings.join(', ')],
    ['Price', vendor.price],
    ['Location', vendor.location],
    ['Phone', vendor.phone],
    ['Availability', vendor.availability],
    ['Rating', vendor.rating],
    ['Verification', vendor.verified ? 'Verified vendor' : 'Verification pending'],
  ].filter(([, value]) => value !== undefined && value !== null && String(value).trim() !== '')

  return (
    <div className="fixed inset-0 z-[110] flex items-center justify-center bg-slate-950/50 p-4" onClick={onClose}>
      <section
        aria-labelledby="generic-vendor-details-title"
        aria-modal="true"
        className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl"
        onClick={(event) => event.stopPropagation()}
        role="dialog"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-gray-900" id="generic-vendor-details-title">
              {vendor.name || 'Vendor details'}
            </h2>
            <p className="mt-1 text-sm text-gray-500">Posted vendor listing details</p>
          </div>
          <button
            aria-label="Close vendor details"
            className="text-2xl leading-none text-gray-400 hover:text-gray-700"
            onClick={onClose}
            type="button"
          >
            ×
          </button>
        </div>
        <dl className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
          {fields.map(([label, value]) => (
            <div className="rounded-xl border border-gray-100 px-4 py-3" key={label}>
              <dt className="text-xs text-gray-500">{label}</dt>
              <dd className="mt-1 whitespace-pre-wrap break-words text-sm font-medium text-gray-900">{value}</dd>
            </div>
          ))}
        </dl>
        <button
          className="mt-6 w-full rounded-xl bg-green-700 py-3 text-sm font-semibold text-white hover:bg-green-800"
          onClick={onClose}
          type="button"
        >
          Close details
        </button>
      </section>
    </div>
  )
}

export function AgentDailyUpdatesPage() {
  const [updates, setUpdates] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true

    async function refreshDailyUpdates() {
      try {
        const response = await dailyUpdateApi.getAllUpdates()
        const remoteUpdates = getDailyUpdateItems(response)
        if (active) {
          setUpdates(sortDailyUpdates(remoteUpdates))
          setError('')
        }
      } catch (loadError) {
        console.error('Unable to load daily updates for the agent workspace.', loadError)
        if (active) {
          setError(loadError?.message || 'Could not load daily updates from the database.')
        }
      } finally {
        if (active) setLoading(false)
      }
    }

    function handleDailyUpdate() {
      refreshDailyUpdates()
    }

    refreshDailyUpdates()
    window.addEventListener('raithanna-agri-daily-update', handleDailyUpdate)
    const refreshInterval = window.setInterval(refreshDailyUpdates, 30000)
    return () => {
      active = false
      window.clearInterval(refreshInterval)
      window.removeEventListener('raithanna-agri-daily-update', handleDailyUpdate)
    }
  }, [])

  return (
    <AgentWorkspace
      title="Daily Updates"
      subtitle="Weather, market prices, and crop suggestions shared with farmers."
    >
      {error && (
        <p className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800" role="status">
          {error}
        </p>
      )}
      <div className="space-y-6">
        <DailyReports />
        <section aria-labelledby="recent-daily-updates-heading">
          <h2 className="mb-3 text-lg font-bold text-[#19364a]" id="recent-daily-updates-heading">
            Recent Updates
          </h2>
          {loading && updates.length === 0 ? (
            <div className="rounded-xl border border-gray-200 bg-white p-10 text-center text-sm text-gray-500">
              Loading daily updates...
            </div>
          ) : updates.length === 0 ? (
            <div className="rounded-xl border border-gray-200 bg-white p-10 text-center text-sm text-gray-500">
              No daily updates have been posted yet.
            </div>
          ) : (
            <div className="space-y-4">
              {updates.map((update, index) => (
                <DailyUpdateCard
                  key={update.id || `${update.createdAt || 'daily-update'}-${index}`}
                  update={update}
                />
              ))}
            </div>
          )}
        </section>
      </div>
    </AgentWorkspace>
  )
}

function unwrapApiList(res) {
  if (res && res.success && Array.isArray(res.data)) return res.data
  if (Array.isArray(res)) return res
  if (res && Array.isArray(res.data)) return res.data
  return []
}

function normalizeBookingProgressLabel(item) {
  const progressMap = item?.progress?.needStatuses
  if (!progressMap || typeof progressMap !== 'object') return ''
  const entries = Object.values(progressMap)
  if (entries.length === 0) return ''
  const doneCount = entries.filter(Boolean).length
  return `${doneCount}/${entries.length} steps`
}

async function fetchAgentTrackingRecords(activeUser) {
  const agentId = activeUser?.id ? String(activeUser.id) : ''
  const mobile = activeUser?.mobile || ''
  const name = activeUser?.fullName || activeUser?.name || ''

  const [agentRes, soilRes, machineryRes, visitRes] = await Promise.allSettled([
    agentApi.getRequests(agentId, mobile, name),
    soilTestingApi.getRequests(),
    vendorServiceApi.getMachineryRequests(),
    farmVisitApi.getRequests(),
  ])

  const allRejected = [agentRes, soilRes, machineryRes, visitRes].every((r) => r.status === 'rejected')
  if (allRejected) {
    throw agentRes.reason || new Error('Unable to load booking & tracking data from the server.')
  }

  const cropRequests = agentRes.status === 'fulfilled'
    ? unwrapApiList(agentRes.value).map((item) => ({
        id: item.id,
        category: item.category || 'Crop Support',
        farmer: item.farmer || item.farmerName || 'Farmer',
        location: item.location || '',
        service: (item.requirements || []).join(', ') || item.crop || 'Crop Support',
        scheduleDate: item.requestedDate || 'Pending',
        scheduleDetail: item.duration || '',
        status: item.status || 'New',
        progressDetail: normalizeBookingProgressLabel(item),
        createdAt: item.createdAt || '',
      }))
    : []

  const soilRequests = soilRes.status === 'fulfilled'
    ? unwrapApiList(soilRes.value).map((item) => ({
        id: item.id,
        category: 'Soil Testing',
        farmer: item.farmerName || 'Farmer',
        location: item.location || '',
        service: item.crop ? `Soil Testing (${item.crop})` : 'Soil Testing',
        scheduleDate: item.requestedOn || 'Pending',
        scheduleDetail: item.farmerPhone ? `+91 ${item.farmerPhone}` : '',
        status: item.status || 'Pending',
        progressDetail: '',
        createdAt: item.createdAt || '',
      }))
    : []

  const machineryRequests = machineryRes.status === 'fulfilled'
    ? unwrapApiList(machineryRes.value).map((item) => ({
        id: item.id,
        category: 'Machinery Booking',
        farmer: item.farmerName || 'Farmer',
        location: item.location || '',
        service: item.acres ? `${item.machineryType} (${item.acres} acres)` : (item.machineryType || 'Machinery'),
        scheduleDate: item.date || 'Pending',
        scheduleDetail: item.farmerPhone ? `+91 ${item.farmerPhone}` : '',
        status: item.status || 'Pending',
        progressDetail: '',
        createdAt: item.createdAt || '',
      }))
    : []

  const farmVisits = visitRes.status === 'fulfilled'
    ? unwrapApiList(visitRes.value).map((item) => ({
        id: item.id,
        category: 'Farm Visit',
        farmer: item.farmer || item.visitorName || 'Farmer',
        location: item.mandal || '',
        service: `Farm Visit · ${item.crop || 'Farm'}${item.visitorName ? ` (Visitor: ${item.visitorName})` : ''}`,
        scheduleDate: item.visitDate || 'Pending',
        scheduleDetail: item.visitTime || '',
        status: item.status || 'Pending',
        progressDetail: '',
        createdAt: item.submittedAt || '',
      }))
    : []

  return [...cropRequests, ...soilRequests, ...machineryRequests, ...farmVisits].sort((a, b) => {
    const timeA = Date.parse(a.createdAt || '') || 0
    const timeB = Date.parse(b.createdAt || '') || 0
    return timeB - timeA
  })
}

function useAgentTrackingRecords() {
  const [currentUser, setCurrentUser] = useState(() => getCurrentUser())
  const [records, setRecords] = useState(() =>
    getAgentRequests(currentUser?.id).map((item) => ({
      id: item.id,
      category: item.category || 'Crop Support',
      farmer: item.farmer || item.farmerName || 'Farmer',
      location: item.location || '',
      service: (item.requirements || []).join(', ') || item.crop || 'Crop Support',
      scheduleDate: item.requestedDate || 'Pending',
      scheduleDetail: item.duration || '',
      status: item.status || 'New',
      progressDetail: normalizeBookingProgressLabel(item),
      createdAt: item.createdAt || '',
    })),
  )
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true

    async function load(userOverride = undefined) {
      const resolvedUser = userOverride !== undefined ? userOverride : getCurrentUser()
      if (!resolvedUser?.id && !resolvedUser?.mobile) {
        if (active) setLoading(false)
        return
      }
      if (active) {
        setCurrentUser(resolvedUser)
        setLoading(true)
      }
      try {
        const list = await fetchAgentTrackingRecords(resolvedUser)
        if (active) {
          setRecords(list)
          setError('')
        }
      } catch (err) {
        console.error('Unable to load bookings from database:', err)
        if (active) {
          setError('Unable to load booking & tracking data from the server. Please try again.')
        }
      } finally {
        if (active) setLoading(false)
      }
    }

    const existing = getCurrentUser()
    if (existing) {
      load(existing)
    }

    initAuthSession().then((hydrated) => {
      if (active) {
        load(hydrated || getCurrentUser())
      }
    })

    const handleAuth = (event) => {
      if (active) load(event?.detail ?? getCurrentUser())
    }
    const handleRefresh = () => {
      if (active) load(getCurrentUser())
    }

    window.addEventListener(AUTH_CHANGE_EVENT, handleAuth)
    window.addEventListener('raithanna-agent-requests-updated', handleRefresh)
    window.addEventListener('raithanna-soil-requests-updated', handleRefresh)
    return () => {
      active = false
      window.removeEventListener(AUTH_CHANGE_EVENT, handleAuth)
      window.removeEventListener('raithanna-agent-requests-updated', handleRefresh)
      window.removeEventListener('raithanna-soil-requests-updated', handleRefresh)
    }
  }, [])

  return { records, loading, error }
}

export function BookingsPage() {
  const [query, setQuery] = useState('')
  const { records, loading, error } = useAgentTrackingRecords()

  const activeRequests = records.filter((item) => {
    const normalized = String(item.status || '').trim().toLowerCase()
    return normalized !== 'completed' && normalized !== 'cancelled' && normalized !== 'rejected'
  })
  const filtered = activeRequests.filter((item) =>
    `${item.id} ${item.category} ${item.farmer} ${item.location} ${item.service} ${item.status}`.toLowerCase().includes(query.toLowerCase()),
  )

  return (
    <AgentWorkspace title="Booking & Tracking" subtitle="Monitor active farmer services from confirmation to completion." search={query} onSearch={setQuery}>
      {error && (
        <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
          {error}
        </div>
      )}
      <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white shadow-sm">
        <table className="w-full min-w-[760px] text-left text-sm">
          <thead className="bg-gray-50 text-xs uppercase text-gray-500"><tr><th className="px-5 py-3">Request</th><th className="px-5 py-3">Farmer</th><th className="px-5 py-3">Service</th><th className="px-5 py-3">Schedule</th><th className="px-5 py-3">Progress</th></tr></thead>
          <tbody>
            {loading && filtered.length === 0 ? (
              <tr>
                <td className="px-5 py-10 text-center text-sm text-gray-500" colSpan={5}>
                  Loading active bookings &amp; tracking records...
                </td>
              </tr>
            ) : filtered.length === 0 ? (
              <tr>
                <td className="px-5 py-10 text-center text-sm text-gray-500" colSpan={5}>
                  {query
                    ? 'No matching active bookings found.'
                    : 'No active bookings found right now. Check Request History for finished or cancelled services.'}
                </td>
              </tr>
            ) : (
              filtered.map((item) => (
                <tr className="border-t border-gray-100" key={`${item.category}-${item.id}`}>
                  <td className="px-5 py-4 font-bold">
                    {item.id}
                    <p className="mt-0.5 text-xs font-medium text-gray-500">{item.category}</p>
                  </td>
                  <td className="px-5 py-4">
                    {item.farmer}
                    <p className="text-xs text-gray-500">{item.location || 'Location not provided'}</p>
                  </td>
                  <td className="px-5 py-4">{item.service}</td>
                  <td className="px-5 py-4">
                    {item.scheduleDate}
                    {item.scheduleDetail && <p className="text-xs text-gray-500">{item.scheduleDetail}</p>}
                  </td>
                  <td className="px-5 py-4">
                    <span className="rounded-full bg-amber-50 px-2.5 py-1 text-xs font-bold capitalize text-amber-700">
                      {item.status}
                    </span>
                    {item.progressDetail && (
                      <p className="mt-1 text-xs text-gray-500">{item.progressDetail}</p>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </AgentWorkspace>
  )
}

export function CompletedRequestsPage() {
  const [query, setQuery] = useState('')
  const [selectedStatus, setSelectedStatus] = useState('Completed')
  const { records, loading, error } = useAgentTrackingRecords()

  const searchFiltered = records.filter((item) =>
    `${item.id} ${item.category} ${item.farmer} ${item.location} ${item.service}`.toLowerCase().includes(query.toLowerCase()),
  )
  const requestGroups = [
    {
      status: 'Completed',
      title: 'Completed Requests',
      emptyMessage: 'No completed requests yet.',
      badgeClass: 'bg-green-100 text-green-700',
    },
    {
      status: 'Cancelled',
      title: 'Cancelled Requests',
      emptyMessage: 'No cancelled requests yet.',
      badgeClass: 'bg-red-100 text-red-700',
    },
  ]
  function getRequestsForStatus(status) {
    return searchFiltered.filter((item) => {
      const requestStatus = String(item.status || '').trim().toLowerCase()
      return status === 'Cancelled'
        ? requestStatus === 'cancelled' || requestStatus === 'canceled'
        : requestStatus === status.toLowerCase()
    })
  }

  const selectedGroup = requestGroups.find((group) => group.status === selectedStatus)
  const selectedRequests = getRequestsForStatus(selectedStatus)

  return (
    <AgentWorkspace title="Request History" subtitle="Review completed and cancelled farmer requests." search={query} onSearch={setQuery}>
      {error && (
        <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
          {error}
        </div>
      )}
      <div aria-label="Request history status" className="mb-4 flex flex-wrap gap-2" role="group">
        {requestGroups.map((group) => {
          const isSelected = selectedStatus === group.status
          const count = getRequestsForStatus(group.status).length

          return (
            <button
              aria-pressed={isSelected}
              className={`inline-flex items-center gap-2 rounded-lg border px-4 py-2 text-sm font-semibold transition ${
                isSelected
                  ? group.status === 'Completed'
                    ? 'border-green-600 bg-green-600 text-white'
                    : 'border-red-600 bg-red-600 text-white'
                  : 'border-gray-200 bg-white text-gray-700 hover:bg-gray-50'
              }`}
              key={group.status}
              onClick={() => setSelectedStatus(group.status)}
              type="button"
            >
              {group.title}
              <span className={`rounded-full px-2 py-0.5 text-xs ${isSelected ? 'bg-white/20' : 'bg-gray-100 text-gray-600'}`}>
                {count}
              </span>
            </button>
          )
        })}
      </div>
      {loading && records.length === 0 ? (
        <div className="rounded-xl border border-gray-200 bg-white p-10 text-center text-sm text-gray-500">
          Loading request history...
        </div>
      ) : (
        <section className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
          <div className="flex items-center justify-between border-b border-gray-100 px-5 py-4">
            <h2 className="font-semibold text-gray-900">{selectedGroup.title}</h2>
            <span className="text-xs text-gray-500">{selectedRequests.length} requests</span>
          </div>
          {selectedRequests.length ? (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-left text-sm">
                <thead className="bg-gray-50 text-xs uppercase text-gray-500">
                  <tr>
                    <th className="px-5 py-3">Request</th>
                    <th className="px-5 py-3">Farmer</th>
                    <th className="px-5 py-3">Requirements</th>
                    <th className="px-5 py-3">Location</th>
                    <th className="px-5 py-3">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {selectedRequests.map((item) => (
                    <tr className="border-t border-gray-100" key={`${item.category}-${item.id}`}>
                      <td className="px-5 py-4 font-bold">
                        {item.id}
                        <p className="mt-0.5 text-xs font-medium text-gray-500">{item.category}</p>
                      </td>
                      <td className="px-5 py-4">{item.farmer}</td>
                      <td className="px-5 py-4">{item.service}</td>
                      <td className="px-5 py-4">{item.location || 'Location not provided'}</td>
                      <td className="px-5 py-4">
                        <span className={`rounded-full px-2 py-1 text-xs font-bold ${selectedGroup.badgeClass}`}>
                          {selectedGroup.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="p-8 text-center text-sm text-gray-500">
              {query ? 'No requests match your search.' : selectedGroup.emptyMessage}
            </div>
          )}
        </section>
      )}
    </AgentWorkspace>
  )
}
