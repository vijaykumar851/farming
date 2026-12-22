import { useState, useEffect, useCallback } from 'react';
import { landService, leaseApplicationService } from '../../../services/tenancyService.js';
import { resolveUploadedFileUrl, vendorServiceApi } from '../../../services/api.js';
import { AUTH_CHANGE_EVENT, getCurrentUser, initAuthSession } from '../../../services/authSession.js';
import {
  Plus,
  CheckCircle2,
  Loader2,
  AlertCircle,
  X,
  Sparkles,
  Users,
  FileText,
  Printer,
  Download,
  ShieldCheck,
  Trash2,
} from 'lucide-react';

/* ==========================================================================
   1. LEASE AGREEMENT MODAL COMPONENT (Embedded)
   ========================================================================== */
function LeaseAgreementModal({ isOpen, onClose, agreement }) {
  if (!isOpen || !agreement) return null;

  const handlePrint = () => {
    window.print();
  };

  const handleDownload = () => {
    const textContent = `
===========================================================
RAITHANNA AGRICULTURAL FAIR TENANCY AGREEMENT
Reference No: ${agreement.agreementNo || ''}
Date of Agreement: ${agreement.agreementDate || ''}
Status: ${agreement.status || 'Agreement Finalized'}
===========================================================

1. PARTIES:
   Landowner (Lessor): ${agreement.landowner || '—'} (Contact: ${agreement.landownerPhone ? `+91 ${agreement.landownerPhone}` : '—'})
   Tenant Farmer (Lessee): ${agreement.tenant || '—'} (Contact: ${agreement.tenantPhone ? `+91 ${agreement.tenantPhone}` : '—'})

2. DEMISED FARMLAND PROPERTY:
   Land Name: ${agreement.landTitle || 'Farmland Parcel'}
   Area & Location: ${agreement.landArea || '—'}
   Irrigation Source: ${agreement.waterFacility || '—'}

3. FINANCIAL & LEASE TERMS:
   Agreed Lease Rent: ₹ ${Number(agreement.annualRent || 0).toLocaleString()} / Acre / Year
   Duration of Lease: ${agreement.duration || '—'}
   Payment Schedule: ${agreement.paymentSchedule || 'As agreed by both parties'}

4. COVENANTS AND RESPONSIBILITIES:
   - Tenant Farmer undertakes good agricultural stewardship, maintaining soil fertility.
   - Landowner guarantees quiet possession and uninterrupted access to water/borewell facilities.
   - Natural Calamity Clause: In certified natural disaster, drought, or flood loss exceeding 50%, a 25% rent concession shall be applied.
   - Dispute Resolution: Governed by the Village Agriculture Committee under Raithanna Fair Lease Guidelines.

===========================================================
Confirmed & Executed through Raithanna Ecosystem
    `.trim();

    const blob = new Blob([textContent], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Raithanna-Lease-Agreement-${agreement.agreementNo || '2026'}.txt`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in overflow-y-auto print:p-0 print:bg-white">
      <div className="bg-white rounded-3xl shadow-2xl border border-emerald-100 max-w-3xl w-full p-6 sm:p-9 space-y-6 my-8 relative print:border-none print:shadow-none print:m-0 print:p-0">
        {/* Close Button */}
        <button
          onClick={onClose}
          className="absolute top-5 right-5 p-2 rounded-full text-gray-400 hover:text-gray-700 hover:bg-gray-100 transition print:hidden"
          type="button"
          aria-label="Close"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Modal Header */}
        <div className="border-b border-gray-100 pb-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-emerald-100 text-emerald-800 flex items-center justify-center shadow-xs">
                <FileText className="w-6 h-6 text-emerald-700" />
              </div>
              <div>
                <span className="text-[10px] font-black uppercase text-emerald-800 tracking-wider bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                  FAIR LEASE AGREEMENT
                </span>
                <h2 className="text-xl sm:text-2xl font-black text-[#183b27] mt-0.5">
                  Fair Agricultural Tenancy Agreement
                </h2>
              </div>
            </div>

            <div className="flex items-center gap-2 print:hidden self-start sm:self-auto">
              <button
                onClick={handlePrint}
                className="px-3.5 py-1.5 rounded-xl border border-gray-300 text-xs font-bold text-gray-700 hover:bg-gray-50 flex items-center gap-1.5 transition"
                type="button"
              >
                <Printer className="w-3.5 h-3.5 text-gray-600" />
                <span>Print</span>
              </button>
              <button
                onClick={handleDownload}
                className="px-3.5 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm transition"
                type="button"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download</span>
              </button>
            </div>
          </div>
        </div>

        {/* Status & Reference Header */}
        <div className="bg-gradient-to-r from-emerald-50/90 to-green-50/70 border border-emerald-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
          <div>
            <span className="text-gray-500 font-semibold">Agreement Reference: </span>
            <strong className="text-emerald-950 font-black text-sm">{agreement.agreementNo || '—'}</strong>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-gray-500">Execution Date: {agreement.agreementDate || '—'}</span>
            <span className="px-2.5 py-0.5 rounded-full bg-emerald-600 text-white font-black text-[10px]">
              {agreement.status || 'Agreement Finalized'}
            </span>
          </div>
        </div>

        {/* Parties Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
          <div className="bg-gray-50 p-4 rounded-2xl border border-gray-200 space-y-1">
            <span className="text-[10px] font-black uppercase text-gray-500 block">Landowner (Lessor)</span>
            <p className="font-extrabold text-sm text-[#183b27]">{agreement.landowner || '—'}</p>
            <p className="text-gray-600 font-medium">Contact: {agreement.landownerPhone ? `+91 ${agreement.landownerPhone}` : '—'}</p>
          </div>

          <div className="bg-gray-50 p-4 rounded-2xl border border-gray-200 space-y-1">
            <span className="text-[10px] font-black uppercase text-gray-500 block">Tenant Farmer (Lessee)</span>
            <p className="font-extrabold text-sm text-[#183b27]">{agreement.tenant || '—'}</p>
            <p className="text-gray-600 font-medium">Contact: {agreement.tenantPhone ? `+91 ${agreement.tenantPhone}` : '—'}</p>
          </div>
        </div>

        {/* Demised Land & Financials */}
        <div className="bg-white border border-gray-200 rounded-2xl p-5 space-y-3 text-xs">
          <h3 className="font-black text-sm text-[#183b27]">Demised Farmland & Financial Terms</h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <span className="text-gray-500 block text-[11px]">Farmland Property</span>
              <strong className="text-gray-900">{agreement.landTitle || 'Farmland Parcel'}</strong>
              <p className="text-gray-500 text-[11px]">{agreement.landArea || '—'}</p>
            </div>
            <div>
              <span className="text-gray-500 block text-[11px]">Agreed Annual Rent</span>
              <strong className="text-emerald-700 text-sm">₹ {Number(agreement.annualRent || 0).toLocaleString()} / Acre / Year</strong>
              <p className="text-gray-500 text-[11px]">{agreement.paymentSchedule || 'As agreed by both parties'}</p>
            </div>
            <div>
              <span className="text-gray-500 block text-[11px]">Lease Duration</span>
              <strong className="text-gray-900">{agreement.duration || '—'}</strong>
            </div>
          </div>
        </div>

        {/* Covenants & Protection */}
        <div className="bg-gray-50/70 border border-gray-200 rounded-2xl p-5 space-y-2 text-xs">
          <h4 className="font-bold text-gray-900 flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            Fair Tenancy Covenants & Protection Clauses
          </h4>
          <ul className="list-disc pl-5 space-y-1 text-gray-600 text-[11px]">
            <li>Standard dispute arbitration through Village Agricultural Committee.</li>
            <li>Guaranteed unhindered access to water facility & solar pump infrastructure.</li>
            <li>Natural Calamity protection: minimum 25% rent mitigation on 50%+ crop loss.</li>
            <li>No unilateral termination prior to conclusion of crop harvest cycle.</li>
          </ul>
        </div>

        {/* Signature Confirmation */}
        <div className="border-t border-gray-100 pt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs">
          <div className="flex items-center gap-2 text-emerald-800 font-bold">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            <span>Digitally Verified & Authenticated under Raithanna Portal</span>
          </div>

          <button
            onClick={onClose}
            className="px-5 py-2 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-800 font-bold text-xs transition self-end sm:self-auto print:hidden"
            type="button"
          >
            Close Agreement
          </button>
        </div>
      </div>
    </div>
  );
}

/* ==========================================================================
   2. TENANT APPLICATION CARD COMPONENT (Embedded)
   ========================================================================== */
function TenantApplicationCard({
  land,
  applications = [],
  onAccept,
  onNegotiate,
  onViewAgreement,
  onDelete,
}) {
  const [negotiateAppId, setNegotiateAppId] = useState(null);
  const [counterRent, setCounterRent] = useState('');

  const handleStartNegotiate = (app) => {
    setNegotiateAppId(app.id);
    setCounterRent(String(app.offeredRent || land.proposedRent || land.expectedRent || ''));
  };

  const handleConfirmNegotiate = (appId) => {
    const rentNum = parseInt(counterRent, 10);
    if (rentNum > 0 && onNegotiate) {
      onNegotiate(appId, rentNum);
      setNegotiateAppId(null);
    }
  };

  return (
    <div className="bg-white rounded-3xl border border-emerald-100 p-6 shadow-sm space-y-4">
      {/* Land Overview Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-3 border-b border-gray-100">
        <div className="flex items-center gap-4">
          <img
            src={
              resolveUploadedFileUrl(land.photo || land.imageUrl) ||
              'https://images.unsplash.com/photo-1500382017468-9049fed747ef?auto=format&fit=crop&w=800&q=80'
            }
            alt={land.landName}
            className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl object-cover border border-emerald-200 shrink-0"
          />
          <div>
            <h3 className="text-lg font-black text-[#183b27]">{land.landName}</h3>
            <p className="text-xs text-gray-500 font-semibold mt-0.5">
              {land.area} {land.unit || 'Acres'} • {[land.village, land.district].filter(Boolean).join(', ') || land.location || 'Location pending'}{(land.irrigation || land.waterSource) ? ` • ${land.irrigation || land.waterSource}` : ''}
            </p>
            <p className="text-xs font-extrabold text-emerald-800 mt-1">
              Asking Rent: ₹ {Number(land.proposedRent ?? land.expectedRent ?? 0).toLocaleString()} / Acre / Year • Duration:{' '}
              {land.leaseDuration || '2 Years'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto shrink-0">
          <span className="text-xs font-black px-3.5 py-1 rounded-full bg-emerald-50 text-emerald-900 border border-emerald-200">
            {applications.length} Tenant Application(s)
          </span>
          <button
            className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-red-200 px-3 text-xs font-bold text-red-700 transition hover:bg-red-50"
            onClick={onDelete}
            type="button"
          >
            <Trash2 className="w-4 h-4" />
            Delete
          </button>
        </div>
      </div>

      {/* Tenant Applications Received Section */}
      <div className="space-y-3 pt-1">
        <h4 className="text-xs font-black text-emerald-800 uppercase tracking-wider flex items-center gap-2">
          <Users className="w-4 h-4 text-emerald-600" />
          <span>TENANT APPLICATIONS RECEIVED:</span>
        </h4>

        {applications && applications.length > 0 ? (
          <div className="space-y-3">
            {applications.map((app) => {
              const isFinalized =
                app.status === 'Agreement Finalized' || app.status === 'Agreement Confirmed';

              return (
                <div
                  key={app.id}
                  className="p-4 rounded-2xl bg-gradient-to-r from-emerald-50/70 to-green-50/50 border border-emerald-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-extrabold text-sm text-[#183b27]">
                        {app.tenantName}
                      </span>
                      <span className="text-xs text-gray-500 font-medium">
                        +91 {app.tenantPhone}
                      </span>
                    </div>

                    <p className="text-xs text-emerald-950 font-bold">
                      Proposed Rent:{' '}
                      <span className="text-emerald-800 text-sm font-black">
                        ₹ {Number(app.offeredRent).toLocaleString()} / Acre / Year
                      </span>{' '}
                      ({app.proposedDuration || '2 Years'})
                    </p>

                    <p className="text-[11px] text-gray-500">
                      Applied: {app.date} • Status:{' '}
                      <strong className="text-emerald-900">{app.status}</strong>
                    </p>

                    {app.message && (
                      <p className="text-[11px] text-gray-600 italic">"{app.message}"</p>
                    )}
                  </div>

                  {/* Right Actions */}
                  <div className="flex flex-col sm:items-end gap-2 shrink-0">
                    {isFinalized ? (
                      <div className="flex flex-col sm:items-end gap-1">
                        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-white border border-emerald-300 text-emerald-800 text-xs font-black shadow-xs">
                          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                          <span>Agreement Confirmed</span>
                        </div>
                        <span className="text-[10px] text-gray-500 font-semibold">
                          Ref: {app.sampleAgreement?.agreementNo || app.agreementNo || app.id}
                        </span>
                        {onViewAgreement && (
                          <button
                            onClick={() => onViewAgreement(app.sampleAgreement || app)}
                            className="mt-1 text-xs font-bold text-emerald-700 hover:text-emerald-900 underline flex items-center gap-1"
                            type="button"
                          >
                            <FileText className="w-3 h-3" />
                            <span>View Agreement Document</span>
                          </button>
                        )}
                      </div>
                    ) : (
                      <div className="flex flex-wrap items-center gap-2">
                        {negotiateAppId === app.id ? (
                          <div className="flex items-center gap-2 bg-white p-2 rounded-xl border border-emerald-300">
                            <span className="text-xs font-bold text-gray-600">₹</span>
                            <input
                              type="number"
                              value={counterRent}
                              onChange={(e) => setCounterRent(e.target.value)}
                              className="w-24 text-xs font-bold border border-gray-300 rounded px-2 py-1"
                              placeholder="Counter rent"
                            />
                            <button
                              onClick={() => handleConfirmNegotiate(app.id)}
                              className="px-2.5 py-1 rounded bg-emerald-700 text-white text-xs font-bold hover:bg-emerald-800"
                              type="button"
                            >
                              Send
                            </button>
                            <button
                              onClick={() => setNegotiateAppId(null)}
                              className="text-xs text-gray-500 hover:text-gray-800 px-1"
                              type="button"
                            >
                              ✕
                            </button>
                          </div>
                        ) : (
                          <button
                            onClick={() => handleStartNegotiate(app)}
                            className="px-3 py-2 rounded-xl border border-emerald-300 bg-white hover:bg-emerald-50 text-emerald-800 font-bold text-xs transition"
                            type="button"
                          >
                            Negotiate
                          </button>
                        )}

                        <button
                          onClick={() => onAccept(land.id, app.id)}
                          className="px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-black text-xs shadow-md shadow-emerald-700/20 transition active:scale-[0.99]"
                          type="button"
                        >
                          Accept Application & Confirm Terms
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <p className="text-xs text-gray-500 italic py-2">
            No tenant applications received yet for this land listing.
          </p>
        )}
      </div>
    </div>
  );
}

/* ==========================================================================
   3. MAIN LANDLORD DASHBOARD COMPONENT (Single-File)
   ========================================================================== */
export default function Landlord() {
  const [lands, setLands] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Modals state
  const [showAddListingModal, setShowAddListingModal] = useState(false);
  const [selectedAgreement, setSelectedAgreement] = useState(null);
  const [landPendingDelete, setLandPendingDelete] = useState(null);
  const [deletingLandId, setDeletingLandId] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [toastMessage, setToastMessage] = useState('');

  // Initial Form state with all fields empty (no prepopulated defaults)
  const initialFormState = {
    // Priority 1: Survey Number, Available Area, Location, Asking Rent
    surveyNumber: '',
    landName: '',
    area: '',
    village: '',
    mandal: '',
    district: '',
    proposedRent: '',

    // Priority 2: Water Availability, Lease Duration, Payment Frequency
    irrigation: '',
    leaseDuration: '',
    paymentFrequency: '',

    // Priority 3: Soil Type, Soil Fertility, Road Access
    soilType: '',
    soilFertility: '',
    roadAccess: '',

    // Priority 4: Lease Conditions
    leaseConditions: '',

    // Priority 5: Land Photos, Ownership Documents
    photo: '',
    ownershipDocument: '',

    // Optional: Soil Test Report, Nearby Facilities
    soilTestReport: '',
    nearbyFacilities: '',
  };

  const [newLand, setNewLand] = useState(initialFormState);
  const [photoPreview, setPhotoPreview] = useState('');

  const [currentUser, setCurrentUser] = useState(() => getCurrentUser());
  const ownerId = currentUser?.id ? String(currentUser.id) : '';
  const ownerPhone = currentUser?.mobile || currentUser?.phone || '';
  const ownerName = currentUser?.fullName || currentUser?.name || '';

  const loadLands = useCallback(async (userOverride = undefined) => {
    const activeUser = userOverride !== undefined ? userOverride : getCurrentUser();
    const resolvedOwnerId = activeUser?.id ? String(activeUser.id) : '';
    const resolvedOwnerPhone = activeUser?.mobile || activeUser?.phone || '';
    if (!resolvedOwnerId && !resolvedOwnerPhone) {
      setLands([]);
      setLoading(false);
      return;
    }
    try {
      setLoading(true);
      setError(null);
      const list = await landService.getOwnerLands(resolvedOwnerId, resolvedOwnerPhone);
      setLands(list || []);
    } catch (err) {
      console.error('Failed to load landowner parcels:', err);
      setError('Unable to load your land listings. Please try again.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const syncAndLoad = (userObj) => {
      if (!active) return;
      setCurrentUser(userObj || null);
      loadLands(userObj || null);
    };

    const existingUser = getCurrentUser();
    if (existingUser) {
      syncAndLoad(existingUser);
    }

    initAuthSession().then((hydratedUser) => {
      if (active) {
        syncAndLoad(hydratedUser || getCurrentUser());
      }
    });

    const handleAuthChange = (event) => {
      syncAndLoad(event?.detail ?? getCurrentUser());
    };
    const handleStoreUpdate = () => {
      if (active) {
        loadLands(getCurrentUser());
      }
    };

    window.addEventListener(AUTH_CHANGE_EVENT, handleAuthChange);
    window.addEventListener('raithanna-store-updated', handleStoreUpdate);
    return () => {
      active = false;
      window.removeEventListener(AUTH_CHANGE_EVENT, handleAuthChange);
      window.removeEventListener('raithanna-store-updated', handleStoreUpdate);
    };
  }, [loadLands]);

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(''), 3500);
  };

  const handleOpenAddModal = () => {
    setNewLand(initialFormState);
    setPhotoPreview('');
    setShowAddListingModal(true);
  };

  const handleCloseAddModal = () => {
    setShowAddListingModal(false);
    setNewLand(initialFormState);
    setPhotoPreview('');
  };

  const handlePhotoUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const uploadRes = await vendorServiceApi.uploadFile(file);
      const rawUrl = uploadRes?.data?.url || uploadRes?.url || uploadRes?.data || '';
      const uploadedUrl = resolveUploadedFileUrl(typeof rawUrl === 'string' ? rawUrl : '');
      if (uploadedUrl) {
        setPhotoPreview(uploadedUrl);
        setNewLand((prev) => ({ ...prev, photo: uploadedUrl }));
      }
    } catch (err) {
      const errorMessage = err?.response?.data?.message || err?.message || 'Upload failed';
      alert('Unable to upload land photo: ' + errorMessage);
    }
  };

  const handleCreateListing = async (e) => {
    e.preventDefault();
    if (!newLand.surveyNumber || !newLand.area || !newLand.proposedRent) {
      alert('Please fill out all mandatory priority fields.');
      return;
    }

    const activeUser = currentUser || getCurrentUser();
    const resolvedOwnerId = activeUser?.id ? String(activeUser.id) : ownerId;
    const resolvedOwnerPhone = activeUser?.mobile || activeUser?.phone || ownerPhone;
    const resolvedOwnerName = activeUser?.fullName || activeUser?.name || ownerName || 'Landowner';

    try {
      setIsSubmitting(true);
      await landService.createLandListing({
        ...newLand,
        landName: newLand.landName || `Parcel (Survey ${newLand.surveyNumber})`,
        terms: newLand.leaseConditions,
        ownerId: resolvedOwnerId,
        ownerName: resolvedOwnerName,
        ownerPhone: resolvedOwnerPhone,
      });
      showToast('New farmland listing created with all prioritized details!');
      setShowAddListingModal(false);
      setNewLand(initialFormState);
      setPhotoPreview('');
      await loadLands();
    } catch (err) {
      alert('Error creating listing: ' + err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleAcceptApplication = async (landId, applicationId) => {
    try {
      await leaseApplicationService.acceptApplication(applicationId);
      showToast('Tenancy terms confirmed! Fair Lease Agreement recorded.');
      await loadLands();
    } catch (err) {
      alert('Error accepting application: ' + err.message);
    }
  };

  const handleNegotiateApplication = async (applicationId, counterRent) => {
    try {
      await leaseApplicationService.negotiateApplication(applicationId, counterRent);
      showToast(`Counter offer of ₹${Number(counterRent).toLocaleString()} sent to tenant!`);
      await loadLands();
    } catch (err) {
      alert('Error proposing terms: ' + err.message);
    }
  };

  const handleViewAgreement = (agreement) => {
    setSelectedAgreement(agreement);
  };

  const handleDeleteLandListing = async () => {
    if (!landPendingDelete || deletingLandId) return;

    const activeUser = currentUser || getCurrentUser();
    const resolvedOwnerId = activeUser?.id ? String(activeUser.id) : ownerId;
    if (!resolvedOwnerId) {
      setError('Sign in again before deleting this land listing.');
      setLandPendingDelete(null);
      return;
    }

    const listingId = String(landPendingDelete.id);
    setDeletingLandId(listingId);
    try {
      await landService.deleteOwnerLandListing(resolvedOwnerId, landPendingDelete.id);
      setLandPendingDelete(null);
      showToast('Farmland listing deleted successfully.');
      await loadLands(activeUser);
    } catch (err) {
      console.error('Unable to delete the farmland listing:', err);
      setError('Unable to delete this land listing. Please try again.');
      setLandPendingDelete(null);
    } finally {
      setDeletingLandId('');
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 animate-in fade-in">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 bg-emerald-900 text-white px-5 py-3 rounded-2xl shadow-2xl flex items-center gap-2 text-xs sm:text-sm font-bold border border-emerald-500/30">
          <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Header Banner matching Screenshot */}
      <div className="bg-gradient-to-br from-[#1b4332] via-[#2d6a4f] to-[#183b27] text-white p-6 sm:p-8 rounded-3xl shadow-xl shadow-[#183b27]/25 mb-8 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex-1">
          <span className="inline-block text-[11px] font-black uppercase tracking-wider text-emerald-300 bg-emerald-950/85 px-3 py-1 rounded-full border border-emerald-500/40 mb-2">
            LANDOWNER MANAGEMENT HUB
          </span>
          <h1 className="text-2xl sm:text-4xl font-black leading-tight tracking-tight mb-2">
            Farmland Leasing & Tenant Management
          </h1>
          <p className="text-xs sm:text-sm leading-relaxed text-emerald-100 max-w-2xl">
            List unused agricultural land for transparent leasing, review tenant applications, and sign fair lease agreements.
          </p>
        </div>

        <button
          onClick={handleOpenAddModal}
          className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-extrabold shadow-lg shadow-emerald-600/30 transition-all self-start sm:self-auto whitespace-nowrap cursor-pointer"
          type="button"
        >
          <Plus className="w-4 h-4" />
          <span>List Farmland for Lease</span>
        </button>
      </div>

      {/* Error State */}
      {error && (
        <div className="mb-6 p-4 rounded-2xl bg-red-50 border border-red-200 text-red-700 text-sm font-semibold flex items-center gap-2">
          <AlertCircle className="w-5 h-5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Land Listings & Applications Stack */}
      {loading ? (
        <div className="py-20 flex flex-col items-center justify-center space-y-3 text-gray-500">
          <Loader2 className="w-8 h-8 text-emerald-600 animate-spin" />
          <p className="text-sm font-semibold">Loading your farmland listings & applications...</p>
        </div>
      ) : lands.length === 0 ? (
        <div className="bg-white rounded-3xl p-12 text-center border border-gray-200 space-y-3">
          <p className="text-base font-extrabold text-[#183b27]">No Farmland Listed Yet</p>
          <p className="text-xs text-gray-500 max-w-md mx-auto">
            Click "+ List Farmland for Lease" above to publish your unused land parcels and receive tenancy applications from certified farmers.
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-6">
          {lands.map((land) => (
            <TenantApplicationCard
              key={land.id}
              land={land}
              applications={land.applications || []}
              onAccept={handleAcceptApplication}
              onNegotiate={handleNegotiateApplication}
              onViewAgreement={handleViewAgreement}
              onDelete={() => setLandPendingDelete(land)}
            />
          ))}
        </div>
      )}

      {landPendingDelete && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 p-4"
          onClick={(event) => {
            if (event.target === event.currentTarget && !deletingLandId) {
              setLandPendingDelete(null);
            }
          }}
        >
          <section
            aria-describedby="delete-land-listing-description"
            aria-labelledby="delete-land-listing-title"
            aria-modal="true"
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl"
            role="alertdialog"
          >
            <h2 className="text-xl font-bold text-[#183b27]" id="delete-land-listing-title">
              Delete this farmland listing?
            </h2>
            <p className="mt-2 text-sm leading-6 text-gray-600" id="delete-land-listing-description">
              Delete “{landPendingDelete.landName || 'this farmland listing'}”? It will be removed from the available listings. This action cannot be undone.
            </p>
            <div className="mt-6 flex justify-end gap-3">
              <button
                autoFocus
                className="min-h-10 rounded-xl border border-gray-300 px-4 text-sm font-semibold text-gray-700 transition hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-60"
                disabled={Boolean(deletingLandId)}
                onClick={() => setLandPendingDelete(null)}
                type="button"
              >
                Cancel
              </button>
              <button
                className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-red-700 px-4 text-sm font-bold text-white transition hover:bg-red-800 disabled:cursor-not-allowed disabled:opacity-60"
                disabled={Boolean(deletingLandId)}
                onClick={handleDeleteLandListing}
                type="button"
              >
                <Trash2 className="w-4 h-4" />
                {deletingLandId ? 'Deleting…' : 'Delete listing'}
              </button>
            </div>
          </section>
        </div>
      )}

      {/* Add Farmland Listing Modal with Raithanna Priority Fields */}
      {showAddListingModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in overflow-y-auto">
          <form
            onSubmit={handleCreateListing}
            className="bg-white rounded-3xl shadow-2xl border border-emerald-100 max-w-2xl w-full p-6 sm:p-8 space-y-6 my-8 relative max-h-[92vh] overflow-y-auto"
          >
            {/* Close Button */}
            <button
              onClick={handleCloseAddModal}
              className="absolute top-5 right-5 p-2 rounded-full text-gray-400 hover:text-gray-700 hover:bg-gray-100 transition"
              type="button"
            >
              <X className="w-5 h-5" />
            </button>

            {/* Modal Title */}
            <div className="border-b border-gray-100 pb-3">
              <span className="text-[10px] font-black uppercase text-emerald-800 tracking-wider bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                COMPREHENSIVE LEASING SPECIFICATION
              </span>
              <h3 className="text-2xl font-black text-[#183b27] mt-1">
                List Farmland for Lease
              </h3>
              <p className="text-xs text-gray-500">
                Publish verified agricultural land details to prospective tenant farmers
              </p>
            </div>

            {/* PRIORITY 1: Survey Number, Available Area, Location, Asking Rent */}
            <div className="bg-emerald-50/50 p-4 rounded-2xl border border-emerald-200 space-y-3">
              <div className="flex items-center justify-between pb-1 border-b border-emerald-200/60">
                <span className="text-xs font-black uppercase tracking-wider text-emerald-900 flex items-center gap-1.5">
                  <span className="w-5 h-5 rounded-full bg-emerald-700 text-white flex items-center justify-center text-[10px] font-bold">1</span>
                  Survey Number, Area, Location & Asking Rent
                </span>
                <span className="text-[10px] font-bold text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded-full">
                  Primary Priority
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="block font-bold text-gray-800 mb-1">
                    Survey Number *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Survey 42/A, 89/B"
                    value={newLand.surveyNumber}
                    onChange={(e) => setNewLand({ ...newLand, surveyNumber: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 font-bold bg-white text-gray-900 focus:ring-2 focus:ring-emerald-500 outline-none"
                  />
                </div>

                <div>
                  <label className="block font-bold text-gray-800 mb-1">
                    Available Area (Acres) *
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    required
                    placeholder="e.g. 4.0"
                    value={newLand.area}
                    onChange={(e) => setNewLand({ ...newLand, area: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 font-bold bg-white text-gray-900 focus:ring-2 focus:ring-emerald-500 outline-none"
                  />
                </div>

                <div>
                  <label className="block font-bold text-gray-800 mb-1">
                    Land Title / Identifier Name
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Turkayamjal Fertile Land Parcel"
                    value={newLand.landName}
                    onChange={(e) => setNewLand({ ...newLand, landName: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 font-semibold bg-white text-gray-900 focus:ring-2 focus:ring-emerald-500 outline-none"
                  />
                </div>

                <div>
                  <label className="block font-bold text-gray-800 mb-1">
                    Asking Rent (₹ / Acre / Year) *
                  </label>
                  <div className="relative">
                    <span className="absolute left-3 top-2.5 text-gray-500 font-bold">₹</span>
                    <input
                      type="number"
                      required
                      placeholder="e.g. 25000"
                      value={newLand.proposedRent}
                      onChange={(e) => setNewLand({ ...newLand, proposedRent: e.target.value })}
                      className="w-full pl-7 pr-3 py-2.5 rounded-xl border border-gray-300 font-bold bg-white text-gray-900 focus:ring-2 focus:ring-emerald-500 outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-gray-800 mb-1">
                    Location: Village / Town *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Turkayamjal"
                    value={newLand.village}
                    onChange={(e) => setNewLand({ ...newLand, village: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 font-semibold bg-white text-gray-900 focus:ring-2 focus:ring-emerald-500 outline-none"
                  />
                </div>

                <div>
                  <label className="block font-bold text-gray-800 mb-1">
                    Location: Mandal & District *
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      placeholder="Mandal"
                      value={newLand.mandal}
                      onChange={(e) => setNewLand({ ...newLand, mandal: e.target.value })}
                      className="w-full px-3 py-2.5 rounded-xl border border-gray-300 font-semibold bg-white text-gray-900 focus:ring-2 focus:ring-emerald-500 outline-none"
                    />
                    <input
                      type="text"
                      placeholder="District"
                      value={newLand.district}
                      onChange={(e) => setNewLand({ ...newLand, district: e.target.value })}
                      className="w-full px-3 py-2.5 rounded-xl border border-gray-300 font-semibold bg-white text-gray-900 focus:ring-2 focus:ring-emerald-500 outline-none"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* PRIORITY 2: Water Availability, Lease Duration, Payment Frequency */}
            <div className="bg-blue-50/40 p-4 rounded-2xl border border-blue-200 space-y-3">
              <div className="flex items-center justify-between pb-1 border-b border-blue-200/60">
                <span className="text-xs font-black uppercase tracking-wider text-blue-900 flex items-center gap-1.5">
                  <span className="w-5 h-5 rounded-full bg-blue-700 text-white flex items-center justify-center text-[10px] font-bold">2</span>
                  Water Availability, Lease Duration & Payment Frequency
                </span>
                <span className="text-[10px] font-bold text-blue-800 bg-blue-100 px-2 py-0.5 rounded-full">
                  Terms & Irrigation
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div>
                  <label className="block font-bold text-gray-800 mb-1">
                    Water Availability *
                  </label>
                  <select
                    value={newLand.irrigation}
                    onChange={(e) => setNewLand({ ...newLand, irrigation: e.target.value })}
                    className="w-full px-3 py-2.5 rounded-xl border border-gray-300 font-semibold bg-white text-gray-900 focus:ring-2 focus:ring-blue-500 outline-none"
                  >
                    <option value="">-- Select Water Facility --</option>
                    <option value="Borewell with Solar Pump">Borewell with Solar Pump (24x7)</option>
                    <option value="Borewell with Grid Power">Borewell with Grid Power</option>
                    <option value="Canal Water Access">Canal Water Access</option>
                    <option value="Open Irrigation Well">Open Irrigation Well</option>
                    <option value="Drip Irrigation Installed">Drip Irrigation Installed</option>
                    <option value="Rainfed with Farm Pond">Rainfed with Farm Pond</option>
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-gray-800 mb-1">
                    Lease Duration *
                  </label>
                  <select
                    value={newLand.leaseDuration}
                    onChange={(e) => setNewLand({ ...newLand, leaseDuration: e.target.value })}
                    className="w-full px-3 py-2.5 rounded-xl border border-gray-300 font-semibold bg-white text-gray-900 focus:ring-2 focus:ring-blue-500 outline-none"
                  >
                    <option value="">-- Select Lease Duration --</option>
                    <option value="1 Year">1 Year</option>
                    <option value="2 Years">2 Years</option>
                    <option value="3 Years">3 Years</option>
                    <option value="5 Years">5 Years</option>
                    <option value="10 Years">10 Years (Long Term)</option>
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-gray-800 mb-1">
                    Payment Frequency *
                  </label>
                  <select
                    value={newLand.paymentFrequency}
                    onChange={(e) => setNewLand({ ...newLand, paymentFrequency: e.target.value })}
                    className="w-full px-3 py-2.5 rounded-xl border border-gray-300 font-semibold bg-white text-gray-900 focus:ring-2 focus:ring-blue-500 outline-none"
                  >
                    <option value="">-- Select Payment Frequency --</option>
                    <option value="Half-yearly in Advance">Half-yearly in Advance</option>
                    <option value="Annually in Advance">Annually in Advance</option>
                    <option value="Quarterly Installments">Quarterly Installments</option>
                    <option value="Crop-Harvest Linked">Crop-Harvest Linked (Biannual)</option>
                  </select>
                </div>
              </div>
            </div>

            {/* PRIORITY 3: Soil Type, Soil Fertility, Road Access */}
            <div className="bg-emerald-50/30 p-4 rounded-2xl border border-emerald-200 space-y-3">
              <div className="flex items-center justify-between pb-1 border-b border-emerald-200/60">
                <span className="text-xs font-black uppercase tracking-wider text-emerald-900 flex items-center gap-1.5">
                  <span className="w-5 h-5 rounded-full bg-emerald-700 text-white flex items-center justify-center text-[10px] font-bold">3</span>
                  Soil Type, Soil Fertility & Road Access
                </span>
                <span className="text-[10px] font-bold text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded-full">
                  Agronomic Readiness
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div>
                  <label className="block font-bold text-gray-800 mb-1">
                    Soil Type *
                  </label>
                  <select
                    value={newLand.soilType}
                    onChange={(e) => setNewLand({ ...newLand, soilType: e.target.value })}
                    className="w-full px-3 py-2.5 rounded-xl border border-gray-300 font-semibold bg-white text-gray-900 focus:ring-2 focus:ring-emerald-500 outline-none"
                  >
                    <option value="">-- Select Soil Type --</option>
                    <option value="Red Loamy Soil">Red Loamy Soil</option>
                    <option value="Black Cotton Soil">Black Cotton Soil (Regur)</option>
                    <option value="Sandy Loam">Sandy Loam</option>
                    <option value="Clay Soil">Clay Soil</option>
                    <option value="Alluvial Soil">Alluvial Riverine Soil</option>
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-gray-800 mb-1">
                    Soil Fertility *
                  </label>
                  <select
                    value={newLand.soilFertility}
                    onChange={(e) => setNewLand({ ...newLand, soilFertility: e.target.value })}
                    className="w-full px-3 py-2.5 rounded-xl border border-gray-300 font-semibold bg-white text-gray-900 focus:ring-2 focus:ring-emerald-500 outline-none"
                  >
                    <option value="">-- Select Soil Fertility --</option>
                    <option value="High Fertility - Organic Rich">High Fertility - Organic Rich</option>
                    <option value="Medium Fertility - Well Cultivated">Medium Fertility - Well Cultivated</option>
                    <option value="Normal Cultivable Fertility">Normal Cultivable Fertility</option>
                    <option value="Fallow Land / Requires Organic Enrichment">Fallow Land / Needs FYM</option>
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-gray-800 mb-1">
                    Road / Machinery Access *
                  </label>
                  <select
                    value={newLand.roadAccess}
                    onChange={(e) => setNewLand({ ...newLand, roadAccess: e.target.value })}
                    className="w-full px-3 py-2.5 rounded-xl border border-gray-300 font-semibold bg-white text-gray-900 focus:ring-2 focus:ring-emerald-500 outline-none"
                  >
                    <option value="">-- Select Road / Machinery Access --</option>
                    <option value="Tar / Panchayat Road Direct Access">Tar / Panchayat Road Direct</option>
                    <option value="Metal / Gravel Road Direct">Metal / Gravel Road Direct</option>
                    <option value="Tractor Accessible Mud Path">Tractor Accessible Field Path</option>
                    <option value="Canal Bund Approach Road">Canal Bund Approach Road</option>
                  </select>
                </div>
              </div>
            </div>

            {/* PRIORITY 4: Lease Conditions */}
            <div className="bg-purple-50/40 p-4 rounded-2xl border border-purple-200 space-y-3">
              <div className="flex items-center justify-between pb-1 border-b border-purple-200/60">
                <span className="text-xs font-black uppercase tracking-wider text-purple-900 flex items-center gap-1.5">
                  <span className="w-5 h-5 rounded-full bg-purple-700 text-white flex items-center justify-center text-[10px] font-bold">4</span>
                  Lease Conditions
                </span>
                <span className="text-[10px] font-bold text-purple-800 bg-purple-100 px-2 py-0.5 rounded-full">
                  Covenants & Rules
                </span>
              </div>

              <div className="text-xs">
                <label className="block font-bold text-gray-800 mb-1">
                  Specific Lease Conditions & Crop Restrictions *
                </label>
                <textarea
                  rows="3"
                  value={newLand.leaseConditions}
                  onChange={(e) => setNewLand({ ...newLand, leaseConditions: e.target.value })}
                  placeholder="Specify crop restrictions, sub-leasing conditions, fence preservation, water usage rights, or disaster clauses..."
                  className="w-full p-3 rounded-xl border border-gray-300 font-medium text-gray-900 focus:ring-2 focus:ring-purple-500 outline-none"
                />
              </div>
            </div>

            {/* PRIORITY 5: Land Photos, Ownership Documents */}
            <div className="bg-teal-50/40 p-4 rounded-2xl border border-teal-200 space-y-3">
              <div className="flex items-center justify-between pb-1 border-b border-teal-200/60">
                <span className="text-xs font-black uppercase tracking-wider text-teal-900 flex items-center gap-1.5">
                  <span className="w-5 h-5 rounded-full bg-teal-700 text-white flex items-center justify-center text-[10px] font-bold">5</span>
                  Land Photos & Ownership Documents
                </span>
                <span className="text-[10px] font-bold text-teal-800 bg-teal-100 px-2 py-0.5 rounded-full">
                  Verification & Evidence
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                {/* Farmland Photo */}
                <div className="space-y-2">
                  <label className="block font-bold text-gray-800">
                    Farmland Photograph *
                  </label>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handlePhotoUpload}
                    className="w-full text-xs text-gray-600 file:mr-3 file:py-1.5 file:px-3 file:rounded-xl file:border-0 file:text-xs file:font-bold file:bg-teal-100 file:text-teal-900 hover:file:bg-teal-200 cursor-pointer"
                  />
                  {photoPreview && (
                    <div className="flex items-center gap-3 pt-1">
                      <img
                        src={photoPreview}
                        alt="Farmland preview"
                        className="w-20 h-14 rounded-xl object-cover border border-teal-400 shadow-xs"
                      />
                      <span className="text-[11px] text-teal-900 font-semibold">Image verified</span>
                    </div>
                  )}
                </div>

                {/* Ownership Document */}
                <div>
                  <label className="block font-bold text-gray-800 mb-1">
                    Ownership Document Details *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Pattadar Passbook No., 1B Document, or Dharani Passbook Ref"
                    value={newLand.ownershipDocument}
                    onChange={(e) => setNewLand({ ...newLand, ownershipDocument: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 font-semibold bg-white text-gray-900 focus:ring-2 focus:ring-teal-500 outline-none"
                  />
                  <span className="text-[10px] text-gray-500 block mt-1">
                    Verified through Raithanna Land Records Validation.
                  </span>
                </div>
              </div>
            </div>

            {/* OPTIONAL: Soil Test Report & Nearby Facilities */}
            <div className="bg-gray-50 p-4 rounded-2xl border border-gray-200 space-y-3">
              <div className="flex items-center justify-between pb-1 border-b border-gray-200">
                <span className="text-xs font-black uppercase tracking-wider text-gray-700 flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-emerald-600" />
                  Optional Fields: Soil Test Report & Nearby Facilities
                </span>
                <span className="text-[10px] font-bold text-gray-500 bg-gray-200 px-2 py-0.5 rounded-full">
                  Optional
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="block font-bold text-gray-700 mb-1">
                    Soil Test Report (Optional)
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Available (pH 6.8, Organic Carbon 0.65%, NPK optimum)"
                    value={newLand.soilTestReport}
                    onChange={(e) => setNewLand({ ...newLand, soilTestReport: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 font-medium bg-white text-gray-900 focus:ring-2 focus:ring-emerald-500 outline-none"
                  />
                </div>

                <div>
                  <label className="block font-bold text-gray-700 mb-1">
                    Nearby Facilities & Infrastructure (Optional)
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Rythu Vedika (1km), Cold storage (4km), Agro Service Centre"
                    value={newLand.nearbyFacilities}
                    onChange={(e) => setNewLand({ ...newLand, nearbyFacilities: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 font-medium bg-white text-gray-900 focus:ring-2 focus:ring-emerald-500 outline-none"
                  />
                </div>
              </div>
            </div>

            {/* Modal Actions */}
            <div className="flex justify-end gap-3 pt-3 border-t border-gray-100">
              <button
                type="button"
                onClick={handleCloseAddModal}
                className="px-5 py-2.5 rounded-xl border border-gray-300 text-xs font-bold text-gray-700 hover:bg-gray-100 transition"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="px-6 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-extrabold text-xs shadow-md shadow-emerald-700/20 disabled:opacity-50 transition"
              >
                {isSubmitting ? 'Publishing...' : 'Publish Land Listing'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Lease Agreement Document Modal */}
      <LeaseAgreementModal
        isOpen={Boolean(selectedAgreement)}
        agreement={selectedAgreement}
        onClose={() => setSelectedAgreement(null)}
      />
    </div>
  );
}
