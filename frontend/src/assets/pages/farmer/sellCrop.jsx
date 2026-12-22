import { useEffect, useMemo, useState } from 'react'
import { CalendarDays, IndianRupee, MapPin, Pencil, Ruler, Sprout, Trash2, X } from 'lucide-react'
import {
  addBusinessListing,
  deleteBusinessListing,
  getBusinessListings,
  syncBusinessListingsFromBackend,
  updateBusinessListing,
  BUSINESS_LISTING_UPDATED_EVENT,
} from '../../../services/businessListings.js'
import { buyerOrderApi, notificationMessageApi, resolveUploadedFileUrl, uploadImage } from '../../../services/api.js'
import { farmingTypeHierarchy } from './farmingTypes.js'
import { getCurrentUser, AUTH_CHANGE_EVENT, initAuthSession } from '../../../services/authSession.js'

function normalizePhoneDigits(phone) {
  const digits = String(phone || '').replace(/\D/g, '')
  return digits.length > 10 ? digits.slice(-10) : digits
}

const fieldClass =
  'mt-2 w-full rounded-xl border border-[#d7e0eb] bg-white px-4 py-3 text-sm text-[#17243a] outline-none placeholder:text-[#8b9bb3] focus:border-green-700 focus:ring-2 focus:ring-green-100'
const fallbackCropImage =
  'https://images.unsplash.com/photo-1500382017468-9049fed747ef?auto=format&fit=crop&w=1000&q=80&fm=jpg'

function readFarmerName() {
  try {
    const user = getCurrentUser()
    return user?.fullName || user?.name || ''
  } catch (error) {
    console.error('Unable to read the farmer profile.', error)
    return ''
  }
}

function readLatestCropListing() {
  try {
    const listings = getBusinessListings('crops')
    return {
      listing: listings[listings.length - 1] || null,
      message: '',
    }
  } catch (error) {
    console.error('Unable to load the latest crop listing.', error)
    return {
      listing: null,
      message: 'Your saved crop listing could not be loaded.',
    }
  }
}

function readPhoto(file) {
  if (!file || file.size === 0) return Promise.resolve('')
  if (file.size > 700 * 1024) {
    return Promise.reject(new Error('Please choose a crop photo smaller than 700 KB.'))
  }

  return uploadImage(file)
}

function formatPrice(value) {
  const amount = Number(value)
  return Number.isFinite(amount)
    ? `₹${amount.toLocaleString('en-IN')}`
    : 'Price on request'
}

function formatRequestedDate(value) {
  if (!value) return 'Not specified'
  const date = new Date(`${String(value).slice(0, 10)}T00:00:00`)
  return Number.isNaN(date.getTime())
    ? 'Not specified'
    : date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
}

function readAdditionalDetails(value) {
  if (!value) return {}
  if (typeof value === 'object' && !Array.isArray(value)) return value
  try {
    const details = JSON.parse(value)
    return details && typeof details === 'object' && !Array.isArray(details) ? details : {}
  } catch (error) {
    console.warn('Could not read additional crop listing details.', error)
    return {}
  }
}

function getOrganicStatus(listing) {
  return listing?.organicStatus || readAdditionalDetails(listing?.additionalDetailsJson).organicStatus || ''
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

export default function SellCrop() {
  const [allListings, setAllListings] = useState(() => getBusinessListings('crops'))
  const [message, setMessage] = useState('')
  const [successNotice, setSuccessNotice] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [shouldScrollToListing, setShouldScrollToListing] = useState(false)
  const [selectedFarmingType, setSelectedFarmingType] = useState('Crop Farming')
  const [organicStatus, setOrganicStatus] = useState('')
  const [currentUser, setCurrentUser] = useState(() => getCurrentUser())
  const [buyerOrders, setBuyerOrders] = useState([])
  const [orderActionError, setOrderActionError] = useState('')
  const [updatingOrderId, setUpdatingOrderId] = useState('')
  const [selectedListingForRequests, setSelectedListingForRequests] = useState(null)
  const [cropListingToDelete, setCropListingToDelete] = useState(null)
  const [isDeletingCrop, setIsDeletingCrop] = useState(false)

  useEffect(() => {
    function loadCrops() {
      setAllListings(getBusinessListings('crops'))
    }

    loadCrops()
    syncBusinessListingsFromBackend('crops')
      .then((crops) => {
        if (Array.isArray(crops)) setAllListings(crops)
      })
      .catch(() => {})

    function handleAuth(event) {
      const u = event?.detail !== undefined ? event.detail : getCurrentUser()
      setCurrentUser(u || null)
      syncBusinessListingsFromBackend('crops')
        .then((crops) => {
          if (Array.isArray(crops)) setAllListings(crops)
        })
        .catch(() => {})
    }

    initAuthSession().then((u) => {
      if (u) setCurrentUser(u)
    })

    window.addEventListener(AUTH_CHANGE_EVENT, handleAuth)
    window.addEventListener(BUSINESS_LISTING_UPDATED_EVENT, loadCrops)
    return () => {
      window.removeEventListener(AUTH_CHANGE_EVENT, handleAuth)
      window.removeEventListener(BUSINESS_LISTING_UPDATED_EVENT, loadCrops)
    }
  }, [])

  useEffect(() => {
    let active = true
    buyerOrderApi.getAllOrders()
      .then((response) => {
        const orders = response?.data || (Array.isArray(response) ? response : [])
        if (!Array.isArray(orders)) {
          throw new Error('The orders response was not a list.')
        }
        if (active) setBuyerOrders(orders)
      })
      .catch((error) => {
        console.error('Unable to load incoming buyer orders.', error)
        if (active) setOrderActionError('Incoming buyer orders could not be loaded. Please refresh and try again.')
      })

    return () => {
      active = false
    }
  }, [])

  const [editingListing, setEditingListing] = useState(null)
  const [isFormOpen, setIsFormOpen] = useState(false)
  const userPhoneDigits = normalizePhoneDigits(currentUser?.mobile || currentUser?.phone)
  const userId = currentUser?.id ? String(currentUser.id) : ''
  const farmerCropListings = useMemo(() => {
    if (!userId && !userPhoneDigits && !currentUser?.fullName) {
      return []
    }
    const mine = allListings.filter((item) =>
      (userId && String(item.farmerId) === userId) ||
      (userPhoneDigits && normalizePhoneDigits(item.farmerPhone) === userPhoneDigits) ||
      (currentUser?.fullName && item.farmerName === currentUser.fullName)
    )
    return mine
  }, [allListings, userId, userPhoneDigits, currentUser])
  const selectedListingOrders = selectedListingForRequests
    ? buyerOrders.filter(
      (order) => String(order.listingId) === String(selectedListingForRequests.id),
    )
    : []

  useEffect(() => {
    if (!shouldScrollToListing) return

    document.getElementById('submitted-crop-listing')?.scrollIntoView({
      behavior: 'smooth',
      block: 'start',
    })
    setShouldScrollToListing(false)
  }, [shouldScrollToListing])

  function scrollToCropForm() {
    requestAnimationFrame(() => {
      document.getElementById('sell-crop-form')?.scrollIntoView({
        behavior: 'smooth',
        block: 'start',
      })
    })
  }

  async function handleSubmit(event) {
    event.preventDefault()
    const form = event.currentTarget
    const formData = new FormData(form)
    setIsSubmitting(true)
    setMessage('')
    setSuccessNotice('')
    try {
      const user = getCurrentUser()
      const photoFile = formData.get('photos')
      const image = await readPhoto(photoFile)
      const farmerLocation = formData.get('location') || [user?.village, user?.mandal, user?.district].filter(Boolean).join(', ') || 'Telangana'
      const cropName = formData.get('crop')
      const selectedOrganicStatus = formData.get('organicStatus') || ''
      const additionalDetails = readAdditionalDetails(editingListing?.additionalDetailsJson)
      if (selectedOrganicStatus) {
        additionalDetails.organicStatus = selectedOrganicStatus
      } else {
        delete additionalDetails.organicStatus
      }
      const listingData = {
        crop: cropName,
        farmerName: formData.get('farmerName') || user?.fullName || user?.name || 'Farmer',
        farmerPhone: user?.mobile || '',
        farmerId: user?.id ? String(user.id) : '',
        farmingType: formData.get('farmingType'),
        organicStatus: selectedOrganicStatus,
        additionalDetailsJson: Object.keys(additionalDetails).length
          ? JSON.stringify(additionalDetails)
          : '',
        landAcres: formData.get('landAcres'),
        quantity: formData.get('quantity'),
        quantityUnit: formData.get('quantityUnit'),
        quality: formData.get('quality'),
        price: formData.get('price'),
        priceUnit: formData.get('priceUnit'),
        listingType: editingListing?.listingType || 'Direct farmer sale',
        harvestDate: formData.get('harvestDate'),
        location: farmerLocation,
        description: formData.get('description'),
      }
      if (image) {
        listingData.image = image
        listingData.photo = photoFile?.name || ''
      }

      if (editingListing) {
        await updateBusinessListing('crops', editingListing.id, listingData)
        setSuccessNotice(`Your crop listing for "${cropName}" has been successfully updated!`)
        setEditingListing(null)
      } else {
        await addBusinessListing('crops', listingData)
        setSuccessNotice(`Your crop listing for "${cropName}" has been successfully saved and posted to the marketplace!`)
      }
      setIsFormOpen(false)
      setShouldScrollToListing(true)
      setSelectedFarmingType('Crop Farming')
      setOrganicStatus('')
      form.reset()
      setAllListings(getBusinessListings('crops'))
    } catch (error) {
      console.error('Unable to save the crop listing.', error)
      setMessage(error.message || 'Unable to save your crop listing. Please try again.')
    } finally {
      setIsSubmitting(false)
    }
  }

  function handleCreateNew() {
    setEditingListing(null)
    setIsFormOpen(true)
    setSelectedFarmingType('Crop Farming')
    setOrganicStatus('')
    setMessage('')
    setSuccessNotice('')
    document.getElementById('sell-crop-form')?.reset()
    scrollToCropForm()
  }

  function handleCloseForm() {
    setIsFormOpen(false)
    setEditingListing(null)
    setSelectedFarmingType('Crop Farming')
    setOrganicStatus('')
    setMessage('')
    setSuccessNotice('')
    document.getElementById('sell-crop-form')?.reset()
  }

  function handleEditCrop(cropItem) {
    setEditingListing(cropItem)
    setIsFormOpen(true)
    setSelectedFarmingType(
      cropItem.farmingType === 'Natural & Organic Farming'
        ? 'Crop Farming'
        : cropItem.farmingType || 'Crop Farming',
    )
    setOrganicStatus(getOrganicStatus(cropItem))
    setMessage('')
    setSuccessNotice('')
    scrollToCropForm()
  }

  function handleDeleteCrop(cropItem) {
    setCropListingToDelete(cropItem)
  }

  async function confirmDeleteCrop() {
    if (!cropListingToDelete || isDeletingCrop) return
    const cropItem = cropListingToDelete
    setIsDeletingCrop(true)
    try {
      await deleteBusinessListing('crops', cropItem.id)
      setSuccessNotice(`Crop listing "${cropItem.crop}" was deleted successfully.`)
      setAllListings(getBusinessListings('crops'))
      setCropListingToDelete(null)
      if (editingListing?.id === cropItem.id) {
        setEditingListing(null)
        setIsFormOpen(false)
      }
    } catch (err) {
      console.error('Failed to delete crop listing', err)
      setMessage('Failed to delete crop listing. Please try again.')
      setCropListingToDelete(null)
    } finally {
      setIsDeletingCrop(false)
    }
  }

  async function updateBuyerOrderStatus(order, status) {
    setOrderActionError('')
    setUpdatingOrderId(String(order.id))
    try {
      await buyerOrderApi.updateOrderStatus(order.id, status)
      setBuyerOrders((orders) =>
        orders.map((existing) =>
          String(existing.id) === String(order.id)
            ? { ...existing, status }
            : existing
        )
      )
      const vendorId = String(order.buyerPhone || '')
      if (!vendorId) {
        setOrderActionError('The order was updated, but the vendor could not be identified for notification.')
        return
      }

      const responseVerb = status === 'Rejected' ? 'rejected' : 'accepted'
      try {
        await notificationMessageApi.createNotification({
            userId: vendorId,
            userRole: 'Vendor',
            title: `Your crop order was ${responseVerb}`,
            message: `${currentUser?.fullName || currentUser?.name || 'The farmer'} ${responseVerb} your request for ${order.cropName || 'produce'}.`,
            type: 'buyer-crop-order-response',
            isRead: false,
        })
        window.dispatchEvent(new Event('raithanna-notifications-updated'))
      } catch (error) {
        console.error('The order status was updated, but the vendor could not be notified.', error)
        setOrderActionError('The order was updated, but the vendor notification could not be sent.')
      }
    } catch (error) {
      console.error(`Unable to ${status.toLowerCase()} buyer order.`, error)
      setOrderActionError(`Could not ${status.toLowerCase()} this order. Please try again.`)
    } finally {
      setUpdatingOrderId('')
    }
  }

  return (
    <main className="min-h-[calc(100vh-76px)] bg-[#f5f8f5] px-6 py-8 max-[760px]:min-h-[calc(100vh-110px)] max-[760px]:px-4">
      <div className="mx-auto max-w-[1300px]">
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#39895b]">
              Raithanna Portal
            </p>
            <h1 className="mt-2 text-3xl font-bold tracking-tight text-[#132239]">
              Sell my crops
            </h1>
            <p className="mt-2 text-sm text-[#64748b]">
              Create a produce listing for buyers and market connections.
            </p>
          </div>

          <button
            className="shrink-0 rounded-xl bg-[#247342] px-4 py-3 text-sm font-bold text-white transition hover:bg-[#1d6036] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green-800"
            onClick={handleCreateNew}
            type="button"
          >
            + Add crop to sell
          </button>
        </div>

        {isFormOpen && (
        <form
          key={editingListing ? editingListing.id : 'create-crop-form'}
          className="mt-6 rounded-2xl bg-white p-6 shadow-[0_8px_28px_rgba(27,45,65,0.06)] max-[600px]:p-4"
          id="sell-crop-form"
          onSubmit={handleSubmit}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 pb-3">
            <div>
              <h2 className="text-sm font-bold text-[#132239]">
                {editingListing ? `Edit Crop Listing: ${editingListing.crop}` : 'Request information'}
              </h2>
              <p className="mt-1 text-xs text-[#64748b]">Fields marked with * are required</p>
            </div>
            <button
              className="rounded-lg border border-gray-200 px-3 py-1.5 text-xs font-semibold text-gray-600 hover:bg-gray-50"
              onClick={handleCloseForm}
              type="button"
            >
              {editingListing ? '✕ Cancel editing' : '✕ Cancel'}
            </button>
          </div>

          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <label className="block text-xs font-medium text-[#27364b]" htmlFor="sell-crop-name">
              Crop name *
              <input
                className={fieldClass}
                defaultValue={editingListing?.crop || ''}
                id="sell-crop-name"
                name="crop"
                placeholder="Enter crop name"
                required
              />
            </label>
            <label className="block text-xs font-medium text-[#27364b]" htmlFor="sell-crop-farmer">
              Farmer name *
              <input
                className={fieldClass}
                defaultValue={editingListing?.farmerName || readFarmerName()}
                id="sell-crop-farmer"
                name="farmerName"
                placeholder="Enter farmer name"
                required
              />
            </label>
            <label className="block text-xs font-medium text-[#27364b]" htmlFor="sell-crop-farming-type">
              Farming type *
              <select
                className={fieldClass}
                id="sell-crop-farming-type"
                name="farmingType"
                onChange={(event) => {
                  setSelectedFarmingType(event.target.value)
                  if (event.target.value !== 'Crop Farming') setOrganicStatus('')
                }}
                required
                value={selectedFarmingType}
              >
                {farmingTypeHierarchy
                  .filter(({ name }) => name !== 'Natural & Organic Farming')
                  .map(({ name }) => (
                    <option key={name} value={name}>{name}</option>
                  ))}
              </select>
            </label>
            {selectedFarmingType === 'Crop Farming' && (
              <label className="block text-xs font-medium text-[#27364b]" htmlFor="sell-crop-organic-status">
                Organic status *
                <select
                  className={fieldClass}
                  id="sell-crop-organic-status"
                  name="organicStatus"
                  onChange={(event) => setOrganicStatus(event.target.value)}
                  required
                  value={organicStatus}
                >
                  <option value="">Select organic status</option>
                  <option value="Organic">Organic</option>
                  <option value="Non-organic">Non-organic</option>
                </select>
              </label>
            )}
            <label className="block text-xs font-medium text-[#27364b]" htmlFor="sell-crop-land">
              Land cultivated (acres) *
              <input
                className={fieldClass}
                defaultValue={editingListing?.landAcres || ''}
                id="sell-crop-land"
                min="0.1"
                name="landAcres"
                placeholder="Enter cultivated land"
                required
                step="0.1"
                type="number"
              />
            </label>
            <label className="block text-xs font-medium text-[#27364b]" htmlFor="sell-crop-quantity">
              Available quantity *
              <span className="mt-2 flex gap-2">
                <input
                  className="w-full min-w-0 rounded-xl border border-[#d7e0eb] bg-white px-4 py-3 text-sm text-[#17243a] outline-none placeholder:text-[#8b9bb3] focus:border-green-700 focus:ring-2 focus:ring-green-100"
                  defaultValue={editingListing?.quantity || ''}
                  id="sell-crop-quantity"
                  min="0.1"
                  name="quantity"
                  placeholder="Enter available quantity"
                  required
                  step="any"
                  type="number"
                />
                <select
                  aria-label="Quantity unit"
                  className="rounded-xl border border-[#d7e0eb] bg-white px-3 text-sm text-[#17243a]"
                  defaultValue={editingListing?.quantityUnit || 'kg'}
                  name="quantityUnit"
                >
                  <option value="kg">kg</option>
                  <option value="quintals">quintals</option>
                </select>
              </span>
            </label>
            <label className="block text-xs font-medium text-[#27364b]" htmlFor="sell-crop-quality">
              Quality / grade
              <input
                className={fieldClass}
                defaultValue={editingListing?.quality || ''}
                id="sell-crop-quality"
                name="quality"
                placeholder="Enter quality / grade"
              />
            </label>
            <label className="block text-xs font-medium text-[#27364b]" htmlFor="sell-crop-price">
              Asking price *
              <span className="mt-2 flex gap-2">
                <input
                  className="w-full min-w-0 rounded-xl border border-[#d7e0eb] bg-white px-4 py-3 text-sm text-[#17243a] outline-none placeholder:text-[#8b9bb3] focus:border-green-700 focus:ring-2 focus:ring-green-100"
                  defaultValue={editingListing?.price || ''}
                  id="sell-crop-price"
                  min="0.01"
                  name="price"
                  placeholder="Enter asking price"
                  required
                  step="any"
                  type="number"
                />
                <select
                  aria-label="Price unit"
                  className="rounded-xl border border-[#d7e0eb] bg-white px-3 text-sm text-[#17243a]"
                  defaultValue={editingListing?.priceUnit || 'per quintal'}
                  name="priceUnit"
                >
                  <option value="per quintal">per quintal</option>
                  <option value="per kg">per kg</option>
                </select>
              </span>
            </label>
            <label className="block text-xs font-medium text-[#27364b]" htmlFor="sell-crop-harvest">
              Harvest date
              <input
                className={fieldClass}
                defaultValue={editingListing?.harvestDate || ''}
                id="sell-crop-harvest"
                name="harvestDate"
                required
                type="date"
              />
            </label>
            <label className="block text-xs font-medium text-[#27364b]" htmlFor="sell-crop-location">
              Location
              <input
                className={fieldClass}
                defaultValue={editingListing?.location || ''}
                id="sell-crop-location"
                name="location"
                placeholder="Enter location"
                required
              />
            </label>
          </div>

          <label className="mt-4 block text-xs font-medium text-[#27364b]" htmlFor="sell-crop-photos">
            Upload crop photos
            <input
              accept="image/*"
              className="mt-2 block w-full cursor-pointer rounded-xl border border-dashed border-[#cbd7e5] bg-white px-4 py-3 text-sm text-[#64748b] file:mr-3 file:cursor-pointer file:border-0 file:bg-transparent file:text-sm file:text-[#64748b]"
              id="sell-crop-photos"
              name="photos"
              type="file"
            />
          </label>

          <label className="mt-4 block text-xs font-medium text-[#27364b]" htmlFor="sell-crop-description">
            Crop details
            <textarea
              className={`${fieldClass} min-h-24`}
              defaultValue={editingListing?.description || ''}
              id="sell-crop-description"
              name="description"
              placeholder="Add a short description for buyers"
              rows="3"
            />
          </label>

          {message && (
            <p className="mt-4 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900" role="alert">
              {message}
            </p>
          )}

          <div className="mt-4 flex flex-wrap items-center gap-3">
            <button
              className="rounded-xl bg-[#247342] px-5 py-3 text-sm font-bold text-white transition hover:bg-[#1d6036] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green-800"
              disabled={isSubmitting}
              type="submit"
            >
              {isSubmitting
                ? (editingListing ? 'Updating…' : 'Submitting…')
                : (editingListing ? 'Update listing' : 'Submit request')}
            </button>
          </div>
        </form>
        )}

        {successNotice && (
          <div className="mt-6 rounded-xl border border-green-200 bg-green-50 p-4 text-sm font-medium text-green-800" role="status">
            {successNotice}
          </div>
        )}

        <section
          id="submitted-crop-listing"
          aria-live="polite"
          className="mt-8"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#e2e8f0] pb-3">
            <div>
              <h2 className="text-xl font-bold text-[#132239]">
                My Crop Listings ({farmerCropListings.length})
              </h2>
              <p className="text-xs text-[#64748b]">
                Produce listings submitted by your farm account
              </p>
            </div>
          </div>

          {farmerCropListings.length === 0 ? (
            <div className="mt-6 rounded-2xl border border-dashed border-[#cbd7e5] bg-white p-8 text-center">
              <Sprout className="mx-auto h-12 w-12 text-[#16894f] opacity-40" />
              <h3 className="mt-3 text-base font-bold text-[#132239]">No Crop Listings Yet</h3>
              <p className="mt-1 text-sm text-[#64748b]">
                You haven't listed any crops for sale yet. Select “Add crop to sell” to add your first crop produce listing to the marketplace.
              </p>
            </div>
          ) : (
            <div className="mt-5 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {farmerCropListings.slice().reverse().map((item) => {
                const listingOrders = buyerOrders.filter(
                  (order) => String(order.listingId) === String(item.id),
                )
                const organicStatus = item.farmingType === 'Crop Farming'
                  ? getOrganicStatus(item)
                  : ''
                return (
                <article
                  key={item.id}
                  className="flex flex-col overflow-hidden rounded-2xl border border-[#e0e7e9] bg-white shadow-sm transition hover:shadow-md"
                >
                  <img
                    alt={`${item.crop} crop`}
                    className="h-48 w-full object-cover"
                    src={resolveUploadedFileUrl(item.image || item.imageUrl) || fallbackCropImage}
                  />
                  <div className="flex flex-1 flex-col p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-[#64748b]">
                      <span className="inline-flex items-center gap-1.5 font-semibold text-[#26352a]">
                        <Sprout className="h-4 w-4 text-[#16894f]" />
                        {item.farmerName}
                      </span>
                      {item.harvestDate && (
                        <span className="inline-flex items-center gap-1.5 text-xs">
                          <CalendarDays className="h-3.5 w-3.5" />
                          Available from {new Date(`${item.harvestDate}T00:00:00`).toLocaleDateString('en-IN', {
                            day: 'numeric',
                            month: 'short',
                            year: 'numeric',
                          })}
                        </span>
                      )}
                    </div>
                    <h2 className="mt-3 text-lg font-bold text-[#183b27]">
                      {item.crop} for sale{item.quality ? ` · ${item.quality}` : ''}{organicStatus ? ` (${organicStatus.toLowerCase()})` : ''}
                    </h2>
                    <p className="mt-1 flex items-center gap-1.5 text-xs text-[#657368]">
                      <MapPin className="h-4 w-4 text-[#16894f]" />
                      {item.location || 'Location not provided'}
                      <span className="mx-1 text-[#c2ccc6]">|</span>
                      {item.farmingType}
                    </p>
                    <div className="mt-4 grid grid-cols-2 gap-2 text-xs">
                      <div className="rounded-xl bg-[#f4f8f5] p-2.5">
                        <p className="text-[10px] text-[#748276]">Land cultivated</p>
                        <p className="mt-0.5 flex items-center gap-1 font-bold text-[#26352a]">
                          <Ruler className="h-3.5 w-3.5 text-[#16894f]" />{item.landAcres} acres
                        </p>
                      </div>
                      <div className="rounded-xl bg-[#f4f8f5] p-2.5">
                        <p className="text-[10px] text-[#748276]">Available to sell</p>
                        <p className="mt-0.5 font-bold text-[#26352a]">{item.quantity} {item.quantityUnit}</p>
                      </div>
                      <div className="rounded-xl bg-[#f4f8f5] p-2.5">
                        <p className="text-[10px] text-[#748276]">Asking price</p>
                        <p className="mt-0.5 font-bold text-[#16894f]">
                          {formatPrice(item.price)} {item.priceUnit}
                        </p>
                      </div>
                      <div className="rounded-xl bg-[#f4f8f5] p-2.5">
                        <p className="text-[10px] text-[#748276]">Listing type</p>
                        <p className="mt-0.5 font-bold text-[#26352a]">{item.listingType}</p>
                      </div>
                    </div>
                    <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-[#dcecdf] bg-[#f7fbf7] px-3 py-2 text-xs">
                      <span className="inline-flex items-center gap-1 text-[#526258]">
                        <IndianRupee className="h-3.5 w-3.5 text-[#16894f]" />
                        Est. crop value:
                        <strong className="text-[#183b27] ml-1">{formatPrice(getEstimatedCropValue(item))}</strong>
                      </span>
                      <span className="font-semibold text-[#16894f]">Farmer: {item.farmerName}</span>
                    </div>
                    {item.description && (
                      <p className="mt-3 text-xs leading-5 text-[#526258]">
                        “{item.description}”
                      </p>
                    )}
                    <div className="mt-auto pt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#edf0ef]">
                      <div className="flex items-center gap-2">
                        <a
                          className="inline-flex items-center justify-center rounded-lg bg-[#16894f] px-3 py-1.5 text-xs font-semibold text-white no-underline hover:bg-[#117541]"
                          href={`/farm/${item.id}?mode=marketing`}
                        >
                          View details
                        </a>
                        <button
                          className="inline-flex items-center gap-1 rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-50"
                          onClick={() => handleEditCrop(item)}
                          type="button"
                        >
                          <Pencil className="h-3.5 w-3.5 text-gray-500" />
                          Edit
                        </button>
                        <button
                          className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-100"
                          onClick={() => handleDeleteCrop(item)}
                          type="button"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Delete
                        </button>
                      </div>
                      <button
                        className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
                        onClick={() => setSelectedListingForRequests(item)}
                        type="button"
                      >
                        Requests ({listingOrders.length})
                      </button>
                    </div>
                  </div>
                </article>
                )
              })}
            </div>
          )}
          {orderActionError && (
            <p className="mt-4 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900" role="alert">
              {orderActionError}
            </p>
          )}
        </section>
      </div>
      {selectedListingForRequests && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={(event) => {
            if (event.target === event.currentTarget) setSelectedListingForRequests(null)
          }}
        >
          <section
            aria-labelledby="crop-requests-title"
            aria-modal="true"
            className="max-h-[85vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl sm:p-6"
            role="dialog"
          >
            <header className="flex items-start justify-between gap-4 border-b border-gray-100 pb-3">
              <div>
                <h2 className="text-lg font-bold text-[#183b27]" id="crop-requests-title">
                  Requests for {selectedListingForRequests.crop}
                </h2>
                <p className="mt-1 text-sm text-gray-500">
                  {selectedListingOrders.length} buyer {selectedListingOrders.length === 1 ? 'request' : 'requests'}
                </p>
              </div>
              <button
                aria-label="Close requests"
                className="rounded-lg p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-700"
                onClick={() => setSelectedListingForRequests(null)}
                type="button"
              >
                <X className="h-5 w-5" />
              </button>
            </header>
            <div className="mt-4 space-y-3">
              {selectedListingOrders.length === 0 ? (
                <p className="rounded-xl border border-dashed border-gray-200 p-6 text-center text-sm text-gray-500">
                  No buyer requests for this listing yet.
                </p>
              ) : selectedListingOrders.map((order) => {
                const isPending = ['pending', 'requested'].includes(
                  String(order.status || 'Pending').toLowerCase(),
                )
                const isUpdating = updatingOrderId === String(order.id)
                return (
                  <article key={order.id} className="rounded-xl border border-emerald-100 bg-emerald-50/40 p-4">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="font-semibold text-gray-900">
                          {order.buyerName || 'Buyer'} · {order.quantity} {order.unit || 'Kg'}
                        </p>
                        <p className="mt-1 text-xs text-gray-600">
                          {order.buyerPhone || 'Contact not provided'} · {formatPrice(order.totalPrice)}
                        </p>
                        <p className="mt-1 text-xs text-gray-600">
                          Requested delivery: {formatRequestedDate(order.orderDate)}
                        </p>
                      </div>
                      <span className="rounded-full bg-white px-2.5 py-1 text-xs font-bold text-gray-700">
                        {order.status || 'Pending'}
                      </span>
                    </div>
                    {isPending && (
                      <div className="mt-3 flex flex-wrap gap-2">
                        <button
                          className="rounded-lg bg-[#16894f] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#117541] disabled:cursor-wait disabled:opacity-60"
                          disabled={Boolean(updatingOrderId)}
                          onClick={() => updateBuyerOrderStatus(order, 'Accepted')}
                          type="button"
                        >
                          {isUpdating ? 'Updating…' : 'Accept'}
                        </button>
                        <button
                          className="rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:cursor-wait disabled:opacity-60"
                          disabled={Boolean(updatingOrderId)}
                          onClick={() => updateBuyerOrderStatus(order, 'Rejected')}
                          type="button"
                        >
                          Reject
                        </button>
                      </div>
                    )}
                  </article>
                )
              })}
            </div>
            {orderActionError && (
              <p className="mt-4 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900" role="alert">
                {orderActionError}
              </p>
            )}
          </section>
        </div>
      )}
      {cropListingToDelete && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4"
          onClick={(event) => {
            if (event.target === event.currentTarget && !isDeletingCrop) {
              setCropListingToDelete(null)
            }
          }}
        >
          <section
            aria-describedby="delete-crop-listing-description"
            aria-labelledby="delete-crop-listing-title"
            aria-modal="true"
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl"
            role="alertdialog"
          >
            <h2 className="text-xl font-bold text-[#183b27]" id="delete-crop-listing-title">
              Delete this crop listing?
            </h2>
            <p className="mt-2 text-sm leading-6 text-[#526258]" id="delete-crop-listing-description">
              Delete your “{cropListingToDelete.crop}” listing? This action cannot be undone.
            </p>
            <div className="mt-6 flex justify-end gap-3">
              <button
                autoFocus
                className="min-h-10 rounded-xl border border-[#d5ded7] px-4 text-sm font-semibold text-[#334238] transition hover:bg-[#f5f8f5] disabled:cursor-not-allowed disabled:opacity-60"
                disabled={isDeletingCrop}
                onClick={() => setCropListingToDelete(null)}
                type="button"
              >
                Cancel
              </button>
              <button
                className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-red-700 px-4 text-sm font-bold text-white transition hover:bg-red-800 disabled:cursor-not-allowed disabled:opacity-60"
                disabled={isDeletingCrop}
                onClick={confirmDeleteCrop}
                type="button"
              >
                <Trash2 className="h-4 w-4" />
                {isDeletingCrop ? 'Deleting…' : 'Delete listing'}
              </button>
            </div>
          </section>
        </div>
      )}
    </main>
  )
}
