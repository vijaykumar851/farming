import { useState, useEffect, useCallback } from 'react';
import { landService, leaseApplicationService } from '../../../services/tenancyService.js';
import { resolveUploadedFileUrl } from '../../../services/api.js';
import { AUTH_CHANGE_EVENT, getCurrentUser, initAuthSession } from '../../../services/authSession.js';
import {
  CheckCircle2,
  Loader2,
  AlertCircle,
  X,
  FileText,
  Printer,
  Download,
  ShieldCheck,
  Handshake,
  MapPin,
  Droplet,
  Clock,
  XCircle,
} from 'lucide-react';

function normalizePhoneDigits(phone) {
  const digits = String(phone || '').replace(/\D/g, '');
  return digits.length > 10 ? digits.slice(-10) : digits;
}

/* ==========================================================================
   1. APPLICATION STATUS BADGE (Embedded)
   ========================================================================== */
function ApplicationStatusBadge({ status }) {
  const normalized = status || 'Not Applied';

  switch (normalized) {
    case 'Agreement Finalized':
    case 'Agreement Confirmed':
      return (
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
          <span>Application: Agreement Finalized</span>
        </span>
      );

    case 'Under Negotiation':
      return (
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-amber-50 text-amber-800 border border-amber-200">
          <Clock className="w-3.5 h-3.5 text-amber-600" />
          <span>Application: Under Negotiation</span>
        </span>
      );

    case 'Application Submitted':
      return (
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-blue-50 text-blue-800 border border-blue-200">
          <Clock className="w-3.5 h-3.5 text-blue-600" />
          <span>Application: Submitted</span>
        </span>
      );

    case 'Rejected':
      return (
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-red-50 text-red-800 border border-red-200">
          <XCircle className="w-3.5 h-3.5 text-red-600" />
          <span>Application: Rejected</span>
        </span>
      );

    case 'Not Applied':
    default:
      return null;
  }
}

/* ==========================================================================
   2. LEASE AGREEMENT MODAL (Embedded)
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
            <strong className="text-emerald-950 font-black text-sm">
              {agreement.agreementNo || '—'}
            </strong>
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
              <strong className="text-emerald-700 text-sm">
                ₹ {Number(agreement.annualRent || 0).toLocaleString()} / Acre / Year
              </strong>
              <p className="text-gray-500 text-[11px]">
                {agreement.paymentSchedule || 'As agreed by both parties'}
              </p>
            </div>
            <div>
              <span className="text-gray-500 block text-[11px]">Lease Duration</span>
              <strong className="text-gray-900">{agreement.duration || '2 Years'}</strong>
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
   3. LEASE APPLICATION MODAL (Embedded)
   ========================================================================== */
function LeaseApplicationModal({ isOpen, onClose, land, onSubmit, isSubmitting }) {
  const [proposedRent, setProposedRent] = useState(() => (land ? String(land.proposedRent ?? land.expectedRent ?? '') : ''));
  const [proposedDuration, setProposedDuration] = useState('2 Years');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  if (!isOpen || !land) return null;

  const handleSubmit = (e) => {
    e.preventDefault();
    const rentNum = parseInt(proposedRent, 10);
    if (!rentNum || rentNum <= 0) {
      setError('Please enter a valid proposed rent.');
      return;
    }
    setError('');
    onSubmit({
      listingId: land.id,
      offeredRent: rentNum,
      proposedDuration,
      message,
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in overflow-y-auto">
      <div className="bg-white rounded-3xl shadow-2xl border border-emerald-100 max-w-lg w-full p-6 sm:p-8 space-y-5 my-8 relative">
        <button
          onClick={onClose}
          className="absolute top-5 right-5 p-2 rounded-full text-gray-400 hover:text-gray-700 hover:bg-gray-100 transition"
          type="button"
          aria-label="Close"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Header */}
        <div className="border-b border-gray-100 pb-3">
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-800 flex items-center justify-center">
              <Handshake className="w-5 h-5 text-emerald-700" />
            </div>
            <div>
              <h2 className="text-xl font-black text-[#183b27]">Apply for Farmland Lease</h2>
              <p className="text-xs text-gray-500">Propose terms to {land.ownerName}</p>
            </div>
          </div>
        </div>

        {/* Land & Owner Summary Card */}
        <div className="bg-emerald-50/70 border border-emerald-200 rounded-2xl p-4 space-y-2 text-xs">
          <div className="flex items-center justify-between">
            <span className="font-extrabold text-sm text-[#183b27]">{land.landName}</span>
            <span className="bg-emerald-200/80 text-emerald-900 font-bold px-2.5 py-0.5 rounded-full text-[11px]">
              {land.area} {land.unit || 'Acres'}
            </span>
          </div>

          <div className="flex items-center gap-4 text-gray-600">
            <span className="flex items-center gap-1">
              <MapPin className="w-3.5 h-3.5 text-emerald-600" />
              {[land.village, land.district].filter(Boolean).join(', ') || land.location || 'Location pending'}
            </span>
            <span className="flex items-center gap-1">
              <Droplet className="w-3.5 h-3.5 text-blue-500" />
              {land.irrigation || land.waterSource || 'Not specified'}
            </span>
          </div>

          <div className="pt-2 border-t border-emerald-200/80 flex items-center justify-between font-semibold">
            <span className="text-gray-600">
              Landowner: <strong className="text-emerald-950">{land.ownerName}</strong> (+91 {land.ownerPhone})
            </span>
            <span className="text-emerald-900 font-bold">
              Asking: ₹ {Number(land.proposedRent ?? land.expectedRent ?? 0).toLocaleString()} / Acre / Yr
            </span>
          </div>
        </div>

        {/* Application Form */}
        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-semibold">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-gray-700 mb-1">
                Proposed Rent (₹ / Acre / Year) *
              </label>
              <div className="relative">
                <span className="absolute left-3 top-2.5 text-gray-400 font-bold text-xs">₹</span>
                <input
                  type="number"
                  required
                  value={proposedRent}
                  onChange={(e) => setProposedRent(e.target.value)}
                  className="w-full pl-7 pr-3 py-2.5 rounded-xl border border-gray-300 text-sm font-bold text-gray-900 focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 outline-none"
                  placeholder="23000"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-gray-700 mb-1">
                Requested Lease Duration *
              </label>
              <select
                value={proposedDuration}
                onChange={(e) => setProposedDuration(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-gray-300 text-sm font-semibold bg-white text-gray-900 focus:ring-2 focus:ring-emerald-500 outline-none"
              >
                <option value="1 Year">1 Year</option>
                <option value="2 Years">2 Years</option>
                <option value="3 Years">3 Years</option>
                <option value="5 Years">5 Years</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-gray-700 mb-1">
              Message to Landowner (Optional)
            </label>
            <textarea
              rows="3"
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Describe your planned crops, organic practices, or payment schedule preferences..."
              className="w-full p-3 rounded-xl border border-gray-300 text-xs font-medium text-gray-800 focus:ring-2 focus:ring-emerald-500 outline-none"
            />
          </div>

          <div className="bg-emerald-50/60 p-3 rounded-xl border border-emerald-200 text-[11px] text-emerald-950 font-medium">
            <strong>Fair Tenancy Guarantee:</strong> All Raithanna lease applications incorporate fair disaster relief terms (25% rent rebate in natural crop calamity) upon agreement finalization.
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2.5 rounded-xl border border-gray-300 text-xs font-bold text-gray-700 hover:bg-gray-100 transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-6 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-extrabold text-xs shadow-md shadow-emerald-700/20 transition disabled:opacity-50"
            >
              {isSubmitting ? 'Submitting...' : 'Submit Application'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

/* ==========================================================================
   4. LAND LISTING CARD (Embedded)
   ========================================================================== */
function LandListingCard({ land, myApplication, onApply, onViewAgreement, isOwner, authReady }) {
  const isApplied = Boolean(myApplication);
  const status = myApplication?.status || 'Not Applied';
  const hasAgreement =
    myApplication?.sampleAgreement ||
    status === 'Agreement Finalized' ||
    status === 'Agreement Confirmed';

  return (
    <div className="bg-white rounded-3xl border border-emerald-100 shadow-sm overflow-hidden hover:shadow-md transition flex flex-col justify-between group">
      <div>
        {/* Top Image with Badges */}
        <div className="relative h-48 w-full bg-gray-100 overflow-hidden">
          <img
            src={
              resolveUploadedFileUrl(land.photo || land.imageUrl) ||
              'https://images.unsplash.com/photo-1500382017468-9049fed747ef?auto=format&fit=crop&w=800&q=80'
            }
            alt={land.landName}
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
          />
          <div className="absolute top-3 left-3 bg-[#183b27]/85 backdrop-blur-xs text-white text-xs font-extrabold px-3 py-1 rounded-full shadow-sm">
            {land.area} Acres Farmland
          </div>
          <div className="absolute bottom-3 right-3 bg-white/95 backdrop-blur-xs text-emerald-950 text-xs font-black px-3 py-1 rounded-full shadow-sm border border-emerald-100">
            ₹ {Number(land.proposedRent ?? land.expectedRent ?? 0).toLocaleString()} / Acre / Year
          </div>
        </div>

        {/* Content Body */}
        <div className="p-6 space-y-3">
          <h3 className="text-lg font-black text-[#183b27] group-hover:text-emerald-900 transition-colors">
            {land.landName}
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-gray-600">
            <div className="flex items-center gap-1.5 truncate">
              <MapPin className="w-4 h-4 text-emerald-600 shrink-0" />
              <span className="truncate">
                {[land.village, land.district].filter(Boolean).join(', ') || land.location || 'Location pending'}
              </span>
            </div>
            <div className="flex items-center gap-1.5 truncate">
              <Droplet className="w-4 h-4 text-blue-500 shrink-0" />
              <span className="truncate">{land.irrigation || land.waterSource || 'Not specified'}</span>
            </div>
          </div>

          <div className="text-xs text-gray-700 pt-1 space-y-1">
            <p>
              <strong className="text-gray-900">Owner:</strong> {land.ownerName} (+91 {land.ownerPhone})
            </p>
            {land.terms && (
              <p className="text-gray-600 text-[11px] line-clamp-2">
                <strong className="text-gray-900">Terms:</strong> {land.terms}
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Card Footer Actions & Status */}
      <div className="p-6 pt-0 border-t border-gray-100 mt-2">
        <div className="pt-4 flex flex-col gap-3">
          {/* Status Badge */}
          {isApplied && (
            <div className="flex items-center justify-between">
              <ApplicationStatusBadge status={status} />
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex items-center gap-2">
            {!authReady ? null : isOwner ? (
              <div className="w-full text-center py-2 text-xs font-bold text-gray-500 bg-gray-50 rounded-xl border border-gray-200">
                Your listing
              </div>
            ) : hasAgreement ? (
              <button
                onClick={() => onViewAgreement(myApplication?.sampleAgreement || myApplication)}
                className="w-full py-2.5 px-4 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white font-extrabold text-xs flex items-center justify-center gap-1.5 shadow-sm transition"
                type="button"
              >
                <FileText className="w-4 h-4" />
                <span>View Agreement</span>
              </button>
            ) : isApplied ? (
              <div className="w-full text-center py-2 text-xs font-bold text-gray-400 bg-gray-50 rounded-xl border border-gray-200">
                Application Under Review
              </div>
            ) : (
              <button
                onClick={() => onApply(land)}
                className="w-full py-2.5 px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-black text-xs flex items-center justify-center gap-1.5 shadow-md shadow-emerald-700/20 transition active:scale-[0.99]"
                type="button"
              >
                <Handshake className="w-4 h-4" />
                <span>Apply & Propose Lease Terms</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ==========================================================================
   5. MAIN TENANT FARMER DASHBOARD COMPONENT (Single-File)
   ========================================================================== */
export default function TenantFarmer() {
  const [lands, setLands] = useState([]);
  const [applications, setApplications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [authReady, setAuthReady] = useState(false);

  // Modals state
  const [selectedLandForApply, setSelectedLandForApply] = useState(null);
  const [selectedAgreement, setSelectedAgreement] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [toastMessage, setToastMessage] = useState('');

  const [currentUser, setCurrentUser] = useState(() => getCurrentUser());
  const tenantPhone = currentUser?.mobile || currentUser?.phone || '';
  const tenantName = currentUser?.fullName || currentUser?.name || '';

  const loadData = useCallback(async (userOverride = undefined) => {
    const activeUser = userOverride !== undefined ? userOverride : getCurrentUser();
    const resolvedPhone = activeUser?.mobile || activeUser?.phone || '';
    try {
      setLoading(true);
      setError(null);
      const [availableLands, myApps] = await Promise.all([
        landService.getAvailableLands(),
        resolvedPhone ? leaseApplicationService.getTenantApplications(resolvedPhone) : Promise.resolve([]),
      ]);
      setLands(availableLands || []);
      setApplications(myApps || []);
    } catch (err) {
      console.error('Failed to load farmland listings:', err);
      setError('Unable to load available lands. Please try again.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const syncAndLoad = (userObj) => {
      if (!active) return;
      setCurrentUser(userObj || null);
      loadData(userObj || null);
    };

    syncAndLoad(getCurrentUser());
    initAuthSession().then((hydratedUser) => {
      if (active) {
        syncAndLoad(hydratedUser || getCurrentUser());
        setAuthReady(true);
      }
    });

    const handleAuthChange = (event) => {
      syncAndLoad(event?.detail ?? getCurrentUser());
      setAuthReady(true);
    };
    const handleStoreUpdate = () => {
      if (active) {
        loadData(getCurrentUser());
      }
    };

    window.addEventListener(AUTH_CHANGE_EVENT, handleAuthChange);
    window.addEventListener('raithanna-store-updated', handleStoreUpdate);
    return () => {
      active = false;
      window.removeEventListener(AUTH_CHANGE_EVENT, handleAuthChange);
      window.removeEventListener('raithanna-store-updated', handleStoreUpdate);
    };
  }, [loadData]);

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(''), 3500);
  };

  const handleOpenApply = (land) => {
    setSelectedLandForApply(land);
  };

  const handleSubmitApplication = async (applicationPayload) => {
    try {
      setIsSubmitting(true);
      await leaseApplicationService.submitApplication({
        ...applicationPayload,
        tenantName: applicationPayload.tenantName || tenantName,
        tenantPhone: applicationPayload.tenantPhone || tenantPhone,
      });
      showToast('Application & proposed terms submitted to Landowner!');
      setSelectedLandForApply(null);
      await loadData();
    } catch (err) {
      alert('Failed to submit application: ' + err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleViewAgreement = (agreement) => {
    setSelectedAgreement(agreement);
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
      <div className="bg-gradient-to-br from-[#1b4332] via-[#2d6a4f] to-[#183b27] text-white p-6 sm:p-8 rounded-3xl shadow-xl shadow-[#183b27]/25 mb-8">
        <span className="inline-block text-[11px] font-black uppercase tracking-wider text-emerald-300 bg-emerald-950/85 px-3 py-1 rounded-full border border-emerald-500/40 mb-2">
          TENANT FARMER HUB
        </span>
        <h1 className="text-2xl sm:text-4xl font-black leading-tight tracking-tight mb-2">
          Farmland Leasing & Fair Tenancy Portal
        </h1>
        <p className="text-xs sm:text-sm leading-relaxed text-emerald-100 max-w-3xl">
          Browse verified agricultural lands available for lease, propose fair rents, and protect your farming investment with transparent sample lease agreements.
        </p>
      </div>

      {/* Error state */}
      {error && (
        <div className="mb-6 p-4 rounded-2xl bg-red-50 border border-red-200 text-red-700 text-sm font-semibold flex items-center gap-2">
          <AlertCircle className="w-5 h-5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Available Lands Section */}
      <div className="flex items-center justify-between mb-5">
        <h2 className="text-xl font-black text-[#183b27]">
          Available Agricultural Land Listings
        </h2>
        <span className="text-xs font-semibold text-gray-500">
          {lands.length} parcels listed
        </span>
      </div>

      {loading ? (
        <div className="py-20 flex flex-col items-center justify-center space-y-3 text-gray-500">
          <Loader2 className="w-8 h-8 text-emerald-600 animate-spin" />
          <p className="text-sm font-semibold">Loading available farmlands...</p>
        </div>
      ) : lands.length === 0 ? (
        <div className="bg-white rounded-3xl p-12 text-center border border-gray-200 space-y-2">
          <p className="text-base font-extrabold text-[#183b27]">No farmland listings found</p>
          <p className="text-xs text-gray-500">Check back soon or explore nearby districts for available lands.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {lands.map((land) => {
            const tenantDigits = String(tenantPhone || '').replace(/\D/g, '').slice(-10);
            const currentUserId = String(currentUser?.id || '').trim();
            const landOwnerId = String(land.ownerId || '').trim();
            const ownerDigits = normalizePhoneDigits(land.ownerPhone || land.phone);
            const isOwner =
              (currentUserId && landOwnerId === currentUserId) ||
              (tenantDigits && ownerDigits && ownerDigits === normalizePhoneDigits(tenantDigits));
            const myApp =
              land.applications?.find((a) => tenantDigits && String(a.tenantPhone || '').replace(/\D/g, '').slice(-10) === tenantDigits) ||
              applications.find(
                (a) => a.listingId === land.id || a.land?.id === land.id
              );

            return (
              <LandListingCard
                key={land.id}
                land={land}
                myApplication={myApp}
                isOwner={isOwner}
                authReady={authReady}
                onApply={handleOpenApply}
                onViewAgreement={handleViewAgreement}
              />
            );
          })}
        </div>
      )}

      {/* Embedded Modals */}
      <LeaseApplicationModal
        isOpen={Boolean(selectedLandForApply)}
        land={selectedLandForApply}
        onClose={() => setSelectedLandForApply(null)}
        onSubmit={handleSubmitApplication}
        isSubmitting={isSubmitting}
      />

      <LeaseAgreementModal
        isOpen={Boolean(selectedAgreement)}
        agreement={selectedAgreement}
        onClose={() => setSelectedAgreement(null)}
      />
    </div>
  );
}
