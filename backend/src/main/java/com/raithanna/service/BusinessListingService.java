package com.raithanna.service;

import com.raithanna.entity.BusinessListing;
import com.raithanna.exception.ResourceNotFoundException;
import com.raithanna.repository.BusinessListingRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

@Service
public class BusinessListingService {

    @Autowired
    private BusinessListingRepository businessListingRepository;

    @Autowired
    private CloudinaryService cloudinaryService;

    public List<BusinessListing> getListingsByType(String type) {
        if (type == null || type.isBlank()) {
            type = "crops";
        }
        return businessListingRepository.findByTypeOrderByCreatedAtDesc(type);
    }

    public List<BusinessListing> getListingsByFarmerPhone(String phone) {
        return businessListingRepository.findByFarmerPhone(phone);
    }

    public List<BusinessListing> getListingsByFarmer(String type, String farmerId, String phone) {
        String fid = (farmerId != null && !farmerId.isBlank()) ? farmerId.trim() : null;
        String fphoneDigits = normalizePhoneDigits(phone);
        String targetType = (type != null && !type.isBlank()) ? type.trim() : null;
        if (fid == null && fphoneDigits.isEmpty()) {
            return List.of();
        }
        List<BusinessListing> candidates = targetType != null
                ? businessListingRepository.findByTypeOrderByCreatedAtDesc(targetType)
                : businessListingRepository.findAll(org.springframework.data.domain.Sort.by(org.springframework.data.domain.Sort.Direction.DESC, "createdAt"));

        return candidates.stream()
                .filter(item ->
                        (fid != null && fid.equals(item.getFarmerId() != null ? item.getFarmerId().trim() : ""))
                                || (!fphoneDigits.isEmpty() && fphoneDigits.equals(normalizePhoneDigits(item.getFarmerPhone())))
                )
                .toList();
    }

    private String normalizePhoneDigits(String phone) {
        if (phone == null) return "";
        String digits = phone.replaceAll("\\D", "");
        return digits.length() > 10 ? digits.substring(digits.length() - 10) : digits;
    }

    private boolean isListingBucketType(String value) {
        if (value == null) return false;
        return switch (value) {
            case "crops", "inventory", "valueAddition", "storageFacilities", "projects" -> true;
            default -> false;
        };
    }

    public BusinessListing getListingById(String id) {
        return businessListingRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Business listing not found with id: " + id));
    }

    public BusinessListing createListing(String type, BusinessListing listing) {
        if (type == null || type.isBlank()) {
            type = "crops";
        }
        if ((listing.getItemType() == null || listing.getItemType().isBlank())
                && listing.getType() != null && !listing.getType().isBlank()
                && !isListingBucketType(listing.getType())) {
            listing.setItemType(listing.getType());
        }
        listing.setType(type);

        if (listing.getId() == null || listing.getId().isBlank()) {
            listing.setId(type + "-" + System.currentTimeMillis() + "-" + UUID.randomUUID().toString().substring(0, 6));
        }

        // Ensure title, crop, and name are populated
        if (listing.getName() != null && !listing.getName().isBlank()) {
            if (listing.getTitle() == null || listing.getTitle().isBlank()) {
                listing.setTitle(listing.getName());
            }
            if (listing.getCrop() == null || listing.getCrop().isBlank()) {
                listing.setCrop(listing.getName());
            }
        }
        if (listing.getTitle() == null || listing.getTitle().isBlank()) {
            String fallback = listing.getCrop() != null && !listing.getCrop().isBlank()
                    ? listing.getCrop()
                    : (listing.getName() != null && !listing.getName().isBlank()
                    ? listing.getName()
                    : (listing.getFacilityName() != null && !listing.getFacilityName().isBlank()
                    ? listing.getFacilityName()
                    : (listing.getCategory() != null && !listing.getCategory().isBlank()
                    ? listing.getCategory()
                    : "Produce Listing")));
            listing.setTitle(fallback);
        }
        if (listing.getCrop() == null || listing.getCrop().isBlank()) {
            listing.setCrop(listing.getTitle());
        }
        if (listing.getName() == null || listing.getName().isBlank()) {
            listing.setName(listing.getTitle());
        }

        // Ensure image fields are populated
        if (listing.getImageUrl() == null && listing.getImage() != null) {
            listing.setImageUrl(listing.getImage());
        }
        if (listing.getImage() == null && listing.getImageUrl() != null) {
            listing.setImage(listing.getImageUrl());
        }
        CloudinaryService.rejectInlineImageData(listing.getImageUrl());
        CloudinaryService.rejectInlineImageData(listing.getPhoto());

        // Ensure unit fields
        if (listing.getUnit() == null && listing.getQuantityUnit() != null) {
            listing.setUnit(listing.getQuantityUnit());
        }
        if (listing.getQuantityUnit() == null && listing.getUnit() != null) {
            listing.setQuantityUnit(listing.getUnit());
        }

        // Ensure category / farmingType
        if (listing.getCategory() == null && listing.getFarmingType() != null) {
            listing.setCategory(listing.getFarmingType());
        }
        if (listing.getFarmingType() == null && listing.getCategory() != null) {
            listing.setFarmingType(listing.getCategory());
        }

        // Ensure variety / quality
        if (listing.getVariety() == null && listing.getQuality() != null) {
            listing.setVariety(listing.getQuality());
        }
        if (listing.getQuality() == null && listing.getVariety() != null) {
            listing.setQuality(listing.getVariety());
        }

        if (listing.getStatus() == null || listing.getStatus().isBlank()) {
            listing.setStatus("Active");
        }
        if (listing.getCreatedAt() == null) {
            listing.setCreatedAt(LocalDateTime.now());
        }
        listing.setUpdatedAt(LocalDateTime.now());

        return businessListingRepository.save(listing);
    }

    public List<BusinessListing> createMultipleListings(String type, List<BusinessListing> listings) {
        List<BusinessListing> savedList = new ArrayList<>();
        if (listings == null) return savedList;
        for (BusinessListing listing : listings) {
            savedList.add(createListing(type, listing));
        }
        return savedList;
    }

    public BusinessListing updateListing(String type, String id, BusinessListing updates) {
        BusinessListing existing = getListingById(id);

        if (updates.getTitle() != null) existing.setTitle(updates.getTitle());
        if (updates.getCrop() != null) existing.setCrop(updates.getCrop());
        if (updates.getName() != null) existing.setName(updates.getName());
        if (updates.getCompany() != null) existing.setCompany(updates.getCompany());
        if (updates.getBrand() != null) existing.setBrand(updates.getBrand());
        if (updates.getPriceBasis() != null) existing.setPriceBasis(updates.getPriceBasis());
        if (updates.getCategory() != null) existing.setCategory(updates.getCategory());
        if (updates.getFarmingType() != null) existing.setFarmingType(updates.getFarmingType());
        if (updates.getVariety() != null) existing.setVariety(updates.getVariety());
        if (updates.getQuality() != null) existing.setQuality(updates.getQuality());
        if (updates.getQuantity() != null) existing.setQuantity(updates.getQuantity());
        if (updates.getUnit() != null) existing.setUnit(updates.getUnit());
        if (updates.getQuantityUnit() != null) existing.setQuantityUnit(updates.getQuantityUnit());
        if (updates.getPrice() != null) existing.setPrice(updates.getPrice());
        if (updates.getPricePerUnit() != null) existing.setPricePerUnit(updates.getPricePerUnit());
        if (updates.getPriceUnit() != null) existing.setPriceUnit(updates.getPriceUnit());
        if (updates.getLandAcres() != null) existing.setLandAcres(updates.getLandAcres());
        if (updates.getListingType() != null) existing.setListingType(updates.getListingType());
        if (updates.getLocation() != null) existing.setLocation(updates.getLocation());
        if (updates.getFarmerName() != null) existing.setFarmerName(updates.getFarmerName());
        if (updates.getFarmerPhone() != null) existing.setFarmerPhone(updates.getFarmerPhone());
        if (updates.getStatus() != null) existing.setStatus(updates.getStatus());
        String oldImageUrl = existing.getImageUrl();
        String updatedImageUrl = updates.getImageUrl() != null
                ? updates.getImageUrl()
                : updates.getImage();
        if (updatedImageUrl != null) {
            CloudinaryService.rejectInlineImageData(updatedImageUrl);
            existing.setImageUrl(updatedImageUrl);
            existing.setImage(updatedImageUrl);
        }
        CloudinaryService.rejectInlineImageData(updates.getPhoto());
        if (updates.getDescription() != null) existing.setDescription(updates.getDescription());
        if (updates.getHarvestDate() != null) existing.setHarvestDate(updates.getHarvestDate());
        if (updates.getAdditionalDetailsJson() != null) existing.setAdditionalDetailsJson(updates.getAdditionalDetailsJson());
        if (updates.getItemType() != null) existing.setItemType(updates.getItemType());
        else if (updates.getType() != null && !updates.getType().isBlank() && !isListingBucketType(updates.getType())) {
            existing.setItemType(updates.getType());
        }
        if (updates.getDuration() != null) existing.setDuration(updates.getDuration());
        if (updates.getListingSource() != null) existing.setListingSource(updates.getListingSource());
        if (updates.getOrganicStatus() != null) existing.setOrganicStatus(updates.getOrganicStatus());
        if (updates.getFacilityName() != null) existing.setFacilityName(updates.getFacilityName());
        if (updates.getFacilityType() != null) existing.setFacilityType(updates.getFacilityType());
        if (updates.getStorageType() != null) existing.setStorageType(updates.getStorageType());
        if (updates.getTotalCapacity() != null) existing.setTotalCapacity(updates.getTotalCapacity());
        if (updates.getAvailableCapacity() != null) existing.setAvailableCapacity(updates.getAvailableCapacity());
        if (updates.getCapacityUnit() != null) existing.setCapacityUnit(updates.getCapacityUnit());
        if (updates.getSuitableCrops() != null) existing.setSuitableCrops(updates.getSuitableCrops());
        if (updates.getRentalPrice() != null) existing.setRentalPrice(updates.getRentalPrice());
        if (updates.getWeightUnit() != null) existing.setWeightUnit(updates.getWeightUnit());
        if (updates.getRentalDuration() != null) existing.setRentalDuration(updates.getRentalDuration());
        if (updates.getCapacity() != null) existing.setCapacity(updates.getCapacity());
        if (updates.getContact() != null) existing.setContact(updates.getContact());
        if (updates.getDetails() != null) existing.setDetails(updates.getDetails());

        existing.setUpdatedAt(LocalDateTime.now());
        BusinessListing savedListing = businessListingRepository.save(existing);
        if (!java.util.Objects.equals(oldImageUrl, savedListing.getImageUrl())) {
            cloudinaryService.deleteImage(oldImageUrl);
        }
        return savedListing;
    }

    public void deleteListing(String type, String id) {
        BusinessListing existing = getListingById(id);
        businessListingRepository.delete(existing);
        cloudinaryService.deleteImage(existing.getImageUrl());
    }
}
