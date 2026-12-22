import { cropDiseaseApi } from './api.js';
import { memoryStore } from './dataStore.js';

export const CROP_DISEASE_REQUESTS_STORAGE_KEY = 'raithanna-crop-disease-requests';
export const CROP_DISEASE_REPORTS_STORAGE_KEY = 'raithanna-crop-disease-reports';
export const CROP_DISEASE_UPDATED_EVENT = 'raithanna-crop-disease-updated';

export function extractData(response, defaultVal = []) {
  if (!response) return defaultVal;
  if (Array.isArray(response)) return response;
  if (response.data !== undefined) {
    if (Array.isArray(response.data)) return response.data;
    if (response.data && response.data.data !== undefined) {
      return response.data.data ?? defaultVal;
    }
    return response.data ?? defaultVal;
  }
  return defaultVal;
}

function getStoredCropDiseaseList(key) {
  const savedList = memoryStore.getItem(key);
  if (!savedList) return [];

  try {
    const list = JSON.parse(savedList);
    return Array.isArray(list) ? list : [];
  } catch (e) {
    return [];
  }
}

export function getCropDiseaseRequests() {
  return getStoredCropDiseaseList(CROP_DISEASE_REQUESTS_STORAGE_KEY);
}

export function getCropDiseaseReports() {
  return getStoredCropDiseaseList(CROP_DISEASE_REPORTS_STORAGE_KEY);
}

export async function addCropDiseaseRequest(request) {
  const payload = {
    ...request,
    id: request.id || `crop-disease-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    createdAt: request.createdAt || new Date().toISOString(),
  };

  const response = await cropDiseaseApi.createRequest(payload);
  const backendData = extractData(response, null);
  const savedRequest = backendData?.id ? backendData : payload;

  const currentList = getCropDiseaseRequests();
  memoryStore.setItem(
    CROP_DISEASE_REQUESTS_STORAGE_KEY,
    JSON.stringify([savedRequest, ...currentList.filter((r) => r.id !== savedRequest.id)]),
  );
  window.dispatchEvent(new Event(CROP_DISEASE_UPDATED_EVENT));
  return savedRequest;
}

export async function deleteCropDiseaseRequest(requestId) {
  await cropDiseaseApi.deleteRequest(requestId);

  memoryStore.setItem(
    CROP_DISEASE_REQUESTS_STORAGE_KEY,
    JSON.stringify(getCropDiseaseRequests().filter((request) => request.id !== requestId)),
  );
  memoryStore.setItem(
    CROP_DISEASE_REPORTS_STORAGE_KEY,
    JSON.stringify(getCropDiseaseReports().filter((report) => report.requestId !== requestId)),
  );
  window.dispatchEvent(new Event(CROP_DISEASE_UPDATED_EVENT));
}

export async function sendCropDiseaseReport(report) {
  const payload = {
    ...report,
    id: report.id || `crop-report-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    sentAt: report.sentAt || new Date().toISOString(),
    createdAt: report.createdAt || new Date().toISOString(),
  };

  const response = await cropDiseaseApi.createReport(payload);
  const backendData = extractData(response, null);
  const savedReport = backendData?.id ? backendData : payload;

  const currentReports = getCropDiseaseReports();
  memoryStore.setItem(
    CROP_DISEASE_REPORTS_STORAGE_KEY,
    JSON.stringify([savedReport, ...currentReports.filter((r) => r.id !== savedReport.id)]),
  );
  window.dispatchEvent(new Event(CROP_DISEASE_UPDATED_EVENT));
  return savedReport;
}

export async function syncFarmerCropDiseaseData(farmerKey) {
  if (!farmerKey) return { requests: [], reports: [] };
  try {
    const [reqRes, repRes] = await Promise.all([
      cropDiseaseApi.getFarmerRequests(farmerKey),
      cropDiseaseApi.getFarmerReports(farmerKey).catch(() => null),
    ]);

    const requests = extractData(reqRes, []);
    let reports = extractData(repRes, []);

    // Fallback: if farmer reports returned empty, try fetching all reports matching request IDs
    if (reports.length === 0 && requests.length > 0) {
      try {
        const allReportsRes = await cropDiseaseApi.getReports();
        const allReports = extractData(allReportsRes, []);
        const requestIds = new Set(requests.map((r) => r.id));
        reports = allReports.filter((rep) => requestIds.has(rep.requestId));
      } catch (e) {
        // ignore
      }
    }

    memoryStore.setItem(CROP_DISEASE_REQUESTS_STORAGE_KEY, JSON.stringify(requests));
    memoryStore.setItem(CROP_DISEASE_REPORTS_STORAGE_KEY, JSON.stringify(reports));
    window.dispatchEvent(new Event(CROP_DISEASE_UPDATED_EVENT));
    return { requests, reports };
  } catch (err) {
    console.warn('[Axios API] syncFarmerCropDiseaseData error:', err.message);
    return {
      requests: getCropDiseaseRequests(),
      reports: getCropDiseaseReports(),
    };
  }
}
