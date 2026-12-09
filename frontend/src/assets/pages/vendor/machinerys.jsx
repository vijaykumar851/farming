import { useEffect, useState } from "react";
import {
  buyerOrderApi,
  notificationMessageApi,
  resolveUploadedFileUrl,
  uploadFileToS3,
  vendorServiceApi,
} from "../../../services/api.js";
import { memoryStore } from "../../../services/dataStore.js";
import { getCurrentUser, initAuthSession, AUTH_CHANGE_EVENT } from "../../../services/authSession.js";
import {
  getNotificationUserKeys,
  isNotificationForUser,
  MACHINERY_VENDOR_REQUESTS_USER_ID,
} from "../../../services/notificationRecipients.js";
import {
  BadgeCheck,
  CheckCircle2,
  FileText,
  MapPin,
  Package,
  Pencil,
  Plus,
  Tractor,
  Trash2,
  X,
} from "lucide-react";
import machineryFieldImage from "../../images/Agricultural Machinery.png";

const MACHINERY_REQUESTS_KEY = "raithanna-machinery-requests";
const MACHINERY_REQUESTS_UPDATED_EVENT = "raithanna-machinery-requests-updated";
const MAX_IMAGE_SIZE = 5 * 1024 * 1024;
const MAX_STORED_IMAGE_SIZE = 600 * 1024;

const machineryTypes = [
  { name: "Tractors", image: machineryFieldImage },
  { name: "Rotavators", image: machineryFieldImage },
  { name: "Seed Drills", image: machineryFieldImage },
  { name: "Harvesters", image: machineryFieldImage },
  { name: "Ploughs", image: machineryFieldImage },
  { name: "Sprayers", image: machineryFieldImage },
  {
    name: "Drones",
    image: "https://images.unsplash.com/photo-1473968512647-3e447244af8f?auto=format&fit=crop&w=900&q=85",
  },
];

function readMachineryRequests() {
  const savedRequests = memoryStore.getItem(MACHINERY_REQUESTS_KEY);
  if (!savedRequests) return [];

  try {
    const requests = JSON.parse(savedRequests);
    if (!Array.isArray(requests)) {
      return [];
    }
    return requests;
  } catch (e) {
    return [];
  }
}

function getApiItems(response) {
  if (Array.isArray(response?.data)) return response.data;
  return Array.isArray(response) ? response : [];
}

function getVendorOrderRequests(notifications, user) {
  const statusUpdatesByRequest = new Map();

  notifications
    .filter((notification) => notification.type === "machinery-order-request-status")
    .forEach((notification) => {
      try {
        const statusUpdate = JSON.parse(notification.message || "{}");
        if (!statusUpdate.requestId || !statusUpdate.status) return;

        const updates = statusUpdatesByRequest.get(String(statusUpdate.requestId)) || [];
        updates.push({
          ...statusUpdate,
          createdAt: notification.createdAt || statusUpdate.updatedAt,
          notificationId: notification.id,
        });
        statusUpdatesByRequest.set(String(statusUpdate.requestId), updates);
      } catch (error) {
        console.warn("Could not read a machinery request status notification.", error);
      }
    });

  const vendorKeys = getNotificationUserKeys(user);
  const sortByFirstCreated = (left, right) => {
    const leftTime = Date.parse(left.createdAt || "") || 0;
    const rightTime = Date.parse(right.createdAt || "") || 0;
    return leftTime - rightTime ||
      String(left.notificationId).localeCompare(String(right.notificationId));
  };

  return notifications
    .filter((notification) => notification.type === "machinery-order-request")
    .map((notification) => {
      try {
        const request = JSON.parse(notification.message || "{}");
        if (!request.requestId) return null;

        const statusUpdates = statusUpdatesByRequest.get(String(request.requestId)) || [];
        let currentStatusUpdate;
        let acceptedStatusUpdate;
        let status;
        if (request.broadcastToMachineryVendors) {
          const firstAccepted = statusUpdates
            .filter((update) => String(update.status).toLowerCase() === "accepted")
            .sort(sortByFirstCreated)[0];
          acceptedStatusUpdate = firstAccepted;
          const completedUpdate = statusUpdates
            .filter((update) =>
              String(update.status).toLowerCase() === "completed" &&
              (!firstAccepted ||
                String(update.vendorId || "") === String(firstAccepted.vendorId || ""))
            )
            .sort(sortByFirstCreated)
            .pop();
          const ownDeclines = statusUpdates
            .filter((update) =>
              String(update.status).toLowerCase() === "rejected" &&
              vendorKeys.includes(String(update.vendorId || ""))
            )
            .sort(sortByFirstCreated);
          const ownDecline = ownDeclines[ownDeclines.length - 1];
          currentStatusUpdate = completedUpdate || firstAccepted || ownDecline;
          status = completedUpdate
            ? "Completed"
            : firstAccepted
              ? "Accepted"
              : ownDecline
                ? "Rejected"
                : request.status || "Pending";
        } else {
          const sortedStatusUpdates = [...statusUpdates].sort(sortByFirstCreated);
          currentStatusUpdate = sortedStatusUpdates[sortedStatusUpdates.length - 1];
          status = currentStatusUpdate?.status || request.status || "Pending";
        }

        return {
          ...request,
          id: request.requestId,
          notificationId: notification.id,
          requestSource: "notification",
          requestedAt: request.createdAt || notification.createdAt,
          status,
          acceptedByName:
            request.broadcastToMachineryVendors && ["Accepted", "Completed"].includes(status)
              ? acceptedStatusUpdate?.vendorName || "Machinery vendor"
              : "",
          acceptedById:
            request.broadcastToMachineryVendors && ["Accepted", "Completed"].includes(status)
              ? String(acceptedStatusUpdate?.vendorId || "")
              : "",
          acceptedAt:
            request.broadcastToMachineryVendors && ["Accepted", "Completed"].includes(status)
              ? acceptedStatusUpdate?.createdAt || acceptedStatusUpdate?.updatedAt
              : "",
          acceptedVendorLocation:
            request.broadcastToMachineryVendors && ["Accepted", "Completed"].includes(status)
              ? acceptedStatusUpdate?.vendorLocation || ""
              : "",
        };
      } catch (error) {
        console.warn("Could not read a machinery order request notification.", error);
        return null;
      }
    })
    .filter(Boolean);
}

function deduplicateMachineryRequests(requests) {
  const statusRank = {
    pending: 0,
    rejected: 0,
    accepted: 1,
    completed: 2,
  };
  const requestsBySource = new Map();
  const uniqueRequests = [];

  requests.forEach((request) => {
    const sourceRequestId = request.requestSource === "notification"
      ? String(request.sourceRequestId || "")
      : "";
    if (!sourceRequestId) {
      uniqueRequests.push(request);
      return;
    }

    const existingIndex = requestsBySource.get(sourceRequestId);
    if (existingIndex === undefined) {
      requestsBySource.set(sourceRequestId, uniqueRequests.length);
      uniqueRequests.push(request);
      return;
    }

    const existing = uniqueRequests[existingIndex];
    const existingRank = statusRank[String(existing.status || "Pending").toLowerCase()] ?? 0;
    const requestRank = statusRank[String(request.status || "Pending").toLowerCase()] ?? 0;
    const mostAdvanced = requestRank > existingRank ? request : existing;
    const broadcastRequest = request.broadcastToMachineryVendors
      ? request
      : existing.broadcastToMachineryVendors
        ? existing
        : mostAdvanced;

    uniqueRequests[existingIndex] = {
      ...existing,
      ...request,
      ...broadcastRequest,
      status: mostAdvanced.status,
      acceptedByName: mostAdvanced.acceptedByName || existing.acceptedByName || request.acceptedByName,
      acceptedById: mostAdvanced.acceptedById || existing.acceptedById || request.acceptedById,
      acceptedVendorLocation:
        mostAdvanced.acceptedVendorLocation ||
        existing.acceptedVendorLocation ||
        request.acceptedVendorLocation,
    };
  });

  return uniqueRequests;
}

function StatCard({ title, value, subtitle, icon: Icon }) {
  return (
    <article className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-gray-500">{title}</p>
          <p className="mt-1 text-xl font-bold text-gray-900">{value}</p>
        </div>
        <Icon className="h-5 w-5 text-emerald-600" />
      </div>
      <p className="mt-2 text-xs text-gray-500">{subtitle}</p>
    </article>
  );
}

function EmptyState({ icon: Icon, title, description, action }) {
  return (
    <div className="rounded-2xl border border-gray-100 bg-white p-12 text-center shadow-sm max-sm:p-8">
      <div className="mx-auto mb-3 flex h-16 w-16 items-center justify-center rounded-2xl border border-emerald-200 bg-emerald-50">
        <Icon className="h-8 w-8 text-emerald-700" />
      </div>
      <h3 className="text-base font-bold text-gray-900">{title}</h3>
      <p className="mx-auto mt-1 max-w-md text-sm text-gray-500">{description}</p>
      {action}
    </div>
  );
}

function formatAvailabilityTime(value) {
  if (!value) return "";

  const [hours, minutes = "0"] = value.split(":");
  const hourNumber = Number(hours);
  if (Number.isNaN(hourNumber)) return value;

  const date = new Date();
  date.setHours(hourNumber, Number(minutes), 0, 0);
  return new Intl.DateTimeFormat("en-IN", {
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

export function MachineryCard({ listing, selected = false, onSelectionChange, onEdit, onDelete, footer, showStatus = true, showVendorInfo = true }) {
  return (
    <article className="flex h-full flex-col overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm transition-shadow hover:shadow-md">
      <div className="relative h-44 bg-slate-100">
        {listing.imageUrl && (
          <img
            className="h-full w-full object-cover"
            src={resolveUploadedFileUrl(listing.imageUrl)}
            alt={listing.machineName}
            onError={(event) => {
              event.currentTarget.hidden = true;
            }}
          />
        )}
        <span className="absolute left-3 top-3 rounded-full bg-white/95 px-2.5 py-1 text-xs font-bold text-emerald-900 shadow-sm">
          {listing.category}
        </span>
        {onSelectionChange && listing.status !== "Submitted" && (
          <label className="absolute right-3 top-3 flex cursor-pointer items-center justify-center rounded-md bg-white/95 p-2 shadow-sm">
            <input
              aria-label={`Select ${listing.machineName}`}
              checked={selected}
              className="h-4 w-4 accent-emerald-700"
              onChange={(event) => onSelectionChange(listing.id, event.target.checked)}
              type="checkbox"
            />
          </label>
        )}
      </div>
      <div className="flex grow flex-col gap-3 p-4">
        <div>
          <h3 className="text-base font-bold leading-snug text-gray-900">{listing.machineName}</h3>
          {(showVendorInfo || listing.machineVariant) && (
            <p className="mt-1 text-sm text-gray-600">
              {showVendorInfo ? listing.company : ''}
              {listing.machineVariant && `${showVendorInfo && listing.company ? ' · ' : ''}${listing.machineVariant}`}
            </p>
          )}
        </div>
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 rounded-xl border border-emerald-100 bg-emerald-50/70 p-3">
          <div className="col-span-2 min-w-0">
            <span className="block text-xs text-gray-500">Price</span>
            <span className="text-base font-extrabold text-emerald-900">
              ₹{Number(listing.price).toLocaleString("en-IN")}
              <span className="ml-1 text-xs font-medium text-gray-600">
                / {String(listing.priceUnit || "Day").toLowerCase()}
              </span>
            </span>
          </div>
          {showStatus && (
            <p className="whitespace-nowrap text-xs font-semibold text-gray-500">
              Status: <span className={listing.status === "Submitted" ? "text-emerald-700" : "text-amber-700"}>
                {listing.status || "Draft"}
              </span>
            </p>
          )}
          <span className="justify-self-end whitespace-nowrap rounded-md border border-emerald-200 bg-white px-2 py-1 text-xs font-semibold text-emerald-800">
            {listing.condition}
          </span>
        </div>
        <div className="space-y-1 text-xs text-gray-600">
          <p><span className="font-semibold">Location:</span> {listing.location}</p>
          <p><span className="font-semibold">Years used:</span> {listing.yearsUsed}</p>
          {(listing.availableFrom || listing.availableTo) && (
            <p>
              <span className="font-semibold">Available:</span>{" "}
              {listing.availableFrom && listing.availableTo
                ? `${formatAvailabilityTime(listing.availableFrom)} - ${formatAvailabilityTime(listing.availableTo)}`
                : listing.availableFrom
                  ? `From ${formatAvailabilityTime(listing.availableFrom)}`
                  : `Until ${formatAvailabilityTime(listing.availableTo)}`}
            </p>
          )}
        </div>
        {listing.description && (
          <p className="line-clamp-3 rounded-lg border border-gray-100 bg-gray-50 p-2.5 text-xs text-gray-600">
            {listing.description}
          </p>
        )}
        {footer}
        {listing.status !== "Submitted" && (
          <div className="flex gap-2">
            {onEdit && (
              <button
                className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg border border-gray-300 px-3 text-xs font-semibold text-gray-700 transition hover:bg-gray-50"
                onClick={() => onEdit(listing)}
                type="button"
              >
                <Pencil className="h-3.5 w-3.5" />
                Edit
              </button>
            )}
            {onDelete && (
              <button
                className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg border border-red-200 px-3 text-xs font-semibold text-red-700 transition hover:bg-red-50"
                onClick={() => onDelete(listing)}
                type="button"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete
              </button>
            )}
          </div>
        )}
      </div>
    </article>
  );
}

export default function Machinery() {
  const [user, setUser] = useState(() => {
    try {
      return getCurrentUser();
    } catch (error) {
      console.error("Unable to load the machinery vendor profile.", error);
      return null;
    }
  });
  const [activeTab, setActiveTab] = useState("listings");
  const [listings, setListings] = useState([]);
  const [selectedListingIds, setSelectedListingIds] = useState([]);
  const [requests, setRequests] = useState([]);
  const [requestError, setRequestError] = useState("");
  const [listingActionError, setListingActionError] = useState("");
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingListing, setEditingListing] = useState(null);
  const [selectedType, setSelectedType] = useState("");
  const [imagePreview, setImagePreview] = useState("");
  const [imageError, setImageError] = useState("");
  const [formError, setFormError] = useState("");
  const [toastMessage, setToastMessage] = useState("");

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

  const fetchMachineryListings = async () => {
    try {
      const vid = user?.id ? String(user.id) : (user?.mobile ? `local-${user.mobile}` : '');
      const vphone = user?.mobile || '';
      const res = await vendorServiceApi.getMyServices(vid, vphone, 'MACHINERY');
      const items = res?.data || (Array.isArray(res) ? res : []);
      if (Array.isArray(items)) {
        const mapped = items.map((s) => {
          let extra = {};
          try {
            if (s.extraDataJson) extra = JSON.parse(s.extraDataJson);
          } catch (e) {}
          return {
            ...extra,
            ...s,
            id: s.id,
            category: s.category || extra.category || 'Tractors',
            machineName: s.serviceName || s.title || extra.machineName || 'Machinery',
            company: s.company || extra.company || s.vendorName || '',
            machineVariant: extra.machineVariant || '',
            location: s.location || extra.location || '',
            price: s.price ?? s.rate ?? extra.price ?? 0,
            priceUnit: s.priceUnit || s.unit || extra.priceUnit || extra.unit || 'Day',
            yearsUsed: extra.yearsUsed || '',
            availableFrom: extra.availableFrom || '',
            availableTo: extra.availableTo || '',
            condition: extra.condition || 'Used',
            description: s.description || extra.description || '',
            imageUrl: s.imageUrl || extra.imageUrl || '',
            status: s.status || extra.status || 'Draft',
          };
        });
        setListings(mapped);
      }
    } catch (err) {
      console.warn('Error fetching machinery services from database:', err.message);
    }
  };

  useEffect(() => {
    fetchMachineryListings();
  }, [user]);

  useEffect(() => {
    let active = true;
    const refreshRequests = async () => {
      let legacyRequests = readMachineryRequests().filter(
        (request) => request.requestSource !== "notification"
      );

      try {
        const res = await vendorServiceApi.getMachineryRequests();
        const items = getApiItems(res);
        if (items.length > 0) legacyRequests = items;
      } catch (error) {
        console.warn("Backend machinery requests fetch notice:", error);
      }

      let orderRequests = [];
      let notificationError = "";
      const notificationKeys = getNotificationUserKeys(user);

      try {
        const responses = await Promise.all([
          ...notificationKeys.map((key) =>
            notificationMessageApi.getNotifications(key, user?.role || "Vendor")
          ),
          notificationMessageApi.getNotifications(
            MACHINERY_VENDOR_REQUESTS_USER_ID,
            "Vendor",
          ),
        ]);
        const notificationsById = new Map();
        responses.flatMap(getApiItems).forEach((notification) => {
          const isSharedMachineryNotification =
            String(notification?.userId) === MACHINERY_VENDOR_REQUESTS_USER_ID &&
            ["machinery-order-request", "machinery-order-request-status"].includes(
              notification?.type,
            );
          if (
            notification?.id &&
            (isNotificationForUser(notification, user) || isSharedMachineryNotification)
          ) {
            notificationsById.set(String(notification.id), notification);
          }
        });
        orderRequests = getVendorOrderRequests(
          [...notificationsById.values()],
          user,
        );
      } catch (error) {
        console.error("Could not load vendor-specific order requests.", error);
        notificationError = "Vendor order requests could not be loaded. Please refresh and try again.";
      }

      const requestsById = new Map();
      [...orderRequests, ...legacyRequests].forEach((request) => {
        if (request?.id != null) requestsById.set(String(request.id), request);
      });
      const combinedRequests = deduplicateMachineryRequests([...requestsById.values()]);

      if (active) {
        setRequests(combinedRequests);
        setRequestError(notificationError);
        memoryStore.setItem(MACHINERY_REQUESTS_KEY, JSON.stringify(combinedRequests));
      }
    };

    refreshRequests();
    window.addEventListener(MACHINERY_REQUESTS_UPDATED_EVENT, refreshRequests);
    const refreshInterval = window.setInterval(refreshRequests, 5000);
    return () => {
      active = false;
      window.clearInterval(refreshInterval);
      window.removeEventListener(MACHINERY_REQUESTS_UPDATED_EVENT, refreshRequests);
    };
  }, [user?.id, user?.mobile, user?.phone, user?.role]);

  function openAddModal() {
    setEditingListing(null);
    setSelectedType("");
    setImagePreview("");
    setImageError("");
    setFormError("");
    setShowAddModal(true);
  }

  function openEditModal(listing) {
    if (listing.status === "Submitted") return;
    setEditingListing(listing);
    setSelectedType(listing.category || "");
    setImagePreview(listing.imageUrl || "");
    setImageError("");
    setFormError("");
    setShowAddModal(true);
  }

  function closeAddModal() {
    setShowAddModal(false);
    setEditingListing(null);
    setSelectedType("");
    setImagePreview("");
    setImageError("");
    setFormError("");
  }

  async function handleImageChange(event) {
    const file = event.target.files?.[0];
    setImagePreview("");
    setImageError("");
    setFormError("");

    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setImageError("Choose an image file for the machine photo.");
      event.target.value = "";
      return;
    }
    if (file.size > MAX_IMAGE_SIZE) {
      setImageError("Choose an image that is 5 MB or smaller.");
      event.target.value = "";
      return;
    }

    try {
      const url = await uploadFileToS3(file);
      setImagePreview(resolveUploadedFileUrl(url));
    } catch (err) {
      console.error("Unable to upload the machinery image to S3.", err);
      setImageError("Unable to upload the machine image. Please try again.");
    }
  }

  async function handleAddListing(event) {
    event.preventDefault();
    if (editingListing?.status === "Submitted") {
      setFormError("Submitted machinery listings cannot be edited.");
      return;
    }
    if (!imagePreview) {
      setImageError("A machine image is required.");
      return;
    }
    const form = event.currentTarget;
    const formData = new FormData(form);
    const vid = user?.id ? String(user.id) : (user?.mobile ? `local-${user.mobile}` : 'local-machinery-vendor');
    const vphone = user?.mobile || '';
    const vname = user?.fullName || user?.name || formData.get("company")?.toString().trim() || 'Machinery Vendor';

    const listing = {
      category: formData.get("category")?.toString() || "",
      machineName: formData.get("machineName")?.toString().trim() || "",
      company: formData.get("company")?.toString().trim() || "",
      machineVariant: formData.get("machineVariant")?.toString() || "",
      location: formData.get("location")?.toString().trim() || "",
      price: formData.get("price")?.toString() || "",
      priceUnit: formData.get("priceUnit")?.toString() || "Day",
      yearsUsed: formData.get("yearsUsed")?.toString() || "",
      availableFrom: formData.get("availableFrom")?.toString() || "",
      availableTo: formData.get("availableTo")?.toString() || "",
      condition: formData.get("condition")?.toString() || "",
      description: formData.get("description")?.toString().trim() || "",
      imageUrl: imagePreview,
      status: editingListing?.status || "Draft",
      createdAt: editingListing?.createdAt || new Date().toISOString(),
    };

    const backendPayload = {
      ...listing,
      serviceType: 'MACHINERY',
      title: listing.machineName,
      serviceName: listing.machineName,
      category: listing.category,
      price: Number(listing.price || 0),
      rate: Number(listing.price || 0),
      unit: listing.priceUnit,
      priceUnit: listing.priceUnit,
      imageUrl: listing.imageUrl,
      description: listing.description,
      location: listing.location,
      company: listing.company,
      vendorId: vid,
      vendorPhone: vphone,
      contactNumber: vphone,
      vendorName: vname,
      status: 'Draft',
      extraDataJson: JSON.stringify(listing),
    };

    if (editingListing) {
      if (!String(editingListing.id).startsWith("machine-")) {
        try {
          await vendorServiceApi.updateService(editingListing.id, backendPayload);
        } catch (error) {
          console.error("Unable to update the machinery listing.", error);
          setFormError("Could not save changes. Please try again.");
          return;
        }
      }

      setListings((current) => current.map((item) => (
        item.id === editingListing.id ? { ...item, ...listing } : item
      )));
      setToastMessage(`${listing.machineName} changes were saved.`);
    } else {
      let createdListing = { ...listing, id: `machine-${Date.now()}` };
      try {
        const res = await vendorServiceApi.createService(backendPayload);
        if (res?.data) {
          createdListing = {
            ...listing,
            ...res.data,
            id: res.data.id,
            imageUrl: res.data.imageUrl || listing.imageUrl,
          };
        }
      } catch (err) {
        console.warn("Error creating machinery listing in database:", err.message);
      }

      setListings((current) => [...current, createdListing]);
      setToastMessage(`${listing.machineName} was added to My Machinery Listings.`);
    }

    setSelectedListingIds([]);
    setActiveTab("listings");
    setShowAddModal(false);
    setEditingListing(null);
    setSelectedType("");
    setImagePreview("");
    setImageError("");
    setFormError("");
    form.reset();
    window.setTimeout(() => setToastMessage(""), 3500);
  }

  function toggleListingSelection(listingId, isSelected) {
    setSelectedListingIds((current) => (
      isSelected
        ? [...new Set([...current, listingId])]
        : current.filter((id) => id !== listingId)
    ));
  }

  async function deleteDraftListing(listing) {
    if (listing.status === "Submitted") return;
    if (!window.confirm(`Delete ${listing.machineName}? This cannot be undone.`)) return;

    setListingActionError("");
    if (!String(listing.id).startsWith("machine-")) {
      try {
        await vendorServiceApi.deleteService(listing.id);
      } catch (error) {
        console.error("Unable to delete the machinery listing.", error);
        setListingActionError("Could not delete this machinery listing. Please try again.");
        return;
      }
    }

    setListings((current) => current.filter((item) => item.id !== listing.id));
    setSelectedListingIds((current) => current.filter((id) => id !== listing.id));
    setToastMessage(`${listing.machineName} was deleted.`);
    window.setTimeout(() => setToastMessage(""), 3500);
  }

  function toggleSelectAllListings() {
    setSelectedListingIds((current) => (
      current.length === draftMachines
        ? []
        : listings.filter((listing) => listing.status !== "Submitted").map((listing) => listing.id)
    ));
  }

  async function submitSelectedListings() {
    const selectedListings = listings.filter(
      (listing) => selectedListingIds.includes(listing.id) && listing.status !== "Submitted"
    );
    if (selectedListings.length === 0) return;

    try {
      for (const item of selectedListings) {
        await vendorServiceApi.updateService(item.id, {
          ...item,
          status: "Submitted",
          extraDataJson: JSON.stringify({ ...item, status: "Submitted" })
        });
      }
    } catch (err) {
      console.warn("Error updating machinery listing status in database:", err.message);
    }

    setListings((current) => current.map((listing) => (
      selectedListingIds.includes(listing.id)
        ? { ...listing, status: "Submitted" }
        : listing
    )));
    setSelectedListingIds([]);
    setActiveTab("listings");
    setToastMessage(
      `${selectedListings.length} machine${selectedListings.length === 1 ? "" : "s"} marked as submitted.`
    );
    window.setTimeout(() => setToastMessage(""), 3500);
  }

  async function updateRequestStatus(requestId, status) {
    const request = requests.find((item) => String(item.id) === String(requestId));

    if (request?.requestSource === "notification") {
      const buyerId = String(
        request.buyerNotificationId || request.buyerPhone || request.buyerId || request.farmerPhone || ""
      );
      const vendorRecipientId = String(request.vendorRecipientId || user?.id || user?.mobile || "");
      if (!buyerId || !vendorRecipientId) {
        setRequestError("The farmer or vendor account could not be identified for this request.");
        return;
      }

      const vendorId = String(user?.id || user?.mobile || user?.phone || "");
      const vendorName =
        user?.businessName || user?.companyName || user?.fullName || user?.name || "Machinery vendor";
      const vendorLocation = [
        user?.village,
        user?.mandal,
        user?.district,
        user?.location,
      ].filter(Boolean).join(", ");
      if (request.broadcastToMachineryVendors && !vendorId) {
        setRequestError("Your vendor account ID could not be identified for this response.");
        return;
      }

      if (request.broadcastToMachineryVendors && status === "Accepted") {
        try {
          const response = await notificationMessageApi.getNotifications(
            MACHINERY_VENDOR_REQUESTS_USER_ID,
            "Vendor",
          );
          const currentRequests = getVendorOrderRequests(getApiItems(response), user);
          const currentRequest = currentRequests.find(
            (item) => String(item.id) === String(requestId),
          );
          if (currentRequest?.status === "Accepted") {
            setRequests((current) => current.map((item) => (
              String(item.id) === String(requestId) ? currentRequest : item
            )));
            setRequestError(
              `This request was already accepted by ${currentRequest.acceptedByName || "another machinery vendor"}.`,
            );
            return;
          }
        } catch (error) {
          console.error("Could not verify whether another machinery vendor accepted first.", error);
          setRequestError("Could not verify request availability. Please try again.");
          return;
        }
      }

      const updatedAt = new Date().toISOString();
      const statusUpdate = {
        requestId: request.requestId || request.id,
        sourceRequestId: request.sourceRequestId || "",
        status,
        productName: request.productName || request.machineName,
        machineName: request.machineName || request.productName,
        vendorName,
        vendorId,
        vendorLocation,
        updatedAt,
      };

      try {
        await notificationMessageApi.createNotification({
          userId: request.broadcastToMachineryVendors
            ? MACHINERY_VENDOR_REQUESTS_USER_ID
            : vendorRecipientId,
          userRole: request.broadcastToMachineryVendors
            ? "Vendor"
            : user?.role || "Vendor",
          title: `Order request ${status.toLowerCase()}`,
          message: JSON.stringify(statusUpdate),
          type: "machinery-order-request-status",
          isRead: false,
        });
      } catch (error) {
        console.error("Could not save the machinery request status.", error);
        setRequestError("The request status could not be saved. Please try again.");
        return;
      }

      if (request.broadcastToMachineryVendors && status === "Rejected") {
        const updatedRequests = requests.map((item) => (
          String(item.id) === String(requestId) ? { ...item, status: "Rejected" } : item
        ));
        setRequests(updatedRequests);
        memoryStore.setItem(MACHINERY_REQUESTS_KEY, JSON.stringify(updatedRequests));
        setRequestError("");
        return;
      }

      let acceptedRequest = null;
      if (request.broadcastToMachineryVendors && status === "Accepted") {
        try {
          await new Promise((resolve) => window.setTimeout(resolve, 200));
          const response = await notificationMessageApi.getNotifications(
            MACHINERY_VENDOR_REQUESTS_USER_ID,
            "Vendor",
          );
          acceptedRequest = getVendorOrderRequests(getApiItems(response), user).find(
            (item) => String(item.id) === String(requestId),
          );
        } catch (error) {
          console.error("Could not verify the first machinery vendor response.", error);
          setRequestError("The acceptance was saved, but the winning response could not be verified yet.");
          return;
        }

        if (
          acceptedRequest?.status !== "Accepted" ||
          acceptedRequest.acceptedById !== vendorId
        ) {
          if (acceptedRequest) {
            setRequests((current) => current.map((item) => (
              String(item.id) === String(requestId) ? acceptedRequest : item
            )));
          }
          setRequestError(
            `This request was accepted first by ${acceptedRequest?.acceptedByName || "another machinery vendor"}.`,
          );
          return;
        }
      }

      const updatedRequests = requests.map((item) => (
        String(item.id) === String(requestId)
          ? {
              ...item,
              status,
              acceptedByName: acceptedRequest?.acceptedByName || vendorName,
              acceptedById: acceptedRequest?.acceptedById || vendorId,
            }
          : item
      ));
      setRequests(updatedRequests);
      memoryStore.setItem(MACHINERY_REQUESTS_KEY, JSON.stringify(updatedRequests));

      const responseVerb = status.toLowerCase() === "rejected" ? "declined" : status.toLowerCase();
      try {
        await notificationMessageApi.createNotification({
          userId: buyerId,
          userRole: request.buyerRole || "Farmer",
          title: `Your order request was ${responseVerb}`,
          message: `${statusUpdate.vendorName} ${responseVerb} your request for ${statusUpdate.productName || "machinery"}.`,
          type: "machinery-order-response",
          isRead: false,
        });
        window.dispatchEvent(new Event("raithanna-notifications-updated"));
      } catch (error) {
        console.error("The request status was saved, but the farmer could not be notified.", error);
        setRequestError("The request status was saved, but the farmer notification could not be sent.");
        return;
      }

      if (request.orderId) {
        try {
          await buyerOrderApi.updateOrderStatus(request.orderId, status);
        } catch (error) {
          console.warn("The request was updated, but the order record could not be synchronized.", error);
        }
      }
      setRequestError("");
      return;
    }

    try {
      const allRequests = readMachineryRequests();
      const requestIndex = allRequests.findIndex((item) => String(item.id) === String(requestId));
      if (requestIndex === -1) {
        throw new Error("Machinery request was not found.");
      }

      await vendorServiceApi.updateMachineryRequestStatus(requestId, status);
      allRequests[requestIndex] = { ...allRequests[requestIndex], status };
      memoryStore.setItem(MACHINERY_REQUESTS_KEY, JSON.stringify(allRequests));
      setRequests(allRequests);
      setRequestError("");
      window.dispatchEvent(new Event(MACHINERY_REQUESTS_UPDATED_EVENT));

      const farmerId = String(
        request.buyerPhone || request.farmerPhone || request.buyerId || request.farmerId || ""
      );
      if (!farmerId) {
        setRequestError("The request status was updated, but the farmer could not be identified for notification.");
        return;
      }

      const responseVerb = status.toLowerCase() === "rejected" ? "declined" : status.toLowerCase();
      const productName = request.machineName || request.requiredMachine || request.category || "machinery";
      const vendorName = user?.businessName || user?.companyName || user?.fullName || "The vendor";
      try {
        await notificationMessageApi.createNotification({
          userId: farmerId,
          userRole: request.buyerRole || "Farmer",
          title: `Your order request was ${responseVerb}`,
          message: `${vendorName} ${responseVerb} your request for ${productName}.`,
          type: "machinery-order-response",
          isRead: false,
        });
        window.dispatchEvent(new Event("raithanna-notifications-updated"));
      } catch (error) {
        console.error("The request status was updated, but the farmer could not be notified.", error);
        setRequestError("The request status was updated, but the farmer notification could not be sent.");
      }
    } catch (error) {
      console.error("Unable to update the machinery request.", error);
      setRequestError("The request status could not be updated. Please try again.");
    }
  }

  const companyName = user?.businessName || user?.companyName || "Company name not set";
  const ownerName = user?.fullName || user?.name || "Name not provided";
  const vendorLocation = user?.mandal || user?.village || "Location not provided";
  const draftMachines = listings.filter((listing) => listing.status !== "Submitted").length;
  const completedRequests = requests.filter(
    (request) => String(request.status || "").toLowerCase() === "completed"
  ).length;
  const pendingRequests = requests.filter(
    (request) => String(request.status || "Pending").toLowerCase() === "pending"
  ).length;

  return (
    <div className="flex min-h-screen flex-col justify-between bg-slate-50 font-sans text-gray-800">
      <main className="mx-auto w-full max-w-7xl grow space-y-8 px-4 py-8 sm:px-6 lg:px-8">
        <section className="rounded-3xl border border-gray-200/80 bg-white p-6 shadow-sm sm:p-10">
          <div className="grid grid-cols-1 items-center gap-6 lg:grid-cols-12 lg:gap-4">
            <div className="space-y-5 lg:col-span-6">
              <span className="block max-w-full break-words text-sm font-bold tracking-wide text-emerald-700 sm:text-base">
                {companyName}
              </span>
              <h1 className="text-3xl font-extrabold leading-tight tracking-tight text-gray-900 sm:text-4xl lg:text-5xl">
                Agricultural Machinery Provider
              </h1>
              <p className="text-sm leading-relaxed text-gray-600 sm:text-base">
                Owner: <span className="font-semibold text-gray-900">{ownerName}</span>
                {" • Operating in "}
                <span className="font-semibold text-gray-900">{vendorLocation}</span>
                {" and serving local farmers."}
              </p>
              <div className="grid grid-cols-2 gap-2 pt-1 sm:grid-cols-4">
                <div className="flex items-center gap-2 rounded-xl border border-emerald-100 bg-emerald-50/70 px-3 py-2 text-xs font-semibold text-emerald-900">
                  <MapPin className="h-4 w-4 shrink-0 text-emerald-600" />
                  <span className="truncate">{vendorLocation}</span>
                </div>
                <div className="flex items-center gap-2 rounded-xl border border-emerald-100 bg-emerald-50/70 px-3 py-2 text-xs font-semibold text-emerald-900">
                  <Package className="h-4 w-4 shrink-0 text-emerald-600" />
                  <span className="truncate">{listings.length} Machine Listings</span>
                </div>
                <div className="flex items-center gap-2 rounded-xl border border-emerald-100 bg-emerald-50/70 px-3 py-2 text-xs font-semibold text-emerald-900">
                  <BadgeCheck className="h-4 w-4 shrink-0 text-emerald-600" />
                  <span className="truncate">{requests.length} Farmer Requests</span>
                </div>
                <div className="flex items-center gap-2 rounded-xl border border-emerald-100 bg-emerald-50/70 px-3 py-2 text-xs font-semibold text-emerald-900">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                  <span className="truncate">Ready for Farmers</span>
                </div>
              </div>
            </div>
            <div className="hidden lg:col-span-1 lg:block" aria-hidden="true" />
            <div className="relative h-64 overflow-hidden rounded-2xl border border-gray-100 shadow-lg sm:h-72 sm:rounded-3xl lg:col-span-5">
              <img
                src={machineryFieldImage}
                alt="Agricultural tractor working in a field"
                className="h-full w-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-emerald-950/75 via-transparent to-transparent" />
              <div className="absolute bottom-4 left-4 right-4 text-white">
                <span className="rounded-md border border-white/30 bg-white/20 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider backdrop-blur-sm">
                  Agricultural Machinery
                </span>
                <p className="mt-2 text-xs font-semibold text-emerald-100">
                  Equipment for farmers in {vendorLocation}
                </p>
              </div>
            </div>
          </div>
        </section>

        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            <StatCard title="Machine Listings" value={listings.length} subtitle="All added equipment" icon={Tractor} />
            <StatCard title="Ready to Submit" value={draftMachines} subtitle="Select and submit machines" icon={Package} />
            <StatCard title="Farmer Requests" value={requests.length} subtitle="Incoming enquiries" icon={FileText} />
            <StatCard title="Completed Requests" value={completedRequests} subtitle="Completed machinery requests" icon={CheckCircle2} />
          </div>

          <div className="flex flex-col items-start justify-between gap-3 border-b border-gray-200 pb-3 sm:flex-row sm:items-center">
            <div className="flex flex-wrap gap-2">
              <button
                className={`flex items-center rounded-lg px-4 py-2 text-sm font-bold transition-all ${
                  activeTab === "listings"
                    ? "bg-emerald-800 text-white shadow-sm"
                    : "border border-gray-200 bg-white text-gray-700 hover:bg-gray-100"
                }`}
                type="button"
                onClick={() => setActiveTab("listings")}
                aria-pressed={activeTab === "listings"}
              >
                <Tractor className="mr-2 h-4 w-4 text-emerald-400" />
                My Machinery Listings ({listings.length})
              </button>
              <button
                className={`flex items-center rounded-lg px-4 py-2 text-sm font-bold transition-all ${
                  activeTab === "requests"
                    ? "bg-emerald-800 text-white shadow-sm"
                    : "border border-gray-200 bg-white text-gray-700 hover:bg-gray-100"
                }`}
                type="button"
                onClick={() => setActiveTab("requests")}
                aria-pressed={activeTab === "requests"}
              >
                <FileText className="mr-2 h-4 w-4 text-emerald-400" />
                Farmer Requests ({requests.length})
                {pendingRequests > 0 && (
                  <span className="ml-2 rounded-full bg-amber-400 px-2 py-0.5 text-xs font-bold text-amber-950">
                    {pendingRequests} new
                  </span>
                )}
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              {activeTab === "listings" && draftMachines > 0 && (
                <button
                  className="flex items-center rounded-lg bg-emerald-800 px-4 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-emerald-900 disabled:cursor-not-allowed disabled:opacity-50"
                  type="button"
                  onClick={submitSelectedListings}
                  disabled={!selectedListingIds.some((id) => listings.some((listing) => listing.id === id && listing.status !== "Submitted"))}
                >
                  <CheckCircle2 className="mr-1.5 h-4 w-4" />
                  Submit selected ({selectedListingIds.length})
                </button>
              )}
              {activeTab !== "requests" && (
                <button
                  className="flex items-center rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-emerald-800"
                  type="button"
                  onClick={openAddModal}
                >
                  <Plus className="mr-1.5 h-4 w-4" />
                  Add Machinery
                </button>
              )}
            </div>
          </div>

          {activeTab === "listings" && (
            listings.length === 0 ? (
              <EmptyState
                icon={Tractor}
                title="No Machinery Listed"
                description="Add agricultural equipment with its details and photo so farmers can find your machines."
                action={
                  <button
                    className="mt-4 inline-flex items-center rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800"
                    type="button"
                    onClick={openAddModal}
                  >
                    <Plus className="mr-1.5 h-4 w-4" />
                    Add First Machine
                  </button>
                }
              />
            ) : (
              <section className="space-y-4">
                {listingActionError && (
                  <p className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700" role="alert">
                    {listingActionError}
                  </p>
                )}
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-xl font-extrabold text-gray-900">
                      My Machinery Listings ({listings.length})
                    </h2>
                    <p className="mt-1 text-sm text-gray-500">
                      Select machines that are ready, then submit them.
                    </p>
                  </div>
                  {draftMachines > 0 && (
                    <button
                      className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50"
                      type="button"
                      onClick={toggleSelectAllListings}
                    >
                      {selectedListingIds.length === draftMachines ? "Clear selection" : "Select all"}
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
                  {listings.map((listing) => (
                    <MachineryCard
                      key={listing.id}
                      listing={listing}
                      selected={selectedListingIds.includes(listing.id)}
                      onSelectionChange={toggleListingSelection}
                      onEdit={openEditModal}
                      onDelete={deleteDraftListing}
                    />
                  ))}
                </div>
              </section>
            )
          )}

          {activeTab === "requests" && (
            <section className="space-y-4">
              {requestError && (
                <p className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700" role="alert">
                  {requestError}
                </p>
              )}
              {requests.length === 0 ? (
                <EmptyState
                  icon={FileText}
                  title="No Farmer Requests Yet"
                  description="Farmer enquiries for your agricultural machinery will appear here."
                />
              ) : (
                <div className="space-y-3">
                  {requests.map((request) => (
                    <article className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm" key={request.id}>
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <h3 className="font-semibold text-gray-900">
                            {request.farmerName || "Farmer request"}
                          </h3>
                          <p className="mt-1 text-sm text-gray-600">
                            {request.machineName || request.requiredMachine || request.category || "Agricultural machinery"}
                          </p>
                          {request.cropName && (
                            <p className="mt-1 text-sm text-gray-600">
                              Crop: {request.cropName}
                            </p>
                          )}
                          {request.description && <p className="mt-1 text-sm text-gray-600">{request.description}</p>}
                          {(request.quantity || request.date) && (
                            <p className="mt-1 text-xs text-gray-500">
                              {request.quantity ? `Quantity: ${request.quantity} ${request.unit || "unit"}` : ""}
                              {request.date && ` · Needed by ${request.date}`}
                            </p>
                          )}
                          <p className="mt-1 text-xs text-gray-500">
                            {request.location || request.village || "Location not provided"}
                            {request.requestedAt && ` · ${new Date(request.requestedAt).toLocaleDateString()}`}
                          </p>
                          {request.acceptedByName && (
                            <p className="mt-2 text-xs font-semibold text-emerald-700">
                              Accepted first by {request.acceptedByName}
                              {request.acceptedVendorLocation ? ` · ${request.acceptedVendorLocation}` : ""}
                            </p>
                          )}
                        </div>
                        <div className="flex items-center gap-2">
                          <span className={`rounded-full px-3 py-1 text-xs font-semibold ${
                            ["accepted", "completed"].includes(String(request.status || "Pending").toLowerCase())
                              ? "bg-emerald-50 text-emerald-800"
                              : String(request.status || "Pending").toLowerCase() === "rejected"
                                ? "bg-red-50 text-red-800"
                                : "bg-amber-50 text-amber-800"
                          }`}>
                            {request.status || "Pending"}
                          </span>
                          {String(request.status || "Pending").toLowerCase() === "pending" && (
                            <>
                              <button
                                className="rounded-lg bg-emerald-700 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
                                type="button"
                                onClick={() => updateRequestStatus(request.id, "Accepted")}
                              >
                                Accept
                              </button>
                              <button
                                className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50"
                                type="button"
                                onClick={() => updateRequestStatus(request.id, "Rejected")}
                              >
                                Decline
                              </button>
                            </>
                          )}
                          {String(request.status || "").toLowerCase() === "accepted" &&
                            (!request.broadcastToMachineryVendors ||
                              (request.acceptedById &&
                                String(request.acceptedById) ===
                                  String(user?.id || user?.mobile || user?.phone || ""))) && (
                              <button
                                className="rounded-lg border border-emerald-700 px-3 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-50"
                                type="button"
                                onClick={() => updateRequestStatus(request.id, "Completed")}
                              >
                                Mark Completed
                              </button>
                            )}
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>
          )}
        </div>
      </main>

      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/50 p-4 backdrop-blur-xs">
          <section
            className="my-auto max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-gray-100 bg-white p-6 shadow-2xl"
            role="dialog"
            aria-modal="true"
            aria-labelledby="add-machinery-title"
          >
            <div className="flex items-center justify-between border-b border-gray-100 pb-3">
              <div>
                <h2 className="text-lg font-bold text-gray-900" id="add-machinery-title">
                  {editingListing ? "Edit Agricultural Machinery" : "Add Agricultural Machinery"}
                </h2>
                <p className="mt-1 text-xs text-gray-500">
                  {editingListing
                    ? "Update machine details before submitting the listing."
                    : "Enter machine details and upload a photo."}
                </p>
              </div>
              <button
                className="rounded-lg p-2 text-gray-400 hover:bg-gray-100 hover:text-gray-700"
                type="button"
                onClick={closeAddModal}
                aria-label="Close add machinery form"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form
              className="mt-4 space-y-4"
              key={editingListing?.id ?? "new-machinery"}
              onSubmit={handleAddListing}
            >
              {formError && (
                <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">
                  {formError}
                </p>
              )}
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="grid gap-1 text-sm font-semibold text-gray-700">
                  Machinery category *
                  <select
                    className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm font-normal outline-emerald-600 focus:ring-2 focus:ring-emerald-500"
                    name="category"
                    value={selectedType}
                    onChange={(event) => setSelectedType(event.target.value)}
                    required
                  >
                    <option value="" disabled>Select machinery</option>
                    {machineryTypes.map((type) => <option key={type.name} value={type.name}>{type.name}</option>)}
                  </select>
                </label>
                <label className="grid gap-1 text-sm font-semibold text-gray-700">
                  Machine name / model *
                  <input
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm font-normal outline-emerald-600 focus:ring-2 focus:ring-emerald-500"
                    name="machineName"
                    placeholder="e.g. Mahindra 575 DI"
                    defaultValue={editingListing?.machineName || ""}
                    required
                  />
                </label>
                <label className="grid gap-1 text-sm font-semibold text-gray-700">
                  Manufacturer / company *
                  <input
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm font-normal outline-emerald-600 focus:ring-2 focus:ring-emerald-500"
                    name="company"
                    placeholder="Company name"
                    defaultValue={editingListing?.company || ""}
                    required
                  />
                </label>
                {(selectedType === "Sprayers" || selectedType === "Drones") && (
                  <label className="grid gap-1 text-sm font-semibold text-gray-700">
                    {selectedType === "Drones" ? "Drone type *" : "Sprayer type *"}
                    <select
                      className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm font-normal outline-emerald-600 focus:ring-2 focus:ring-emerald-500"
                      name="machineVariant"
                      required
                      defaultValue={editingListing?.machineVariant || ""}
                    >
                      <option value="" disabled>Select type</option>
                      {(selectedType === "Drones"
                        ? ["Agricultural Drone", "Survey Drone", "Spraying Drone", "Delivery Drone", "Multirotor Drone"]
                        : ["Manual", "Machinery"]
                      ).map((variant) => <option key={variant} value={variant}>{variant}</option>)}
                    </select>
                  </label>
                )}
                <label className="grid gap-1 text-sm font-semibold text-gray-700">
                  Location *
                  <input
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm font-normal outline-emerald-600 focus:ring-2 focus:ring-emerald-500"
                    name="location"
                    placeholder="Village, mandal, or town"
                    autoComplete="address-level1"
                    defaultValue={editingListing?.location || ""}
                    required
                  />
                </label>
                <label className="grid gap-1 text-sm font-semibold text-gray-700">
                  Price (₹) *
                  <div className="grid grid-cols-[minmax(0,1fr)_8rem] gap-2">
                    <input
                      className="w-full min-w-0 rounded-lg border border-gray-300 px-3 py-2 text-sm font-normal outline-emerald-600 focus:ring-2 focus:ring-emerald-500"
                      name="price"
                      type="number"
                      min="0"
                      step="1"
                      placeholder="0"
                      defaultValue={editingListing?.price || ""}
                      required
                    />
                    <select
                      aria-label="Price unit"
                      className="w-full min-w-0 rounded-lg border border-gray-300 bg-white px-2 py-2 text-sm font-normal outline-emerald-600 focus:ring-2 focus:ring-emerald-500"
                      defaultValue={editingListing?.priceUnit || editingListing?.unit || "Day"}
                      name="priceUnit"
                    >
                      <option value="Hour">Per hour</option>
                      <option value="Day">Per day</option>
                      <option value="Acre">Per acre</option>
                    </select>
                  </div>
                </label>
                <label className="grid gap-1 text-sm font-semibold text-gray-700">
                  Years used *
                  <select
                    className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm font-normal outline-emerald-600 focus:ring-2 focus:ring-emerald-500"
                    name="yearsUsed"
                    required
                    defaultValue={editingListing?.yearsUsed || ""}
                  >
                    <option value="" disabled>Select years used</option>
                    {["0-1 yrs", "1-2 yrs", "2-3 yrs", "3-4 yrs", "4-5 yrs", "5-6 yrs", "6-7 yrs", "7-8 yrs", "8-9 yrs", "9-10 yrs", "10+ yrs"].map((year) => (
                      <option key={year} value={year}>{year}</option>
                    ))}
                  </select>
                </label>
                <label className="grid gap-1 text-sm font-semibold text-gray-700">
                  Available from *
                  <input
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm font-normal outline-emerald-600 focus:ring-2 focus:ring-emerald-500"
                    type="time"
                    name="availableFrom"
                    defaultValue={editingListing?.availableFrom || ""}
                    required
                  />
                </label>
                <label className="grid gap-1 text-sm font-semibold text-gray-700">
                  Available to *
                  <input
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm font-normal outline-emerald-600 focus:ring-2 focus:ring-emerald-500"
                    type="time"
                    name="availableTo"
                    defaultValue={editingListing?.availableTo || ""}
                    required
                  />
                </label>
                <label className="grid gap-1 text-sm font-semibold text-gray-700">
                  Condition *
                  <select
                    className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm font-normal outline-emerald-600 focus:ring-2 focus:ring-emerald-500"
                    name="condition"
                    required
                    defaultValue={editingListing?.condition || ""}
                  >
                    <option value="" disabled>Select condition</option>
                    <option value="New">New</option>
                    <option value="Used">Used</option>
                  </select>
                </label>
              </div>

              <label className="grid gap-1 text-sm font-semibold text-gray-700">
                Description
                <textarea
                  className="min-h-20 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm font-normal outline-emerald-600 focus:ring-2 focus:ring-emerald-500"
                  name="description"
                  placeholder="Describe the machine's condition and suitable uses"
                  rows={3}
                  defaultValue={editingListing?.description || ""}
                />
              </label>

              <div>
                <label className="grid gap-1 text-sm font-semibold text-gray-700">
                  Machine image * (up to 5 MB)
                  <input
                    className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm font-normal file:mr-3 file:rounded-md file:border-0 file:bg-emerald-50 file:px-3 file:py-1.5 file:font-semibold file:text-emerald-800"
                    type="file"
                    name="image"
                    accept="image/*"
                    onChange={handleImageChange}
                    required={!imagePreview}
                  />
                </label>
                {imageError && <p className="mt-2 text-sm text-red-600" role="alert">{imageError}</p>}
                {imagePreview && (
                  <div className="mt-3 flex items-start gap-3">
                    <img className="h-24 w-36 rounded-lg border border-gray-200 object-cover" src={imagePreview} alt="Machine photo preview" />
                    <button
                      className="inline-flex items-center gap-1 rounded-lg border border-gray-200 px-3 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50"
                      type="button"
                      onClick={() => setImagePreview("")}
                    >
                      <X className="h-3.5 w-3.5" />
                      Remove photo
                    </button>
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-2 border-t border-gray-100 pt-4">
                <button
                  className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50"
                  type="button"
                  onClick={closeAddModal}
                >
                  Cancel
                </button>
                <button
                  className="inline-flex items-center rounded-lg bg-emerald-700 px-5 py-2 text-sm font-semibold text-white hover:bg-emerald-800"
                  type="submit"
                >
                  {editingListing ? (
                    <CheckCircle2 className="mr-1.5 h-4 w-4" />
                  ) : (
                    <Plus className="mr-1.5 h-4 w-4" />
                  )}
                  {editingListing ? "Save Changes" : "Add Machinery"}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}

      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 flex items-center gap-2 rounded-xl border border-emerald-600 bg-emerald-900 px-5 py-3 text-xs font-semibold text-white shadow-xl" role="status">
          <CheckCircle2 className="h-4 w-4 text-emerald-400" />
          <span>{toastMessage}</span>
        </div>
      )}
    </div>
  );
}
