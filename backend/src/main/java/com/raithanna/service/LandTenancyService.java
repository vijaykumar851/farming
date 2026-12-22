package com.raithanna.service;

import com.raithanna.entity.LandListing;
import com.raithanna.entity.LeaseApplication;
import com.raithanna.exception.ResourceNotFoundException;
import com.raithanna.repository.LandListingRepository;
import com.raithanna.repository.LeaseApplicationRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

@Service
@Transactional
public class LandTenancyService {

    @Autowired
    private LandListingRepository landListingRepository;

    @Autowired
    private LeaseApplicationRepository leaseApplicationRepository;

    @Autowired
    private CloudinaryService cloudinaryService;

    public List<LandListing> getAllLands() {
        return landListingRepository.findAllByOrderByCreatedAtDesc();
    }

    public List<LandListing> getAvailableLands() {
        return landListingRepository.findByAvailableOrderByCreatedAtDesc(true);
    }

    public List<LandListing> getOwnerLands(String ownerId) {
        return getOwnerLands(ownerId, null);
    }

    public List<LandListing> getOwnerLands(String ownerId, String ownerPhone) {
        String normalizedOwnerId = (ownerId != null && !ownerId.isBlank() && !"_".equals(ownerId) && !"all".equalsIgnoreCase(ownerId))
                ? ownerId.trim()
                : null;
        String normalizedPhoneDigits = normalizePhoneDigits(ownerPhone);
        if (normalizedOwnerId == null && normalizedPhoneDigits.isEmpty()) {
            return List.of();
        }
        return landListingRepository.findAllByOrderByCreatedAtDesc().stream()
                .filter(land ->
                        (normalizedOwnerId != null && normalizedOwnerId.equals(land.getOwnerId() != null ? land.getOwnerId().trim() : ""))
                                || (!normalizedPhoneDigits.isEmpty() && normalizedPhoneDigits.equals(normalizePhoneDigits(land.getOwnerPhone())))
                )
                .toList();
    }

    private String normalizePhoneDigits(String phone) {
        if (phone == null) return "";
        String digits = phone.replaceAll("\\D", "");
        return digits.length() > 10 ? digits.substring(digits.length() - 10) : digits;
    }

    private String buildLandLocation(LandListing land) {
        if (land.getLocation() != null && !land.getLocation().isBlank()) {
            return land.getLocation().trim();
        }
        return java.util.stream.Stream.of(land.getVillage(), land.getMandal(), land.getDistrict(), land.getState())
                .filter(part -> part != null && !part.isBlank())
                .map(String::trim)
                .collect(java.util.stream.Collectors.joining(", "));
    }

    public LandListing getLandById(String id) {
        return landListingRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Land listing not found with id: " + id));
    }

    public LandListing createLandListing(LandListing listing) {
        if (listing.getId() == null || listing.getId().isBlank()) {
            listing.setId("land-" + System.currentTimeMillis() + "-" + UUID.randomUUID().toString().substring(0, 6));
        }
        if (listing.getUnit() == null || listing.getUnit().isBlank()) listing.setUnit("Acres");
        if (listing.getAvailable() == null) listing.setAvailable(true);
        if (listing.getCreatedAt() == null) listing.setCreatedAt(LocalDateTime.now());
        String resolvedLocation = buildLandLocation(listing);
        if (!resolvedLocation.isEmpty()) listing.setLocation(resolvedLocation);
        CloudinaryService.rejectInlineImageData(listing.getImageUrl());

        return landListingRepository.save(listing);
    }

    public LandListing updateLandListing(String id, LandListing updates) {
        LandListing existing = getLandById(id);
        String oldImageUrl = existing.getImageUrl();

        if (updates.getSurveyNumber() != null) existing.setSurveyNumber(updates.getSurveyNumber());
        if (updates.getLandName() != null) existing.setLandName(updates.getLandName());
        if (updates.getArea() != null) existing.setArea(updates.getArea());
        if (updates.getUnit() != null) existing.setUnit(updates.getUnit());
        if (updates.getState() != null) existing.setState(updates.getState());
        if (updates.getDistrict() != null) existing.setDistrict(updates.getDistrict());
        if (updates.getMandal() != null) existing.setMandal(updates.getMandal());
        if (updates.getVillage() != null) existing.setVillage(updates.getVillage());
        if (updates.getLocation() != null) existing.setLocation(updates.getLocation());
        if (updates.getSoilType() != null) existing.setSoilType(updates.getSoilType());
        if (updates.getSoilFertility() != null) existing.setSoilFertility(updates.getSoilFertility());
        if (updates.getRoadAccess() != null) existing.setRoadAccess(updates.getRoadAccess());
        if (updates.getWaterSource() != null) existing.setWaterSource(updates.getWaterSource());
        if (updates.getExpectedRent() != null) existing.setExpectedRent(updates.getExpectedRent());
        if (updates.getLeaseDuration() != null) existing.setLeaseDuration(updates.getLeaseDuration());
        if (updates.getPaymentFrequency() != null) existing.setPaymentFrequency(updates.getPaymentFrequency());
        if (updates.getLegalAuthority() != null) existing.setLegalAuthority(updates.getLegalAuthority());
        if (updates.getLeaseConditions() != null) existing.setLeaseConditions(updates.getLeaseConditions());
        if (updates.getOwnershipDocument() != null) existing.setOwnershipDocument(updates.getOwnershipDocument());
        if (updates.getSoilTestReport() != null) existing.setSoilTestReport(updates.getSoilTestReport());
        if (updates.getNearbyFacilities() != null) existing.setNearbyFacilities(updates.getNearbyFacilities());
        if (updates.getAvailable() != null) existing.setAvailable(updates.getAvailable());
        if (updates.getImageUrl() != null) {
            CloudinaryService.rejectInlineImageData(updates.getImageUrl());
            existing.setImageUrl(updates.getImageUrl());
        }

        if (updates.getLocation() == null && (updates.getVillage() != null || updates.getMandal() != null || updates.getDistrict() != null || updates.getState() != null)) {
            String resolvedLocation = buildLandLocation(existing);
            if (!resolvedLocation.isEmpty()) existing.setLocation(resolvedLocation);
        }

        LandListing savedListing = landListingRepository.save(existing);
        if (!java.util.Objects.equals(oldImageUrl, savedListing.getImageUrl())) {
            deleteImageAfterCommit(oldImageUrl);
        }
        return savedListing;
    }

    public void deleteLandListing(String id) {
        LandListing existing = getLandById(id);
        landListingRepository.delete(existing);
        deleteImageAfterCommit(existing.getImageUrl());
    }

    public List<LeaseApplication> getTenantApplications(String tenantPhone) {
        return leaseApplicationRepository.findByTenantPhone(tenantPhone);
    }

    public LeaseApplication submitApplication(String listingId, LeaseApplication application) {
        LandListing land = getLandById(listingId);

        if (application.getId() == null || application.getId().isBlank()) {
            application.setId("application-" + System.currentTimeMillis() + "-" + UUID.randomUUID().toString().substring(0, 6));
        }
        application.setLandListing(land);
        application.setStatus("Application Submitted");
        application.setDate(LocalDate.now().toString());
        application.setCreatedAt(LocalDateTime.now());

        return leaseApplicationRepository.save(application);
    }

    public LeaseApplication negotiateApplication(String applicationId, Double counterRent) {
        LeaseApplication app = leaseApplicationRepository.findById(applicationId)
                .orElseThrow(() -> new ResourceNotFoundException("Lease application not found with id: " + applicationId));

        app.setOfferedRent(counterRent);
        app.setStatus("Under Negotiation");
        app.setDate(LocalDate.now().toString());

        return leaseApplicationRepository.save(app);
    }

    public LeaseApplication acceptApplication(String applicationId) {
        LeaseApplication app = leaseApplicationRepository.findById(applicationId)
                .orElseThrow(() -> new ResourceNotFoundException("Lease application not found with id: " + applicationId));

        LandListing land = app.getLandListing();
        String agreementNo = "LSE-" + app.getId();
        String today = LocalDate.now().toString();

        app.setStatus("Agreement Finalized");
        app.setAgreementNo(agreementNo);
        app.setAgreementDate(today);

        String sampleAgreement = "{\"agreementNo\":\"" + agreementNo + "\","
                + "\"agreementDate\":\"" + today + "\","
                + "\"status\":\"Agreement Finalized\","
                + "\"landowner\":\"" + (land != null ? land.getOwnerName() : "") + "\","
                + "\"landownerPhone\":\"" + (land != null ? land.getOwnerPhone() : "") + "\","
                + "\"tenant\":\"" + app.getTenantName() + "\","
                + "\"tenantPhone\":\"" + app.getTenantPhone() + "\","
                + "\"landTitle\":\"" + (land != null ? land.getLandName() : "") + "\","
                + "\"landArea\":\"" + (land != null ? land.getArea() + " " + land.getUnit() : "") + "\","
                + "\"annualRent\":" + app.getOfferedRent() + ","
                + "\"paymentSchedule\":\"" + (land != null && land.getPaymentFrequency() != null ? land.getPaymentFrequency() : "As agreed by both parties") + "\","
                + "\"duration\":\"" + (app.getProposedDuration() != null ? app.getProposedDuration() : "2 Years") + "\"}";

        app.setSampleAgreementJson(sampleAgreement);
        return leaseApplicationRepository.save(app);
    }

    private void deleteImageAfterCommit(String imageUrl) {
        if (imageUrl == null || imageUrl.isBlank()) return;

        if (!TransactionSynchronizationManager.isSynchronizationActive()) {
            cloudinaryService.deleteImage(imageUrl);
            return;
        }

        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override
            public void afterCommit() {
                cloudinaryService.deleteImage(imageUrl);
            }
        });
    }
}
