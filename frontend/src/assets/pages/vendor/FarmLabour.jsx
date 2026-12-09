import { useState, useEffect } from 'react';
import { notificationMessageApi, uploadFileToS3, vendorServiceApi, userApi } from '../../../services/api.js';
import { memoryStore } from '../../../services/dataStore.js';
import { getCurrentUser, setCurrentUser, initAuthSession, AUTH_CHANGE_EVENT } from '../../../services/authSession.js';
import {
  getNotificationUserKeys,
  isNotificationForUser,
  MANPOWER_VENDOR_REQUESTS_USER_ID,
} from '../../../services/notificationRecipients.js';
import {
  Users, Plus, Edit, Trash2, CheckCircle2, Truck, ShieldCheck, FileText, UserCheck, SunMedium, MapPin, Zap, Award, Upload
} from 'lucide-react';
import farmLabourImage from '../../images/FarmLabour.png';
import { LABOUR_SERVICES_UPDATED_EVENT } from '../../../services/labourServices.js';

const LABOUR_TYPES = [
  'Paddy Transplanting Labour Gang',
  'Harvesting & Bagging Team',
  'Weeding & De-weeding Crew',
  'Spraying & Chemical Application Team',
  'Chilli & Cotton Harvesting Crew',
  'General Farm Preparation & Digging Gang'
];

const FARM_LABOUR_HERO_IMAGE = farmLabourImage;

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

function getApiItems(response) {
  if (Array.isArray(response?.data)) return response.data;
  return Array.isArray(response) ? response : [];
}

function getFarmLabourOrderRequests(notifications, user, vendorProfile) {
  const statusUpdatesByRequest = new Map();

  notifications
    .filter((notification) => notification.type === 'farm-labour-order-status')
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
        console.warn('Could not read a farm labour request status notification.', error);
      }
    });

  return notifications
    .filter((notification) => notification.type === 'farm-labour-order-request')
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

        if (request.broadcastToManpowerVendors) {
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
        console.warn('Could not read a farm labour order request notification.', error);
        return null;
      }
    })
    .filter(Boolean);
}

function VendorRequestList({ requests, onStatusUpdate, updatingRequestId, emptyMessage }) {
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
              <p className="mt-1 text-sm font-medium text-gray-700">{request.productName || request.serviceName}</p>
              <p className="mt-1 text-sm text-gray-600">
                {request.quantity} {request.unit || 'team'} · {request.location || 'Location not provided'}
              </p>
              {request.description && <p className="mt-1 text-sm text-gray-600">{request.description}</p>}
              {request.date && <p className="mt-1 text-xs text-gray-500">Requested date: {request.date}</p>}
              {request.acceptedByName && (
                <p className="mt-1 text-xs font-semibold text-emerald-700">
                  Accepted first by {request.acceptedByName}
                  {request.acceptedVendorLocation ? ` · ${request.acceptedVendorLocation}` : ''}
                </p>
              )}
              <p className="mt-1 text-xs text-gray-500">Status: {request.status || 'Pending'}</p>
            </div>
            {onStatusUpdate && String(request.status || 'Pending').toLowerCase() === 'pending' && (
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
      ))}
    </div>
  );
}

function readSavedLabourServices(storageKey) {
  const storedServices = memoryStore.getItem(storageKey);
  if (!storedServices) return [];
  try {
    const parsedServices = JSON.parse(storedServices);
    if (!Array.isArray(parsedServices)) {
      return [];
    }
    return parsedServices;
  } catch (e) {
    return [];
  }
}

export function FarmLabour({ user, vendorProfile, requests = [], onUpdateProfile }) {
  const localServicesKey = `raithanna_labour_services_${vendorProfile?.contactNumber || user?.mobile || 'guest'}`;
  const [activeTab, setActiveTab] = useState('teams');
  const [services, setServices] = useState(() => {
    try {
      return readSavedLabourServices(localServicesKey);
    } catch (err) {
      console.error('Error loading saved labour services:', err);
      return [];
    }
  });
  const [selectedServiceIds, setSelectedServiceIds] = useState([]);
  const [labourOrderRequests, setLabourOrderRequests] = useState([]);
  const [labourRequestError, setLabourRequestError] = useState('');
  const [updatingRequestId, setUpdatingRequestId] = useState(null);
  const [showModal, setShowModal] = useState(false);
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [profileForm, setProfileForm] = useState({});

  const [formData, setFormData] = useState({
    serviceName: '',
    serviceType: '',
    maleCount: '',
    maleWage: '',
    maleWorkingHours: '',
    maleStartTime: '',
    maleEndTime: '',
    femaleCount: '',
    femaleWage: '',
    femaleWorkingHours: '',
    femaleStartTime: '',
    femaleEndTime: '',
    workSpecialisation: '',
    transportationAvailable: false,
    description: '',
    imageUrl: '',
  });

  const fetchBackendLabourServices = async () => {
    try {
      const vid = user?.id ? String(user.id) : (vendorProfile?.contactNumber || '');
      const vphone = user?.mobile || vendorProfile?.contactNumber || '';
      const res = await vendorServiceApi.getMyServices(vid, vphone, 'LABOUR');
      const items = res?.data || (Array.isArray(res) ? res : []);
      if (Array.isArray(items) && items.length > 0) {
        const mapped = items.map((s) => {
          let extra = {};
          try {
            if (s.extraDataJson) extra = JSON.parse(s.extraDataJson);
          } catch (e) {}
          return {
            ...extra,
            ...s,
            id: s.id,
            serviceName: s.serviceName || s.title || extra.serviceName || 'Labour Gang',
            serviceType: s.category || extra.serviceType || LABOUR_TYPES[0],
            dailyWagePerWorker: s.price ?? s.rate ?? extra.dailyWagePerWorker ?? 450,
            labourCapacity: s.quantity ?? extra.labourCapacity ?? 20,
            status: s.status || extra.status || 'Active',
            description: s.description || extra.description || '',
            imageUrl: s.imageUrl || extra.imageUrl || '',
          };
        });
        memoryStore.setItem(localServicesKey, JSON.stringify(mapped));
        setServices(mapped);
        return mapped;
      }
    } catch (e) {
      console.warn('Backend fetch labour notice:', e.message);
    }
  };

  useEffect(() => {
    fetchBackendLabourServices();
  }, [user?.id, user?.mobile, vendorProfile?.contactNumber]);

  useEffect(() => {
    let active = true;

    const refreshRequests = async () => {
      const notificationKeys = [...new Set([
        ...getNotificationUserKeys(user),
        MANPOWER_VENDOR_REQUESTS_USER_ID,
      ])];

      try {
        const responses = await Promise.all(
          notificationKeys.map((key) => notificationMessageApi.getNotifications(key, user?.role || 'Vendor')),
        );
        const notificationsById = new Map();
        responses.flatMap(getApiItems).forEach((notification) => {
          const isSharedManpowerNotification =
            String(notification?.userId) === MANPOWER_VENDOR_REQUESTS_USER_ID &&
            ['farm-labour-order-request', 'farm-labour-order-status'].includes(notification?.type);
          if (notification && (isSharedManpowerNotification || isNotificationForUser(notification, user))) {
            const key = notification.id == null
              ? `${notification.type}:${notification.createdAt}:${notification.message}`
              : String(notification.id);
            notificationsById.set(key, notification);
          }
        });

        if (active) {
          setLabourOrderRequests(
            getFarmLabourOrderRequests([...notificationsById.values()], user, vendorProfile),
          );
          setLabourRequestError('');
        }
      } catch (error) {
        console.error('Could not load farm labour order requests.', error);
        if (active) setLabourRequestError('Farm labour requests could not be loaded. Please try again.');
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

  const refreshServices = () => {
    fetchBackendLabourServices().then(() => {
      const savedServices = readSavedLabourServices(localServicesKey);
      setServices(savedServices);
      setSelectedServiceIds((current) => current.filter(
        (id) => savedServices.some((service) => service.id === id && service.status !== 'Submitted')
      ));
    });
  };

  const handleProfileSubmit = async (e) => {
    e.preventDefault();
    try {
      await onUpdateProfile(profileForm);
      setShowProfileModal(false);
    } catch (err) {
      alert('Error updating business profile: ' + err.message);
    }
  };

  const openAddModal = () => {
    setEditingItem(null);
    setFormData({
      serviceName: '',
      serviceType: '',
      maleCount: '',
      maleWage: '',
      maleWorkingHours: '',
      maleStartTime: '',
      maleEndTime: '',
      femaleCount: '',
      femaleWage: '',
      femaleWorkingHours: '',
      femaleStartTime: '',
      femaleEndTime: '',
      workSpecialisation: '',
      transportationAvailable: false,
      description: '',
      imageUrl: '',
    });
    setShowModal(true);
  };

  const openEditModal = (item) => {
    setEditingItem(item);
    setFormData({
      serviceName: item.serviceName || '',
      serviceType: item.serviceType || '',
      maleCount: item.maleCount ?? '',
      maleWage: item.maleWage ?? '',
      maleWorkingHours: item.maleWorkingHours ?? '',
      maleStartTime: item.maleStartTime || '',
      maleEndTime: item.maleEndTime || '',
      femaleCount: item.femaleCount ?? '',
      femaleWage: item.femaleWage ?? '',
      femaleWorkingHours: item.femaleWorkingHours ?? '',
      femaleStartTime: item.femaleStartTime || '',
      femaleEndTime: item.femaleEndTime || '',
      workSpecialisation: item.workSpecialisation || '',
      transportationAvailable: item.transportationAvailable ?? false,
      description: item.description || '',
      imageUrl: item.imageUrl || '',
    });
    setShowModal(true);
  };

  const calculatedTotalWorkers = (Number(formData.maleCount) || 0) + (Number(formData.femaleCount) || 0);

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      const mCount = Number(formData.maleCount) || 0;
      const fCount = Number(formData.femaleCount) || 0;
      const totalWorkers = mCount + fCount;
      const maleFemaleText = `${mCount} Male Workers, ${fCount} Female Workers`;
      const avgWage = totalWorkers > 0
        ? Math.round(((mCount * (Number(formData.maleWage) || 0)) + (fCount * (Number(formData.femaleWage) || 0))) / totalWorkers)
        : Number(formData.maleWage) || 0;

      const payload = {
        ...formData,
        businessName: vendorProfile?.businessName || user?.businessName || user?.companyName || '',
        mandal: vendorProfile?.mandal || user?.mandal || '',
        vendorProfileId: vendorProfile?.id || null,
        serviceCategory: 'LABOUR',
        labourCapacity: totalWorkers,
        dailyWagePerWorker: avgWage,
        maleCount: mCount,
        femaleCount: fCount,
        maleWage: Number(formData.maleWage) || 0,
        femaleWage: Number(formData.femaleWage) || 0,
        maleWorkingHours: Number(formData.maleWorkingHours),
        femaleWorkingHours: Number(formData.femaleWorkingHours),
        maleFemaleAvailable: maleFemaleText,
        priceOrQuotation: `₹${formData.maleWage} (Male) / ₹${formData.femaleWage} (Female)`,
      };

      const vid = user?.id ? String(user.id) : (vendorProfile?.contactNumber || user?.mobile || '');
      const vphone = user?.mobile || vendorProfile?.contactNumber || '';
      const backendPayload = {
        id: editingItem?.id ? String(editingItem.id) : `labour-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        serviceType: 'LABOUR',
        title: formData.serviceName,
        serviceName: formData.serviceName,
        category: formData.serviceType,
        price: avgWage,
        rate: avgWage,
        quantity: totalWorkers,
        quantityAvailable: totalWorkers,
        vendorId: vid,
        vendorPhone: vphone,
        contactNumber: vphone,
        vendorName: user?.fullName || vendorProfile?.businessName || 'Farm Labour Vendor',
        location: [vendorProfile?.village, vendorProfile?.mandal, vendorProfile?.address].filter(Boolean).join(', ') || '',
        description: formData.description || '',
        imageUrl: formData.imageUrl || '',
        status: editingItem?.status || 'Active',
        extraDataJson: JSON.stringify(payload),
      };

      const apiRes = editingItem?.id
        ? await vendorServiceApi.updateService(editingItem.id, backendPayload)
        : await vendorServiceApi.createService(backendPayload);
      const savedBackend = apiRes?.data || backendPayload;

      const savedServices = readSavedLabourServices(localServicesKey);
      const updatedItem = {
        ...payload,
        ...savedBackend,
      };
      const updatedServices = editingItem
        ? savedServices.map((service) => service.id === editingItem.id ? updatedItem : service)
        : [updatedItem, ...savedServices.filter(s => s.id !== updatedItem.id)];
      memoryStore.setItem(localServicesKey, JSON.stringify(updatedServices));
      window.dispatchEvent(new Event(LABOUR_SERVICES_UPDATED_EVENT));
      setServices(updatedServices);
      setShowModal(false);
      refreshServices();
    } catch (err) {
      alert('Error saving labour team: ' + (err?.message || 'Unable to save to database'));
    }
  };

  const handleDelete = async (id) => {
    if (window.confirm('Delete this labour listing?')) {
      try {
        await vendorServiceApi.deleteService(id);
        const updatedServices = readSavedLabourServices(localServicesKey).filter((service) => service.id !== id);
        memoryStore.setItem(localServicesKey, JSON.stringify(updatedServices));
        window.dispatchEvent(new Event(LABOUR_SERVICES_UPDATED_EVENT));
        setServices(updatedServices);
        setSelectedServiceIds((current) => current.filter((serviceId) => serviceId !== id));
      } catch (err) {
        alert('Delete failed: ' + (err?.message || 'Unable to delete from database'));
      }
    }
  };

  const draftServices = services.filter((service) => service.status !== 'Submitted');

  const toggleServiceSelection = (serviceId, isSelected) => {
    setSelectedServiceIds((current) => (
      isSelected
        ? [...new Set([...current, serviceId])]
        : current.filter((id) => id !== serviceId)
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
      (service) => selectedServiceIds.includes(service.id) && service.status !== 'Submitted'
    );
    if (selectedServices.length === 0) return;

    try {
      const selectedIds = new Set(selectedServices.map((service) => service.id));
      const updatedServices = services.map((service) => (
        selectedIds.has(service.id) ? { ...service, status: 'Submitted' } : service
      ));
      const vid = user?.id ? String(user.id) : '';
      const vphone = user?.mobile || '';
      const res = await vendorServiceApi.bulkSaveServices('LABOUR', updatedServices, vid, vphone);
      const persisted = Array.isArray(res?.data) ? res.data : updatedServices;
      memoryStore.setItem(localServicesKey, JSON.stringify(persisted));
      window.dispatchEvent(new Event(LABOUR_SERVICES_UPDATED_EVENT));
      setServices(updatedServices);
      setSelectedServiceIds([]);
    } catch (err) {
      alert('Error submitting selected labour teams: ' + (err?.message || 'Database error'));
    }
  };

  const handleLabourRequestStatus = async (requestId, status) => {
    const request = labourOrderRequests.find((item) => String(item.id) === String(requestId));
    if (!request || !['Accepted', 'Rejected'].includes(status)) return;
    if (String(request.status || 'Pending').toLowerCase() !== 'pending') return;

    const isBroadcastRequest = Boolean(request.broadcastToManpowerVendors);
    const farmerRecipientId = String(
      request.buyerNotificationId || request.farmerPhone || request.buyerId || '',
    ).trim();
    const vendorId = String(
      user?.id || user?.mobile || user?.phone || vendorProfile?.id || vendorProfile?.contactNumber || '',
    ).trim();
    const vendorRecipientId = String(
      isBroadcastRequest
        ? MANPOWER_VENDOR_REQUESTS_USER_ID
        : request.vendorRecipientId || vendorId,
    ).trim();
    if ((!isBroadcastRequest && !farmerRecipientId) || !vendorId || !vendorRecipientId) {
      setLabourRequestError('Could not identify the farmer or vendor account for this request.');
      return;
    }

    const updatedAt = new Date().toISOString();
    const productName = request.productName || request.serviceName || 'farm labour team';
    const vendorName = vendorProfile?.businessName || user?.businessName || user?.fullName || user?.name || 'Farm labour vendor';
    const vendorLocation = [
      vendorProfile?.village || user?.village,
      vendorProfile?.mandal || user?.mandal,
      vendorProfile?.district || user?.district,
      vendorProfile?.location || user?.location,
    ].filter(Boolean).join(', ');

    setUpdatingRequestId(requestId);
    setLabourRequestError('');

    if (isBroadcastRequest && status === 'Accepted') {
      try {
        const response = await notificationMessageApi.getNotifications(
          MANPOWER_VENDOR_REQUESTS_USER_ID,
          'Vendor',
        );
        const currentRequest = getFarmLabourOrderRequests(getApiItems(response), user, vendorProfile)
          .find((item) => String(item.id) === String(requestId));
        if (currentRequest?.status === 'Accepted') {
          setLabourOrderRequests((current) => current.map((item) => (
            String(item.id) === String(requestId) ? currentRequest : item
          )));
          setLabourRequestError(
            `This request was already accepted by ${currentRequest.acceptedByName || 'another manpower supplier'}.`,
          );
          setUpdatingRequestId(null);
          return;
        }
      } catch (error) {
        console.error('Could not verify whether another manpower supplier accepted first.', error);
        setLabourRequestError('Could not verify request availability. Please try again.');
        setUpdatingRequestId(null);
        return;
      }
    }

    try {
      await notificationMessageApi.createNotification({
        userId: vendorRecipientId,
        userRole: 'Vendor',
        title: `Farm labour request ${status.toLowerCase()}`,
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
        type: 'farm-labour-order-status',
        isRead: false,
      });

      setLabourOrderRequests((current) => current.map((item) => (
        String(item.id) === String(requestId) ? { ...item, status } : item
      )));
      window.dispatchEvent(new Event('raithanna-notifications-updated'));
    } catch (error) {
      console.error('Could not save the farm labour request status.', error);
      setLabourRequestError('The request status could not be saved. Please try again.');
      setUpdatingRequestId(null);
      return;
    }

    if (isBroadcastRequest && status === 'Rejected') {
      setLabourOrderRequests((current) => current.map((item) => (
        String(item.id) === String(requestId) ? { ...item, status } : item
      )));
      window.dispatchEvent(new Event('raithanna-notifications-updated'));
      setUpdatingRequestId(null);
      return;
    }

    if (isBroadcastRequest && status === 'Accepted') {
      try {
        const response = await notificationMessageApi.getNotifications(
          MANPOWER_VENDOR_REQUESTS_USER_ID,
          'Vendor',
        );
        const currentRequest = getFarmLabourOrderRequests(getApiItems(response), user, vendorProfile)
          .find((item) => String(item.id) === String(requestId));
        setLabourOrderRequests((current) => current.map((item) => (
          String(item.id) === String(requestId) ? currentRequest || item : item
        )));
        if (currentRequest?.status !== 'Accepted') {
          setLabourRequestError(
            'Your acceptance was saved, but the first supplier could not be verified and the farmer was not notified.',
          );
          setUpdatingRequestId(null);
          return;
        }
        if (currentRequest.acceptedVendorId !== vendorId) {
          window.dispatchEvent(new Event('raithanna-notifications-updated'));
          setLabourRequestError(
            `This request was accepted first by ${currentRequest.acceptedByName}.`,
          );
          setUpdatingRequestId(null);
          return;
        }
      } catch (error) {
        console.error('Could not verify the first manpower supplier response.', error);
        setLabourRequestError(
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
        title: `Your farm labour order was ${responseVerb}`,
        message: `${vendorName} ${responseVerb} your request for ${productName}.`,
        type: 'farm-labour-order-response',
        isRead: false,
      });
      window.dispatchEvent(new Event('raithanna-notifications-updated'));
    } catch (error) {
      console.error('The farm labour request was updated, but the farmer could not be notified.', error);
      setLabourRequestError('The request was updated, but the farmer notification could not be sent.');
    } finally {
      setUpdatingRequestId(null);
    }
  };

  // Stats
  const displayedRequests = [...requests, ...labourOrderRequests];
  const newLabourReqs = displayedRequests.filter((r) => String(r.status || '').toLowerCase() === 'pending').length;
  const acceptedRequests = displayedRequests.filter(
    (request) => String(request.status || '').toLowerCase() === 'accepted'
  ).length;
  const completedJobs = displayedRequests.filter(
    (request) => String(request.status || '').toLowerCase() === 'completed'
  ).length;
  const postedLabourGroups = services.length;
  const ownerName = vendorProfile?.ownerName || user?.ownerName || user?.fullName || user?.name;
  const mandal = vendorProfile?.mandal || user?.mandal;

  return (
    <div className="min-h-screen flex flex-col justify-between bg-slate-50 font-sans text-gray-800">
      <main className="grow mx-auto w-full max-w-7xl space-y-8 px-4 py-8 sm:px-6 lg:px-8">
      <section className="rounded-3xl border border-gray-200/80 bg-white p-6 shadow-sm sm:p-10">
        <div className="grid grid-cols-1 items-center gap-6 lg:grid-cols-12 lg:gap-4">
          <div className="space-y-5 lg:col-span-6">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="block min-w-0 max-w-full break-words text-sm font-bold tracking-wide text-emerald-700 sm:text-base">
                {vendorProfile?.businessName || user?.businessName || user?.companyName || 'Company name not set'}
              </span>
              {vendorProfile?.verified && (
                <span className="text-xs text-gray-500">• Verified Partner</span>
              )}
            </div>

            <h1 className="text-3xl font-extrabold leading-tight tracking-tight text-gray-900 sm:text-4xl lg:text-5xl">
              Farm Labour and Manpower Providers
            </h1>

            {(ownerName || mandal) && (
              <p className="text-sm leading-relaxed text-gray-600 sm:text-base">
                {ownerName && <>Owner: <span className="font-semibold text-gray-900">{ownerName}</span></>}
                {ownerName && mandal && ' · '}
                {mandal && <>Operating in <span className="font-semibold text-gray-900">{mandal}</span></>}
              </p>
            )}

            <div className="grid grid-cols-2 gap-2 pt-1 sm:grid-cols-3">
              {vendorProfile?.verified && (
                <div className="flex items-center gap-2 rounded-xl border border-emerald-100 bg-emerald-50/70 px-3 py-2 text-xs font-semibold text-emerald-900">
                  <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600" />
                  <span>Verified Partner</span>
                </div>
              )}
              {mandal && (
                <div className="flex items-center gap-2 rounded-xl border border-emerald-100 bg-emerald-50/70 px-3 py-2 text-xs font-semibold text-emerald-900">
                  <MapPin className="h-4 w-4 shrink-0 text-emerald-600" />
                  <span className="truncate">{mandal}</span>
                </div>
              )}
              <div className="flex items-center gap-2 rounded-xl border border-emerald-100 bg-emerald-50/70 px-3 py-2 text-xs font-semibold text-emerald-900">
                <Zap className="h-4 w-4 shrink-0 text-emerald-600" />
                <span>{services.length} Active Services</span>
              </div>
              <div className="flex items-center gap-2 rounded-xl border border-emerald-100 bg-emerald-50/70 px-3 py-2 text-xs font-semibold text-emerald-900">
                <Award className="h-4 w-4 shrink-0 text-emerald-600" />
                <span>{displayedRequests.length} Direct Requests</span>
              </div>
            </div>
          </div>

          <div className="hidden lg:col-span-1 lg:block" aria-hidden="true" />

          <div className="relative h-64 overflow-hidden rounded-2xl border border-gray-100 shadow-lg sm:h-72 sm:rounded-3xl lg:col-span-5">
            <img
              src={FARM_LABOUR_HERO_IMAGE}
              alt="Farm labourers working in a field"
              className="h-full w-full object-cover"
              loading="lazy"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-emerald-950/75 via-transparent to-transparent" />
            <div className="absolute bottom-4 left-4 right-4 text-white">
              <span className="rounded-md border border-white/30 bg-white/20 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider backdrop-blur-sm">
                Farm Labour and Manpower Providers
              </span>
              {mandal && (
                <p className="mt-2 text-xs font-semibold text-emerald-100">
                  Farm labour services in {mandal}
                </p>
              )}
            </div>
          </div>
        </div>
      </section>

      <div className="space-y-6">
      {/* 4 Stats for Labour Providers */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatCard title="Posted Labour Groups" value={postedLabourGroups} subtitle="Submitted labour teams" icon={Users} color="emerald" />
        <StatCard title="Requests" value={displayedRequests.length} subtitle="Incoming farmer requests" icon={FileText} color="amber" />
        <StatCard title="Accepted" value={acceptedRequests} subtitle="Accepted labour requests" icon={CheckCircle2} color="blue" />
        <StatCard title="Completed" value={completedJobs} subtitle="Completed labour requests" icon={ShieldCheck} color="green" />
      </div>

      {/* Tabs */}
      <div className="flex flex-col items-start justify-between gap-3 border-b border-gray-200 pb-3 sm:flex-row sm:items-center">
        <div className="flex space-x-2">
          <button
            onClick={() => setActiveTab('teams')}
            className={`flex items-center px-4 py-2 text-sm font-bold rounded-lg transition-all ${
              activeTab === 'teams'
                ? 'bg-emerald-800 text-white shadow-xs'
                : 'bg-white text-gray-700 hover:bg-gray-100 border border-gray-200'
              }`}
          >
            <Users className="w-4 h-4 mr-2 text-emerald-400" />
            Labour Teams & Crews ({services.length})
          </button>
          <button
            onClick={() => setActiveTab('requests')}
            className={`flex items-center px-4 py-2 text-sm font-bold rounded-lg transition-all ${
              activeTab === 'requests'
                ? 'bg-emerald-800 text-white shadow-xs'
                : 'bg-white text-gray-700 hover:bg-gray-100 border border-gray-200'
              }`}
          >
            <FileText className="w-4 h-4 mr-2 text-emerald-400" />
            Farm Labour Requests ({displayedRequests.length})
            {newLabourReqs > 0 && (
              <span className="ml-2 px-2 py-0.5 text-xs bg-amber-400 text-amber-950 font-bold rounded-full">
                {newLabourReqs} new
              </span>
            )}
          </button>
        </div>

        {activeTab === 'teams' && (
          <div className="flex flex-wrap items-center gap-2">
            {draftServices.length > 0 && (
              <button
                type="button"
                onClick={submitSelectedServices}
                disabled={selectedServiceIds.length === 0}
                className="px-4 py-2 bg-blue-700 hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50 text-white rounded-lg text-sm font-semibold shadow-xs transition-colors"
              >
                Submit Selected{selectedServiceIds.length ? ` (${selectedServiceIds.length})` : ''}
              </button>
            )}
            <button
              onClick={openAddModal}
              className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-sm font-semibold flex items-center shadow-xs transition-colors"
            >
              <Plus className="w-4 h-4 mr-1.5" />
              Add Labour Team
            </button>
          </div>
        )}
      </div>

      {/* Teams Grid */}
      {activeTab === 'teams' && (
        <div>
          {services.length === 0 ? (
            <div className="bg-white rounded-2xl p-12 text-center border border-gray-100 shadow-xs">
              <div className="w-16 h-16 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center justify-center mx-auto mb-3">
                <Users className="w-8 h-8 text-emerald-600" />
              </div>
              <h4 className="text-base font-bold text-gray-800">No Labour Teams Registered</h4>
              <p className="text-sm text-gray-500 max-w-md mx-auto mt-1">
                Add harvesting groups, transplanting crews, and farm preparation teams with independent male/female configurations.
              </p>
              <button
                onClick={openAddModal}
                className="mt-4 px-4 py-2 bg-emerald-700 text-white rounded-lg text-sm font-semibold inline-flex items-center"
              >
                <Plus className="w-4 h-4 mr-1" /> Add Labour Crew
              </button>
            </div>
          ) : (
            <>
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <h3 className="text-sm font-bold text-gray-800">My Labour Teams ({services.length})</h3>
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
                {services.map((item) => {
                  const capacity = Number(item.labourCapacity) || 0;
                  const mCount = item.maleCount ?? Math.floor(capacity / 2);
                  const fCount = item.femaleCount ?? Math.ceil(capacity / 2);
                  const totalTeamCount = item.labourCapacity || (mCount + fCount);
                  const isSubmitted = item.status === 'Submitted';

                  return (
                    <div
                      key={item.id}
                      className="bg-white rounded-2xl border border-gray-200 overflow-hidden shadow-xs hover:shadow-md transition-all flex flex-col justify-between"
                    >
                    <div>
                      {/* Visual Image Banner */}
                      <div className="h-36 w-full bg-slate-100 relative overflow-hidden">
                        <img
                          src={item.imageUrl || farmLabourImage}
                          alt={item.serviceName}
                          className="w-full h-full object-cover"
                          onError={(event) => {
                            event.currentTarget.onerror = null;
                            event.currentTarget.src = farmLabourImage;
                          }}
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-black/20" />
                        <div className="absolute top-2.5 left-2.5">
                          <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-white/95 text-emerald-900 shadow-xs">
                            {item.serviceType || 'Farm Labour'}
                          </span>
                        </div>
                        <div className="absolute top-2.5 right-2.5">
                          <span className="flex items-center text-xs font-semibold text-white bg-black/60 backdrop-blur-xs px-2.5 py-0.5 rounded-full">
                            <Users className="w-3.5 h-3.5 mr-1 text-emerald-400" />
                            {totalTeamCount} Total Workers
                          </span>
                        </div>
                        <div className="absolute bottom-2 left-3 text-white">
                          <p className="text-xs font-medium text-emerald-200">Independent Crew Breakdown</p>
                        </div>
                      </div>

                      <div className="p-4 space-y-3">
                        <h4 className="text-base font-bold text-gray-900 leading-snug">
                          {item.serviceName}
                        </h4>

                        {/* Separate Male and Female Worker Cards */}
                        <div className="grid grid-cols-2 gap-2 text-xs">
                          {/* Male Breakdown */}
                          <div className="bg-sky-50/80 p-2.5 rounded-xl border border-sky-100">
                            <div className="flex items-center justify-between font-bold text-sky-900 mb-1">
                              <span>Male Crew</span>
                              <span className="px-1.5 py-0.2 rounded bg-sky-200 text-sky-950 font-extrabold text-[11px]">
                                {mCount}
                              </span>
                            </div>
                            <div className="text-sky-800 font-extrabold text-sm">
                              ₹{item.maleWage ?? item.dailyWagePerWorker ?? '—'}
                              <span className="text-[11px] font-normal text-sky-600">/day</span>
                            </div>
                            <div className="text-[11px] text-sky-700 mt-1 flex items-center space-x-1">
                              <SunMedium className="w-3 h-3 shrink-0" />
                              <span>{item.maleWorkingHours ?? '—'}h ({item.maleStartTime || '—'}-{item.maleEndTime || '—'})</span>
                            </div>
                          </div>

                          {/* Female Breakdown */}
                          <div className="bg-emerald-50/80 p-2.5 rounded-xl border border-emerald-100">
                            <div className="flex items-center justify-between font-bold text-emerald-900 mb-1">
                              <span>Female Crew</span>
                              <span className="px-1.5 py-0.2 rounded bg-emerald-200 text-emerald-950 font-extrabold text-[11px]">
                                {fCount}
                              </span>
                            </div>
                            <div className="text-emerald-800 font-extrabold text-sm">
                              ₹{item.femaleWage ?? item.dailyWagePerWorker ?? '—'}
                              <span className="text-[11px] font-normal text-emerald-600">/day</span>
                            </div>
                            <div className="text-[11px] text-emerald-700 mt-1 flex items-center space-x-1">
                              <SunMedium className="w-3 h-3 shrink-0" />
                              <span>{item.femaleWorkingHours ?? '—'}h ({item.femaleStartTime || '—'}-{item.femaleEndTime || '—'})</span>
                            </div>
                          </div>
                        </div>

                        {/* Specialisation & Transport */}
                        <div className="space-y-1.5 text-xs text-gray-600 pt-1">
                          {item.workSpecialisation && (
                            <div>
                              <strong>Specialisation:</strong> {item.workSpecialisation}
                            </div>
                          )}
                          <div className="flex items-center text-emerald-700 font-medium">
                            <Truck className="w-3.5 h-3.5 mr-1.5 text-emerald-600 shrink-0" />
                            <span>
                              {item.transportationAvailable === true
                                ? 'Transportation provided to field'
                                : item.transportationAvailable === false
                                  ? 'Transportation not provided'
                                  : 'Transportation not specified'}
                            </span>
                          </div>
                        </div>

                        {item.description && (
                          <p className="text-xs text-gray-600 bg-gray-50 p-2.5 rounded-lg border border-gray-100 line-clamp-2">
                            {item.description}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="p-3 bg-gray-50 border-t border-gray-100 flex items-center justify-between">
                      <span className={`text-xs font-semibold ${isSubmitted ? 'text-emerald-700' : 'text-amber-700'}`}>
                        {isSubmitted ? 'Submitted' : 'Draft'}
                      </span>
                      <div className="flex items-center space-x-1">
                        {!isSubmitted && (
                          <label className="flex cursor-pointer items-center justify-center rounded p-1.5 hover:bg-white">
                            <input
                              type="checkbox"
                              aria-label={`Select ${item.serviceName}`}
                              checked={selectedServiceIds.includes(item.id)}
                              onChange={(event) => toggleServiceSelection(item.id, event.target.checked)}
                              className="h-4 w-4 accent-emerald-700"
                            />
                          </label>
                        )}
                        {!isSubmitted && (
                          <button
                            onClick={() => openEditModal(item)}
                            className="p-1.5 text-gray-600 hover:text-emerald-700 hover:bg-white rounded transition-colors"
                            title="Edit Team"
                          >
                            <Edit className="w-4 h-4" />
                          </button>
                        )}
                        <button
                          onClick={() => handleDelete(item.id)}
                          className="p-1.5 text-gray-400 hover:text-rose-600 hover:bg-white rounded transition-colors"
                          title="Delete Team"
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

      {/* Requests */}
      {activeTab === 'requests' && (
        <>
          {labourRequestError && (
            <p className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700" role="alert">
              {labourRequestError}
            </p>
          )}
          <VendorRequestList
            requests={displayedRequests}
            onStatusUpdate={handleLabourRequestStatus}
            updatingRequestId={updatingRequestId}
            emptyMessage="No labour or manpower booking requests from farmers right now."
          />
        </>
      )}
      </div>

      {/* Modal for Independent Male & Female Workers */}
      {showModal && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-xl w-full p-6 shadow-2xl border border-gray-100 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-gray-100">
              <div className="flex items-center space-x-2">
                <div className="w-9 h-9 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center">
                  <Users className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-gray-900">
                    {editingItem ? 'Edit Labour Group' : 'Register Labour Group / Crew'}
                  </h3>
                  <p className="text-xs text-gray-500">Configure male and female workers independently</p>
                </div>
              </div>
              <button onClick={() => setShowModal(false)} className="text-gray-400 hover:text-gray-600 text-xl font-bold">×</button>
            </div>

            <form onSubmit={handleSubmit} autoComplete="off" className="mt-4 space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-gray-700 uppercase mb-1">Group / Crew Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Gramina Rythu Kooli Sangham"
                  value={formData.serviceName}
                  onChange={(e) => setFormData({ ...formData, serviceName: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
                />
              </div>

              <div>
                <label className="block font-semibold text-gray-700 uppercase mb-1">Crew Image</label>
                <input
                  type="file"
                  accept="image/*"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    if (!file.type.startsWith('image/')) {
                      alert('Please select an image file.');
                      e.target.value = '';
                      return;
                    }
                    if (file.size > 1024 * 1024) {
                      alert('Please select an image smaller than 1 MB.');
                      e.target.value = '';
                      return;
                    }
                    try {
                      const imageUrl = await uploadFileToS3(file);
                      setFormData((current) => ({ ...current, imageUrl }));
                    } catch (error) {
                      console.error('Unable to upload the crew image to S3.', error);
                      alert('Unable to upload the selected image. Please try again.');
                    }
                  }}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
                />
                <p className="mt-1 text-[11px] text-gray-500">Optional. This image appears on the saved team card. Maximum size: 1 MB.</p>
                {formData.imageUrl && (
                  <img
                    src={formData.imageUrl}
                    alt="Crew preview"
                    className="mt-2 h-32 w-full rounded-lg object-cover"
                  />
                )}
              </div>

              <div>
                <label className="block font-semibold text-gray-700 uppercase mb-1">Labour Specialisation *</label>
                <select
                  required
                  value={formData.serviceType}
                  onChange={(e) => setFormData({ ...formData, serviceType: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
                >
                  <option value="" disabled>Select labour specialisation</option>
                  {LABOUR_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                </select>
              </div>

              {/* INDEPENDENT MALE WORKERS SECTION */}
              <div className="bg-sky-50/70 p-3.5 rounded-xl border border-sky-200 space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="font-bold text-sky-900 uppercase tracking-wider text-[11px] flex items-center space-x-1.5">
                    <UserCheck className="w-4 h-4 text-sky-700" />
                    <span>Male Workers Configuration</span>
                  </h4>
                  <span className="text-[11px] text-sky-800 font-semibold">{formData.maleCount || 0} Men</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-gray-700 mb-1">Male Worker Count *</label>
                    <input
                      type="number"
                      min="0"
                      required
                      value={formData.maleCount}
                      onChange={(e) => setFormData({ ...formData, maleCount: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white focus:ring-2 focus:ring-sky-500 focus:outline-hidden"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-gray-700 mb-1">Daily Wage (₹) *</label>
                    <input
                      type="number"
                      min="0"
                      required
                      placeholder="e.g. 500"
                      value={formData.maleWage}
                      onChange={(e) => setFormData({ ...formData, maleWage: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white focus:ring-2 focus:ring-sky-500 focus:outline-hidden"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block font-semibold text-gray-700 mb-1">Working Hours *</label>
                    <input
                      type="number"
                      min="1"
                      max="16"
                      required
                      placeholder="8"
                      value={formData.maleWorkingHours}
                      onChange={(e) => setFormData({ ...formData, maleWorkingHours: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white focus:ring-2 focus:ring-sky-500 focus:outline-hidden"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-gray-700 mb-1">Start Time *</label>
                    <input
                      type="time"
                      required
                      value={formData.maleStartTime}
                      onChange={(e) => setFormData({ ...formData, maleStartTime: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white focus:ring-2 focus:ring-sky-500 focus:outline-hidden"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-gray-700 mb-1">End Time *</label>
                    <input
                      type="time"
                      required
                      value={formData.maleEndTime}
                      onChange={(e) => setFormData({ ...formData, maleEndTime: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white focus:ring-2 focus:ring-sky-500 focus:outline-hidden"
                    />
                  </div>
                </div>
              </div>

              {/* INDEPENDENT FEMALE WORKERS SECTION */}
              <div className="bg-emerald-50/70 p-3.5 rounded-xl border border-emerald-200 space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="font-bold text-emerald-900 uppercase tracking-wider text-[11px] flex items-center space-x-1.5">
                    <UserCheck className="w-4 h-4 text-emerald-700" />
                    <span>Female Workers Configuration</span>
                  </h4>
                  <span className="text-[11px] text-emerald-800 font-semibold">{formData.femaleCount || 0} Women</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-gray-700 mb-1">Female Worker Count *</label>
                    <input
                      type="number"
                      min="0"
                      required
                      value={formData.femaleCount}
                      onChange={(e) => setFormData({ ...formData, femaleCount: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-gray-700 mb-1">Daily Wage (₹) *</label>
                    <input
                      type="number"
                      min="0"
                      required
                      placeholder="e.g. 400"
                      value={formData.femaleWage}
                      onChange={(e) => setFormData({ ...formData, femaleWage: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block font-semibold text-gray-700 mb-1">Working Hours *</label>
                    <input
                      type="number"
                      min="1"
                      max="16"
                      required
                      placeholder="8"
                      value={formData.femaleWorkingHours}
                      onChange={(e) => setFormData({ ...formData, femaleWorkingHours: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-gray-700 mb-1">Start Time *</label>
                    <input
                      type="time"
                      required
                      value={formData.femaleStartTime}
                      onChange={(e) => setFormData({ ...formData, femaleStartTime: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-gray-700 mb-1">End Time *</label>
                    <input
                      type="time"
                      required
                      value={formData.femaleEndTime}
                      onChange={(e) => setFormData({ ...formData, femaleEndTime: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
                    />
                  </div>
                </div>
              </div>

              {/* AUTOMATICALLY CALCULATED TOTAL WORKERS BADGE */}
              <div className="bg-gradient-to-r from-emerald-600 to-teal-700 p-3.5 rounded-xl text-white shadow-xs flex items-center justify-between">
                <div className="flex items-center space-x-2">
                  <Users className="w-5 h-5 text-emerald-200" />
                  <div>
                    <div className="text-[11px] uppercase tracking-wider text-emerald-100 font-bold">
                      Automatically Calculated Workforce
                    </div>
                    <div className="text-base font-extrabold">
                      {calculatedTotalWorkers} Total Crew Members
                    </div>
                  </div>
                </div>
                <div className="text-right text-xs bg-white/15 px-3 py-1.5 rounded-lg border border-white/20">
                  <span>{formData.maleCount || 0} Male</span> + <span>{formData.femaleCount || 0} Female</span>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-gray-700 uppercase mb-1">Work Specialisation Details</label>
                <input
                  type="text"
                  placeholder="e.g. Paddy transplantation, line sowing, chilli picking"
                  value={formData.workSpecialisation}
                  onChange={(e) => setFormData({ ...formData, workSpecialisation: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
                />
              </div>

              <div className="flex items-center space-x-2 pt-1">
                <input
                  type="checkbox"
                  id="transp"
                  checked={formData.transportationAvailable}
                  onChange={(e) => setFormData({ ...formData, transportationAvailable: e.target.checked })}
                  className="rounded text-emerald-600 focus:ring-emerald-500 w-4 h-4"
                />
                <label htmlFor="transp" className="text-gray-700 font-medium">
                  Transportation available (Auto / Pickup van to farmer's field)
                </label>
              </div>

              <div>
                <label className="block font-semibold text-gray-700 uppercase mb-1">Additional Notes</label>
                <textarea
                  rows="2"
                  placeholder="e.g. Available for 24-hour advance booking across the mandal."
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
                />
              </div>

              <div className="flex justify-end space-x-2 pt-3 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 border border-gray-300 rounded-lg text-gray-700 font-semibold hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg font-semibold shadow-xs"
                >
                  {editingItem ? 'Save Changes' : 'Register Crew'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {showProfileModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/60 p-4 backdrop-blur-xs">
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="edit-labour-profile-title"
            className="w-full max-w-lg rounded-2xl border border-gray-100 bg-white p-6 shadow-2xl"
          >
            <div className="mb-4 flex items-center justify-between border-b border-gray-100 pb-3">
              <div className="flex items-center gap-2">
                <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-2">
                  <Edit className="h-4 w-4 text-emerald-700" />
                </div>
                <h2 id="edit-labour-profile-title" className="text-base font-bold text-gray-900">
                  Edit Business Profile
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowProfileModal(false)}
                className="rounded p-1 text-xl font-bold text-gray-400 hover:text-gray-700"
                aria-label="Close profile editor"
              >
                ×
              </button>
            </div>

            <form onSubmit={handleProfileSubmit} className="space-y-4 text-sm">
              {[
                ['businessName', 'Business name'],
                ['ownerName', 'Owner name'],
                ['mandal', 'Mandal'],
                ['village', 'Village / town'],
                ['address', 'Address'],
              ].map(([field, label]) => (
                <label key={field} className="block">
                  <span className="mb-1 block text-xs font-semibold uppercase text-gray-700">{label}</span>
                  <input
                    type="text"
                    value={profileForm[field]}
                    onChange={(e) => setProfileForm({ ...profileForm, [field]: e.target.value })}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
                  />
                </label>
              ))}

              <div className="flex justify-end gap-2 border-t border-gray-100 pt-4">
                <button
                  type="button"
                  onClick={() => setShowProfileModal(false)}
                  className="rounded-lg border border-gray-300 px-4 py-2 font-semibold text-gray-700 hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-emerald-700 px-5 py-2 font-semibold text-white hover:bg-emerald-800"
                >
                  Save Changes
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
      </main>
    </div>
  );
}

const USER_STORAGE_KEY = 'raithannaUser';

export default function FarmLabourPage() {
  const [user, setUser] = useState(() => {
    try {
      return getCurrentUser();
    } catch (error) {
      console.error('Unable to load the farm labour vendor profile.', error);
      return null;
    }
  });

  useEffect(() => {
    initAuthSession().then((u) => {
      if (u) setUser(u);
    });

    const handleAuth = (e) => {
      if (e?.detail) setUser(e.detail);
    };

    window.addEventListener(AUTH_CHANGE_EVENT, handleAuth);
    return () => {
      window.removeEventListener(AUTH_CHANGE_EVENT, handleAuth);
    };
  }, []);

  const vendorProfile = {
    businessName: user?.businessName || '',
    ownerName: user?.fullName || user?.name || '',
    mandal: user?.mandal || '',
    village: user?.village || '',
    address: user?.address || '',
    contactNumber: user?.mobile || '',
    phone: user?.mobile || '',
  };

  const updateProfile = async (profile) => {
    if (!user?.mobile) {
      throw new Error('Mobile number is required to save profile changes.');
    }
    const res = await userApi.updateProfile(user.mobile, profile);
    const updatedUser = res?.data || { ...user, ...profile };
    setCurrentUser(updatedUser);
    setUser(updatedUser);
  };

  return (
    <FarmLabour
      user={user}
      vendorProfile={vendorProfile}
      onUpdateProfile={updateProfile}
    />
  );
}
