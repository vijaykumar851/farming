/**
 * Raithanna Production Axios API Client
 * Uses VITE_API_BASE_URL in deployed environments and defaults to localhost:8080 locally.
 */

import axios from 'axios';

export const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || 'http://localhost:8080/api'
).replace(/\/+$/, '');

export function resolveUploadedFileUrl(url) {
  if (typeof url !== 'string') return '';

  const fileUrl = url.trim();
  if (
    !fileUrl ||
    /^(https?:|data:|blob:|\/\/)/i.test(fileUrl) ||
    !/^\/?uploads\//i.test(fileUrl)
  ) {
    return fileUrl;
  }

  const apiOrigin = new URL(API_BASE_URL, window.location.origin).origin;
  return new URL(fileUrl, `${apiOrigin}/`).href;
}

const SOIL_REPORT_DOCUMENTS_STORAGE_KEY = 'raithanna-soil-report-documents';

function readSoilReportDocuments() {
  const savedDocuments = window.localStorage.getItem(SOIL_REPORT_DOCUMENTS_STORAGE_KEY);
  if (!savedDocuments) return {};

  let documents;
  try {
    documents = JSON.parse(savedDocuments);
  } catch (error) {
    console.error('Unable to read saved soil report document links.', error);
    throw new Error('Saved soil report document links could not be read.', { cause: error });
  }

  if (!documents || typeof documents !== 'object' || Array.isArray(documents)) {
    throw new Error('Saved soil report document links have an invalid format.');
  }
  return documents;
}

export function saveSoilReportDocument(requestId, document) {
  const key = String(requestId || '').trim();
  const url = String(document?.url || '').trim();
  if (!key || !url) {
    throw new Error('A soil-test request and uploaded document URL are required.');
  }

  const documents = readSoilReportDocuments();
  documents[key] = {
    url,
    name: String(document.name || 'Soil test report document'),
  };
  window.localStorage.setItem(SOIL_REPORT_DOCUMENTS_STORAGE_KEY, JSON.stringify(documents));
}

export function getSoilReportDocument(requestId) {
  const key = String(requestId || '').trim();
  if (!key || typeof window === 'undefined') return null;

  const document = readSoilReportDocuments()[key];
  if (!document) return null;
  if (typeof document.url !== 'string' || !document.url.trim()) {
    throw new Error('The saved soil report document link is invalid.');
  }

  return {
    documentUrl: resolveUploadedFileUrl(document.url),
    documentName: String(document.name || 'Soil test report document'),
  };
}

let inMemoryToken = null;

export function setAuthToken(token) {
  inMemoryToken = token;
}

export function getAuthToken() {
  return inMemoryToken;
}

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
  withCredentials: true,
});

// Request interceptor to attach JWT token if present
api.interceptors.request.use((config) => {
  if (inMemoryToken) {
    config.headers.Authorization = `Bearer ${inMemoryToken}`;
  }
  return config;
}, (error) => Promise.reject(error));

// Response interceptor to unwrap data
api.interceptors.response.use(
  (response) => response.data,
  (error) => {
    const message = error.response?.data?.message || error.message || 'An error occurred';
    console.warn('[Axios API Error]:', message);
    return Promise.reject(error);
  }
);

export async function downloadUploadedFile(fileUrl, fileName) {
  const url = resolveUploadedFileUrl(fileUrl);
  if (!url) throw new Error('The uploaded file URL is missing.');

  const blob = await api.get(url, { responseType: 'blob' });
  const downloadUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = downloadUrl;
  link.download = fileName || 'soil-test-report';
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 1000);
}

export async function uploadImage(file) {
  const formData = new FormData();
  formData.append('file', file);
  const response = await api.post('/upload', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  const uploadedFile = response?.data || response;
  const url = uploadedFile?.url || uploadedFile?.fileUrl;
  if (typeof url !== 'string' || !url.trim()) {
    throw new Error('The image upload did not return a URL.');
  }
  return url;
}

// 1. Authentication APIs
export const authApi = {
  sendOtp: (mobile) => api.post('/auth/otp', { mobile }),
  verifyOtp: (credentials) => api.post('/auth/verify-otp', credentials),
  login: (credentials) => api.post('/auth/login', credentials),
  register: (userData) => api.post('/auth/register', userData),
  me: () => api.get('/auth/me'),
  logout: () => api.post('/auth/logout'),
};

// 2. Users & Profile APIs
export const userApi = {
  getAllUsers: () => api.get('/users'),
  getUserById: (id) => api.get(`/users/${id}`),
  getUserByMobile: (mobile) => api.get(`/users/mobile/${mobile}`),
  updateProfile: (mobile, updates) => api.put(`/users/profile?mobile=${mobile}`, updates),
  deleteOwnProfile: () => api.delete('/users/profile'),
  updateStatus: (id, status) => api.patch(`/users/${id}/status`, { status }),
  updateVendorStatus: (id, status) => api.patch(`/users/${id}/vendor-status`, { status }),
};

// 3. Farmland & Tenancy APIs
export const landApi = {
  getAllLands: () => api.get('/land-listings'),
  getAvailableLands: () => api.get('/land-listings/available'),
  getOwnerLands: (ownerId, phone = '') => {
    const idSeg = encodeURIComponent(ownerId || '_');
    const qs = phone ? `?phone=${encodeURIComponent(phone)}` : '';
    return api.get(`/land-listings/owner/${idSeg}${qs}`);
  },
  getLandById: (id) => api.get(`/land-listings/${id}`),
  createLand: (data) => api.post('/land-listings', data),
  updateLand: (id, data) => api.put(`/land-listings/${id}`, data),
  deleteLand: (id) => api.delete(`/land-listings/${id}`),
  getTenantApplications: (phone) => api.get(`/lease-applications/tenant/${phone}`),
  submitApplication: (listingId, data) => api.post(`/land-listings/${listingId}/applications`, data),
  negotiateApplication: (id, counterRent) => api.put(`/lease-applications/${id}/negotiate`, { counterRent }),
  acceptApplication: (id) => api.put(`/lease-applications/${id}/accept`),
};

// 4. Business Listings (Crops, Inventory, Value Addition, Storage, Projects)
export const businessListingApi = {
  getListings: (type = 'crops', farmerId = '', phone = '') => {
    const params = new URLSearchParams();
    if (type) params.append('type', type);
    if (farmerId) params.append('farmerId', farmerId);
    if (phone) params.append('phone', phone);
    const qs = params.toString() ? `?${params.toString()}` : '';
    return api.get(`/business-listings${qs}`);
  },
  getMyListings: (type = '', farmerId = '', phone = '') => {
    const params = new URLSearchParams();
    if (type) params.append('type', type);
    if (farmerId) params.append('farmerId', farmerId);
    if (phone) params.append('phone', phone);
    const qs = params.toString() ? `?${params.toString()}` : '';
    return api.get(`/business-listings/my-listings${qs}`);
  },
  getListingById: (id) => api.get(`/business-listings/${id}`),
  createListing: (type, data) => api.post(`/business-listings?type=${type}`, data),
  createBatchListings: (type, list) => api.post(`/business-listings/batch?type=${type}`, list),
  updateListing: (type, id, data) => api.put(`/business-listings/${id}?type=${type}`, data),
  deleteListing: (type, id) => api.delete(`/business-listings/${id}?type=${type}`),
};

// 5. Soil Testing APIs
export const soilTestingApi = {
  getRequests: () => api.get('/soil-tests/requests'),
  getFarmerRequests: (farmerPhone) => api.get(
    `/soil-tests/requests/farmer/${encodeURIComponent(farmerPhone)}`,
  ),
  createRequest: (data) => api.post('/soil-tests/requests', data),
  acceptRequest: (id, testerId) => api.put(`/soil-tests/requests/${id}/accept`, testerId ? { testerId } : {}),
  rejectRequest: (id, testerId) => api.put(`/soil-tests/requests/${id}/reject`, testerId ? { testerId } : {}),
  getReports: () => api.get('/soil-tests/reports'),
  createReport: (data) => api.post('/soil-tests/reports', data),
  updateReportDocument: (id, data) => api.patch(`/soil-tests/reports/${id}/document`, data),
};

// 6. Crop Disease APIs
export const cropDiseaseApi = {
  getRequests: () => api.get('/crop-diseases/requests'),
  getFarmerRequests: (farmerKey) => api.get(`/crop-diseases/requests/farmer/${encodeURIComponent(farmerKey)}`),
  createRequest: (data) => api.post('/crop-diseases/requests', data),
  deleteRequest: (id) => api.delete(`/crop-diseases/requests/${encodeURIComponent(id)}`),
  getReports: () => api.get('/crop-diseases/reports'),
  getFarmerReports: (farmerKey) => api.get(`/crop-diseases/reports/farmer/${encodeURIComponent(farmerKey)}`),
  getReportByRequestId: (requestId) => api.get(`/crop-diseases/reports/request/${encodeURIComponent(requestId)}`),
  createReport: (data) => api.post('/crop-diseases/reports', data),
};

// 7. Daily Updates & Market Prices APIs
export const dailyUpdateApi = {
  getAllUpdates: () => api.get('/daily-updates'),
  createUpdate: (data) => api.post('/daily-updates', data),
  deleteUpdate: (id) => api.delete(`/daily-updates/${id}`),
};

// 8. Vendor Services & Machinery APIs
export const vendorServiceApi = {
  getServices: (type = '', vendorId = '', phone = '') => {
    const params = new URLSearchParams();
    if (type) params.append('type', type);
    if (vendorId) params.append('vendorId', vendorId);
    if (phone) params.append('phone', phone);
    const qs = params.toString() ? `?${params.toString()}` : '';
    return api.get(`/vendor-services${qs}`);
  },
  getMyServices: (vendorId = '', phone = '', type = '') => {
    const params = new URLSearchParams();
    if (vendorId) params.append('vendorId', vendorId);
    if (phone) params.append('phone', phone);
    if (type) params.append('type', type);
    const qs = params.toString() ? `?${params.toString()}` : '';
    return api.get(`/vendor-services/my-services${qs}`);
  },
  getServiceById: (id) => api.get(`/vendor-services/${id}`),
  createService: (data) => api.post('/vendor-services', data),
  updateService: (id, data) => api.put(`/vendor-services/${id}`, data),
  deleteService: (id) => api.delete(`/vendor-services/${id}`),
  bulkSaveServices: (type, list, vendorId = '', phone = '') => {
    const params = new URLSearchParams({ type });
    if (vendorId) params.append('vendorId', vendorId);
    if (phone) params.append('phone', phone);
    return api.post(`/vendor-services/bulk?${params.toString()}`, list);
  },
  getMachineryRequests: () => api.get('/vendor-services/machinery-requests'),
  createMachineryRequest: (data) => api.post('/vendor-services/machinery-requests', data),
  updateMachineryRequestStatus: (id, status) => api.patch(`/vendor-services/machinery-requests/${id}/status`, { status }),
  uploadFile: (file) => {
    const formData = new FormData();
    formData.append('file', file);
    return api.post('/upload', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
  },
};

// 9. Agent Operations APIs
export const agentApi = {
  getFarmerProfiles: () => api.get('/agent/farmer-profiles'),
  getRequests: (agentId, mobile, name) => {
    const params = new URLSearchParams();
    if (agentId) params.append('agentId', agentId);
    if (mobile) params.append('mobile', mobile);
    if (name) params.append('name', name);
    const queryString = params.toString() ? `?${params.toString()}` : '';
    return api.get(`/agent/requests${queryString}`);
  },
  getRequestById: (id) => api.get(`/agent/requests/${id}`),
  createRequest: (data) => api.post('/agent/requests', data),
  updateRequest: (id, data) => api.put(`/agent/requests/${id}`, data),
  updateRequestStatus: (id, status) => api.patch(`/agent/requests/${id}/status`, { status }),
  updateRequestProgress: (id, progress) => api.put(`/agent/requests/${id}/progress`, { progress: JSON.stringify(progress) }),
  assignRequest: (id, agentId) => api.patch(`/agent/requests/${id}/assign`, { agentId }),
  getFarmerCropNeeds: (userId, mobile) => {
    const params = new URLSearchParams();
    if (userId) params.append('farmerId', userId);
    if (mobile) params.append('mobile', mobile);
    const queryString = params.toString() ? `?${params.toString()}` : '';
    return api.get(`/agent/farmer-crop-needs${queryString}`);
  },
  getFarmerCropNeedsByUser: (userId) => api.get(`/agent/farmer-crop-needs/user/${userId}`),
  createFarmerCropNeed: (data) => api.post('/agent/farmer-crop-needs', data),
  deleteFarmerCropNeed: (id) => api.delete(`/agent/farmer-crop-needs/${id}`),
  getApplications: () => api.get('/agent/applications'),
  submitApplication: (data) => api.post('/agent/applications', data),
  updateApplicationStatus: (id, status) => api.patch(`/agent/applications/${id}/status`, { status }),
};

// 10. Buyer Orders APIs
export const buyerOrderApi = {
  getAllOrders: () => api.get('/buyer-orders'),
  getBuyerOrders: (phone) => api.get(`/buyer-orders/buyer/${phone}`),
  createOrder: (data) => api.post('/buyer-orders', data),
  updateOrderStatus: (id, status) => api.patch(`/buyer-orders/${id}/status`, { status }),
};

// 11. Admin APIs
export const adminApi = {
  login: (credentials) => api.post('/admin/auth/login', credentials),
  getSession: () => api.get('/admin/auth/session'),
  logout: () => api.post('/admin/auth/logout'),
  getUsers: () => api.get('/admin/users'),
  getVendorDetails: (id) => api.get(`/admin/vendors/${id}/details`),
  updateUserStatus: (id, status) => api.patch(`/admin/users/${id}/status`, { status }),
  getDashboardStats: () => api.get('/admin/dashboard'),
  getSettings: () => api.get('/admin/settings'),
  saveSetting: (key, value) => api.post('/admin/settings', { key, value }),
};

export const helpComplaintApi = {
  submitRequest: (data) => api.post('/help-complaints', data),
  getRequests: () => api.get('/help-complaints'),
  updateStatus: (id, status) => api.patch(`/help-complaints/${encodeURIComponent(id)}/status`, { status }),
};

// 12. Notifications & Messages APIs
export const notificationMessageApi = {
  getNotifications: (userId, role) => api.get(
    `/notifications?userId=${encodeURIComponent(userId || '')}&role=${encodeURIComponent(role || '')}`,
  ),
  createNotification: (data) => api.post('/notifications', data),
  markRead: (id) => api.put(`/notifications/${id}/read`),
  getMessages: (userId) => api.get(`/messages/${userId}`),
  sendMessage: (data) => api.post('/messages', data),
};

// 13. Farm Visit Requests APIs
export const farmVisitApi = {
  getRequests: () => api.get('/farm-visits'),
  createRequest: (data) => api.post('/farm-visits', data),
  updateStatus: (id, status) => api.patch(`/farm-visits/${id}/status`, { status }),
  deleteRequest: (id) => api.delete(`/farm-visits/${id}`),
};

// 14. Bridge Snapshot API
export const bridgeApi = {
  getSnapshot: () => api.get('/bridge/snapshot'),
};

export default api;
