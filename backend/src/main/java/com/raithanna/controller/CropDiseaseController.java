package com.raithanna.controller;

import com.raithanna.dto.ApiResponse;
import com.raithanna.entity.CropDiseaseReport;
import com.raithanna.entity.CropDiseaseRequest;
import com.raithanna.security.AuthenticatedUser;
import com.raithanna.service.CloudinaryService;
import com.raithanna.service.CropDiseaseService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.util.List;

@RestController
@RequestMapping("/api/crop-diseases")
public class CropDiseaseController {

    @Autowired
    private CropDiseaseService cropDiseaseService;

    @Autowired
    private CloudinaryService cloudinaryService;

    @GetMapping("/requests")
    public ResponseEntity<ApiResponse<List<CropDiseaseRequest>>> getAllRequests() {
        return ResponseEntity.ok(ApiResponse.success("Disease requests retrieved", cropDiseaseService.getAllRequests()));
    }

    @GetMapping("/requests/farmer/{farmerKey}")
    public ResponseEntity<ApiResponse<List<CropDiseaseRequest>>> getFarmerRequests(@PathVariable String farmerKey) {
        return ResponseEntity.ok(ApiResponse.success("Farmer requests retrieved", cropDiseaseService.getRequestsByFarmer(farmerKey)));
    }

    @PostMapping("/requests")
    public ResponseEntity<ApiResponse<CropDiseaseRequest>> createRequest(@RequestBody CropDiseaseRequest request) {
        return ResponseEntity.ok(ApiResponse.success("Crop disease request created", cropDiseaseService.addRequest(request)));
    }

    @DeleteMapping("/requests/{id}")
    public ResponseEntity<ApiResponse<Void>> deleteRequest(
            @PathVariable String id,
            Authentication authentication) {
        AuthenticatedUser actor = authentication != null
                && authentication.getPrincipal() instanceof AuthenticatedUser authenticatedUser
                ? authenticatedUser
                : null;
        cropDiseaseService.deleteRequest(id, actor);
        return ResponseEntity.ok(ApiResponse.success("Crop disease request deleted", null));
    }

    @PostMapping(value = "/requests", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<ApiResponse<CropDiseaseRequest>> createRequestWithImage(
            @RequestPart("request") CropDiseaseRequest request,
            @RequestPart(value = "photo", required = false) MultipartFile photo) {
        if (photo != null && !photo.isEmpty()) {
            String photoUrl = cloudinaryService.uploadImage(photo);
            request.setPhoto(photo.getOriginalFilename());
            request.setPhotoUrl(photoUrl);
            request.setPhotoDataUrl(photoUrl);
        }
        return ResponseEntity.ok(ApiResponse.success("Crop disease request created", cropDiseaseService.addRequest(request)));
    }

    @GetMapping("/reports")
    public ResponseEntity<ApiResponse<List<CropDiseaseReport>>> getAllReports(Authentication authentication) {
        List<CropDiseaseReport> reports = cropDiseaseService.getAllReports();
        boolean isExpertOrAdmin = authentication != null && authentication.getAuthorities().stream()
                .anyMatch(a -> "ROLE_AGRICULTURAL_EXPERT".equals(a.getAuthority()) || "ROLE_ADMIN".equals(a.getAuthority()));
        if (!isExpertOrAdmin && authentication != null && authentication.getPrincipal() instanceof AuthenticatedUser actor) {
            String phone = actor.mobile();
            String idKey = actor.id() != null ? "farmer-" + actor.id() : "";
            String phoneKey = phone != null ? "farmer-" + phone : "";
            reports = reports.stream()
                    .filter(r -> (phone != null && phone.equals(r.getFarmerPhone()))
                            || (!phoneKey.isEmpty() && phoneKey.equals(r.getFarmerKey()))
                            || (!idKey.isEmpty() && idKey.equals(r.getFarmerKey())))
                    .toList();
        }
        return ResponseEntity.ok(ApiResponse.success("Disease reports retrieved", reports));
    }

    @GetMapping("/reports/farmer/{farmerKey}")
    public ResponseEntity<ApiResponse<List<CropDiseaseReport>>> getFarmerReports(@PathVariable String farmerKey) {
        return ResponseEntity.ok(ApiResponse.success("Farmer reports retrieved", cropDiseaseService.getReportsByFarmer(farmerKey)));
    }

    @GetMapping("/reports/request/{requestId}")
    public ResponseEntity<ApiResponse<CropDiseaseReport>> getReportByRequestId(@PathVariable String requestId) {
        return cropDiseaseService.getReportByRequestId(requestId)
                .map(report -> ResponseEntity.ok(ApiResponse.success("Report retrieved", report)))
                .orElse(ResponseEntity.ok(ApiResponse.success("No report found", null)));
    }

    @PostMapping("/reports")
    public ResponseEntity<ApiResponse<CropDiseaseReport>> createReport(@RequestBody CropDiseaseReport report) {
        return ResponseEntity.ok(ApiResponse.success("Diagnosis submitted successfully", cropDiseaseService.addReport(report)));
    }
}
