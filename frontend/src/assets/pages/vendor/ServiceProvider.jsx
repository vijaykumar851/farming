import { useState, useEffect } from 'react';
import { notificationMessageApi, uploadImage, vendorServiceApi, userApi } from '../../../services/api.js';
import { memoryStore } from '../../../services/dataStore.js';
import { getCurrentUser, setCurrentUser, initAuthSession, AUTH_CHANGE_EVENT } from '../../../services/authSession.js';
import {
  getNotificationUserKeys,
  isNotificationForUser,
  FERTILIZER_VENDOR_REQUESTS_USER_ID,
  AGRO_INPUT_VENDOR_REQUESTS_USER_ID,
} from '../../../services/notificationRecipients.js';
import {
  Sprout, Plus, Edit, Trash2, CheckCircle2, Clock, AlertTriangle, PackageCheck, Tag, FileText,
  ShieldCheck, Upload, FlaskConical, Leaf, MapPin
} from 'lucide-react';
import seedImage from '../../images/seeds.png';
import {
  getSeedVendorProducts,
  SEED_VENDOR_PRODUCTS_STORAGE_KEY,
  saveSeedVendorProducts,
} from '../../../services/seedVendorProducts.js';

const MAIN_CATEGORIES = ['Seeds', 'Fertilizers', 'Pesticides'];
const AGRO_INPUTS_HERO_IMAGE = 'https://images.pexels.com/photos/19136479/pexels-photo-19136479/free-photo-of-a-farmer-working-in-a-field.jpeg?auto=compress&cs=tinysrgb&w=1200';
const CROP_PROTECTION_IMAGE = 'https://thumb.wikimedia.org/wikipedia/commons/thumb/1/1e/Sulawesi_farmer_rice_agrochemical_2.jpg/960px-Sulawesi_farmer_rice_agrochemical_2.jpg';

const CATEGORY_MAP = {
  Seeds: ['Seeds', 'Certified Hybrid Seeds', 'High Yielding Variety (HYV)', 'Desi / Indigenous Seeds'],
  Fertilizers: ['Fertilizers', 'Bio-fertilizers', 'Micronutrients', 'Organic Manure', 'Water-Soluble Fertilizers (WSP)'],
  Pesticides: ['Insecticides', 'Fungicides', 'Bio-pesticides', 'Herbicides / Weedicides', 'Plant Growth Regulators'],
};

const UNITS = ['bag', 'kg', 'pack', 'liter', 'ml', 'quintal', 'bottle', 'box'];
const CLASSIFICATIONS = ['Chemical / Synthetic', 'Organic Certified', 'Bio-formulation', 'Natural / Farm-made'];

function StatCard({ title, value, subtitle, icon: Icon, color }) {
  const iconColor = {
    amber: 'text-amber-600',
    blue: 'text-blue-600',
    emerald: 'text-emerald-600',
    green: 'text-green-600',
    purple: 'text-purple-600',
    rose: 'text-rose-600',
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

function getSeedVendorRequests(notifications, user, vendorProfile) {
  const statusUpdatesByRequest = new Map();

  notifications
    .filter((notification) => notification.type === 'agro-input-order-status')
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
        console.warn('Could not read an agro-input request status notification.', error);
      }
    });

  return notifications
    .filter((notification) => notification.type === 'agro-input-order-request')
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

        if (request.broadcastToAgroInputVendors || request.broadcastToFertilizerVendors) {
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
          notificationId: notification.id,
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
        console.warn('Could not read an agro-input order request notification.', error);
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
              {request.productCategory && (
                <p className="mt-1 text-xs font-bold uppercase tracking-wide text-emerald-700">
                  {request.productCategory}
                </p>
              )}
              <p className="mt-1 text-sm font-medium text-gray-700">
                {request.productName || request.serviceName || 'Agro-input request'}
              </p>
              {request.description && <p className="mt-1 text-sm text-gray-600">{request.description}</p>}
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
                  className="rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
                  disabled={String(updatingRequestId) === String(request.id)}
                  onClick={() => onStatusUpdate(request.id, 'Accepted')}
                  type="button"
                >
                  Accept
                </button>
                <button
                  className="rounded-lg bg-rose-600 px-3 py-2 text-xs font-semibold text-white hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-50"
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

function readProducts() {
  return getSeedVendorProducts();
}

function saveProducts(products) {
  saveSeedVendorProducts(products);
}

const productStore = {
  async getProducts(vendorProfileId, phone = '') {
    try {
      const user = getCurrentUser();
      const vid = user?.id ? String(user.id) : (vendorProfileId || '');
      const vphone = phone || user?.mobile || '';
      const res = await vendorServiceApi.getMyServices(vid, vphone, 'SEEDS');
      const items = res?.data || (Array.isArray(res) ? res : []);
      if (Array.isArray(items)) {
        const mapped = items.map((p) => ({
          ...p,
          productName: p.productName || p.title,
          price: p.price ?? p.rate,
          quantityAvailable: p.quantityAvailable ?? p.quantity,
          vendorProfileId: p.vendorId || vendorProfileId,
        }));
        const existingProducts = readProducts()
        const otherVendorProducts = existingProducts.filter((product) => (
          (!vid || String(product.vendorId || product.vendorProfileId || '') !== String(vid)) &&
          (!vphone || String(product.vendorPhone || product.phone || '') !== String(vphone))
        ))
        memoryStore.setItem(
          SEED_VENDOR_PRODUCTS_STORAGE_KEY,
          JSON.stringify([...otherVendorProducts, ...mapped]),
        )
        return mapped
      }
    } catch (err) {
      console.warn('[ProductStore] Backend get notice:', err.message);
    }
    return readProducts().filter((product) =>
      (!vendorProfileId || product.vendorProfileId === vendorProfileId || String(product.vendorId) === String(vendorProfileId))
    );
  },
  async addProduct(product) {
    const user = getCurrentUser();
    const vid = user?.id ? String(user.id) : (product.vendorProfileId || '');
    const vphone = user?.mobile || '';
    const newProduct = {
      ...product,
      id: product.id || `seeds-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      title: product.productName,
      serviceName: product.productName,
      productName: product.productName,
      serviceType: 'SEEDS',
      category: product.productCategory || product.mainCategory || 'Seeds',
      price: Number(product.price),
      rate: Number(product.price),
      quantity: Number(product.quantityAvailable),
      quantityAvailable: Number(product.quantityAvailable),
      vendorId: vid,
      vendorPhone: vphone,
      vendorName: user?.fullName || product.businessName || 'Vendor',
      location: product.location || [user?.village, user?.mandal, user?.district].filter(Boolean).join(', ') || '',
      imageUrl: product.imageUrl || seedImage,
      extraDataJson: JSON.stringify(product),
    };
    try {
      const res = await vendorServiceApi.createService(newProduct);
      if (res?.data) {
        saveProducts([...readProducts(), res.data]);
        return res.data;
      }
    } catch (err) {
      console.warn('[ProductStore] Backend add notice:', err.message);
    }
    saveProducts([...readProducts(), newProduct]);
    return newProduct;
  },
  async updateProduct(id, updates) {
    const payload = {
      ...updates,
      id,
      title: updates.productName || updates.title,
      serviceName: updates.productName || updates.serviceName,
      productName: updates.productName,
      serviceType: 'SEEDS',
      price: updates.price ? Number(updates.price) : undefined,
      rate: updates.price ? Number(updates.price) : undefined,
      quantityAvailable: updates.quantityAvailable ? Number(updates.quantityAvailable) : undefined,
      extraDataJson: JSON.stringify(updates),
    };
    try {
      const res = await vendorServiceApi.updateService(id, payload);
      if (res?.data) {
        const products = readProducts();
        const index = products.findIndex((p) => p.id === id);
        if (index !== -1) {
          products[index] = { ...products[index], ...res.data };
          saveProducts(products);
        }
        return res.data;
      }
    } catch (err) {
      console.warn('[ProductStore] Backend update notice:', err.message);
    }
    const products = readProducts();
    const index = products.findIndex((product) => product.id === id);
    if (index === -1) throw new Error('Product was not found.');
    products[index] = { ...products[index], ...updates };
    saveProducts(products);
    return products[index];
  },
  async deleteProduct(id) {
    try {
      await vendorServiceApi.deleteService(id);
    } catch (err) {
      console.warn('[ProductStore] Backend delete notice:', err.message);
    }
    const products = readProducts();
    const nextProducts = products.filter((product) => product.id !== id);
    saveProducts(nextProducts);
  },
};

function getSeedProductImage(item) {
  const imageUrl = String(item.imageUrl || '').trim();
  const isDefaultSeedImage =
    !imageUrl ||
    imageUrl === seedImage ||
    imageUrl.endsWith('/seeds.png') ||
    imageUrl.includes('/assets/images/seeds.png');
  if (!isDefaultSeedImage) return imageUrl;
  return CROP_PROTECTION_IMAGE;
}

export function SeedVendor({ user, vendorProfile, onUpdateProfile }) {
  const [activeTab, setActiveTab] = useState('products');
  const [products, setProducts] = useState([]);
  const [requests, setRequests] = useState([]);
  const [requestError, setRequestError] = useState('');
  const [updatingRequestId, setUpdatingRequestId] = useState(null);
  const [selectedProductIds, setSelectedProductIds] = useState([]);
  const [isSubmittingProducts, setIsSubmittingProducts] = useState(false);
  const [submissionToast, setSubmissionToast] = useState(null);
  const [loading, setLoading] = useState(Boolean(vendorProfile?.id));
  const [showModal, setShowModal] = useState(false);
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [profileForm, setProfileForm] = useState({});

  const [formData, setFormData] = useState({
    productName: '',
    mainCategory: 'Seeds',
    productCategory: '',
    brand: '',
    organicChemical: '',
    imageUrl: '',

    // Category-Specific: Seeds
    cropSuitability: '',
    seedVariety: '',
    germinationRate: '',
    cropDuration: '',
    sowingSeason: '',

    // Category-Specific: Fertilizers
    npkRatio: '',
    fertilizerForm: '',
    applicationMethod: '',
    targetDeficiency: '',

    // Category-Specific: Pesticides
    activeIngredient: '',
    problemPestAddressed: '',
    formulationType: '',
    dosagePerAcre: '',
    waitingPeriod: '',

    // Price & Availability
    price: '',
    unit: '',
    packSize: '',
    quantityAvailable: '',
    availabilityStatus: '',

    // Additional Details
    safetyAndUsageInfo: '',
    description: '',
  });

  useEffect(() => {
    if (!submissionToast) return undefined;
    const timeoutId = window.setTimeout(() => setSubmissionToast(null), 4000);
    return () => window.clearTimeout(timeoutId);
  }, [submissionToast]);

  const refreshProducts = () => {
    if (vendorProfile?.id) {
      productStore.getProducts(vendorProfile.id, vendorProfile.phone || user?.mobile)
        .then((data) => setProducts(data || []))
        .catch((err) => console.error('Error loading seeds & pesticides products:', err));
    }
  };

  const handleProfileSubmit = async (event) => {
    event.preventDefault();
    try {
      await onUpdateProfile(profileForm);
      setShowProfileModal(false);
    } catch (error) {
      alert('Unable to update the vendor profile: ' + error.message);
    }
  };

  useEffect(() => {
    let active = true;
    if (vendorProfile?.id) {
      productStore.getProducts(vendorProfile.id, vendorProfile.phone || user?.mobile)
        .then((data) => {
          if (active) {
            setProducts(data || []);
            setLoading(false);
          }
        })
        .catch((err) => {
          console.error('Error loading seeds & pesticides products:', err);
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
        FERTILIZER_VENDOR_REQUESTS_USER_ID,
        AGRO_INPUT_VENDOR_REQUESTS_USER_ID,
      ])];

      try {
        const responses = await Promise.all(
          notificationKeys.map((key) => notificationMessageApi.getNotifications(key, user?.role || 'Vendor')),
        );
        const notificationsById = new Map();
        responses.flatMap(getApiItems).forEach((notification) => {
          const isSharedFertilizerNotification =
            [FERTILIZER_VENDOR_REQUESTS_USER_ID, AGRO_INPUT_VENDOR_REQUESTS_USER_ID]
              .includes(String(notification?.userId)) &&
            ['agro-input-order-request', 'agro-input-order-status'].includes(notification?.type);
          if (
            notification?.id &&
            (isSharedFertilizerNotification || isNotificationForUser(notification, user))
          ) {
            notificationsById.set(String(notification.id), notification);
          }
        });
        if (active) {
          setRequests(getSeedVendorRequests([...notificationsById.values()], user, vendorProfile));
          setRequestError('');
        }
      } catch (error) {
        console.error('Could not load agro-input order requests.', error);
        if (active) setRequestError('Farmer requests could not be loaded. Please refresh and try again.');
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

  const handleMainCategoryChange = (mainCat) => {
    setFormData((prev) => ({
      ...prev,
      mainCategory: mainCat,
      productCategory: '',
    }));
  };

  const handleImageFileChange = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const imageUrl = await uploadImage(file);
      setFormData((prev) => ({ ...prev, imageUrl }));
    } catch (err) {
      console.error('Unable to upload the agro-input image.', err);
      setSubmissionToast({
        message: err?.message || 'Unable to upload the image. Please try again.',
        type: 'error',
      });
    }
  };

  const openAddModal = (presetMainCat = 'Seeds') => {
    setEditingItem(null);
    setFormData({
      productName: '',
      mainCategory: presetMainCat,
      productCategory: '',
      brand: '',
      organicChemical: '',
      imageUrl: '',

      cropSuitability: '',
      seedVariety: '',
      germinationRate: '',
      cropDuration: '',
      sowingSeason: '',

      npkRatio: '',
      fertilizerForm: '',
      applicationMethod: '',
      targetDeficiency: '',

      activeIngredient: '',
      problemPestAddressed: '',
      formulationType: '',
      dosagePerAcre: '',
      waitingPeriod: '',

      price: '',
      unit: '',
      packSize: '',
      quantityAvailable: '',
      availabilityStatus: '',

      safetyAndUsageInfo: '',
      description: '',
    });
    setShowModal(true);
  };

  const openEditModal = (item) => {
    if (String(item.status || '').toLowerCase() === 'submitted') {
      window.alert('Submitted products cannot be edited.');
      return;
    }

    setEditingItem(item);
    const catLower = (item.productCategory || '').toLowerCase();
    let detectedMain = 'Seeds';
    if (catLower.includes('fertiliz') || catLower.includes('nutrient') || catLower.includes('manure')) {
      detectedMain = 'Fertilizers';
    } else if (catLower.includes('cide') || catLower.includes('pest') || catLower.includes('protect') || catLower.includes('regulat')) {
      detectedMain = 'Pesticides';
    }

    setFormData({
      productName: item.productName || '',
      mainCategory: detectedMain,
      productCategory: item.productCategory || '',
      brand: item.brand || '',
      organicChemical: item.organicChemical || '',
      imageUrl: item.imageUrl || '',

      cropSuitability: item.cropSuitability || '',
      seedVariety: item.seedVariety || '',
      germinationRate: item.germinationRate || '',
      cropDuration: item.cropDuration || '',
      sowingSeason: item.sowingSeason || '',

      npkRatio: item.npkRatio || '',
      fertilizerForm: item.fertilizerForm || '',
      applicationMethod: item.applicationMethod || '',
      targetDeficiency: item.targetDeficiency || '',

      activeIngredient: item.activeIngredient || '',
      problemPestAddressed: item.problemPestAddressed || '',
      formulationType: item.formulationType || '',
      dosagePerAcre: item.dosagePerAcre || '',
      waitingPeriod: item.waitingPeriod || '',

      price: item.price || '',
      unit: item.unit || '',
      packSize: item.packSize || '',
      quantityAvailable: item.quantityAvailable ?? '',
      availabilityStatus: item.availabilityStatus || '',

      safetyAndUsageInfo: item.safetyAndUsageInfo || '',
      description: item.description || '',
    });
    setShowModal(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (editingItem && String(editingItem.status || '').toLowerCase() === 'submitted') {
      window.alert('Submitted products cannot be edited.');
      return;
    }

    try {
      const payload = {
        ...formData,
        businessName: vendorProfile?.businessName || '',
        mandal: vendorProfile?.mandal || vendorProfile?.village || '',
        vendorProfileId: vendorProfile?.id,
        quantityAvailable: Number(formData.quantityAvailable),
        price: Number(formData.price),
        imageUrl: formData.imageUrl || seedImage,
      };

      if (editingItem) {
        await productStore.updateProduct(editingItem.id, payload);
      } else {
        await productStore.addProduct(payload);
      }
      setShowModal(false);
      refreshProducts();
    } catch (err) {
      alert('Error saving product: ' + err.message);
    }
  };

  const handleDelete = async (id) => {
    if (window.confirm('Delete this product listing?')) {
      try {
        await productStore.deleteProduct(id);
        refreshProducts();
      } catch (err) {
        alert('Delete failed: ' + err.message);
      }
    }
  };

  // Stats
  const totalProducts = products.length;
  const inStock = products.filter((p) => (p.quantityAvailable || 0) > 0).length;
  const lowStock = products.filter((p) => (p.quantityAvailable || 0) > 0 && (p.quantityAvailable || 0) < 10).length;
  const outOfStock = products.filter((p) => (p.quantityAvailable || 0) <= 0).length;
  const pendingFarmerRequests = requests.filter(
    (request) => String(request.status || 'Pending').toLowerCase() === 'pending',
  ).length;
  const selectedProducts = products.filter(
    (item) => selectedProductIds.includes(item.id)
      && String(item.status || '').toLowerCase() !== 'submitted',
  );
  const ownerName = vendorProfile?.ownerName || 'Name not provided';
  const vendorLocation = vendorProfile?.mandal || vendorProfile?.village || 'Location not provided';
  const vendorDescription = vendorProfile?.tagline || 'Quality seeds, crop nutrition and crop protection for local farmers.';

  const handleSubmitSelectedProducts = async () => {
    if (!selectedProducts.length) {
      setSubmissionToast({
        message: 'Please select at least one product to submit to the agent.',
        type: 'error',
      });
      return;
    }

    const submittedAt = new Date().toISOString();
    const payload = selectedProducts.map((item) => ({
      ...item,
      id: item.id,
      serviceType: 'SEEDS',
      status: 'Submitted',
      submittedAt,
      vendorId: item.vendorId || vendorProfile?.id,
      vendorPhone: item.vendorPhone || vendorProfile?.phone || user?.mobile || '',
      vendorName: item.vendorName || user?.fullName || 'Vendor',
      company: vendorProfile?.businessName || '',
      location: vendorLocation,
      extraDataJson: JSON.stringify({ ...item, status: 'Submitted', submittedAt }),
    }));

    try {
      const savedProducts = memoryStore.getItem('vendor_submitted_products');
      const existingProducts = savedProducts ? JSON.parse(savedProducts) : [];
      if (!Array.isArray(existingProducts)) {
        throw new Error('Submitted agro-input products have an invalid format.');
      }

      setIsSubmittingProducts(true);
      const response = await vendorServiceApi.bulkSaveServices(
        'SEEDS',
        payload,
        vendorProfile?.id,
        user?.mobile,
      );
      const savedServices = response?.data || (Array.isArray(response) ? response : null);
      if (!Array.isArray(savedServices)) {
        throw new Error('The server did not confirm the selected products.');
      }
      const savedIds = new Set(savedServices.map((service) => String(service.id)));
      if (payload.some((product) => !savedIds.has(String(product.id)))) {
        throw new Error('The server did not confirm every selected product.');
      }

      const submittedProducts = new Map(
        existingProducts.map((product) => [product.id, product]),
      );
      payload.forEach((product) => submittedProducts.set(product.id, product));
      memoryStore.setItem(
        'vendor_submitted_products',
        JSON.stringify(Array.from(submittedProducts.values())),
      );
      const savedById = new Map(savedServices.map((service) => [String(service.id), service]));
      setProducts((current) => current.map((item) => {
        const savedService = savedById.get(String(item.id));
        return savedService ? { ...item, ...savedService, status: 'Submitted' } : item;
      }));
      setSelectedProductIds((current) => current.filter(
        (id) => !payload.some((product) => String(product.id) === String(id)),
      ));
      window.dispatchEvent(new Event('vendor-submitted-products-updated'));
      setSubmissionToast({
        message: `${selectedProducts.length} product(s) submitted to the agent for review.`,
        type: 'success',
      });
    } catch (error) {
      console.error('Could not submit agro-input products to the agent.', error);
      setSubmissionToast({
        message: error.message || 'Could not submit the selected products. Please try again.',
        type: 'error',
      });
    } finally {
      setIsSubmittingProducts(false);
    }
  };

  const handleRequestStatusUpdate = async (requestId, status) => {
    const request = requests.find((item) => String(item.id) === String(requestId));
    if (!request || !['Accepted', 'Rejected'].includes(status)) return;
    if (String(request.status || 'Pending').toLowerCase() !== 'pending') return;

    const isBroadcastRequest = Boolean(
      request.broadcastToAgroInputVendors || request.broadcastToFertilizerVendors,
    );
    const broadcastRecipientId = String(
      request.vendorRecipientId ||
      (request.broadcastToFertilizerVendors
        ? FERTILIZER_VENDOR_REQUESTS_USER_ID
        : AGRO_INPUT_VENDOR_REQUESTS_USER_ID),
    );
    const farmerId = String(
      request.buyerNotificationId || request.farmerPhone || request.buyerId || '',
    ).trim();
    const vendorId = String(
      user?.id || user?.mobile || user?.phone || vendorProfile?.id || vendorProfile?.contactNumber || '',
    ).trim();
    const vendorRecipientId = String(
      isBroadcastRequest
        ? broadcastRecipientId
        : request.vendorRecipientId || vendorId,
    ).trim();
    if ((!isBroadcastRequest && !farmerId) || !vendorId || !vendorRecipientId) {
      setSubmissionToast({
        message: 'Could not identify the farmer or vendor account for this request.',
        type: 'error',
      });
      return;
    }

    const productName = request.productName || request.productId || 'agro-input product';
    const vendorName = vendorProfile?.businessName || user?.businessName || user?.fullName || user?.name || 'Fertilizer vendor';
    const updatedAt = new Date().toISOString();
    const vendorLocation = [
      vendorProfile?.village || user?.village,
      vendorProfile?.mandal || user?.mandal,
      vendorProfile?.district || user?.district,
      vendorProfile?.location || user?.location,
    ].filter(Boolean).join(', ');
    setUpdatingRequestId(requestId);

    if (isBroadcastRequest && status === 'Accepted') {
      try {
        const response = await notificationMessageApi.getNotifications(
          broadcastRecipientId,
          'Vendor',
        );
        const currentRequest = getSeedVendorRequests(
          getApiItems(response),
          user,
          vendorProfile,
        ).find((item) => String(item.id) === String(requestId));
        if (currentRequest?.status === 'Accepted') {
          setRequests((current) => current.map((item) => (
            String(item.id) === String(requestId) ? currentRequest : item
          )));
          setSubmissionToast({
            message: `This request was already accepted by ${currentRequest.acceptedByName || 'another fertilizer supplier'}.`,
            type: 'error',
          });
          setUpdatingRequestId(null);
          return;
        }
      } catch (error) {
        console.error('Could not verify whether another fertilizer supplier accepted first.', error);
        setSubmissionToast({
          message: 'Could not verify request availability. Please try again.',
          type: 'error',
        });
        setUpdatingRequestId(null);
        return;
      }
    }

    try {
      await notificationMessageApi.createNotification({
        userId: vendorRecipientId,
        userRole: 'Vendor',
        title: `Agro-input request ${status.toLowerCase()}`,
        message: JSON.stringify({
          requestId: request.requestId || request.id,
          sourceRequestId: request.sourceRequestId || '',
          productName,
          productCategory: request.productCategory || '',
          status,
          vendorId,
          vendorName,
          vendorLocation,
          updatedAt,
        }),
        type: 'agro-input-order-status',
        isRead: false,
      });

      setRequests((current) => current.map((item) => (
        String(item.id) === String(requestId) ? { ...item, status } : item
      )));
      window.dispatchEvent(new Event('raithanna-notifications-updated'));
    } catch (error) {
      console.error('Could not save the agro-input request status.', error);
      setSubmissionToast({
        message: 'The request status could not be saved. Please try again.',
        type: 'error',
      });
      setUpdatingRequestId(null);
      return;
    }

    if (isBroadcastRequest && status === 'Rejected') {
      setRequests((current) => current.map((item) => (
        String(item.id) === String(requestId) ? { ...item, status } : item
      )));
      window.dispatchEvent(new Event('raithanna-notifications-updated'));
      setUpdatingRequestId(null);
      return;
    }

    if (isBroadcastRequest && status === 'Accepted') {
      try {
        const response = await notificationMessageApi.getNotifications(
          broadcastRecipientId,
          'Vendor',
        );
        const currentRequest = getSeedVendorRequests(
          getApiItems(response),
          user,
          vendorProfile,
        ).find((item) => String(item.id) === String(requestId));
        setRequests((current) => current.map((item) => (
          String(item.id) === String(requestId) ? currentRequest || item : item
        )));
        if (currentRequest?.status !== 'Accepted') {
          setSubmissionToast({
            message: 'Your acceptance was saved, but the first supplier could not be verified and the farmer was not notified.',
            type: 'error',
          });
          setUpdatingRequestId(null);
          return;
        }
        if (currentRequest.acceptedVendorId !== vendorId) {
          window.dispatchEvent(new Event('raithanna-notifications-updated'));
          setSubmissionToast({
            message: `This request was accepted first by ${currentRequest.acceptedByName}.`,
            type: 'error',
          });
          setUpdatingRequestId(null);
          return;
        }
      } catch (error) {
        console.error('Could not verify the first fertilizer supplier response.', error);
        setSubmissionToast({
          message: 'Your acceptance was saved, but the first supplier could not be verified and the farmer was not notified.',
          type: 'error',
        });
        setUpdatingRequestId(null);
        return;
      }
    }

    try {
      await notificationMessageApi.createNotification({
        userId: farmerId,
        userRole: request.buyerRole || 'Farmer',
        title: `Your request for ${productName} was ${status.toLowerCase()}`,
        message: `${vendorName} ${status.toLowerCase()} your request for ${productName}.`,
        type: 'agro-input-order-response',
        isRead: false,
      });
      window.dispatchEvent(new Event('raithanna-notifications-updated'));
      setSubmissionToast({
        message: `Request ${status.toLowerCase()}. The farmer has been notified.`,
        type: 'success',
      });
    } catch (error) {
      console.error('The request status was saved, but the farmer could not be notified.', error);
      setSubmissionToast({
        message: `Request ${status.toLowerCase()}, but the farmer could not be notified.`,
        type: 'error',
      });
    } finally {
      setUpdatingRequestId(null);
    }
  };

  return (
    <div className="flex min-h-screen flex-col justify-between bg-slate-50 font-sans text-gray-800">
      <main className="mx-auto w-full max-w-7xl grow space-y-8 px-4 py-8 sm:px-6 lg:px-8">
      <section className="rounded-3xl border border-gray-200/80 bg-white p-6 shadow-sm sm:p-10">
        <div className="grid grid-cols-1 items-center gap-6 lg:grid-cols-12 lg:gap-4">
          <div className="space-y-5 lg:col-span-6">
            <span className="block min-w-0 max-w-full break-words text-sm font-bold tracking-wide text-emerald-700 sm:text-base">
              {vendorProfile?.businessName || 'Company name not set'}
            </span>
            <h1 className="text-3xl font-extrabold leading-tight tracking-tight text-gray-900 sm:text-4xl lg:text-5xl">
              Seeds, Fertilizers &amp; Crop Protection Provider
            </h1>
            <p className="text-sm leading-relaxed text-gray-600 sm:text-base">
              Owner: <span className="font-semibold text-gray-900">{ownerName}</span>
              {' • Operating in '}
              <span className="font-semibold text-gray-900">{vendorLocation}</span>
            </p>
            <p className="text-sm leading-relaxed text-gray-600 sm:text-base">
              {vendorDescription}
            </p>
            <div className="grid grid-cols-2 gap-2 pt-1 sm:grid-cols-4">
              <div className="flex items-center gap-2 rounded-xl border border-emerald-100 bg-emerald-50/70 px-3 py-2 text-xs font-semibold text-emerald-900">
                <MapPin className="h-4 w-4 shrink-0 text-emerald-600" />
                <span className="truncate">{vendorLocation}</span>
              </div>
              <div className="flex items-center gap-2 rounded-xl border border-emerald-100 bg-emerald-50/70 px-3 py-2 text-xs font-semibold text-emerald-900">
                <PackageCheck className="h-4 w-4 shrink-0 text-emerald-600" />
                <span className="truncate">{products.length} Agro Products</span>
              </div>
              <div className="flex items-center gap-2 rounded-xl border border-emerald-100 bg-emerald-50/70 px-3 py-2 text-xs font-semibold text-emerald-900">
                <FileText className="h-4 w-4 shrink-0 text-emerald-600" />
                <span className="truncate">{requests.length} Farmer Requests</span>
              </div>
              <div className="flex items-center gap-2 rounded-xl border border-emerald-100 bg-emerald-50/70 px-3 py-2 text-xs font-semibold text-emerald-900">
                <Leaf className="h-4 w-4 shrink-0 text-emerald-600" />
                <span className="truncate">Farm Inputs</span>
              </div>
            </div>
          </div>
          <div className="hidden lg:col-span-1 lg:block" aria-hidden="true" />
          <div className="relative h-64 overflow-hidden rounded-2xl border border-gray-100 shadow-lg sm:h-72 sm:rounded-3xl lg:col-span-5">
            <img
              src={AGRO_INPUTS_HERO_IMAGE}
              alt="Farmer working in an agricultural field"
              className="h-full w-full object-cover"
              loading="lazy"
              onError={(event) => {
                event.currentTarget.onerror = null;
                event.currentTarget.src = seedImage;
              }}
            />
            <div className="absolute inset-0 bg-gradient-to-t from-emerald-950/75 via-transparent to-transparent" />
            <div className="absolute bottom-4 left-4 right-4 text-white">
              <span className="rounded-md border border-white/30 bg-white/20 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider backdrop-blur-sm">
                Seeds • Fertilizers • Crop Protection
              </span>
              <p className="mt-2 text-xs font-semibold text-emerald-100">
                {vendorDescription}
              </p>
            </div>
          </div>
        </div>
      </section>

      <div className="space-y-6">
      {/* 5 Stats Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-4">
        <StatCard title="Total Products" value={totalProducts} subtitle="Seeds & agro inputs" icon={Sprout} color="emerald" />
        <StatCard title="In Stock Items" value={inStock} subtitle="Ready for farmers" icon={PackageCheck} color="green" />
        <StatCard title="Low Stock Alert" value={lowStock} subtitle="Needs reorder soon" icon={AlertTriangle} color="amber" />
        <StatCard title="Out of Stock" value={outOfStock} subtitle="Currently unavailable" icon={Clock} color="rose" />
        <StatCard title="Farmer Requests" value={pendingFarmerRequests} subtitle="Input order requests" icon={CheckCircle2} color="blue" />
      </div>

      {/* Tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-gray-200 pb-3 gap-3">
        <div className="flex space-x-2">
          <button
            onClick={() => setActiveTab('products')}
            className={`flex items-center px-4 py-2 text-sm font-bold rounded-lg transition-all ${
              activeTab === 'products'
                ? 'bg-emerald-800 text-white shadow-xs'
                : 'bg-white text-gray-700 hover:bg-gray-100 border border-gray-200'
              }`}
          >
            <Sprout className="w-4 h-4 mr-2 text-emerald-400" />
            Product Catalog ({products.length})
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
            Farmer Requests ({requests.length})
            {pendingFarmerRequests > 0 && (
              <span className="ml-2 px-2 py-0.5 text-xs bg-amber-400 text-amber-950 font-bold rounded-full">
                {pendingFarmerRequests} new
              </span>
            )}
          </button>
        </div>

        {activeTab === 'products' && (
          <div className="flex items-center space-x-2">
            <button
              onClick={handleSubmitSelectedProducts}
              disabled={selectedProducts.length === 0 || isSubmittingProducts}
              className="px-3.5 py-2 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-300 disabled:cursor-not-allowed text-white rounded-lg text-xs font-bold flex items-center shadow-xs transition-colors"
            >
              <CheckCircle2 className="w-3.5 h-3.5 mr-1" />
              {isSubmittingProducts ? 'Submitting...' : 'Submit'}
            </button>
            <button
              onClick={() => openAddModal('Seeds')}
              className="px-3.5 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-xs font-bold flex items-center shadow-xs transition-colors"
            >
              <Plus className="w-3.5 h-3.5 mr-1" />
              Add Product
            </button>
          </div>
        )}
      </div>

      {/* Product Catalog */}
      {activeTab === 'products' && (
        <div>
          {loading ? (
            <div className="p-12 text-center text-gray-400">Loading agro catalog...</div>
          ) : products.length === 0 ? (
            <div className="bg-white rounded-2xl p-12 text-center border border-gray-100 shadow-xs">
              <div className="w-16 h-16 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center justify-center mx-auto mb-3">
                <Sprout className="w-8 h-8 text-emerald-600" />
              </div>
              <h4 className="text-base font-bold text-gray-800">No Products in Inventory</h4>
              <p className="text-sm text-gray-500 max-w-md mx-auto mt-1">
                Add certified crop seeds, fertilizers, and plant protection chemicals to your store catalog.
              </p>
              <button
                onClick={() => openAddModal('Seeds')}
                className="mt-4 px-4 py-2 bg-emerald-700 text-white rounded-lg text-sm font-semibold inline-flex items-center"
              >
                <Plus className="w-4 h-4 mr-1" /> Add First Product
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {products.map((item) => {
                const isSubmitted = String(item.status || '').toLowerCase() === 'submitted';
                const normalizedCategory = `${item.mainCategory || ''} ${item.productCategory || ''}`.toLowerCase();
                const isPesticideCategory =
                  /pesticide|insecticide|fungicide|herbicide|weedicides?/.test(normalizedCategory) ||
                  Boolean(item.problemPestAddressed);
                const isFertilizerCategory =
                  /fertiliz|nutrient|manure/.test(normalizedCategory) ||
                  Boolean(item.npkRatio);
                const productDetail = isPesticideCategory
                  ? [
                      ['Target pest', item.problemPestAddressed],
                      ['Active ingredient', item.activeIngredient],
                      ['Dosage', item.dosagePerAcre],
                      ['Formulation', item.formulationType],
                    ].find(([, value]) => value)
                  : isFertilizerCategory
                    ? [
                        ['NPK composition', item.npkRatio],
                        ['Target deficiency', item.targetDeficiency],
                        ['Fertilizer form', item.fertilizerForm],
                        ['Application method', item.applicationMethod],
                      ].find(([, value]) => value)
                    : [
                        ['Crop suitability', item.cropSuitability],
                        ['Seed variety', item.seedVariety],
                        ['Germination rate', item.germinationRate],
                        ['Sowing season', item.sowingSeason],
                      ].find(([, value]) => value)
                const importantDetail = productDetail || [
                  'Product category',
                  item.productCategory || item.mainCategory || 'Agro input',
                ]
                const DetailIcon = isPesticideCategory
                  ? ShieldCheck
                  : isFertilizerCategory
                    ? FlaskConical
                    : Sprout
                const productImage = getSeedProductImage(item)

                return (
                  <div
                    key={item.id}
                    className="bg-white rounded-2xl border border-gray-200 overflow-hidden shadow-xs hover:shadow-md transition-all flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex items-center justify-between px-3 pt-3">
                        {isSubmitted ? (
                          <span className="rounded-full bg-blue-100 px-2.5 py-1 text-[10px] font-bold text-blue-800">
                            Submitted
                          </span>
                        ) : (
                          <label className="inline-flex items-center gap-2 text-xs font-semibold text-gray-700 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={selectedProductIds.includes(item.id)}
                              onChange={(e) => {
                                setSelectedProductIds((prev) =>
                                  e.target.checked ? [...prev, item.id] : prev.filter((id) => id !== item.id)
                                );
                              }}
                              className="h-4 w-4 accent-emerald-700"
                            />
                            Select
                          </label>
                        )}
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          item.availabilityStatus === 'Out of Stock'
                            ? 'bg-rose-100 text-rose-700'
                            : item.availabilityStatus === 'Low Stock'
                            ? 'bg-amber-100 text-amber-700'
                            : 'bg-emerald-100 text-emerald-700'
                        }`}>
                          {item.availabilityStatus || 'In Stock'}
                        </span>
                      </div>

                      {/* Top Banner / Image */}
                      <div className="h-40 w-full bg-slate-100 relative overflow-hidden mt-2">
                        <img
                          src={productImage}
                          alt={item.productName}
                          className="w-full h-full object-cover"
                          onError={(event) => {
                            event.currentTarget.onerror = null;
                            event.currentTarget.src = seedImage;
                          }}
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-black/20" />
                        <div className="absolute top-2.5 left-2.5 flex flex-wrap gap-1">
                          <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold shadow-xs ${
                            isPesticideCategory
                              ? 'bg-purple-100 text-purple-900 border border-purple-200'
                              : isFertilizerCategory
                              ? 'bg-amber-100 text-amber-900 border border-amber-200'
                              : 'bg-white/95 text-emerald-900'
                          }`}>
                            {item.productCategory}
                          </span>
                        </div>
                      </div>

                      {/* Info */}
                      <div className="p-4 space-y-2.5">
                        <h4 className="text-base font-bold text-gray-900 leading-snug">
                          {item.productName}
                        </h4>

                        <div className="p-2.5 bg-emerald-50/70 rounded-xl border border-emerald-100 text-xs">
                          <div className="flex items-center justify-between gap-3">
                            <div>
                              <span className="text-gray-500 block">Selling Price</span>
                              <span className="text-base font-extrabold text-emerald-800">
                                ₹{Number(item.price).toLocaleString('en-IN')}
                              </span>
                              <span className="text-gray-500 ml-1">/ {item.unit || 'bag'}</span>
                            </div>
                            <div className="text-right">
                              <span className="text-gray-500 block">Available Qty</span>
                              <span className="text-base font-bold text-gray-800">
                                {item.quantityAvailable} {item.unit}s
                              </span>
                            </div>
                          </div>
                          <div className="mt-2 border-t border-emerald-100 pt-2">
                            <span className="rounded-full bg-blue-700 px-2.5 py-0.5 text-xs font-bold text-white">
                              {item.organicChemical || 'Standard'}
                            </span>
                          </div>
                        </div>

                        <div className={`flex items-start gap-2 rounded-lg border px-2.5 py-2 text-[11px] ${
                          isPesticideCategory
                            ? 'border-purple-100 bg-purple-50/80 text-purple-900'
                            : isFertilizerCategory
                              ? 'border-amber-200 bg-amber-50/80 text-amber-900'
                              : 'border-emerald-100 bg-emerald-50/80 text-emerald-900'
                        }`}>
                          <DetailIcon className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                          <span className="break-words">
                            <strong>{importantDetail[0]}:</strong> {importantDetail[1]}
                          </span>
                        </div>

                        {item.packSize && (
                          <div className="flex items-center text-xs text-gray-600">
                            <Tag className="mr-1.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                            <span><strong>Pack Size:</strong> {item.packSize}</span>
                          </div>
                        )}

                        {item.description && (
                          <p className="text-xs text-gray-600 bg-gray-50 p-2.5 rounded-lg border border-gray-100 line-clamp-2">
                            "{item.description}"
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="p-3 bg-gray-50 border-t border-gray-100 flex items-center justify-end">
                      <div className="flex items-center space-x-1">
                        {!isSubmitted && (
                          <button
                            onClick={() => openEditModal(item)}
                            className="p-1.5 text-gray-600 hover:text-emerald-700 hover:bg-white rounded transition-colors"
                            title="Edit Product"
                          >
                            <Edit className="w-4 h-4" />
                          </button>
                        )}
                        <button
                          onClick={() => handleDelete(item.id)}
                          className="p-1.5 text-gray-400 hover:text-rose-600 hover:bg-white rounded transition-colors"
                          title="Delete Product"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Requests */}
      {activeTab === 'requests' && (
        <>
          {requestError && (
            <p className="mb-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700" role="alert">
              {requestError}
            </p>
          )}
          <VendorRequestList
            requests={requests}
            onStatusUpdate={handleRequestStatusUpdate}
            updatingRequestId={updatingRequestId}
            emptyMessage="No seed or fertilizer enquiries from local farmers right now."
          />
        </>
      )}

      {/* ADD / EDIT PRODUCT MODAL (4 Structured Sections) */}
      {showModal && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-xl w-full p-6 shadow-2xl border border-gray-100 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-gray-100">
              <div className="flex items-center space-x-2">
                <div className="w-9 h-9 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center">
                  <Sprout className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-gray-900">
                    {editingItem ? 'Edit Agro Product' : 'Add New Agro Product'}
                  </h3>
                  <p className="text-xs text-gray-500">Seeds, Fertilizers, and Crop Protection Inventory</p>
                </div>
              </div>
              <button onClick={() => setShowModal(false)} className="text-gray-400 hover:text-gray-600 text-xl font-bold">×</button>
            </div>

            <form onSubmit={handleSubmit} autoComplete="off" className="mt-4 space-y-5 text-xs">
              {/* SECTION 1: BASIC PRODUCT INFORMATION */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="font-bold text-emerald-900 uppercase tracking-wider text-[11px] flex items-center space-x-1.5">
                    <span className="w-5 h-5 rounded-full bg-emerald-100 text-emerald-800 inline-flex items-center justify-center text-[11px] font-bold">1</span>
                    <span>Basic Product Information</span>
                  </h4>
                  <span className="text-[11px] text-gray-500">Category Selection</span>
                </div>

                {/* Primary Category Selector Tabs */}
                <div className="grid grid-cols-3 gap-2 p-1 bg-gray-100 rounded-xl">
                  {MAIN_CATEGORIES.map((cat) => (
                    <button
                      type="button"
                      key={cat}
                      onClick={() => handleMainCategoryChange(cat)}
                      className={`py-2 rounded-lg text-xs font-bold transition-all flex items-center justify-center space-x-1 ${
                        formData.mainCategory === cat
                          ? 'bg-emerald-700 text-white shadow-xs'
                          : 'text-gray-600 hover:text-gray-900 hover:bg-white/60'
                      }`}
                    >
                      {cat === 'Seeds' && <Leaf className="w-3.5 h-3.5" />}
                      {cat === 'Fertilizers' && <FlaskConical className="w-3.5 h-3.5" />}
                      {cat === 'Pesticides' && <ShieldCheck className="w-3.5 h-3.5" />}
                      <span>{cat}</span>
                    </button>
                  ))}
                </div>

                <div>
                  <label className="block font-semibold text-gray-700 mb-1">Product Name *</label>
                  <input
                    type="text"
                    required
                    placeholder={
                      formData.mainCategory === 'Seeds'
                        ? 'e.g. BPT 5204 Samba Masuri Certified Paddy Seeds'
                        : formData.mainCategory === 'Fertilizers'
                        ? 'e.g. IFFCO Neem Coated Urea 46% N'
                        : 'e.g. FMC Coragen Insecticide (Chlorantraniliprole 18.5% SC)'
                    }
                    value={formData.productName}
                    onChange={(e) => setFormData({ ...formData, productName: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block font-semibold text-gray-700 mb-1">Sub-Category *</label>
                    <select
                      required
                      value={formData.productCategory}
                      onChange={(e) => setFormData({ ...formData, productCategory: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
                    >
                      <option value="" disabled>Select sub-category</option>
                      {CATEGORY_MAP[formData.mainCategory].map((sub) => (
                        <option key={sub} value={sub}>{sub}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-gray-700 mb-1">Brand / Manufacturer</label>
                    <input
                      type="text"
                      placeholder="e.g. Kaveri / IFFCO / Bayer / Syngenta"
                      value={formData.brand}
                      onChange={(e) => setFormData({ ...formData, brand: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-gray-700 mb-1">Classification</label>
                    <select
                      value={formData.organicChemical}
                      onChange={(e) => setFormData({ ...formData, organicChemical: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
                    >
                      <option value="">Select classification</option>
                      {CLASSIFICATIONS.map((cl) => (
                        <option key={cl} value={cl}>{cl}</option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Image upload / URL */}
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">Product Image (Upload or URL)</label>
                  <div className="flex gap-2">
                    <input
                      type="url"
                      placeholder="Image URL (optional)"
                      value={formData.imageUrl}
                      onChange={(e) => setFormData({ ...formData, imageUrl: e.target.value })}
                      className="flex-1 px-3 py-1.5 border border-gray-300 rounded-lg text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
                    />
                    <label className="cursor-pointer inline-flex items-center space-x-1.5 px-3 py-1.5 bg-gray-100 hover:bg-gray-200 text-gray-700 font-semibold rounded-lg border border-gray-300 shrink-0">
                      <Upload className="w-3.5 h-3.5 text-gray-600" />
                      <span>Upload</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleImageFileChange}
                        className="hidden"
                      />
                    </label>
                  </div>
                </div>
              </div>

              {/* SECTION 2: CATEGORY-SPECIFIC SPECIFICATIONS (DYNAMIC) */}
              <div className="p-3.5 rounded-xl border space-y-3 bg-slate-50/80 border-slate-200">
                <div className="flex items-center justify-between">
                  <h4 className="font-bold text-gray-800 uppercase tracking-wider text-[11px] flex items-center space-x-1.5">
                    <span className="w-5 h-5 rounded-full bg-slate-200 text-slate-800 inline-flex items-center justify-center text-[11px] font-bold">2</span>
                    <span>Category-Specific Specifications ({formData.mainCategory})</span>
                  </h4>
                  <span className="text-[11px] font-semibold text-emerald-700">Dynamic fields</span>
                </div>

                {/* 2A: SEEDS SPECIFICATIONS */}
                {formData.mainCategory === 'Seeds' && (
                  <div className="space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block font-semibold text-gray-700 mb-1">Crop Suitability *</label>
                        <input
                          type="text"
                          required
                          placeholder="e.g. Paddy, Cotton, Chilli, Maize, Red Gram"
                          value={formData.cropSuitability}
                          onChange={(e) => setFormData({ ...formData, cropSuitability: e.target.value })}
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg text-xs bg-white focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-gray-700 mb-1">Seed Variety / Hybrid Type</label>
                        <input
                          type="text"
                          placeholder="e.g. Certified F1 Hybrid / Desi / High-Yielding (HYV)"
                          value={formData.seedVariety}
                          onChange={(e) => setFormData({ ...formData, seedVariety: e.target.value })}
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg text-xs bg-white focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block font-semibold text-gray-700 mb-1">Germination Rate (%)</label>
                        <input
                          type="text"
                          placeholder="e.g. 90% or Minimum 85%"
                          value={formData.germinationRate}
                          onChange={(e) => setFormData({ ...formData, germinationRate: e.target.value })}
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg text-xs bg-white focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-gray-700 mb-1">Crop Duration / Maturity</label>
                        <input
                          type="text"
                          placeholder="e.g. 125-135 Days"
                          value={formData.cropDuration}
                          onChange={(e) => setFormData({ ...formData, cropDuration: e.target.value })}
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg text-xs bg-white focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-gray-700 mb-1">Sowing Season</label>
                        <input
                          type="text"
                          placeholder="e.g. Kharif / Rabi / All Seasons"
                          value={formData.sowingSeason}
                          onChange={(e) => setFormData({ ...formData, sowingSeason: e.target.value })}
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg text-xs bg-white focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {/* 2B: FERTILIZERS SPECIFICATIONS */}
                {formData.mainCategory === 'Fertilizers' && (
                  <div className="space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block font-semibold text-gray-700 mb-1">N-P-K Ratio / Nutrient Composition *</label>
                        <input
                          type="text"
                          required
                          placeholder="e.g. 46-0-0 (Urea) / 18-46-0 (DAP) / 19-19-19"
                          value={formData.npkRatio}
                          onChange={(e) => setFormData({ ...formData, npkRatio: e.target.value })}
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg text-xs bg-white focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-gray-700 mb-1">Fertilizer Form / Physical State</label>
                        <select
                          value={formData.fertilizerForm}
                          onChange={(e) => setFormData({ ...formData, fertilizerForm: e.target.value })}
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg text-xs bg-white focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
                        >
                          <option value="">Select form</option>
                          <option value="Granular">Granular</option>
                          <option value="Water-Soluble Powder (100% WSP)">Water-Soluble Powder (100% WSP)</option>
                          <option value="Liquid Bio-Formulation">Liquid Bio-Formulation</option>
                          <option value="Pellet / Compost">Pellet / Compost</option>
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block font-semibold text-gray-700 mb-1">Application Method</label>
                        <input
                          type="text"
                          placeholder="e.g. Basal Soil Application, Top Dressing, Drip / Fertigation"
                          value={formData.applicationMethod}
                          onChange={(e) => setFormData({ ...formData, applicationMethod: e.target.value })}
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg text-xs bg-white focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-gray-700 mb-1">Target Soil / Crop Deficiency</label>
                        <input
                          type="text"
                          placeholder="e.g. Nitrogen replenishment, root development, yield boost"
                          value={formData.targetDeficiency}
                          onChange={(e) => setFormData({ ...formData, targetDeficiency: e.target.value })}
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg text-xs bg-white focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {/* 2C: PESTICIDES SPECIFICATIONS */}
                {formData.mainCategory === 'Pesticides' && (
                  <div className="space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block font-semibold text-gray-700 mb-1">Target Pest / Disease / Weed *</label>
                        <input
                          type="text"
                          required
                          placeholder="e.g. Stem borer, leaf folder, blast, powdery mildew"
                          value={formData.problemPestAddressed}
                          onChange={(e) => setFormData({ ...formData, problemPestAddressed: e.target.value })}
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg text-xs bg-white focus:ring-2 focus:ring-purple-500 focus:outline-hidden"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-gray-700 mb-1">Active Technical Ingredient</label>
                        <input
                          type="text"
                          placeholder="e.g. Chlorantraniliprole 18.5% SC / Mancozeb 75% WP"
                          value={formData.activeIngredient}
                          onChange={(e) => setFormData({ ...formData, activeIngredient: e.target.value })}
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg text-xs bg-white focus:ring-2 focus:ring-purple-500 focus:outline-hidden"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block font-semibold text-gray-700 mb-1">Formulation Type</label>
                        <input
                          type="text"
                          placeholder="e.g. SC, EC, WP, WG, Granules"
                          value={formData.formulationType}
                          onChange={(e) => setFormData({ ...formData, formulationType: e.target.value })}
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg text-xs bg-white focus:ring-2 focus:ring-purple-500 focus:outline-hidden"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-gray-700 mb-1">Recommended Dilution / Dosage</label>
                        <input
                          type="text"
                          placeholder="e.g. 60 ml / acre or 1.5 ml / liter"
                          value={formData.dosagePerAcre}
                          onChange={(e) => setFormData({ ...formData, dosagePerAcre: e.target.value })}
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg text-xs bg-white focus:ring-2 focus:ring-purple-500 focus:outline-hidden"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-gray-700 mb-1">Pre-Harvest Interval (PHI)</label>
                        <input
                          type="text"
                          placeholder="e.g. 7-14 Days"
                          value={formData.waitingPeriod}
                          onChange={(e) => setFormData({ ...formData, waitingPeriod: e.target.value })}
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg text-xs bg-white focus:ring-2 focus:ring-purple-500 focus:outline-hidden"
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* SECTION 3: PRICE & AVAILABILITY */}
              <div className="bg-emerald-50/70 p-3.5 rounded-xl border border-emerald-200 space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="font-bold text-emerald-900 uppercase tracking-wider text-[11px] flex items-center space-x-1.5">
                    <span className="w-5 h-5 rounded-full bg-emerald-200 text-emerald-900 inline-flex items-center justify-center text-[11px] font-bold">3</span>
                    <span>Price & Availability</span>
                  </h4>
                  <span className="text-[11px] text-emerald-800 font-semibold">Inventory Rates</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block font-semibold text-gray-700 mb-1">Selling Price (₹) *</label>
                    <input
                      type="number"
                      min="0"
                      required
                      placeholder="e.g. 1150"
                      value={formData.price}
                      onChange={(e) => setFormData({ ...formData, price: e.target.value })}
                      className="w-full px-3 py-2 bg-white border border-gray-300 rounded-lg text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-gray-700 mb-1">Unit of Sale *</label>
                    <select
                      required
                      value={formData.unit}
                      onChange={(e) => setFormData({ ...formData, unit: e.target.value })}
                      className="w-full px-3 py-2 bg-white border border-gray-300 rounded-lg text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
                    >
                      <option value="" disabled>Select unit</option>
                      {UNITS.map((u) => <option key={u} value={u}>{u}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-gray-700 mb-1">Pack Size / Net Content *</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. 25 kg bag / 500 ml"
                      value={formData.packSize}
                      onChange={(e) => setFormData({ ...formData, packSize: e.target.value })}
                      className="w-full px-3 py-2 bg-white border border-gray-300 rounded-lg text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div>
                    <label className="block font-semibold text-gray-700 mb-1">Available Quantity in Stock *</label>
                    <input
                      type="number"
                      min="0"
                      required
                      value={formData.quantityAvailable}
                      onChange={(e) => setFormData({ ...formData, quantityAvailable: e.target.value })}
                      className="w-full px-3 py-2 bg-white border border-gray-300 rounded-lg text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-gray-700 mb-1">Stock Status</label>
                    <select
                      value={formData.availabilityStatus}
                      onChange={(e) => setFormData({ ...formData, availabilityStatus: e.target.value })}
                      className="w-full px-3 py-2 bg-white border border-gray-300 rounded-lg text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
                    >
                      <option value="">Select stock status</option>
                      <option value="In Stock">In Stock (Readily Available)</option>
                      <option value="Low Stock">Low Stock</option>
                      <option value="Out of Stock">Out of Stock</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* SECTION 4: ADDITIONAL DETAILS */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="font-bold text-gray-800 uppercase tracking-wider text-[11px] flex items-center space-x-1.5">
                    <span className="w-5 h-5 rounded-full bg-gray-200 text-gray-800 inline-flex items-center justify-center text-[11px] font-bold">4</span>
                    <span>Additional Details & Instructions</span>
                  </h4>
                  <span className="text-[11px] text-gray-500">Usage & Guidelines</span>
                </div>

                <div>
                  <label className="block font-semibold text-gray-700 mb-1">Usage, Application & Safety Instructions</label>
                  <input
                    type="text"
                    placeholder="e.g. Wear safety mask while spraying. Store in a cool dry place away from children."
                    value={formData.safetyAndUsageInfo}
                    onChange={(e) => setFormData({ ...formData, safetyAndUsageInfo: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-gray-700 mb-1">Product Description / Highlights</label>
                  <textarea
                    rows={2}
                    placeholder="Provide details about seed purity, high yield, pest tolerance, or promotional offers..."
                    value={formData.description}
                    onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
                  />
                </div>
              </div>

              {/* Form Buttons */}
              <div className="flex justify-end space-x-3 pt-3 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 border border-gray-300 rounded-lg text-gray-700 font-semibold hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg font-bold shadow-xs transition-colors"
                >
                  {editingItem ? 'Save Changes' : 'Publish Product'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {showProfileModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/60 p-4 backdrop-blur-xs">
          <section
            aria-labelledby="edit-seed-vendor-profile-title"
            aria-modal="true"
            className="my-auto max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-gray-100 bg-white p-6 shadow-2xl"
            role="dialog"
          >
            <div className="mb-4 flex items-center justify-between border-b border-gray-100 pb-3">
              <div className="flex items-center gap-2">
                <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-2">
                  <Edit className="h-4 w-4 text-emerald-700" />
                </div>
                <h2 className="text-base font-bold text-gray-900" id="edit-seed-vendor-profile-title">
                  Edit Vendor Information
                </h2>
              </div>
              <button
                aria-label="Close vendor information editor"
                className="rounded p-1 text-xl font-bold text-gray-400 hover:text-gray-700"
                onClick={() => setShowProfileModal(false)}
                type="button"
              >
                ×
              </button>
            </div>

            <form className="space-y-4 text-sm" onSubmit={handleProfileSubmit}>
              {[
                ['businessName', 'Business name'],
                ['ownerName', 'Owner name'],
                ['mandal', 'Mandal'],
                ['village', 'Village / town'],
                ['tagline', 'Hero description'],
              ].map(([field, label]) => (
                <label className="block" key={field}>
                  <span className="mb-1 block text-xs font-semibold uppercase text-gray-700">{label}</span>
                  <input
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
                    onChange={(event) => setProfileForm({ ...profileForm, [field]: event.target.value })}
                    type="text"
                    value={profileForm[field] || ''}
                  />
                </label>
              ))}

              <div className="flex justify-end gap-2 border-t border-gray-100 pt-4">
                <button
                  className="rounded-lg border border-gray-300 px-4 py-2 font-semibold text-gray-700 hover:bg-gray-50"
                  onClick={() => setShowProfileModal(false)}
                  type="button"
                >
                  Cancel
                </button>
                <button
                  className="rounded-lg bg-emerald-700 px-5 py-2 font-semibold text-white hover:bg-emerald-800"
                  type="submit"
                >
                  Save Changes
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
      </div>
      </main>
      {submissionToast && (
        <div
          role={submissionToast.type === 'error' ? 'alert' : 'status'}
          aria-live={submissionToast.type === 'error' ? 'assertive' : 'polite'}
          className={`fixed bottom-6 right-6 z-[120] max-w-sm rounded-xl border px-5 py-4 text-sm font-semibold shadow-xl ${
            submissionToast.type === 'error'
              ? 'border-red-200 bg-red-50 text-red-800'
              : 'border-emerald-600 bg-emerald-900 text-white'
          }`}
        >
          {submissionToast.message}
        </div>
      )}
    </div>
  );
}

export default function ServiceProviderPage() {
  const [user, setUser] = useState(() => {
    try {
      return getCurrentUser();
    } catch (error) {
      console.error('Unable to load the agro-input vendor profile.', error);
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
    id: user?.id ? String(user.id) : (user?.mobile ? `local-${user.mobile}` : 'local-seed-vendor'),
    businessName: user?.businessName || '',
    ownerName: user?.ownerName || user?.fullName || user?.name || '',
    phone: user?.mobile || user?.phone || '',
    contactNumber: user?.mobile || user?.phone || '',
    mandal: user?.mandal || '',
    village: user?.village || '',
    address: user?.address || '',
    tagline: user?.tagline || '',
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

  return <SeedVendor user={user} vendorProfile={vendorProfile} onUpdateProfile={updateProfile} />;
}
