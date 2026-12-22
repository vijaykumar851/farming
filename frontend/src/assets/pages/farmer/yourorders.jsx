import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  CalendarDays,
  CheckCircle2,
  Clock3,
  MapPin,
  PackageCheck,
  RefreshCw,
  ShoppingBag,
  XCircle,
} from 'lucide-react'
import { buyerOrderApi, notificationMessageApi } from '../../../services/api.js'
import { getNotificationUserKeys } from '../../../services/notificationRecipients.js'

const ORDER_RESPONSE_TYPES = new Set([
  'machinery-order-response',
  'agro-input-order-response',
  'irrigation-order-response',
  'storage-order-response',
  'fencing-order-response',
  'farm-labour-order-response',
])

function getApiItems(response, label) {
  const items = response?.data?.orders ||
    response?.data?.notifications ||
    response?.data ||
    response?.orders ||
    response?.notifications ||
    response

  if (!Array.isArray(items)) {
    throw new Error(`The ${label} response was not a list.`)
  }
  return items
}

function normalizeStatus(status) {
  const normalized = String(status || 'Pending').trim().toLowerCase()
  if (normalized.includes('reject') || normalized.includes('declin')) return 'Rejected'
  if (normalized.includes('complet') || normalized.includes('deliver')) return 'Completed'
  if (normalized.includes('accept') || normalized.includes('confirm')) return 'Accepted'
  return 'Pending'
}

function getOrderName(order) {
  return String(
    order.cropName ||
    order.productName ||
    order.listingName ||
    order.name ||
    '',
  ).trim()
}

function getOrderDate(order) {
  const value = order.createdAt || order.createdDate || order.submittedAt
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? 'Date unavailable' : date.toLocaleDateString()
}

function getRequiredDate(order) {
  const value = order.requiredDate || order.orderDate
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? 'Not specified' : date.toLocaleDateString()
}

function applyVendorResponses(orders, notifications) {
  const responseNotifications = notifications
    .filter((notification) => ORDER_RESPONSE_TYPES.has(notification.type))
    .sort((first, second) => (
      new Date(first.createdAt || first.updatedAt || 0).getTime() -
      new Date(second.createdAt || second.updatedAt || 0).getTime()
    ))

  return responseNotifications.reduce((currentOrders, notification) => {
    const responseText = `${notification.title || ''} ${notification.message || ''}`.toLowerCase()
    const status = /reject|declin/.test(responseText)
      ? 'Rejected'
      : /accept|confirm/.test(responseText)
        ? 'Accepted'
        : null
    if (!status) return currentOrders

    const responseDate = new Date(notification.createdAt || notification.updatedAt)
    const matchingIndex = currentOrders.findIndex((order) => {
      const orderName = getOrderName(order).toLowerCase()
      const orderDate = new Date(order.createdAt || order.createdDate || order.submittedAt)
      const hasComparableDates =
        !Number.isNaN(responseDate.getTime()) &&
        !Number.isNaN(orderDate.getTime())
      return orderName &&
        normalizeStatus(order.status) === 'Pending' &&
        (!hasComparableDates || responseDate >= orderDate) &&
        responseText.includes(orderName)
    })
    if (matchingIndex === -1) return currentOrders

    return currentOrders.map((order, index) => (
      index === matchingIndex ? { ...order, status } : order
    ))
  }, orders)
}

function getStatusStyle(status) {
  if (status === 'Completed') return 'bg-green-100 text-green-800'
  if (status === 'Accepted') return 'bg-blue-100 text-blue-800'
  if (status === 'Rejected') return 'bg-red-100 text-red-800'
  return 'bg-amber-100 text-amber-800'
}

function OrderTimeline({ status, date }) {
  const steps = [
    { label: 'Order placed', icon: ShoppingBag },
    { label: 'Vendor response', icon: Clock3 },
    { label: 'Completed', icon: PackageCheck },
  ]
  const activeStep = status === 'Pending' || status === 'Rejected'
    ? 0
    : status === 'Accepted'
      ? 1
      : 2

  return (
    <div className="mt-5">
      <ol className="grid grid-cols-3">
        {steps.map(({ label, icon: Icon }, index) => {
          const isDone = status === 'Rejected' ? index === 0 : index <= activeStep
          const isRejected = status === 'Rejected' && index === 1
          return (
            <li className="relative flex flex-col items-center text-center" key={label}>
              {index > 0 && (
                <span
                  aria-hidden="true"
                  className={`absolute right-1/2 top-4 h-0.5 w-full ${
                    isDone ? 'bg-green-500' : 'bg-gray-200'
                  }`}
                />
              )}
              <span
                className={`relative z-10 flex h-8 w-8 items-center justify-center rounded-full ${
                  isRejected
                    ? 'bg-red-100 text-red-700'
                    : isDone
                      ? 'bg-green-100 text-green-700'
                      : 'bg-gray-100 text-gray-400'
                }`}
              >
                {isRejected
                  ? <XCircle aria-hidden="true" className="h-4 w-4" />
                  : <Icon aria-hidden="true" className="h-4 w-4" />}
              </span>
              <span className={`mt-2 text-[11px] font-semibold sm:text-xs ${
                isRejected ? 'text-red-700' : isDone ? 'text-green-800' : 'text-gray-500'
              }`}>
                {isRejected ? 'Declined' : label}
              </span>
              {index === 0 && (
                <span className="mt-1 text-[10px] text-gray-500">{date}</span>
              )}
            </li>
          )
        })}
      </ol>
      {status === 'Rejected' && (
        <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-800">
          The vendor declined this request. You can place a new order with another provider.
        </p>
      )}
    </div>
  )
}

function YourOrders({ user, authReady = true }) {
  const [orders, setOrders] = useState([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [loadError, setLoadError] = useState('')
  const [notificationError, setNotificationError] = useState('')
  const [activeOrderGroup, setActiveOrderGroup] = useState('progress')

  const loadOrders = useCallback(async () => {
    if (!authReady) return

    const buyerPhone = user?.mobile || user?.phone
    if (!buyerPhone) {
      setOrders([])
      setLoadError('Your account does not have a phone number to look up orders.')
      setLoading(false)
      setRefreshing(false)
      return
    }

    setRefreshing(true)
    setLoadError('')
    setNotificationError('')
    try {
      const orderResponse = await buyerOrderApi.getBuyerOrders(buyerPhone)
      const remoteOrders = getApiItems(orderResponse, 'orders')
      let notifications = []
      const userKeys = getNotificationUserKeys(user)

      if (userKeys.length > 0) {
        const notificationResults = await Promise.allSettled(
          userKeys.map((key) => notificationMessageApi.getNotifications(key, user?.role || 'Farmer')),
        )
        const successfulResults = notificationResults.filter((result) => result.status === 'fulfilled')
        if (successfulResults.length === 0 && notificationResults.length > 0) {
          setNotificationError('Vendor updates could not be refreshed. Showing the saved order status.')
        } else {
          setNotificationError('')
          notifications = successfulResults.flatMap((result) => {
            try {
              return getApiItems(result.value, 'notifications')
            } catch (error) {
              console.error('Unable to read vendor order updates.', error)
              return []
            }
          })
        }
      }

      const uniqueNotifications = [...new Map(
        notifications.map((notification, index) => [
          notification.id ?? `${notification.type}-${notification.title}-${notification.message}-${index}`,
          notification,
        ]),
      ).values()]
      const normalizedOrders = remoteOrders.map((order) => ({
        ...order,
        status: normalizeStatus(order.status || order.orderStatus),
      }))
      setOrders(applyVendorResponses(normalizedOrders, uniqueNotifications))
    } catch (error) {
      console.error('Unable to load farmer order history.', error)
      setLoadError('Your orders could not be loaded. Please try again.')
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [authReady, user])

  useEffect(() => {
    if (!authReady) return undefined

    const initialLoadId = window.setTimeout(loadOrders, 0)
    const refreshOrders = () => loadOrders()
    const intervalId = window.setInterval(refreshOrders, 30000)
    window.addEventListener('raithanna-notifications-updated', refreshOrders)
    return () => {
      window.clearTimeout(initialLoadId)
      window.clearInterval(intervalId)
      window.removeEventListener('raithanna-notifications-updated', refreshOrders)
    }
  }, [authReady, loadOrders])

  const sortedOrders = useMemo(() => (
    [...orders].sort((first, second) => (
      new Date(second.createdAt || second.orderDate || 0).getTime() -
      new Date(first.createdAt || first.orderDate || 0).getTime()
    ))
  ), [orders])
  const orderGroups = useMemo(() => ({
    progress: sortedOrders.filter((order) => ['Pending', 'Accepted'].includes(
      normalizeStatus(order.status || order.orderStatus),
    )),
    completed: sortedOrders.filter((order) => (
      normalizeStatus(order.status || order.orderStatus) === 'Completed'
    )),
    declined: sortedOrders.filter((order) => (
      normalizeStatus(order.status || order.orderStatus) === 'Rejected'
    )),
  }), [sortedOrders])
  const visibleOrders = orderGroups[activeOrderGroup]
  const activeGroupLabel = {
    progress: 'Progress Orders',
    completed: 'Completed Orders',
    declined: 'Declined Orders',
  }[activeOrderGroup]

  return (
    <section className="min-h-[calc(100vh-76px)] bg-[#f7faf8] px-4 py-6 sm:px-6 lg:px-10 lg:py-9">
      <div className="mx-auto max-w-5xl">
        <header className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-sm font-bold uppercase tracking-wide text-green-700">Farmer services</p>
            <h1 className="mt-1 text-2xl font-extrabold text-[#183b27] sm:text-3xl">Your Orders</h1>
            <p className="mt-2 text-sm text-gray-600">
              Follow each order from submission through the vendor response and completion.
            </p>
          </div>
          <button
            className="inline-flex items-center gap-2 rounded-lg border border-[#cbd9ce] bg-white px-4 py-2 text-sm font-semibold text-[#294a34] hover:bg-green-50 disabled:opacity-60"
            disabled={!authReady || refreshing}
            onClick={loadOrders}
            type="button"
          >
            <RefreshCw aria-hidden="true" className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </header>

        {notificationError && (
          <p className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900" role="status">
            {notificationError}
          </p>
        )}
        {loadError && (
          <div className="rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-red-800" role="alert">
            <p>{loadError}</p>
            <button className="mt-3 font-semibold underline" onClick={loadOrders} type="button">
              Try again
            </button>
          </div>
        )}
        {loading && !loadError && (
          <div className="rounded-xl border border-[#e0e9e2] bg-white p-8 text-center text-sm text-gray-600">
            Loading your orders...
          </div>
        )}
        {!loading && !loadError && sortedOrders.length === 0 && (
          <div className="rounded-xl border border-dashed border-[#cbd9ce] bg-white px-6 py-12 text-center">
            <ShoppingBag aria-hidden="true" className="mx-auto h-10 w-10 text-green-700" />
            <h2 className="mt-4 text-lg font-bold text-[#183b27]">No orders yet</h2>
            <p className="mt-2 text-sm text-gray-600">Orders you place from Crop Help will appear here.</p>
            <a
              className="mt-5 inline-flex rounded-lg bg-[#087a31] px-4 py-2.5 text-sm font-semibold text-white no-underline hover:bg-[#066326]"
              href="/farmerproject"
            >
              Browse farmer services
            </a>
          </div>
        )}

        {!loading && !loadError && sortedOrders.length > 0 && (
          <>
            <nav aria-label="Order groups" className="mb-5 flex flex-wrap gap-2">
              {[
                ['progress', 'Progress Orders'],
                ['completed', 'Completed Orders'],
                ['declined', 'Declined Orders'],
              ].map(([group, label]) => (
                <button
                  aria-pressed={activeOrderGroup === group}
                  className={`rounded-lg px-4 py-2.5 text-sm font-semibold transition ${
                    activeOrderGroup === group
                      ? 'bg-[#087a31] text-white'
                      : 'border border-[#cbd9ce] bg-white text-[#294a34] hover:bg-green-50'
                  }`}
                  key={group}
                  onClick={() => setActiveOrderGroup(group)}
                  type="button"
                >
                  {label} ({orderGroups[group].length})
                </button>
              ))}
            </nav>
            <h2 className="mb-3 text-lg font-bold text-[#183b27]">{activeGroupLabel}</h2>
          </>
        )}

        {!loading && !loadError && sortedOrders.length > 0 && visibleOrders.length === 0 && (
          <div className="rounded-xl border border-dashed border-[#cbd9ce] bg-white px-6 py-10 text-center">
            <p className="font-semibold text-[#294a34]">No {activeGroupLabel.toLowerCase()} yet.</p>
            <p className="mt-1 text-sm text-gray-600">Orders will appear here when their status changes.</p>
          </div>
        )}

        <div className="space-y-4">
          {visibleOrders.map((order, index) => {
            const status = normalizeStatus(order.status || order.orderStatus)
            const orderName = getOrderName(order)
            const orderDate = getOrderDate(order)
            const quantity = Number(order.quantity)
            const totalPrice = Number(order.totalPrice)
            const orderKey = order.id ?? `${order.listingId}-${order.orderDate}-${index}`

            return (
              <article className="rounded-xl border border-[#e0e9e2] bg-white p-4 shadow-sm sm:p-6" key={orderKey}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                      Order {order.id ? `#${order.id}` : `#${index + 1}`}
                    </p>
                    <h2 className="mt-1 break-words text-lg font-bold text-[#183b27]">{orderName || 'Order item'}</h2>
                  </div>
                  <span className={`rounded-full px-3 py-1 text-xs font-bold ${getStatusStyle(status)}`}>
                    {status}
                  </span>
                </div>

                <div className="mt-4 grid gap-3 text-sm text-gray-600 sm:grid-cols-2 lg:grid-cols-4">
                  <p className="flex items-start gap-2">
                    <CalendarDays aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-green-700" />
                    <span><span className="font-semibold text-gray-800">Placed:</span> {orderDate}</span>
                  </p>
                  <p className="flex items-start gap-2">
                    <ShoppingBag aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-green-700" />
                    <span>
                      <span className="font-semibold text-gray-800">Quantity:</span>{' '}
                      {Number.isFinite(quantity) ? quantity : order.quantity || '—'} {order.unit || ''}
                    </span>
                  </p>
                  <p className="flex items-start gap-2">
                    <CalendarDays aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-green-700" />
                    <span>
                      <span className="font-semibold text-gray-800">Required by:</span>{' '}
                      {getRequiredDate(order)}
                    </span>
                  </p>
                  <p className="flex items-start gap-2">
                    <MapPin aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-green-700" />
                    <span className="break-words">
                      <span className="font-semibold text-gray-800">Delivery:</span>{' '}
                      {order.deliveryAddress || 'Not specified'}
                    </span>
                  </p>
                  <p className="flex items-start gap-2">
                    <CheckCircle2 aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-green-700" />
                    <span>
                      <span className="font-semibold text-gray-800">Total:</span>{' '}
                      {Number.isFinite(totalPrice)
                        ? `₹${totalPrice.toLocaleString('en-IN')}`
                        : 'Not available'}
                    </span>
                  </p>
                </div>
                <OrderTimeline date={orderDate} status={status} />
              </article>
            )
          })}
        </div>
      </div>
    </section>
  )
}

export default YourOrders
