package com.raithanna.service;

import com.raithanna.entity.BusinessListing;
import com.raithanna.repository.BusinessListingRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class BusinessListingServiceTest {

    @Mock
    private BusinessListingRepository businessListingRepository;

    @Mock
    private CloudinaryService cloudinaryService;

    @InjectMocks
    private BusinessListingService businessListingService;

    @Test
    void preservesInventoryItemTypeAndStorageFieldsOnCreate() {
        BusinessListing inventory = new BusinessListing();
        inventory.setType("Tractor");
        inventory.setName("Mahindra 575 DI");
        inventory.setDuration("5");
        inventory.setFarmerId("1");
        inventory.setFarmerPhone("9642417265");

        when(businessListingRepository.save(any(BusinessListing.class))).thenAnswer(inv -> inv.getArgument(0));

        BusinessListing savedInventory = businessListingService.createListing("inventory", inventory);
        assertThat(savedInventory.getType()).isEqualTo("inventory");
        assertThat(savedInventory.getItemType()).isEqualTo("Tractor");
        assertThat(savedInventory.getDuration()).isEqualTo("5");

        BusinessListing storage = new BusinessListing();
        storage.setFacilityName("Green Cold Hub");
        storage.setStorageType("Cold Storage (0-4°C)");
        storage.setTotalCapacity("100");
        storage.setAvailableCapacity("60");
        storage.setCapacityUnit("Metric Tons");
        storage.setRentalPrice("500");

        BusinessListing savedStorage = businessListingService.createListing("storageFacilities", storage);
        assertThat(savedStorage.getType()).isEqualTo("storageFacilities");
        assertThat(savedStorage.getFacilityName()).isEqualTo("Green Cold Hub");
        assertThat(savedStorage.getStorageType()).isEqualTo("Cold Storage (0-4°C)");
        assertThat(savedStorage.getRentalPrice()).isEqualTo("500");
    }

    @Test
    void fetchesFarmerListingsAcrossNormalizedPhoneFormat() {
        BusinessListing crop = new BusinessListing();
        crop.setId("crops-1");
        crop.setType("crops");
        crop.setFarmerId("1");
        crop.setFarmerPhone("+91 9642417265");

        when(businessListingRepository.findByTypeOrderByCreatedAtDesc("crops")).thenReturn(List.of(crop));

        assertThat(businessListingService.getListingsByFarmer("crops", "", "9642417265")).hasSize(1);
        assertThat(businessListingService.getListingsByFarmer("crops", "1", "")).hasSize(1);
        assertThat(businessListingService.getListingsByFarmer("crops", "", "")).isEmpty();
    }

    @Test
    void deletesReplacedCloudinaryImageAfterSavingListing() {
        String oldImageUrl = "https://res.cloudinary.com/iaiyr52d/image/upload/v123/raithanna/old.jpg";
        BusinessListing existing = new BusinessListing();
        existing.setId("listing-1");
        existing.setImageUrl(oldImageUrl);

        BusinessListing updates = new BusinessListing();
        updates.setImageUrl("https://res.cloudinary.com/iaiyr52d/image/upload/f_auto,q_auto/v456/raithanna/new.jpg");
        when(businessListingRepository.findById("listing-1")).thenReturn(Optional.of(existing));
        when(businessListingRepository.save(any(BusinessListing.class))).thenAnswer(invocation -> invocation.getArgument(0));

        businessListingService.updateListing("crops", "listing-1", updates);

        verify(cloudinaryService).deleteImage(oldImageUrl);
    }
}
