import { useState, useEffect, useRef } from 'react';
import { notificationMessageApi, uploadImage, userApi, vendorServiceApi } from '../../../services/api.js';
import { getCurrentUser, setCurrentUser, initAuthSession, AUTH_CHANGE_EVENT } from '../../../services/authSession.js';
import { getFencingServices, saveFencingServices, syncFencingServices, deleteFencingService } from '../../../services/fencingServices.js';
import {
  getNotificationUserKeys,
  isNotificationForUser,
  FENCING_VENDOR_REQUESTS_USER_ID,
} from '../../../services/notificationRecipients.js';

const fencingImage = 'https://images.pexels.com/photos/36721050/pexels-photo-36721050.jpeg?auto=compress&cs=tinysrgb&w=1200';
const FENCING_TYPES = [
  'Barbed Wire Fencing',
  'Chain Link Fencing',
  'Solar Electric Fencing',
  'Boundary Wall',
];
const FENCING_PRICE_UNITS = ['Running Ft', 'Running Meter', 'Acre', 'Project'];

const POST_TYPES = [
  'Pre-Stressed Concrete / Cement Poles (7ft - 8ft)',
  'Natural Stone Pillars (7ft - 8ft)',
  'Galvanized Iron (GI) Tubular Posts',
  'Heavy MS Angle Iron Posts (50x50x5mm)',
  'Pre-cast Interlocking Boundary Panels',
];

const COATING_TYPES = [
  'Heavy Galvanized Class-3 (Anti-Rust)',
  'PVC Coated Weatherproof Finish',
  'Commercial Hot-Dip Galvanized',
  'Dual Anti-Corrosion Primer & Paint',
];

const DEFAULT_FENCING_IMG = fencingImage;

function getApiItems(response) {
  if (Array.isArray(response?.data)) return response.data;
  return Array.isArray(response) ? response : [];
}

function getFencingOrderRequests(notifications, user, vendorProfile) {
  const statusUpdatesByRequest = new Map();

  notifications
    .filter((notification) => notification.type === 'fencing-order-status')
    .forEach((notification) => {
      try {
        const statusUpdate = JSON.parse(notification.message || '{}');
        if (!statusUpdate.requestId || !statusUpdate.status) return;

        const updates = statusUpdatesByRequest.get(String(statusUpdate.requestId)) || [];
        updates.push({
          ...statusUpdate,
          createdAt: notification.createdAt || statusUpdate.updatedAt,
          notificationId: notification.id,
        });
        statusUpdatesByRequest.set(String(statusUpdate.requestId), updates);
      } catch (error) {
        console.warn('Could not read a fencing order status notification.', error);
      }
    });

  return notifications
    .filter((notification) => notification.type === 'fencing-order-request')
    .map((notification) => {
      try {
        const request = JSON.parse(notification.message || '{}');
        if (!request.requestId) return null;
        const statusUpdates = statusUpdatesByRequest.get(String(request.requestId)) || [];
        const sortByFirstCreated = (left, right) => {
          const leftTime = Date.parse(left.createdAt || '') || 0;
          const rightTime = Date.parse(right.createdAt || '') || 0;
          return leftTime - rightTime ||
            String(left.notificationId).localeCompare(String(right.notificationId));
        };
        let currentStatusUpdate;

        if (request.broadcastToFencingVendors) {
          const firstAccepted = statusUpdates
            .filter((update) => update.status === 'Accepted')
            .sort(sortByFirstCreated)[0];
          const vendorKeys = [
            ...getNotificationUserKeys(user),
            vendorProfile?.id,
            vendorProfile?.contactNumber,
          ].filter(Boolean).map(String);
          const ownDecline = statusUpdates
            .filter((update) =>
              update.status === 'Rejected' &&
              vendorKeys.includes(String(update.vendorId || '')),
            )
            .sort(sortByFirstCreated)
            .pop();
          currentStatusUpdate = firstAccepted || ownDecline;
        } else {
          currentStatusUpdate = statusUpdates.sort(sortByFirstCreated).pop();
        }

        return {
          ...request,
          id: request.requestId,
          requestedAt: request.createdAt || notification.createdAt,
          status: currentStatusUpdate?.status || request.status || 'Pending',
          acceptedByName: currentStatusUpdate?.status === 'Accepted'
            ? currentStatusUpdate.vendorName
            : '',
          acceptedVendorLocation: currentStatusUpdate?.status === 'Accepted'
            ? currentStatusUpdate.vendorLocation
            : '',
          acceptedVendorId: currentStatusUpdate?.status === 'Accepted'
            ? String(currentStatusUpdate.vendorId || '')
            : '',
        };
      } catch (error) {
        console.warn('Could not read a fencing order request notification.', error);
        return null;
      }
    })
    .filter(Boolean);
}

function createIcon(path) {
  return function Icon({ className = '' }) {
    return (
      <svg aria-hidden="true" className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d={path} />
      </svg>
    );
  };
}

const Shield = createIcon('M12 3 20 6v5c0 5-3.4 8.5-8 10-4.6-1.5-8-5-8-10V6l8-3Z');
const Plus = createIcon('M12 5v14M5 12h14');
const Edit = createIcon('M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4Z');
const Trash2 = createIcon('M3 6h18M8 6V4h8v2m3 0-1 14H6L5 6m4 4v6m6-6v6');
const CheckCircle2 = createIcon('M22 11.1V12a10 10 0 1 1-5.9-9.1M22 4 12 14l-3-3');
const Clock = createIcon('M12 8v4l3 2M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0Z');
const Wrench = createIcon('M14.7 6.3a5 5 0 0 0-6.4 6.4L3 18l3 3 5.3-5.3a5 5 0 0 0 6.4-6.4L14 12l-2-2 2.7-3.7Z');
const ShieldCheck = createIcon('M12 3 20 6v5c0 5-3.4 8.5-8 10-4.6-1.5-8-5-8-10V6l8-3Zm-4 9 2.5 2.5L16 9');
const Zap = createIcon('m13 2-3 8h7l-6 12 1-9H5l8-11Z');
const Upload = createIcon('M12 16V4m-5 5 5-5 5 5M4 16v4h16v-4');
const MapPin = createIcon('M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Zm-5 0a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z');

function StatCard({ title, value, subtitle, icon: Icon, color }) {
  const iconColor = {
    amber: 'text-amber-600',
    blue: 'text-blue-600',
    emerald: 'text-emerald-600',
    green: 'text-green-600',
    purple: 'text-purple-600',
  }[color] || 'text-emerald-600';

  return (
    <article className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-gray-500">{title}</p>
          <p className="mt-1 text-xl font-bold text-gray-900">{value}</p>
        </div>
        <Icon className={`h-5 w-5 ${iconColor}`} />
      </div>
      <p className="mt-2 text-xs text-gray-500">{subtitle}</p>
    </article>
  );
}

function VendorRequestList({ requests, onUpdateRequestStatus, emptyMessage }) {
  if (requests.length === 0) {
    return (
      <div className="rounded-xl border border-gray-200 bg-white p-10 text-center">
        <p className="text-sm text-gray-600">{emptyMessage || 'No requests yet.'}</p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {requests.map((request) => (
        <article className="rounded-xl border border-gray-200 bg-white p-4" key={request.id}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-semibold text-gray-900">{request.farmerName || 'Farmer request'}</h3>
              <p className="mt-1 text-sm text-gray-600">{request.description || request.serviceName}</p>
              <p className="mt-1 text-xs text-gray-500">Status: {request.status || 'Pending'}</p>
            </div>
            {onUpdateRequestStatus && request.status !== 'Completed' && (
              <button
                className="rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                onClick={() => onUpdateRequestStatus(request.id, 'Completed')}
                type="button"
              >
                Mark completed
              </button>
            )}
          </div>
        </article>
      ))}
    </div>
  );
}

function FencingOrderRequestList({ requests, onStatusUpdate, updatingRequestId }) {
  if (requests.length === 0) return null;

  return (
    <section className="space-y-3">
      <h3 className="text-sm font-bold text-gray-800">Fencing Order Requests</h3>
      {requests.map((request) => {
        const status = request.status || 'Pending';
        const isPending = String(status).toLowerCase() === 'pending';
        return (
          <article key={request.id} className="rounded-xl border border-gray-200 bg-white p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h4 className="font-semibold text-gray-900">{request.farmerName || 'Farmer request'}</h4>
                <p className="mt-1 text-sm font-medium text-gray-700">{request.productName || request.serviceName}</p>
                <p className="mt-1 text-sm text-gray-600">
                  {request.quantity} {request.unit || 'service'} · {request.location || 'Location not provided'}
                </p>
                {request.description && <p className="mt-1 text-sm text-gray-600">{request.description}</p>}
                {request.date && <p className="mt-1 text-xs text-gray-500">Requested date: {request.date}</p>}
                {request.acceptedByName && (
                  <p className="mt-1 text-xs font-semibold text-emerald-700">
                    Accepted first by {request.acceptedByName}
                    {request.acceptedVendorLocation ? ` · ${request.acceptedVendorLocation}` : ''}
                  </p>
                )}
                <p className="mt-1 text-xs text-gray-500">Status: {status}</p>
              </div>
              {isPending && (
                <div className="flex items-center gap-2">
                  <button
                    className="rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                    disabled={String(updatingRequestId) === String(request.id)}
                    onClick={() => onStatusUpdate(request.id, 'Accepted')}
                    type="button"
                  >
                    Accept
                  </button>
                  <button
                    className="rounded-lg bg-rose-600 px-3 py-2 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
                    disabled={String(updatingRequestId) === String(request.id)}
                    onClick={() => onStatusUpdate(request.id, 'Rejected')}
                    type="button"
                  >
                    Reject
                  </button>
                </div>
              )}
            </div>
          </article>
        );
      })}
    </section>
  );
}

const fencingServices = {
  async getServices(vendorProfileId, phone = '') {
    return await syncFencingServices(vendorProfileId, phone);
  },
  async addService(service, vendorProfileId, phone = '') {
    const user = getCurrentUser();
    const vid = vendorProfileId || (user?.id ? String(user.id) : '');
    const vphone = phone || user?.mobile || '';
    const payload = {
      ...service,
      serviceType: 'FENCING',
      title: service.serviceName,
      serviceName: service.serviceName,
      category: service.fencingType || service.category,
      price: Number(service.price || service.rate || 0),
      rate: Number(service.price || service.rate || 0),
      priceUnit: service.priceUnit,
      unit: service.priceUnit,
      imageUrl: service.imageUrl || DEFAULT_FENCING_IMG,
      description: service.description,
      vendorId: vid,
      vendorPhone: vphone,
      contactNumber: vphone,
      vendorName: user?.fullName || service.businessName || 'Fencing Vendor',
      extraDataJson: JSON.stringify(service),
    };
    try {
      const res = await vendorServiceApi.createService(payload);
      if (res?.data) {
        await syncFencingServices(vid, vphone);
        return res.data;
      }
    } catch (err) {
      console.warn('[FencingVendor] createService notice:', err.message);
    }
    const newService = {
      ...service,
      id: `fencing-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      vendorId: vid,
      vendorPhone: vphone,
      contactNumber: vphone,
    };
    await saveFencingServices([...getFencingServices(), newService], vid, vphone);
    return newService;
  },
  async updateService(id, updates, vendorProfileId, phone = '') {
    const user = getCurrentUser();
    const vid = vendorProfileId || (user?.id ? String(user.id) : '');
    const vphone = phone || user?.mobile || '';
    const payload = {
      ...updates,
      id,
      serviceType: 'FENCING',
      title: updates.serviceName || updates.title,
      serviceName: updates.serviceName,
      category: updates.fencingType || updates.category,
      price: Number(updates.price || updates.rate || 0),
      rate: Number(updates.price || updates.rate || 0),
      priceUnit: updates.priceUnit,
      unit: updates.priceUnit,
      imageUrl: updates.imageUrl || DEFAULT_FENCING_IMG,
      description: updates.description,
      vendorId: vid,
      vendorPhone: vphone,
      contactNumber: vphone,
      vendorName: user?.fullName || updates.businessName || 'Fencing Vendor',
      extraDataJson: JSON.stringify(updates),
    };
    try {
      const res = await vendorServiceApi.updateService(id, payload);
      if (res?.data) {
        await syncFencingServices(vid, vphone);
        return res.data;
      }
    } catch (err) {
      console.warn('[FencingVendor] updateService notice:', err.message);
    }
    const services = getFencingServices();
    const index = services.findIndex((service) => service.id === id);
    if (index !== -1) {
      services[index] = { ...services[index], ...updates };
      await saveFencingServices(services, vid, vphone);
      return services[index];
    }
    return updates;
  },
  async deleteService(id) {
    return await deleteFencingService(id);
  },
};

export function FencingVendor({ user, vendorProfile, requests = [], onUpdateRequestStatus, onUpdateProfile }) {
  const [activeTab, setActiveTab] = useState('services');
  const [filterType, setFilterType] = useState('All');
  const [services, setServices] = useState([]);
  const [selectedServiceIds, setSelectedServiceIds] = useState([]);
  const [submittingServices, setSubmittingServices] = useState(false);
  const [serviceError, setServiceError] = useState('');
  const [fencingOrderRequests, setFencingOrderRequests] = useState([]);
  const previousFencingRequestCount = useRef(0);
  const [fencingRequestError, setFencingRequestError] = useState('');
  const [updatingRequestId, setUpdatingRequestId] = useState(null);
  const [loading, setLoading] = useState(Boolean(vendorProfile?.id));
  const [showModal, setShowModal] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileForm, setProfileForm] = useState({});

  const [formData, setFormData] = useState({
    serviceName: '',
    fencingType: '',
    price: '',
    priceUnit: '',
    wireGauge: '',
    postType: '',
    postSpacing: '',
    coatingType: '',
    solarSpecs: '',
    installationTurnaround: '',
    warrantyPeriod: '',
    maintenanceDetails: '',
    serviceCoverage: '',
    imageUrl: '',
    description: '',
  });

  const handleProfileSubmit = async (event) => {
    event.preventDefault();
    setSavingProfile(true);
    try {
      await onUpdateProfile(profileForm);
      setShowProfileModal(false);
    } catch (error) {
      alert('Error updating business profile: ' + error.message);
    } finally {
      setSavingProfile(false);
    }
  };

  const refreshServices = () => {
    if (vendorProfile?.id) {
      fencingServices.getServices(vendorProfile.id, user?.mobile)
        .then((data) => {
          const nextServices = data || [];
          setServices(nextServices);
          setSelectedServiceIds((current) => current.filter(
            (id) => nextServices.some((service) => String(service.id) === String(id) && service.status !== 'Submitted'),
          ));
          setServiceError('');
        })
        .catch((err) => console.error('Error loading fencing services:', err));
    }
  };

  useEffect(() => {
    let active = true;
    if (vendorProfile?.id) {
      fencingServices.getServices(vendorProfile.id, user?.mobile)
        .then((data) => {
          if (active) {
            const nextServices = data || [];
            setServices(nextServices);
            setSelectedServiceIds((current) => current.filter(
              (id) => nextServices.some((service) => String(service.id) === String(id) && service.status !== 'Submitted'),
            ));
            setLoading(false);
          }
        })
        .catch((err) => {
          console.error('Error loading fencing services:', err);
          if (active) setLoading(false);
        });
    }
    return () => {
      active = false;
    };
  }, [vendorProfile, user]);

  useEffect(() => {
    let active = true;

    const refreshRequests = async () => {
      const notificationKeys = [...new Set([
        ...getNotificationUserKeys(user),
        FENCING_VENDOR_REQUESTS_USER_ID,
      ])];

      try {
        const responses = await Promise.all(
          notificationKeys.map((key) => notificationMessageApi.getNotifications(key, user?.role || 'Vendor')),
        );
        const notificationsById = new Map();
        responses.flatMap(getApiItems).forEach((notification) => {
          const isSharedFencingNotification =
            String(notification?.userId) === FENCING_VENDOR_REQUESTS_USER_ID &&
            ['fencing-order-request', 'fencing-order-status'].includes(notification?.type);
          if (notification && (isSharedFencingNotification || isNotificationForUser(notification, user))) {
            const key = notification.id == null
              ? `${notification.type}:${notification.createdAt}:${notification.message}`
              : String(notification.id);
            notificationsById.set(key, notification);
          }
        });

        if (active) {
          setFencingOrderRequests(
            getFencingOrderRequests([...notificationsById.values()], user, vendorProfile),
          );
          setFencingRequestError('');
        }
      } catch (error) {
        console.error('Could not load fencing order requests.', error);
        if (active) setFencingRequestError('Farmer fencing requests could not be loaded. Please try again.');
      }
    };

    refreshRequests();
    window.addEventListener('raithanna-notifications-updated', refreshRequests);
    const refreshInterval = window.setInterval(refreshRequests, 5000);
    return () => {
      active = false;
      window.clearInterval(refreshInterval);
      window.removeEventListener('raithanna-notifications-updated', refreshRequests);
    };
  }, [user, vendorProfile]);

  useEffect(() => {
    if (
      fencingOrderRequests.length > previousFencingRequestCount.current &&
      fencingOrderRequests.some(
        (request) => String(request.status || 'Pending').toLowerCase() === 'pending',
      )
    ) {
      setActiveTab('requests');
    }
    previousFencingRequestCount.current = fencingOrderRequests.length;
  }, [fencingOrderRequests]);

  const openAddModal = () => {
    setEditingItem(null);
    setFormData({
      serviceName: '',
      fencingType: '',
      price: '',
      priceUnit: '',
      wireGauge: '',
      postType: '',
      postSpacing: '',
      coatingType: '',
      solarSpecs: '',
      installationTurnaround: '',
      warrantyPeriod: '',
      maintenanceDetails: '',
      serviceCoverage: '',
      imageUrl: '',
      description: '',
    });
    setShowModal(true);
  };

  const openEditModal = (item) => {
    setEditingItem(item);
    setFormData({
      serviceName: item.serviceName || '',
      fencingType: item.fencingType || item.serviceType || '',
      price: item.price ?? item.basePrice ?? '',
      priceUnit: item.priceUnit || '',
      wireGauge: item.wireGauge || item.materialSpecs?.split(',')?.[0]?.trim() || '',
      postType: item.postType || '',
      postSpacing: item.postSpacing || '',
      coatingType: item.coatingType || '',
      solarSpecs: item.solarSpecs || '',
      installationTurnaround: item.installationTurnaround || '',
      warrantyPeriod: item.warrantyPeriod || '',
      maintenanceDetails: item.maintenanceDetails || '',
      serviceCoverage: item.serviceCoverage || '',
      imageUrl: item.imageUrl || '',
      description: item.description || '',
    });
    setShowModal(true);
  };

  const handleImageFileChange = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const imageUrl = await uploadImage(file);
      setFormData((prev) => ({ ...prev, imageUrl }));
    } catch (err) {
      console.error('Unable to upload the fencing image.', err);
      setServiceError(err?.message || 'Unable to upload the image. Please try again.');
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      const compiledSpecs = [
        formData.wireGauge,
        formData.postType,
        formData.postSpacing,
        formData.coatingType,
        formData.solarSpecs ? `Solar: ${formData.solarSpecs}` : null,
      ].filter(Boolean).join(', ');

      const formattedPrice = `₹${formData.price} / ${formData.priceUnit}`;

      const payload = {
        ...formData,
        vendorProfileId: vendorProfile.id,
        company: vendorProfile.businessName || '',
        ownerName: vendorProfile.ownerName || '',
        serviceCategory: 'FENCING',
        serviceType: formData.fencingType,
        basePrice: Number(formData.price) || 0,
        price: Number(formData.price) || 0,
        priceOrQuotation: formattedPrice,
        materialSpecs: compiledSpecs,
        imageUrl: formData.imageUrl || DEFAULT_FENCING_IMG,
        vendorId: String(vendorProfile.id || user?.id || ''),
        vendorPhone: String(user?.mobile || vendorProfile?.phone || ''),
        contactNumber: String(user?.mobile || vendorProfile?.phone || ''),
      };

      if (editingItem) {
        await fencingServices.updateService(editingItem.id, payload, vendorProfile.id, user?.mobile);
      } else {
        await fencingServices.addService(payload, vendorProfile.id, user?.mobile);
      }
      setShowModal(false);
      refreshServices();
    } catch (err) {
      alert('Error saving fencing service: ' + err.message);
    }
  };

  const handleDelete = async (id) => {
    if (window.confirm('Are you sure you want to delete this fencing package?')) {
      try {
        await fencingServices.deleteService(id);
        refreshServices();
      } catch (err) {
        alert('Delete failed: ' + err.message);
      }
    }
  };

  const isServiceSubmitted = (service) => String(service.status || '').toLowerCase() === 'submitted';
  const draftServices = services.filter((service) => !isServiceSubmitted(service));
  const displayedRequests = [...requests, ...fencingOrderRequests];

  const toggleServiceSelection = (serviceId, isSelected) => {
    setSelectedServiceIds((current) => (
      isSelected
        ? [...new Set([...current, serviceId])]
        : current.filter((id) => String(id) !== String(serviceId))
    ));
  };

  const toggleSelectAllServices = () => {
    setSelectedServiceIds((current) => (
      current.length === draftServices.length
        ? []
        : draftServices.map((service) => service.id)
    ));
  };

  const submitSelectedServices = async () => {
    const selectedServices = services.filter(
      (service) => selectedServiceIds.some((id) => String(id) === String(service.id)) && !isServiceSubmitted(service),
    );
    if (selectedServices.length === 0) return;

    setSubmittingServices(true);
    setServiceError('');
    try {
      const submittedServices = await Promise.all(
        selectedServices.map((service) =>
          fencingServices.updateService(
            service.id,
            { ...service, status: 'Submitted' },
            vendorProfile.id,
            user?.mobile,
          )
        )
      );
      const submittedById = new Map(
        selectedServices.map((service, index) => [String(service.id), submittedServices[index]]),
      );
      setServices((current) => current.map((service) => {
        const submitted = submittedById.get(String(service.id));
        return submitted ? { ...service, ...submitted, status: 'Submitted' } : service;
      }));
      setSelectedServiceIds([]);
    } catch (error) {
      console.error('Error submitting fencing services:', error);
      setServiceError('Selected fencing services could not be submitted. Please try again.');
    } finally {
      setSubmittingServices(false);
    }
  };

  const handleFencingRequestStatus = async (requestId, status) => {
    const request = fencingOrderRequests.find((item) => String(item.id) === String(requestId));
    if (!request || !['Accepted', 'Rejected'].includes(status)) return;
    if (String(request.status || 'Pending').toLowerCase() !== 'pending') return;

    const isBroadcastRequest = Boolean(request.broadcastToFencingVendors);
    const farmerRecipientId = String(
      request.buyerNotificationId || request.farmerPhone || request.buyerId || '',
    ).trim();
    const vendorId = String(
      user?.id || user?.mobile || user?.phone || vendorProfile?.id || vendorProfile?.contactNumber || '',
    ).trim();
    const vendorRecipientId = String(
      isBroadcastRequest
        ? FENCING_VENDOR_REQUESTS_USER_ID
        : request.vendorRecipientId || vendorId,
    ).trim();
    if ((!isBroadcastRequest && !farmerRecipientId) || !vendorId || !vendorRecipientId) {
      setFencingRequestError('Could not identify the farmer or vendor account for this request.');
      return;
    }

    const updatedAt = new Date().toISOString();
    const productName = request.productName || request.serviceName || 'fencing service';
    const vendorName = vendorProfile?.businessName || user?.businessName || user?.fullName || user?.name || 'Fencing vendor';
    const vendorLocation = [
      vendorProfile?.village || user?.village,
      vendorProfile?.mandal || user?.mandal,
      vendorProfile?.district || user?.district,
      vendorProfile?.location || user?.location,
    ].filter(Boolean).join(', ');
    setUpdatingRequestId(requestId);
    setFencingRequestError('');

    if (isBroadcastRequest && status === 'Accepted') {
      try {
        const response = await notificationMessageApi.getNotifications(
          FENCING_VENDOR_REQUESTS_USER_ID,
          'Vendor',
        );
        const currentRequest = getFencingOrderRequests(
          getApiItems(response),
          user,
          vendorProfile,
        ).find((item) => String(item.id) === String(requestId));
        if (currentRequest?.status === 'Accepted') {
          setFencingOrderRequests((current) => current.map((item) => (
            String(item.id) === String(requestId) ? currentRequest : item
          )));
          setFencingRequestError(
            `This request was already accepted by ${currentRequest.acceptedByName || 'another fencing supplier'}.`,
          );
          setUpdatingRequestId(null);
          return;
        }
      } catch (error) {
        console.error('Could not verify whether another fencing supplier accepted first.', error);
        setFencingRequestError('Could not verify request availability. Please try again.');
        setUpdatingRequestId(null);
        return;
      }
    }

    try {
      await notificationMessageApi.createNotification({
        userId: vendorRecipientId,
        userRole: 'Vendor',
        title: `Fencing request ${status.toLowerCase()}`,
        message: JSON.stringify({
          requestId: request.requestId || request.id,
          sourceRequestId: request.sourceRequestId || '',
          productName,
          status,
          vendorId,
          vendorName,
          vendorLocation,
          updatedAt,
        }),
        type: 'fencing-order-status',
        isRead: false,
      });

      setFencingOrderRequests((current) => current.map((item) => (
        String(item.id) === String(requestId) ? { ...item, status } : item
      )));
      window.dispatchEvent(new Event('raithanna-notifications-updated'));
    } catch (error) {
      console.error('Could not save the fencing request status.', error);
      setFencingRequestError('The request status could not be saved. Please try again.');
      setUpdatingRequestId(null);
      return;
    }

    if (isBroadcastRequest && status === 'Rejected') {
      setFencingOrderRequests((current) => current.map((item) => (
        String(item.id) === String(requestId) ? { ...item, status } : item
      )));
      window.dispatchEvent(new Event('raithanna-notifications-updated'));
      setUpdatingRequestId(null);
      return;
    }

    if (isBroadcastRequest && status === 'Accepted') {
      try {
        const response = await notificationMessageApi.getNotifications(
          FENCING_VENDOR_REQUESTS_USER_ID,
          'Vendor',
        );
        const currentRequest = getFencingOrderRequests(
          getApiItems(response),
          user,
          vendorProfile,
        ).find((item) => String(item.id) === String(requestId));
        setFencingOrderRequests((current) => current.map((item) => (
          String(item.id) === String(requestId) ? currentRequest || item : item
        )));
        if (currentRequest?.status !== 'Accepted') {
          setFencingRequestError(
            'Your acceptance was saved, but the first supplier could not be verified and the farmer was not notified.',
          );
          setUpdatingRequestId(null);
          return;
        }
        if (currentRequest.acceptedVendorId !== vendorId) {
          window.dispatchEvent(new Event('raithanna-notifications-updated'));
          setFencingRequestError(
            `This request was accepted first by ${currentRequest.acceptedByName}.`,
          );
          setUpdatingRequestId(null);
          return;
        }
      } catch (error) {
        console.error('Could not verify the first fencing supplier response.', error);
        setFencingRequestError(
          'Your acceptance was saved, but the first supplier could not be verified and the farmer was not notified.',
        );
        setUpdatingRequestId(null);
        return;
      }
    }

    try {
      const responseVerb = status.toLowerCase() === 'rejected' ? 'rejected' : 'accepted';
      await notificationMessageApi.createNotification({
        userId: farmerRecipientId,
        userRole: request.buyerRole || 'Farmer',
        title: `Your fencing order was ${responseVerb}`,
        message: `${vendorName} ${responseVerb} your request for ${productName}.`,
        type: 'fencing-order-response',
        isRead: false,
      });
      window.dispatchEvent(new Event('raithanna-notifications-updated'));
    } catch (error) {
      console.error('The fencing request was updated, but the farmer could not be notified.', error);
      setFencingRequestError('The request was updated, but the farmer notification could not be sent.');
    } finally {
      setUpdatingRequestId(null);
    }
  };

  // Stats
  const totalPackages = services.length;
  const activeInstallations = displayedRequests.filter((r) => String(r.status || '').toLowerCase() === 'accepted').length;
  const completedJobs = requests.filter((r) => String(r.status || '').toLowerCase() === 'completed').length;

  const filteredServices = services.filter((s) => {
    if (filterType === 'All') return true;
    const text = `${s.fencingType || ''} ${s.serviceType || ''} ${s.serviceName || ''}`.toLowerCase();
    if (filterType === 'Barbed Wire') return text.includes('barbed');
    if (filterType === 'Chain Link') return text.includes('chain');
    if (filterType === 'Solar Electric') return text.includes('solar') || text.includes('electric') || text.includes('power');
    if (filterType === 'Boundary Wall') return text.includes('wall') || text.includes('concrete') || text.includes('pre-cast');
    return true;
  });

  const isSolarType = (formData.fencingType || '').toLowerCase().includes('solar') || (formData.fencingType || '').toLowerCase().includes('electric');
  const ownerName = vendorProfile?.ownerName || vendorProfile?.fullName || vendorProfile?.name || 'Name not provided';
  const businessName = vendorProfile?.businessName || 'Company name not set';
  const location = vendorProfile?.mandal || 'Location not provided';
  const categoryName = 'Fencing Services Provider';

  return (
    <div className="space-y-8">
      <section className="rounded-3xl border border-gray-200/80 bg-white p-6 shadow-sm sm:p-10">
        <div className="grid grid-cols-1 items-center gap-6 lg:grid-cols-12 lg:gap-4">
          <div className="space-y-5 lg:col-span-6">
            <p className="block max-w-full break-words text-sm font-bold tracking-wide text-emerald-700 sm:text-base">
              {businessName}
            </p>
            <h1 className="text-3xl font-extrabold leading-tight tracking-tight text-gray-900 sm:text-4xl lg:text-5xl">
              {categoryName}
            </h1>
            <p className="max-w-xl text-sm leading-relaxed text-gray-600 sm:text-base">
              Owner: <span className="font-semibold text-gray-900">{ownerName}</span>
              {' · Operating in '}
              <span className="font-semibold text-gray-900">{location}</span>
              {' and serving local farmers.'}
            </p>
            <div className="grid grid-cols-2 gap-2 pt-2 sm:grid-cols-4">
              <div className="flex min-w-0 items-center gap-2 rounded-xl border border-emerald-100 bg-emerald-50/70 px-3 py-2 text-xs font-semibold text-emerald-900">
                <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600" />
                <span className="truncate">{vendorProfile?.verified ? 'Verified partner' : 'Verification pending'}</span>
              </div>
              <div className="flex min-w-0 items-center gap-2 rounded-xl border border-emerald-100 bg-emerald-50/70 px-3 py-2 text-xs font-semibold text-emerald-900">
                <MapPin className="h-4 w-4 shrink-0 text-emerald-600" />
                <span className="truncate">{location}</span>
              </div>
              <div className="flex min-w-0 items-center gap-2 rounded-xl border border-emerald-100 bg-emerald-50/70 px-3 py-2 text-xs font-semibold text-emerald-900">
                <Zap className="h-4 w-4 shrink-0 text-emerald-600" />
                <span className="truncate">Active services</span>
              </div>
              <div className="flex min-w-0 items-center gap-2 rounded-xl border border-emerald-100 bg-emerald-50/70 px-3 py-2 text-xs font-semibold text-emerald-900">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                <span className="truncate">Direct requests</span>
              </div>
            </div>
          </div>
          <div className="relative h-64 overflow-hidden rounded-2xl border border-gray-100 bg-slate-100 shadow-lg sm:h-72 sm:rounded-3xl lg:col-span-5 lg:col-start-8">
            <img src={fencingImage} alt="Farm fencing services" className="h-full w-full object-cover" />
            <div className="absolute inset-0 bg-gradient-to-t from-emerald-950/80 via-transparent to-transparent" />
            <div className="absolute bottom-3 left-3 right-3 text-white">
              <span className="rounded-md border border-white/30 bg-white/20 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-white">
                {categoryName}
              </span>
              <p className="mt-1 text-xs font-semibold text-emerald-100">
                Direct fencing services in {vendorProfile?.mandal || 'your service area'}
              </p>
            </div>
          </div>
        </div>
      </section>

      <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatCard title="Total Uploads" value={totalPackages} subtitle="Uploaded fencing services" icon={Upload} color="blue" />
        <StatCard title="Requests" value={requests.length} subtitle="All farmer requests" icon={Clock} color="emerald" />
        <StatCard title="Accepted" value={activeInstallations} subtitle="Accepted installations" icon={Wrench} color="amber" />
        <StatCard title="Completed" value={completedJobs} subtitle="Completed fencing jobs" icon={CheckCircle2} color="green" />
      </div>

      <div className="flex flex-col items-start justify-between gap-3 border-b border-gray-200 pb-3 sm:flex-row sm:items-center">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('services')}
            className={`flex items-center rounded-lg px-4 py-2 text-sm font-bold transition-all ${activeTab === 'services' ? 'bg-emerald-800 text-white shadow-xs' : 'border border-gray-200 bg-white text-gray-700 hover:bg-gray-100'}`}
          >
            <Shield className="mr-2 h-4 w-4 text-emerald-400" />
            Fencing Services ({services.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('requests')}
            className={`flex items-center rounded-lg px-4 py-2 text-sm font-bold transition-all ${activeTab === 'requests' ? 'bg-emerald-800 text-white shadow-xs' : 'border border-gray-200 bg-white text-gray-700 hover:bg-gray-100'}`}
          >
            <CheckCircle2 className="mr-2 h-4 w-4 text-emerald-400" />
            Farmer Requests ({displayedRequests.length})
          </button>
        </div>

        {activeTab === 'services' && (
          <div className="flex flex-wrap items-center gap-2">
            {draftServices.length > 0 && (
              <button
                type="button"
                onClick={submitSelectedServices}
                disabled={selectedServiceIds.length === 0 || submittingServices}
                className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {submittingServices ? 'Submitting...' : `Submit Selected${selectedServiceIds.length ? ` (${selectedServiceIds.length})` : ''}`}
              </button>
            )}
            <button
              type="button"
              onClick={openAddModal}
              className="flex shrink-0 items-center justify-center rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-emerald-800"
            >
              <Plus className="mr-1.5 h-4 w-4" />
              Add Fencing Service
            </button>
          </div>
        )}
      </div>

      {/* TAB 1: SERVICES */}
      {activeTab === 'services' && (
        <div className="space-y-4">
          {serviceError && (
            <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {serviceError}
            </p>
          )}
          {/* Sub Filter */}
          {services.length > 0 && <div className="flex items-center gap-2 overflow-x-auto pb-1 text-xs">
            {['All', 'Barbed Wire', 'Chain Link', 'Solar Electric', 'Boundary Wall'].map((type) => (
              <button
                key={type}
                onClick={() => setFilterType(type)}
                className={`px-3 py-1.5 rounded-full font-medium transition-colors whitespace-nowrap ${filterType === type
                    ? 'bg-emerald-100 text-emerald-800 border border-emerald-300 font-semibold'
                    : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                  }`}
              >
                {type}
              </button>
            ))}
          </div>}

          {loading ? (
            <div className="text-center py-12">
              <div className="w-8 h-8 border-4 border-emerald-600 border-t-transparent rounded-full animate-spin mx-auto mb-2" />
              <p className="text-sm text-gray-500">Loading fencing solutions...</p>
            </div>
          ) : filteredServices.length === 0 ? (
            <div className="rounded-2xl border border-gray-100 bg-white p-12 text-center shadow-xs">
              <div className="mx-auto mb-3 flex h-16 w-16 items-center justify-center rounded-2xl border border-blue-200 bg-blue-50">
                <Shield className="h-8 w-8 text-blue-600" />
              </div>
              <h3 className="text-base font-bold text-gray-800">No Fencing Services Listed</h3>
              <p className="mx-auto mt-1 max-w-md text-sm text-gray-500">
                Add your barbed wire, chain link, solar electric, or boundary fencing services to receive installation enquiries from nearby farmers.
              </p>
              <button
                type="button"
                onClick={openAddModal}
                className="mt-4 inline-flex items-center rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800"
              >
                <Plus className="mr-1 h-4 w-4" />
                Add First Fencing Service
              </button>
            </div>
          ) : (
            <>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-sm font-bold text-gray-800">My Fencing Services ({services.length})</h3>
              {draftServices.length > 0 && (
                <button
                  type="button"
                  onClick={toggleSelectAllServices}
                  className="text-sm font-semibold text-emerald-700 hover:text-emerald-800"
                >
                  {selectedServiceIds.length === draftServices.length ? 'Clear selection' : 'Select all drafts'}
                </button>
              )}
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {filteredServices.map((item) => {
                const isSubmitted = isServiceSubmitted(item);
                return (
                <div
                  key={item.id}
                  className="bg-white rounded-xl border border-gray-200 overflow-hidden shadow-xs hover:shadow-md transition-shadow flex flex-col justify-between"
                >
                  <div>
                    {/* Image Header */}
                    <div className="relative h-44 w-full bg-slate-100 overflow-hidden">
                      <img
                        src={item.imageUrl || DEFAULT_FENCING_IMG}
                        alt={item.serviceName}
                        className="w-full h-full object-cover transition-transform duration-300 hover:scale-105"
                      />
                      <div className="absolute top-3 left-3">
                        <span className="px-2.5 py-1 bg-white/95 backdrop-blur-xs text-emerald-800 font-bold text-[11px] rounded-md shadow-xs border border-emerald-200 flex items-center space-x-1">
                          <Shield className="w-3 h-3 text-emerald-600" />
                          <span>{item.fencingType || item.serviceType}</span>
                        </span>
                      </div>
                      <div className="absolute bottom-3 right-3">
                        <span className="px-2.5 py-1 bg-emerald-800/95 text-white font-bold text-xs rounded-md shadow-xs">
                          {item.price ? `₹${item.price} / ${item.priceUnit || 'Running Ft'}` : item.priceOrQuotation}
                        </span>
                      </div>
                    </div>

                    {/* Content */}
                    <div className="p-4 space-y-3">
                      <div>
                        <h3 className="font-bold text-gray-900 text-base leading-snug">{item.serviceName}</h3>
                        <p className="text-xs text-gray-500 mt-1 line-clamp-2">{item.description}</p>
                      </div>

                      {/* Material Specs List */}
                      <div className="bg-slate-50 p-2.5 rounded-lg border border-slate-100 space-y-1.5 text-xs text-gray-700">
                        <div className="flex items-start justify-between">
                          <span className="text-gray-500 font-medium">Specs:</span>
                          <span className="font-semibold text-gray-800 text-right max-w-[70%]">
                            {item.materialSpecs || 'Heavy GI Wire with Pre-Stressed Poles'}
                          </span>
                        </div>
                        {item.postType && (
                          <div className="flex items-start justify-between">
                            <span className="text-gray-500 font-medium">Poles:</span>
                            <span className="font-semibold text-gray-800 text-right">{item.postType}</span>
                          </div>
                        )}
                        <div className="flex items-start justify-between">
                          <span className="text-gray-500 font-medium">Turnaround:</span>
                          <span className="font-semibold text-emerald-700 text-right">{item.installationTurnaround || '3-4 Days'}</span>
                        </div>
                        <div className="flex items-start justify-between">
                          <span className="text-gray-500 font-medium">Warranty:</span>
                          <span className="font-semibold text-emerald-700 text-right">{item.warrantyPeriod || '5 Years'}</span>
                        </div>
                      </div>

                      {/* Maintenance perks */}
                      {item.maintenanceDetails && (
                        <div className="flex items-center space-x-1.5 text-[11px] text-emerald-800 bg-emerald-50/70 px-2.5 py-1.5 rounded-md border border-emerald-100">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                          <span className="font-medium truncate">{item.maintenanceDetails}</span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="p-4 pt-0 border-t border-gray-100 mt-2 flex items-center justify-between">
                    <span className={`text-xs font-semibold ${isSubmitted ? 'text-emerald-700' : 'text-amber-700'}`}>
                      {isSubmitted ? 'Submitted' : 'Draft'}
                    </span>
                    <div className="flex items-center space-x-2">
                      {!isSubmitted && (
                        <input
                          type="checkbox"
                          aria-label={`Select ${item.serviceName}`}
                          checked={selectedServiceIds.some((id) => String(id) === String(item.id))}
                          onChange={(event) => toggleServiceSelection(item.id, event.target.checked)}
                          className="h-4 w-4 accent-emerald-700"
                        />
                      )}
                      {!isSubmitted && (
                        <button
                          onClick={() => openEditModal(item)}
                          className="p-2 text-gray-600 hover:text-emerald-700 hover:bg-emerald-50 rounded-lg transition-colors"
                          title="Edit Fencing Package"
                        >
                          <Edit className="w-4 h-4" />
                        </button>
                      )}
                    <button
                      onClick={() => handleDelete(item.id)}
                      className="p-2 text-gray-600 hover:text-red-700 hover:bg-red-50 rounded-lg transition-colors"
                      title="Delete Listing"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                    </div>
                  </div>
                </div>
                );
              })}
            </div>
            </>
          )}
        </div>
      )}

      {/* TAB 2: REQUESTS */}
      {activeTab === 'requests' && (
        <>
          {fencingRequestError && (
            <p role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {fencingRequestError}
            </p>
          )}
          <FencingOrderRequestList
            requests={fencingOrderRequests}
            onStatusUpdate={handleFencingRequestStatus}
            updatingRequestId={updatingRequestId}
          />
          {requests.length > 0 || fencingOrderRequests.length === 0 ? (
            <VendorRequestList
              requests={requests}
              onUpdateRequestStatus={onUpdateRequestStatus}
              emptyMessage="No perimeter fencing requests received yet. Inquiries from farmers will appear here."
            />
          ) : null}
        </>
      )}
      </div>

      {/* MODAL: Add / Edit Fencing Package */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto overscroll-contain bg-black/50 p-3 backdrop-blur-xs sm:items-center sm:p-4">
          <div
            aria-labelledby="fencing-package-title"
            aria-modal="true"
            className="my-auto max-h-[calc(100vh-1.5rem)] w-full max-w-3xl overflow-y-auto overscroll-contain rounded-2xl bg-white p-4 shadow-2xl sm:my-8 sm:max-h-[calc(100vh-2rem)] sm:p-6"
            role="dialog"
          >
            <div className="flex items-center justify-between pb-4 border-b border-gray-200">
              <div className="flex items-center space-x-2">
                <div className="w-9 h-9 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center">
                  <Shield className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-gray-900" id="fencing-package-title">
                    {editingItem ? 'Edit Fencing Package' : 'Register New Fencing Package'}
                  </h2>
                  <p className="text-xs text-gray-500">Provide boundary specifications, pricing, and turnaround details</p>
                </div>
              </div>
              <button
                onClick={() => setShowModal(false)}
                className="text-gray-400 hover:text-gray-600 text-xl font-bold p-1"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSubmit} autoComplete="off" className="space-y-4 pt-4 text-xs">
              {/* Section 1: Basic Information */}
              <div className="space-y-3">
                <h4 className="font-bold text-gray-800 uppercase tracking-wider text-[11px] text-emerald-800">
                  1. Basic Package Information
                </h4>
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">Package / Service Name *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Tata High-Tensile 5-Strand Barbed Wire with Cement Poles"
                    value={formData.serviceName}
                    onChange={(e) => setFormData({ ...formData, serviceName: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-gray-700 mb-1">Fencing Type *</label>
                    <select
                      required
                      value={formData.fencingType}
                      onChange={(e) => setFormData({ ...formData, fencingType: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
                    >
                      <option value="" disabled>Select fencing type</option>
                      {FENCING_TYPES.map((t) => (
                        <option key={t} value={t}>{t}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-gray-700 mb-1">Service Coverage Area</label>
                    <input
                      type="text"
                      placeholder="e.g. Moinabad, Shamshabad & 40km radius"
                      value={formData.serviceCoverage}
                      onChange={(e) => setFormData({ ...formData, serviceCoverage: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
                    />
                  </div>
                </div>
              </div>

              {/* Section 2: Pricing */}
              <div className="bg-emerald-50/60 p-3.5 rounded-xl border border-emerald-200 space-y-3">
                <h4 className="font-bold text-emerald-900 uppercase tracking-wider text-[11px]">
                  2. Pricing Structure
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-gray-700 mb-1">Price (₹) *</label>
                    <input
                      type="number"
                      required
                      min="1"
                      step="0.5"
                      placeholder="e.g. 48"
                      value={formData.price}
                      onChange={(e) => setFormData({ ...formData, price: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg text-xs bg-white focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-gray-700 mb-1">Pricing Unit *</label>
                    <select
                      required
                      value={formData.priceUnit}
                      onChange={(e) => setFormData({ ...formData, priceUnit: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg text-xs bg-white focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
                    >
                      <option value="" disabled>Select pricing unit</option>
                      {FENCING_PRICE_UNITS.map((u) => (
                        <option key={u} value={u}>{u}</option>
                      ))}
                    </select>
                  </div>
                </div>
                <p className="text-[11px] font-semibold text-emerald-800">
                  {formData.price && formData.priceUnit
                    ? `Display Rate: ₹${formData.price} / ${formData.priceUnit}`
                    : 'Enter a price and unit to preview the rate.'}
                </p>
              </div>

              {/* Section 3: Material Specifications */}
              <div className="space-y-3">
                <h4 className="font-bold text-gray-800 uppercase tracking-wider text-[11px] text-emerald-800">
                  3. Material Specifications
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-gray-700 mb-1">Wire Gauge / Thickness *</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. 12x14 Gauge High-Tensile GI Wire"
                      value={formData.wireGauge}
                      onChange={(e) => setFormData({ ...formData, wireGauge: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-gray-700 mb-1">Post / Pillar Type *</label>
                    <select
                      required
                      value={formData.postType}
                      onChange={(e) => setFormData({ ...formData, postType: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
                    >
                      <option value="" disabled>Select post / pillar type</option>
                      {POST_TYPES.map((p) => (
                        <option key={p} value={p}>{p}</option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-gray-700 mb-1">Post Spacing & Height</label>
                    <input
                      type="text"
                      placeholder="e.g. 10 ft spacing, 6 ft fence height"
                      value={formData.postSpacing}
                      onChange={(e) => setFormData({ ...formData, postSpacing: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-gray-700 mb-1">Coating / Rust Protection</label>
                    <select
                      value={formData.coatingType}
                      onChange={(e) => setFormData({ ...formData, coatingType: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
                    >
                      <option value="">Select coating</option>
                      {COATING_TYPES.map((c) => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </select>
                  </div>
                </div>

                {isSolarType && (
                  <div className="bg-amber-50/70 p-3 rounded-xl border border-amber-200">
                    <label className="block font-semibold text-amber-900 mb-1 flex items-center space-x-1">
                      <Zap className="w-3.5 h-3.5 text-amber-600" />
                      <span>Solar Energizer & Anti-Wildlife Specs</span>
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. 50W Solar Panel, 12V Energizer (8.5kV pulsed shock), Alarm Siren"
                      value={formData.solarSpecs}
                      onChange={(e) => setFormData({ ...formData, solarSpecs: e.target.value })}
                      className="w-full px-3 py-2 border border-amber-300 rounded-lg text-xs bg-white focus:ring-2 focus:ring-amber-500 focus:outline-hidden"
                    />
                  </div>
                )}
              </div>

              {/* Section 4: Installation & Maintenance */}
              <div className="space-y-3">
                <h4 className="font-bold text-gray-800 uppercase tracking-wider text-[11px] text-emerald-800">
                  4. Installation & Maintenance Details
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block font-semibold text-gray-700 mb-1">Turnaround Time</label>
                    <input
                      type="text"
                      placeholder="e.g. 3-4 Days for 5 Acres"
                      value={formData.installationTurnaround}
                      onChange={(e) => setFormData({ ...formData, installationTurnaround: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-gray-700 mb-1">Warranty Period</label>
                    <input
                      type="text"
                      placeholder="e.g. 5 Years Wire Warranty"
                      value={formData.warrantyPeriod}
                      onChange={(e) => setFormData({ ...formData, warrantyPeriod: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-gray-700 mb-1">Maintenance Visits</label>
                    <input
                      type="text"
                      placeholder="e.g. 2 Free Retightening Visits"
                      value={formData.maintenanceDetails}
                      onChange={(e) => setFormData({ ...formData, maintenanceDetails: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
                    />
                  </div>
                </div>
              </div>

              {/* Section 5: Image & Description */}
              <div className="space-y-3">
                <h4 className="font-bold text-gray-800 uppercase tracking-wider text-[11px] text-emerald-800">
                  5. Project Photos & Description
                </h4>
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">Project Photo (Upload or URL)</label>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="url"
                      placeholder="Paste image URL (https://...)"
                      value={formData.imageUrl}
                      onChange={(e) => setFormData({ ...formData, imageUrl: e.target.value })}
                      className="flex-1 px-3 py-2 border border-gray-300 rounded-lg text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
                    />
                    <label className="cursor-pointer inline-flex items-center justify-center space-x-1.5 px-3 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 font-semibold rounded-lg border border-gray-300 shrink-0">
                      <Upload className="w-3.5 h-3.5 text-gray-600" />
                      <span>Upload File</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleImageFileChange}
                        className="hidden"
                      />
                    </label>
                  </div>
                  {formData.imageUrl && (
                    <div className="mt-2 h-24 w-36 rounded-lg overflow-hidden border border-gray-200">
                      <img src={formData.imageUrl} alt="Preview" className="w-full h-full object-cover" />
                    </div>
                  )}
                </div>

                <div>
                  <label className="block font-semibold text-gray-700 mb-1">Description / Project Highlights</label>
                  <textarea
                    rows={2}
                    placeholder="Details about quality, corner bracing, dig depth, gate integration, or terms..."
                    value={formData.description}
                    onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
                  />
                </div>
              </div>

              {/* Form Buttons */}
              <div className="flex items-center justify-end space-x-3 pt-3 border-t border-gray-200">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 border border-gray-300 text-gray-700 rounded-lg text-xs font-semibold hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-emerald-600 text-white rounded-lg text-xs font-bold hover:bg-emerald-700 shadow-xs"
                >
                  {editingItem ? 'Save Changes' : 'Publish Fencing Package'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showProfileModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/60 p-4 backdrop-blur-xs">
          <section
            aria-labelledby="fencing-profile-title"
            aria-modal="true"
            className="w-full max-w-lg rounded-2xl border border-gray-100 bg-white p-6 shadow-2xl"
            role="dialog"
          >
            <div className="mb-4 flex items-center justify-between border-b border-gray-100 pb-3">
              <h2 className="text-lg font-bold text-gray-900" id="fencing-profile-title">
                Edit Business Profile
              </h2>
              <button
                type="button"
                onClick={() => setShowProfileModal(false)}
                aria-label="Close profile editor"
                className="text-xl font-bold text-gray-400 hover:text-gray-600"
              >
                ×
              </button>
            </div>
            <form onSubmit={handleProfileSubmit} className="space-y-4 text-sm">
              {[
                ['businessName', 'Business name', true],
                ['ownerName', 'Owner name', true],
                ['mandal', 'Mandal', true],
                ['village', 'Village / town', false],
                ['address', 'Detailed address', false],
              ].map(([field, label, required]) => (
                <label className="block" key={field}>
                  <span className="mb-1 block text-xs font-semibold uppercase text-gray-700">{label}</span>
                  <input
                    type="text"
                    required={required}
                    value={profileForm[field] || ''}
                    onChange={(event) => setProfileForm({ ...profileForm, [field]: event.target.value })}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
                  />
                </label>
              ))}
              <div className="flex justify-end gap-2 border-t border-gray-100 pt-3">
                <button
                  type="button"
                  onClick={() => setShowProfileModal(false)}
                  className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingProfile}
                  className="rounded-lg bg-emerald-700 px-5 py-2 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
                >
                  {savingProfile ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </div>
  );
}

export default function FencingVendorPage() {
  const [user, setUser] = useState(() => {
    try {
      return getCurrentUser();
    } catch (error) {
      console.error('Unable to load the fencing vendor profile.', error);
      return null;
    }
  });

  useEffect(() => {
    let active = true;
    initAuthSession().then((u) => {
      if (active && u) setUser(u);
    });
    const handleAuthChange = (e) => {
      if (active) setUser(e.detail?.user || getCurrentUser());
    };
    window.addEventListener(AUTH_CHANGE_EVENT, handleAuthChange);
    return () => {
      active = false;
      window.removeEventListener(AUTH_CHANGE_EVENT, handleAuthChange);
    };
  }, []);

  const vendorProfile = {
    id: user?.id ? String(user.id) : (user?.mobile ? `local-${user.mobile}` : 'local-fencing-vendor'),
    businessName: user?.businessName || '',
    ownerName: user?.ownerName || user?.fullName || user?.name || '',
    phone: user?.mobile || user?.phone || '',
    contactNumber: user?.mobile || user?.phone || '',
    mandal: user?.mandal || '',
    village: user?.village || '',
    address: user?.address || '',
  };

  const updateProfile = async (profile) => {
    if (!user?.mobile) {
      throw new Error('Mobile number is required to save profile changes.');
    }
    const res = await userApi.updateProfile(user.mobile, profile);
    const updatedUser = res?.data || { ...(user || {}), ...profile };
    setCurrentUser(updatedUser);
    setUser(updatedUser);
  };

  return (
    <div className="min-h-screen flex flex-col justify-between bg-slate-50 font-sans text-gray-800">
      <main className="grow mx-auto w-full max-w-7xl space-y-8 px-4 py-8 sm:px-6 lg:px-8">
        <FencingVendor user={user} vendorProfile={vendorProfile} onUpdateProfile={updateProfile} />
      </main>
    </div>
  );
}
