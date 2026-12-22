package com.raithanna.controller;

import com.raithanna.dto.ApiResponse;
import com.raithanna.entity.LandListing;
import com.raithanna.entity.LeaseApplication;
import com.raithanna.service.CloudinaryService;
import com.raithanna.service.LandTenancyService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api")
public class LandTenancyController {

    @Autowired
    private LandTenancyService landTenancyService;

    @Autowired
    private CloudinaryService cloudinaryService;

    @GetMapping("/land-listings")
    public ResponseEntity<ApiResponse<List<LandListing>>> getAllLands() {
        return ResponseEntity.ok(ApiResponse.success("Lands retrieved", landTenancyService.getAllLands()));
    }

    @GetMapping("/land-listings/available")
    public ResponseEntity<ApiResponse<List<LandListing>>> getAvailableLands() {
        return ResponseEntity.ok(ApiResponse.success("Available lands retrieved", landTenancyService.getAvailableLands()));
    }

    @GetMapping("/land-listings/owner/{ownerId}")
    public ResponseEntity<ApiResponse<List<LandListing>>> getOwnerLands(
            @PathVariable String ownerId,
            @RequestParam(required = false) String phone) {
        return ResponseEntity.ok(ApiResponse.success("Owner lands retrieved", landTenancyService.getOwnerLands(ownerId, phone)));
    }

    @GetMapping("/land-listings/{id}")
    public ResponseEntity<ApiResponse<LandListing>> getLandById(@PathVariable String id) {
        return ResponseEntity.ok(ApiResponse.success("Land details retrieved", landTenancyService.getLandById(id)));
    }

    @PostMapping("/land-listings")
    public ResponseEntity<ApiResponse<LandListing>> createLand(@RequestBody LandListing listing) {
        return ResponseEntity.ok(ApiResponse.success("Land listing created", landTenancyService.createLandListing(listing)));
    }

    @PostMapping(value = "/land-listings", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<ApiResponse<LandListing>> createLandWithImage(
            @RequestPart("listing") LandListing listing,
            @RequestPart(value = "image", required = false) MultipartFile image) {
        if (image != null && !image.isEmpty()) {
            listing.setImageUrl(cloudinaryService.uploadImage(image));
        }
        return ResponseEntity.ok(ApiResponse.success("Land listing created", landTenancyService.createLandListing(listing)));
    }

    @PutMapping("/land-listings/{id}")
    public ResponseEntity<ApiResponse<LandListing>> updateLand(@PathVariable String id, @RequestBody LandListing listing) {
        return ResponseEntity.ok(ApiResponse.success("Land listing updated", landTenancyService.updateLandListing(id, listing)));
    }

    @PutMapping(value = "/land-listings/{id}", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<ApiResponse<LandListing>> updateLandWithImage(
            @PathVariable String id,
            @RequestPart("listing") LandListing listing,
            @RequestPart(value = "image", required = false) MultipartFile image) {
        if (image != null && !image.isEmpty()) {
            listing.setImageUrl(cloudinaryService.uploadImage(image));
        }
        return ResponseEntity.ok(ApiResponse.success("Land listing updated", landTenancyService.updateLandListing(id, listing)));
    }

    @DeleteMapping("/land-listings/{id}")
    public ResponseEntity<ApiResponse<Void>> deleteLand(@PathVariable String id) {
        landTenancyService.deleteLandListing(id);
        return ResponseEntity.ok(ApiResponse.success("Land listing deleted", null));
    }

    @GetMapping("/lease-applications/tenant/{phone}")
    public ResponseEntity<ApiResponse<List<LeaseApplication>>> getTenantApplications(@PathVariable String phone) {
        return ResponseEntity.ok(ApiResponse.success("Tenant applications retrieved", landTenancyService.getTenantApplications(phone)));
    }

    @PostMapping("/land-listings/{listingId}/applications")
    public ResponseEntity<ApiResponse<LeaseApplication>> submitApplication(@PathVariable String listingId, @RequestBody LeaseApplication application) {
        return ResponseEntity.ok(ApiResponse.success("Application submitted", landTenancyService.submitApplication(listingId, application)));
    }

    @PutMapping("/lease-applications/{id}/negotiate")
    public ResponseEntity<ApiResponse<LeaseApplication>> negotiateApplication(@PathVariable String id, @RequestBody Map<String, Object> body) {
        Double counterRent = Double.valueOf(body.get("counterRent").toString());
        return ResponseEntity.ok(ApiResponse.success("Counter-offer submitted", landTenancyService.negotiateApplication(id, counterRent)));
    }

    @PutMapping("/lease-applications/{id}/accept")
    public ResponseEntity<ApiResponse<LeaseApplication>> acceptApplication(@PathVariable String id) {
        return ResponseEntity.ok(ApiResponse.success("Application accepted and agreement generated", landTenancyService.acceptApplication(id)));
    }
}
