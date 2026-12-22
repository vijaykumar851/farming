package com.raithanna.controller;

import com.raithanna.dto.ApiResponse;
import com.raithanna.entity.BusinessListing;
import com.raithanna.service.BusinessListingService;
import com.raithanna.service.CloudinaryService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.util.List;

@RestController
@RequestMapping("/api/business-listings")
public class BusinessListingController {

    @Autowired
    private BusinessListingService businessListingService;

    @Autowired
    private CloudinaryService cloudinaryService;

    @GetMapping
    public ResponseEntity<ApiResponse<List<BusinessListing>>> getListings(
            @RequestParam(defaultValue = "crops") String type,
            @RequestParam(required = false) String farmerId,
            @RequestParam(required = false) String phone) {
        if (org.springframework.util.StringUtils.hasText(farmerId) || org.springframework.util.StringUtils.hasText(phone)) {
            return ResponseEntity.ok(ApiResponse.success("Farmer listings retrieved",
                    businessListingService.getListingsByFarmer(type, farmerId, phone)));
        }
        return ResponseEntity.ok(ApiResponse.success("Listings retrieved", businessListingService.getListingsByType(type)));
    }

    @GetMapping("/my-listings")
    public ResponseEntity<ApiResponse<List<BusinessListing>>> getMyListings(
            @RequestParam(required = false) String type,
            @RequestParam(required = false) String farmerId,
            @RequestParam(required = false) String phone) {
        return ResponseEntity.ok(ApiResponse.success("User listings retrieved",
                businessListingService.getListingsByFarmer(type, farmerId, phone)));
    }

    @GetMapping("/{id}")
    public ResponseEntity<ApiResponse<BusinessListing>> getListingById(@PathVariable String id) {
        return ResponseEntity.ok(ApiResponse.success("Listing retrieved", businessListingService.getListingById(id)));
    }

    @PostMapping
    public ResponseEntity<ApiResponse<BusinessListing>> createListing(@RequestParam(defaultValue = "crops") String type, @RequestBody BusinessListing listing) {
        return ResponseEntity.ok(ApiResponse.success("Listing created", businessListingService.createListing(type, listing)));
    }

    @PostMapping(consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<ApiResponse<BusinessListing>> createListingWithImage(
            @RequestParam(defaultValue = "crops") String type,
            @RequestPart("listing") BusinessListing listing,
            @RequestPart(value = "image", required = false) MultipartFile image) {
        if (image != null && !image.isEmpty()) {
            listing.setImageUrl(cloudinaryService.uploadImage(image));
        }
        return ResponseEntity.ok(ApiResponse.success("Listing created", businessListingService.createListing(type, listing)));
    }

    @PostMapping("/batch")
    public ResponseEntity<ApiResponse<List<BusinessListing>>> createBatchListings(@RequestParam(defaultValue = "crops") String type, @RequestBody List<BusinessListing> listings) {
        return ResponseEntity.ok(ApiResponse.success("Batch listings created", businessListingService.createMultipleListings(type, listings)));
    }

    @PutMapping("/{id}")
    public ResponseEntity<ApiResponse<BusinessListing>> updateListing(@RequestParam(defaultValue = "crops") String type, @PathVariable String id, @RequestBody BusinessListing updates) {
        return ResponseEntity.ok(ApiResponse.success("Listing updated", businessListingService.updateListing(type, id, updates)));
    }

    @PutMapping(value = "/{id}", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<ApiResponse<BusinessListing>> updateListingWithImage(
            @RequestParam(defaultValue = "crops") String type,
            @PathVariable String id,
            @RequestPart("listing") BusinessListing updates,
            @RequestPart(value = "image", required = false) MultipartFile image) {
        if (image != null && !image.isEmpty()) {
            updates.setImageUrl(cloudinaryService.uploadImage(image));
        }
        return ResponseEntity.ok(ApiResponse.success("Listing updated", businessListingService.updateListing(type, id, updates)));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<ApiResponse<Void>> deleteListing(@RequestParam(defaultValue = "crops") String type, @PathVariable String id) {
        businessListingService.deleteListing(type, id);
        return ResponseEntity.ok(ApiResponse.success("Listing deleted", null));
    }
}
