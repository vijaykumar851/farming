import { useCallback, useEffect, useMemo, useState } from 'react';
import { cropDiseaseApi, uploadFileToS3, userApi } from '../../../../services/api.js';
import { getCurrentUser, setCurrentUser } from '../../../../services/authSession.js';
import {
  Activity, AlertTriangle, CalendarDays, CheckCircle2, ClipboardList,
  FileText, Search, Send, X
} from 'lucide-react';
import AgriculturalExpertSidebar from './sidebar.jsx';
import DiseaseCase, { SentReports } from './diseasecase.jsx';
import {
  CROP_DISEASE_UPDATED_EVENT,
  extractData,
  getCropDiseaseRequests,
  getCropDiseaseReports,
  sendCropDiseaseReport,
} from '../../../../services/cropDiseaseRequests.js';

const CROP_HERO_IMAGE = 'https://images.unsplash.com/photo-1625246333195-78d9c38ad449?auto=format&fit=crop&w=1200&q=85';
const CROP_HERO_FALLBACK_IMAGE = 'https://images.unsplash.com/photo-1500382017468-9049fed747ef?auto=format&fit=crop&w=1200&q=85';

const fieldClass = 'mt-1.5 w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100';
const MAX_REPORT_FILE_SIZE = 1024 * 1024;
const ACCEPTED_REPORT_FILE_TYPES = new Set([
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'text/plain',
]);

function loadDashboardData() {
  const data = { requests: [], reports: [], error: '' };
  try {
    data.requests = getCropDiseaseRequests();
  } catch (error) {
    console.error('Unable to load crop disease requests.', error);
    data.error = 'Could not load crop disease requests.';
  }
  try {
    data.reports = getCropDiseaseReports();
  } catch (error) {
    console.error('Unable to load crop disease reports.', error);
  }
  return data;
}

export default function AgriculturalExpert() {
  const [dashboardData, setDashboardData] = useState(loadDashboardData);
  const [user, setUser] = useState(() => {
    try {
      return getCurrentUser() || {};
    } catch (error) {
      console.error('Unable to read the agricultural expert profile.', error);
      return {};
    }
  });
  const [activeTab, setActiveTab] = useState('overview');
  const [search, setSearch] = useState('');
  const [selectedRequest, setSelectedRequest] = useState(null);
  const [selectedReport, setSelectedReport] = useState(null);
  const [profileDraft, setProfileDraft] = useState(null);
  const [message, setMessage] = useState('');
  const [isProfileEditorOpen, setIsProfileEditorOpen] = useState(false);

  const requests = dashboardData.requests;
  const reportedRequestIds = useMemo(
    () => new Set(dashboardData.reports.map((report) => report.requestId)),
    [dashboardData.reports],
  );
  const pendingRequests = requests.filter((request) => !reportedRequestIds.has(request.id));
  const filteredRequests = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return requests;
    return requests.filter((request) =>
      [request.farmerName, request.crop, request.location, request.symptoms]
        .some((value) => String(value || '').toLowerCase().includes(query)),
    );
  }, [requests, search]);
  async function saveProfile(event) {
    event.preventDefault();
    if (!user?.mobile) {
      setMessage('Please sign in before updating your profile.');
      return;
    }
    try {
      const response = await userApi.updateProfile(user.mobile, profileDraft);
      const updatedUser = response?.data || { ...user, ...profileDraft };
      setCurrentUser(updatedUser);
      setUser(updatedUser);
      setIsProfileEditorOpen(false);
      setMessage('Agricultural expert profile updated.');
    } catch (error) {
      console.error('Unable to save the agricultural expert profile.', error);
      setMessage(error?.message || 'Could not save your profile. Please try again.');
    }
  }

  const fetchLiveDashboardData = useCallback(async () => {
    try {
      const [reqRes, repRes] = await Promise.all([
        cropDiseaseApi.getRequests(),
        cropDiseaseApi.getReports(),
      ]);
      const nextRequests = extractData(reqRes, []);
      const nextReports = extractData(repRes, []);
      setDashboardData({ requests: nextRequests, reports: nextReports, error: '' });
    } catch (err) {
      console.error('Could not fetch expert dashboard data:', err);
      setDashboardData((current) => ({
        ...current,
        error: err?.message || 'Unable to load crop disease requests from the database.',
      }));
    }
  }, []);

  useEffect(() => {
    fetchLiveDashboardData();

    const pollInterval = setInterval(() => {
      fetchLiveDashboardData();
    }, 5000);

    const refresh = () => {
      fetchLiveDashboardData();
    };
    window.addEventListener(CROP_DISEASE_UPDATED_EVENT, refresh);
    return () => {
      clearInterval(pollInterval);
      window.removeEventListener(CROP_DISEASE_UPDATED_EVENT, refresh);
    };
  }, [fetchLiveDashboardData]);

  async function handleSendReport(event) {
    event.preventDefault();
    if (!selectedRequest) return;

    const form = event.currentTarget;
    const formData = new FormData(form);
    const reportFile = formData.get('reportFile');
    const extension = reportFile?.name.split('.').pop()?.toLowerCase();
    const acceptedExtensions = ['pdf', 'doc', 'docx', 'txt'];
    if (reportFile?.size > MAX_REPORT_FILE_SIZE) {
      setMessage('Report attachment must be 1 MB or smaller.');
      return;
    }
    if (
      reportFile?.size
      && !ACCEPTED_REPORT_FILE_TYPES.has(reportFile.type)
      && !acceptedExtensions.includes(extension)
    ) {
      setMessage('Attach a PDF, DOC, DOCX, or TXT report file.');
      return;
    }

    const report = {
      requestId: selectedRequest.id,
      farmerKey: selectedRequest.farmerKey,
      farmerName: selectedRequest.farmerName,
      crop: selectedRequest.crop || selectedRequest.cropName,
      location: selectedRequest.location,
      diagnosis: String(formData.get('diagnosis') || '').trim(),
      severity: formData.get('severity'),
      findings: String(formData.get('findings') || '').trim(),
      recommendations: String(formData.get('recommendations') || '').trim(),
      followUp: String(formData.get('followUp') || '').trim(),
      expertName: user?.businessName || user?.fullName || user?.name || 'Agricultural Expert',
      expertPhone: user?.mobile || '',
      expertId: user?.id ? String(user.id) : '',
    };

    try {
      if (reportFile?.size) {
        report.attachmentName = reportFile.name;
        report.attachmentType = reportFile.type || 'application/octet-stream';
        report.attachmentDataUrl = await uploadFileToS3(reportFile);
      }
      await sendCropDiseaseReport(report);
      await fetchLiveDashboardData();
      setSelectedRequest(null);
      setActiveTab('reports');
      setMessage(`Report sent to ${report.farmerName}.`);
    } catch (error) {
      console.error('Unable to send the crop disease report.', error);
      setMessage('Could not send the report. Please try again.');
    }
  }

  return (
    <main className="min-h-screen bg-slate-50 text-gray-900">
      <div className="flex min-h-screen flex-col lg:flex-row">
        <AgriculturalExpertSidebar
          activeTab={activeTab}
          counts={{
            cases: requests.length,
            reports: dashboardData.reports.length,
          }}
          onSelect={(tab) => { setActiveTab(tab); setMessage(''); }}
        />
        <div className="min-w-0 flex-1 px-4 py-6 sm:px-7 lg:px-9">
          <div className="mx-auto max-w-7xl space-y-6">
        {activeTab === 'overview' && (
          <>
            <section className="rounded-3xl border border-gray-200/80 bg-white p-6 shadow-sm sm:p-9">
          <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr] lg:items-center">
            <div className="flex flex-col items-start">
              <span className="block max-w-full break-words text-sm font-bold tracking-wide text-emerald-700 sm:text-base">
                {user?.businessName || user?.companyName || user?.organization || 'Company name not set'}
              </span>
              <h1 className="mt-3 text-3xl font-extrabold tracking-tight text-gray-900 sm:text-5xl">
                Crop Health & Disease Reports
              </h1>
              <p className="mt-4 max-w-2xl text-sm leading-7 text-gray-600 sm:text-base">
                Review farmer-submitted crop symptoms, record your diagnosis, and send practical recommendations directly to the farmer.
              </p>
              <div className="mt-5 flex flex-wrap gap-2">
                {['Farmer cases', 'Crop diagnosis', 'Expert recommendations', 'Follow-up guidance'].map((label) => (
                  <span key={label} className="rounded-xl border border-emerald-100 bg-emerald-50/70 px-3 py-2 text-xs font-semibold text-emerald-900">
                    {label}
                  </span>
                ))}
              </div>
            </div>
            <div className="relative h-56 overflow-hidden rounded-3xl border border-gray-100 shadow-lg sm:h-64">
              <img
                src={CROP_HERO_IMAGE}
                alt="Crop monitoring in a farm field"
                className="h-full w-full object-cover"
                onError={(event) => {
                  event.currentTarget.onerror = null;
                  event.currentTarget.src = CROP_HERO_FALLBACK_IMAGE;
                }}
              />
              <div className="absolute inset-0 bg-gradient-to-t from-emerald-950/75 via-transparent to-transparent" />
              <div className="absolute bottom-4 left-4 text-white">
                <span className="rounded-md border border-white/30 bg-white/20 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider backdrop-blur-sm">
                  Agricultural Expert Services
                </span>
                <p className="mt-1 text-xs font-semibold text-emerald-100">Diagnosis and reports for healthier crops</p>
              </div>
            </div>
          </div>
            </section>

            <section className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
              <StatCard title="Farmer Cases" value={requests.length} subtitle="Submitted for review" icon={ClipboardList} />
              <StatCard title="Awaiting Review" value={pendingRequests.length} subtitle="Cases not yet reported" icon={AlertTriangle} />
              <StatCard title="Reports Sent" value={dashboardData.reports.length} subtitle="Shared with farmers" icon={Send} />
              <StatCard title="Crop Types" value={new Set(requests.map((request) => request.crop)).size} subtitle="Across current cases" icon={Activity} />
            </section>
          </>
        )}

        <div className="grid items-start gap-5 lg:grid-cols-1">
          <section className="min-w-0 space-y-4">
            {message && (
              <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
                {message}
              </p>
            )}
            {dashboardData.error && (
              <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
                {dashboardData.error}
              </p>
            )}
            {(activeTab === 'requests' || activeTab === 'overview') && (
              <label className="relative block w-full sm:max-w-xs">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                <input
                  type="search"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search farmer, crop, symptoms"
                  className="w-full rounded-lg border border-gray-300 bg-white py-2.5 pl-10 pr-3 text-sm outline-none focus:border-emerald-600"
                />
              </label>
            )}

            {activeTab === 'requests' || activeTab === 'overview' ? (
              <div className="space-y-3">
                {activeTab === 'overview' && (
                  <div className="flex items-center justify-between border-b border-gray-200 pb-2">
                    <div>
                      <h2 className="text-lg font-bold text-gray-900">Crop Disease Cases</h2>
                      <p className="text-xs text-gray-500">Live farmer submissions from the database</p>
                    </div>
                    {pendingRequests.length > 0 && (
                      <span className="rounded-full bg-amber-100 px-2.5 py-1 text-xs font-bold text-amber-800">
                        {pendingRequests.length} pending review
                      </span>
                    )}
                  </div>
                )}
                <DiseaseCase
                  cases={filteredRequests}
                  onDiagnose={(request) => {
                    setSelectedRequest(request);
                    setMessage('');
                  }}
                  onViewReport={setSelectedReport}
                  reportedRequestIds={reportedRequestIds}
                  reports={dashboardData.reports}
                />
              </div>
            ) : activeTab === 'reports' ? (
              <SentReports
                onViewReport={setSelectedReport}
                reports={dashboardData.reports}
              />
            ) : null}
          </section>
        </div>
      </div>

      {selectedRequest && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/50 p-4">
          <form onSubmit={handleSendReport} className="my-auto w-full max-w-xl rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-4 border-b border-gray-100 pb-3">
              <div>
                <h2 className="text-lg font-bold text-gray-900">Diagnose & Send Report</h2>
                <p className="mt-1 text-xs text-gray-500">{selectedRequest.farmerName} · {selectedRequest.crop}</p>
              </div>
              <button type="button" onClick={() => setSelectedRequest(null)} aria-label="Close diagnosis form" className="rounded-lg p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-700">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <label className="text-sm font-semibold text-gray-800">
                Suspected disease or condition
                <input name="diagnosis" required className={fieldClass} placeholder="Enter diagnosis" />
              </label>
              <label className="text-sm font-semibold text-gray-800">
                Severity
                <select name="severity" required className={fieldClass} defaultValue="Moderate">
                  <option>Mild</option>
                  <option>Moderate</option>
                  <option>Severe</option>
                </select>
              </label>
            </div>
            <label className="mt-3 block text-sm font-semibold text-gray-800">
              Findings
              <textarea name="findings" required rows={3} className={fieldClass} placeholder="Describe the expert assessment" />
            </label>
            <label className="mt-3 block text-sm font-semibold text-gray-800">
              Recommended actions
              <textarea name="recommendations" required rows={3} className={fieldClass} placeholder="Provide treatment and prevention guidance" />
            </label>
            <label className="mt-3 block text-sm font-semibold text-gray-800">
              Follow-up
              <input name="followUp" className={fieldClass} placeholder="Optional follow-up date or instructions" />
            </label>
            <label className="mt-3 block text-sm font-semibold text-gray-800">
              Attach report file <span className="font-normal text-gray-500">(optional)</span>
              <input
                name="reportFile"
                type="file"
                accept=".pdf,.doc,.docx,.txt,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain"
                className="mt-1.5 block w-full cursor-pointer rounded-lg border border-dashed border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-600 file:mr-3 file:cursor-pointer file:rounded-md file:border-0 file:bg-emerald-50 file:px-3 file:py-1.5 file:text-sm file:font-semibold file:text-emerald-800"
              />
              <span className="mt-1 block text-xs font-normal text-gray-500">PDF, DOC, DOCX, or TXT; up to 1 MB.</span>
            </label>
            <p className="mt-3 flex items-center gap-1 text-xs text-gray-500">
              <CalendarDays className="h-3.5 w-3.5" />
              The report will be saved and shown to the farmer.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" onClick={() => setSelectedRequest(null)} className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50">
                Cancel
              </button>
              <button type="submit" className="inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-4 py-2 text-sm font-bold text-white hover:bg-emerald-800">
                <Send className="h-4 w-4" />
                Send Report
              </button>
            </div>
          </form>
        </div>
      )}

      {selectedReport && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={() => setSelectedReport(null)}>
          <section
            aria-labelledby="expert-report-title"
            aria-modal="true"
            role="dialog"
            onClick={(event) => event.stopPropagation()}
            className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 id="expert-report-title" className="text-lg font-bold text-gray-900">Crop Health Report</h2>
                <p className="mt-1 text-xs text-gray-500">{selectedReport.farmerName} · {selectedReport.crop}</p>
              </div>
              <button type="button" aria-label="Close report" onClick={() => setSelectedReport(null)} className="rounded-lg p-1 text-gray-400 hover:bg-gray-100">
                <X className="h-5 w-5" />
              </button>
            </div>
            <dl className="mt-4 space-y-3 text-sm">
              <div><dt className="font-semibold text-gray-800">Diagnosis · {selectedReport.severity}</dt><dd className="mt-1 text-gray-600">{selectedReport.diagnosis}</dd></div>
              <div><dt className="font-semibold text-gray-800">Findings</dt><dd className="mt-1 whitespace-pre-wrap text-gray-600">{selectedReport.findings}</dd></div>
              <div><dt className="font-semibold text-gray-800">Recommended actions</dt><dd className="mt-1 whitespace-pre-wrap text-gray-600">{selectedReport.recommendations}</dd></div>
              {selectedReport.followUp && <div><dt className="font-semibold text-gray-800">Follow-up</dt><dd className="mt-1 whitespace-pre-wrap text-gray-600">{selectedReport.followUp}</dd></div>}
            </dl>
            {selectedReport.attachmentDataUrl && (
              <a
                href={selectedReport.attachmentDataUrl}
                download={selectedReport.attachmentName || 'crop-health-report'}
                className="mt-4 inline-flex items-center gap-2 rounded-lg border border-emerald-700 px-3 py-2 text-sm font-bold text-emerald-800 hover:bg-emerald-50"
              >
                <FileText className="h-4 w-4" />
                Download {selectedReport.attachmentName || 'attached report'}
              </a>
            )}
            <p className="mt-5 flex items-center gap-2 text-xs font-semibold text-emerald-800">
              <CheckCircle2 className="h-4 w-4" />
              Report sent to farmer
            </p>
          </section>
        </div>
      )}

      {isProfileEditorOpen && profileDraft && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form onSubmit={saveProfile} className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-4 border-b border-gray-100 pb-3">
              <div>
                <h2 className="text-lg font-bold text-gray-900">Edit Expert Profile</h2>
                <p className="mt-1 text-xs text-gray-500">Update your expert account details.</p>
              </div>
              <button
                type="button"
                onClick={() => setIsProfileEditorOpen(false)}
                aria-label="Close profile editor"
                className="rounded-lg p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="mt-4 space-y-3">
              {[
                ['fullName', 'Name'],
                ['organization', 'Organization / clinic'],
                ['district', 'District'],
                ['mandal', 'Mandal'],
              ].map(([field, label]) => (
                <label key={field} className="block text-sm font-semibold text-gray-800">
                  {label}
                  <input
                    type="text"
                    value={profileDraft[field]}
                    onChange={(event) => setProfileDraft((current) => ({ ...current, [field]: event.target.value }))}
                    className={fieldClass}
                  />
                </label>
              ))}
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsProfileEditorOpen(false)}
                className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50"
              >
                Cancel
              </button>
              <button type="submit" className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-bold text-white hover:bg-emerald-800">
                Save Profile
              </button>
            </div>
          </form>
        </div>
      )}
          </div>
        </div>
    </main>
  );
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
