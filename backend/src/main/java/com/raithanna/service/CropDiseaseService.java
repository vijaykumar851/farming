package com.raithanna.service;

import com.raithanna.entity.CropDiseaseReport;
import com.raithanna.entity.CropDiseaseRequest;
import com.raithanna.exception.ForbiddenException;
import com.raithanna.exception.ResourceNotFoundException;
import com.raithanna.repository.CropDiseaseReportRepository;
import com.raithanna.repository.CropDiseaseRequestRepository;
import com.raithanna.security.AuthenticatedUser;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Service
public class CropDiseaseService {

    @Autowired
    private CropDiseaseRequestRepository requestRepository;

    @Autowired
    private CropDiseaseReportRepository reportRepository;

    public List<CropDiseaseRequest> getAllRequests() {
        return requestRepository.findAllByOrderByCreatedAtDesc();
    }

    public List<CropDiseaseRequest> getRequestsByFarmer(String farmerKey) {
        if (farmerKey == null || farmerKey.isBlank()) {
            return List.of();
        }
        return requestRepository.findByFarmerIdentifier(farmerKey.trim());
    }

    public CropDiseaseRequest addRequest(CropDiseaseRequest request) {
        if (request.getId() == null || request.getId().isBlank()) {
            request.setId("crop-disease-" + System.currentTimeMillis() + "-" + UUID.randomUUID().toString().substring(0, 6));
        }
        if (request.getStatus() == null || request.getStatus().isBlank()) {
            request.setStatus("Pending");
        }
        if (request.getCreatedAt() == null) {
            request.setCreatedAt(LocalDateTime.now());
        }
        if (request.getCrop() != null) {
            request.setCrop(request.getCrop());
        }
        // Sync photoUrl and photoDataUrl
        if ((request.getPhotoDataUrl() == null || request.getPhotoDataUrl().isBlank()) && request.getPhotoUrl() != null) {
            request.setPhotoDataUrl(request.getPhotoUrl());
        } else if ((request.getPhotoUrl() == null || request.getPhotoUrl().isBlank()) && request.getPhotoDataUrl() != null) {
            request.setPhotoUrl(request.getPhotoDataUrl());
        }
        CloudinaryService.rejectInlineImageData(request.getPhotoDataUrl());
        CloudinaryService.rejectInlineImageData(request.getPhoto());

        return requestRepository.save(request);
    }

    @Transactional
    public void deleteRequest(String requestId, AuthenticatedUser actor) {
        CropDiseaseRequest request = requestRepository.findById(requestId)
                .orElseThrow(() -> new ResourceNotFoundException("Crop disease request not found: " + requestId));
        if (actor == null || (!actor.admin() && !belongsToActor(request, actor))) {
            throw new ForbiddenException("You can only delete your own crop disease requests.");
        }

        reportRepository.deleteAll(reportRepository.findByRequestId(requestId));
        requestRepository.delete(request);
    }

    private boolean belongsToActor(CropDiseaseRequest request, AuthenticatedUser actor) {
        String actorId = actor.id() == null ? "" : String.valueOf(actor.id());
        if (!actorId.isBlank()
                && (actorId.equals(request.getFarmerId())
                || actorId.equals(request.getFarmerKey())
                || ("farmer-" + actorId).equals(request.getFarmerKey()))) {
            return true;
        }

        String actorPhone = normalizePhone(actor.mobile());
        if (actorPhone.isBlank()) return false;
        return actorPhone.equals(normalizePhone(request.getFarmerPhone()))
                || actorPhone.equals(normalizePhone(request.getFarmerKey()));
    }

    private String normalizePhone(String value) {
        if (value == null) return "";
        String digits = value.replaceAll("\\D", "");
        return digits.length() > 10 ? digits.substring(digits.length() - 10) : digits;
    }

    public List<CropDiseaseReport> getAllReports() {
        return reportRepository.findAllByOrderByCreatedAtDesc();
    }

    public List<CropDiseaseReport> getReportsByFarmer(String farmerKey) {
        if (farmerKey == null || farmerKey.isBlank()) {
            return List.of();
        }
        return reportRepository.findByFarmerIdentifier(farmerKey.trim());
    }

    public Optional<CropDiseaseReport> getReportByRequestId(String requestId) {
        return reportRepository.findFirstByRequestIdOrderByCreatedAtDesc(requestId);
    }

    public CropDiseaseReport addReport(CropDiseaseReport report) {
        if (report.getId() == null || report.getId().isBlank()) {
            report.setId("crop-report-" + System.currentTimeMillis() + "-" + UUID.randomUUID().toString().substring(0, 6));
        }
        if (report.getCreatedAt() == null) {
            report.setCreatedAt(LocalDateTime.now());
        }
        if (report.getSentAt() == null || report.getSentAt().isBlank()) {
            report.setSentAt(LocalDateTime.now().toString());
        }

        // Link request info and mark request as Diagnosed
        if (report.getRequestId() != null) {
            requestRepository.findById(report.getRequestId()).ifPresent(req -> {
                req.setStatus("Diagnosed");
                requestRepository.save(req);

                if (report.getFarmerKey() == null || report.getFarmerKey().isBlank()) {
                    report.setFarmerKey(req.getFarmerKey());
                }
                if (report.getFarmerName() == null || report.getFarmerName().isBlank()) {
                    report.setFarmerName(req.getFarmerName());
                }
                if (report.getFarmerPhone() == null || report.getFarmerPhone().isBlank()) {
                    report.setFarmerPhone(req.getFarmerPhone());
                }
                if (report.getCrop() == null || report.getCrop().isBlank()) {
                    report.setCrop(req.getCrop());
                }
                if (report.getLocation() == null || report.getLocation().isBlank()) {
                    report.setLocation(req.getLocation());
                }
            });
        }

        return reportRepository.save(report);
    }
}
