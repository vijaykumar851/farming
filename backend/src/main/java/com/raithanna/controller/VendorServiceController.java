package com.raithanna.controller;

import com.raithanna.dto.ApiResponse;
import com.raithanna.entity.MachineryRequest;
import com.raithanna.entity.VendorService;
import com.raithanna.service.CloudinaryService;
import com.raithanna.service.VendorServiceService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/vendor-services")
public class VendorServiceController {

    @Autowired
    private VendorServiceService vendorServiceService;

    @Autowired
    private CloudinaryService cloudinaryService;

    @GetMapping
    public ResponseEntity<ApiResponse<List<VendorService>>> getServices(
            @RequestParam(required = false) String type,
            @RequestParam(required = false) String vendorId,
            @RequestParam(required = false) String phone) {
        return ResponseEntity.ok(ApiResponse.success("Services retrieved",
                vendorServiceService.getServices(type, vendorId, phone)));
    }

    @GetMapping("/my-services")
    public ResponseEntity<ApiResponse<List<VendorService>>> getMyServices(
            @RequestParam(required = false) String vendorId,
            @RequestParam(required = false) String phone,
            @RequestParam(required = false) String type) {
        return ResponseEntity.ok(ApiResponse.success("Vendor services retrieved",
                vendorServiceService.getServicesByVendor(type, vendorId, phone)));
    }

    @GetMapping("/{id}")
    public ResponseEntity<ApiResponse<VendorService>> getServiceById(@PathVariable String id) {
        return ResponseEntity.ok(ApiResponse.success("Service retrieved", vendorServiceService.getServiceById(id)));
    }

    @PostMapping
    public ResponseEntity<ApiResponse<VendorService>> createService(@RequestBody VendorService service) {
        return ResponseEntity.ok(ApiResponse.success("Vendor service created", vendorServiceService.createService(service)));
    }

    @PostMapping(consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<ApiResponse<VendorService>> createServiceWithImage(
            @RequestPart("service") VendorService service,
            @RequestPart(value = "image", required = false) MultipartFile image) {
        if (image != null && !image.isEmpty()) {
            service.setImageUrl(cloudinaryService.uploadImage(image));
        }
        return ResponseEntity.ok(ApiResponse.success("Vendor service created", vendorServiceService.createService(service)));
    }

    @PutMapping("/{id}")
    public ResponseEntity<ApiResponse<VendorService>> updateService(@PathVariable String id, @RequestBody VendorService updates) {
        return ResponseEntity.ok(ApiResponse.success("Vendor service updated", vendorServiceService.updateService(id, updates)));
    }

    @PutMapping(value = "/{id}", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<ApiResponse<VendorService>> updateServiceWithImage(
            @PathVariable String id,
            @RequestPart("service") VendorService updates,
            @RequestPart(value = "image", required = false) MultipartFile image) {
        if (image != null && !image.isEmpty()) {
            updates.setImageUrl(cloudinaryService.uploadImage(image));
        }
        return ResponseEntity.ok(ApiResponse.success("Vendor service updated", vendorServiceService.updateService(id, updates)));
    }

    @PostMapping("/bulk")
    public ResponseEntity<ApiResponse<List<VendorService>>> bulkSaveServices(
            @RequestParam String type,
            @RequestParam(required = false) String vendorId,
            @RequestParam(required = false) String phone,
            @RequestBody List<VendorService> services) {
        return ResponseEntity.ok(ApiResponse.success("Services saved",
                vendorServiceService.saveServices(type, services, vendorId, phone)));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<ApiResponse<Void>> deleteService(@PathVariable String id) {
        vendorServiceService.deleteService(id);
        return ResponseEntity.ok(ApiResponse.success("Service deleted", null));
    }

    @GetMapping("/machinery-requests")
    public ResponseEntity<ApiResponse<List<MachineryRequest>>> getMachineryRequests() {
        return ResponseEntity.ok(ApiResponse.success("Machinery requests retrieved", vendorServiceService.getAllMachineryRequests()));
    }

    @PostMapping("/machinery-requests")
    public ResponseEntity<ApiResponse<MachineryRequest>> createMachineryRequest(@RequestBody MachineryRequest request) {
        return ResponseEntity.ok(ApiResponse.success("Machinery request created", vendorServiceService.createMachineryRequest(request)));
    }

    @PatchMapping("/machinery-requests/{id}/status")
    public ResponseEntity<ApiResponse<MachineryRequest>> updateMachineryRequestStatus(
            @PathVariable String id,
            @RequestBody Map<String, String> body) {
        String status = body.getOrDefault("status", "Confirmed");
        return ResponseEntity.ok(ApiResponse.success("Request status updated", vendorServiceService.updateMachineryRequestStatus(id, status)));
    }
}
