package com.raithanna.entity;

import com.fasterxml.jackson.annotation.JsonAlias;
import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.persistence.*;
import java.time.LocalDateTime;

@Entity
@Table(name = "business_listings")
public class BusinessListing {

    @Id
    @Column(length = 100)
    private String id;

    @Column(nullable = false, length = 50)
    private String type = "crops"; // crops, inventory, valueAddition, storageFacilities, projects

    @Column(length = 200)
    @JsonProperty("title")
    @JsonAlias({"title", "crop", "name", "itemName", "machineName", "productName", "facilityName"})
    private String title;

    @Column(length = 100)
    @JsonProperty("crop")
    @JsonAlias({"crop", "title", "name", "itemName", "machineName", "productName"})
    private String crop;

    @Column(length = 200)
    @JsonProperty("name")
    @JsonAlias({"name", "itemName", "machineName", "productName", "facilityName", "title", "crop"})
    private String name;

    @Column(length = 150)
    @JsonProperty("company")
    @JsonAlias({"company", "brand", "vendorName", "businessName", "ownerName"})
    private String company;

    @Column(length = 100)
    @JsonProperty("brand")
    @JsonAlias({"brand", "company"})
    private String brand;

    @Column(length = 100)
    @JsonProperty("priceBasis")
    @JsonAlias({"priceBasis", "duration", "pricingBasis"})
    private String priceBasis;

    @Column(length = 100)
    @JsonProperty("category")
    @JsonAlias({"category", "farmingType"})
    private String category;

    @Column(length = 100)
    @JsonProperty("farmingType")
    @JsonAlias({"farmingType", "category"})
    private String farmingType;

    @Column(length = 100)
    @JsonProperty("variety")
    @JsonAlias({"variety", "quality"})
    private String variety;

    @Column(length = 100)
    @JsonProperty("quality")
    @JsonAlias({"quality", "variety"})
    private String quality;

    private Double quantity;

    @Column(length = 50)
    @JsonProperty("unit")
    @JsonAlias({"unit", "quantityUnit"})
    private String unit;

    @Column(length = 50)
    @JsonProperty("quantityUnit")
    @JsonAlias({"quantityUnit", "unit"})
    private String quantityUnit;

    private Double price;

    private Double pricePerUnit;

    @Column(length = 50)
    @JsonProperty("priceUnit")
    private String priceUnit;

    @Column(length = 50)
    @JsonProperty("landAcres")
    private String landAcres;

    @Column(length = 100)
    @JsonProperty("listingType")
    private String listingType = "Direct farmer sale";

    @Column(length = 255)
    private String location;

    @Column(length = 100)
    private String farmerName;

    @Column(length = 50)
    private String farmerPhone;

    @Column(length = 100)
    private String farmerId;

    @Column(length = 50)
    private String status = "Active";

    @Column(columnDefinition = "TEXT")
    @JsonProperty("imageUrl")
    @JsonAlias({"imageUrl", "image"})
    private String imageUrl;

    @Column(columnDefinition = "TEXT")
    @JsonProperty("image")
    @JsonAlias({"image", "imageUrl"})
    private String image;

    @Column(columnDefinition = "TEXT")
    private String photo;

    @Column(columnDefinition = "TEXT")
    private String description;

    @Column(length = 50)
    private String harvestDate;

    @Column(columnDefinition = "TEXT")
    private String additionalDetailsJson;

    @Column(length = 100)
    private String itemType;

    @Column(length = 50)
    private String duration;

    @Column(length = 50)
    private String listingSource;

    @Column(length = 50)
    private String organicStatus;

    @Column(length = 200)
    private String facilityName;

    @Column(length = 120)
    private String facilityType;

    @Column(length = 120)
    private String storageType;

    @Column(length = 50)
    private String totalCapacity;

    @Column(length = 50)
    private String availableCapacity;

    @Column(length = 50)
    private String capacityUnit;

    @Column(length = 255)
    private String suitableCrops;

    @Column(length = 50)
    private String rentalPrice;

    @Column(length = 50)
    private String weightUnit;

    @Column(length = 50)
    private String rentalDuration;

    @Column(length = 50)
    private String capacity;

    @Column(length = 50)
    private String contact;

    @Column(columnDefinition = "TEXT")
    private String details;

    private LocalDateTime createdAt = LocalDateTime.now();
    private LocalDateTime updatedAt = LocalDateTime.now();

    public BusinessListing() {}

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }

    public String getType() { return type; }
    public void setType(String type) { this.type = type; }

    public String getTitle() {
        if (title != null && !title.isBlank()) return title;
        if (name != null && !name.isBlank()) return name;
        return crop;
    }
    public void setTitle(String title) {
        this.title = title;
        if (this.crop == null || this.crop.isBlank()) this.crop = title;
        if (this.name == null || this.name.isBlank()) this.name = title;
    }

    public String getCrop() {
        if (crop != null && !crop.isBlank()) return crop;
        if (title != null && !title.isBlank()) return title;
        return name;
    }
    public void setCrop(String crop) {
        this.crop = crop;
        if (this.title == null || this.title.isBlank()) this.title = crop;
        if (this.name == null || this.name.isBlank()) this.name = crop;
    }

    public String getName() {
        if (name != null && !name.isBlank()) return name;
        if (title != null && !title.isBlank()) return title;
        return crop;
    }
    public void setName(String name) {
        this.name = name;
        if (this.title == null || this.title.isBlank()) this.title = name;
        if (this.crop == null || this.crop.isBlank()) this.crop = name;
    }

    public String getCompany() {
        return company != null && !company.isBlank() ? company : brand;
    }
    public void setCompany(String company) {
        this.company = company;
        if (this.brand == null || this.brand.isBlank()) this.brand = company;
    }

    public String getBrand() {
        return brand != null && !brand.isBlank() ? brand : company;
    }
    public void setBrand(String brand) {
        this.brand = brand;
        if (this.company == null || this.company.isBlank()) this.company = brand;
    }

    public String getPriceBasis() { return priceBasis; }
    public void setPriceBasis(String priceBasis) { this.priceBasis = priceBasis; }

    public String getCategory() {
        return category != null && !category.isBlank() ? category : farmingType;
    }
    public void setCategory(String category) {
        this.category = category;
        if (this.farmingType == null || this.farmingType.isBlank()) this.farmingType = category;
    }

    public String getFarmingType() {
        return farmingType != null && !farmingType.isBlank() ? farmingType : category;
    }
    public void setFarmingType(String farmingType) {
        this.farmingType = farmingType;
        if (this.category == null || this.category.isBlank()) this.category = farmingType;
    }

    public String getVariety() {
        return variety != null && !variety.isBlank() ? variety : quality;
    }
    public void setVariety(String variety) {
        this.variety = variety;
        if (this.quality == null || this.quality.isBlank()) this.quality = variety;
    }

    public String getQuality() {
        return quality != null && !quality.isBlank() ? quality : variety;
    }
    public void setQuality(String quality) {
        this.quality = quality;
        if (this.variety == null || this.variety.isBlank()) this.variety = quality;
    }

    public Double getQuantity() { return quantity; }
    public void setQuantity(Double quantity) { this.quantity = quantity; }

    public String getUnit() {
        return unit != null && !unit.isBlank() ? unit : quantityUnit;
    }
    public void setUnit(String unit) {
        this.unit = unit;
        if (this.quantityUnit == null || this.quantityUnit.isBlank()) this.quantityUnit = unit;
    }

    public String getQuantityUnit() {
        return quantityUnit != null && !quantityUnit.isBlank() ? quantityUnit : unit;
    }
    public void setQuantityUnit(String quantityUnit) {
        this.quantityUnit = quantityUnit;
        if (this.unit == null || this.unit.isBlank()) this.unit = quantityUnit;
    }

    public Double getPrice() { return price; }
    public void setPrice(Double price) { this.price = price; }

    public Double getPricePerUnit() { return pricePerUnit; }
    public void setPricePerUnit(Double pricePerUnit) { this.pricePerUnit = pricePerUnit; }

    public String getPriceUnit() { return priceUnit; }
    public void setPriceUnit(String priceUnit) { this.priceUnit = priceUnit; }

    public String getLandAcres() { return landAcres; }
    public void setLandAcres(String landAcres) { this.landAcres = landAcres; }

    public String getListingType() { return listingType; }
    public void setListingType(String listingType) { this.listingType = listingType; }

    public String getLocation() { return location; }
    public void setLocation(String location) { this.location = location; }

    public String getFarmerName() { return farmerName; }
    public void setFarmerName(String farmerName) { this.farmerName = farmerName; }

    public String getFarmerPhone() { return farmerPhone; }
    public void setFarmerPhone(String farmerPhone) { this.farmerPhone = farmerPhone; }

    public String getFarmerId() { return farmerId; }
    public void setFarmerId(String farmerId) { this.farmerId = farmerId; }

    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }

    public String getImageUrl() {
        return imageUrl != null && !imageUrl.isBlank() ? imageUrl : image;
    }
    public void setImageUrl(String imageUrl) {
        this.imageUrl = imageUrl;
        if (this.image == null || this.image.isBlank()) this.image = imageUrl;
    }

    public String getImage() {
        return image != null && !image.isBlank() ? image : imageUrl;
    }
    public void setImage(String image) {
        this.image = image;
        if (this.imageUrl == null || this.imageUrl.isBlank()) this.imageUrl = image;
    }

    public String getPhoto() { return photo; }
    public void setPhoto(String photo) { this.photo = photo; }

    public String getDescription() { return description; }
    public void setDescription(String description) { this.description = description; }

    public String getHarvestDate() { return harvestDate; }
    public void setHarvestDate(String harvestDate) { this.harvestDate = harvestDate; }

    public String getAdditionalDetailsJson() { return additionalDetailsJson; }
    public void setAdditionalDetailsJson(String additionalDetailsJson) {
        if (additionalDetailsJson != null || this.additionalDetailsJson == null) {
            this.additionalDetailsJson = additionalDetailsJson;
        }
    }

    public String getExtraDataJson() { return additionalDetailsJson; }
    public void setExtraDataJson(String extraDataJson) {
        if (extraDataJson != null && !extraDataJson.isBlank()) {
            this.additionalDetailsJson = extraDataJson;
        }
    }

    public String getItemType() { return itemType; }
    public void setItemType(String itemType) { this.itemType = itemType; }

    public String getDuration() { return duration; }
    public void setDuration(String duration) { this.duration = duration; }

    public String getListingSource() { return listingSource; }
    public void setListingSource(String listingSource) { this.listingSource = listingSource; }

    public String getOrganicStatus() { return organicStatus; }
    public void setOrganicStatus(String organicStatus) { this.organicStatus = organicStatus; }

    public String getFacilityName() {
        return facilityName != null && !facilityName.isBlank() ? facilityName : getTitle();
    }
    public void setFacilityName(String facilityName) {
        this.facilityName = facilityName;
        if (facilityName != null && !facilityName.isBlank()) {
            if (this.title == null || this.title.isBlank()) this.title = facilityName;
            if (this.name == null || this.name.isBlank()) this.name = facilityName;
        }
    }

    public String getFacilityType() { return facilityType; }
    public void setFacilityType(String facilityType) { this.facilityType = facilityType; }

    public String getStorageType() { return storageType; }
    public void setStorageType(String storageType) { this.storageType = storageType; }

    public String getTotalCapacity() { return totalCapacity; }
    public void setTotalCapacity(String totalCapacity) { this.totalCapacity = totalCapacity; }

    public String getAvailableCapacity() { return availableCapacity; }
    public void setAvailableCapacity(String availableCapacity) { this.availableCapacity = availableCapacity; }

    public String getCapacityUnit() { return capacityUnit; }
    public void setCapacityUnit(String capacityUnit) { this.capacityUnit = capacityUnit; }

    public String getSuitableCrops() { return suitableCrops; }
    public void setSuitableCrops(String suitableCrops) { this.suitableCrops = suitableCrops; }

    public String getRentalPrice() { return rentalPrice; }
    public void setRentalPrice(String rentalPrice) { this.rentalPrice = rentalPrice; }

    public String getWeightUnit() { return weightUnit; }
    public void setWeightUnit(String weightUnit) { this.weightUnit = weightUnit; }

    public String getRentalDuration() { return rentalDuration; }
    public void setRentalDuration(String rentalDuration) { this.rentalDuration = rentalDuration; }

    public String getCapacity() { return capacity; }
    public void setCapacity(String capacity) { this.capacity = capacity; }

    public String getContact() { return contact; }
    public void setContact(String contact) { this.contact = contact; }

    public String getDetails() { return details; }
    public void setDetails(String details) { this.details = details; }

    public LocalDateTime getCreatedAt() { return createdAt; }
    public void setCreatedAt(LocalDateTime createdAt) { this.createdAt = createdAt; }

    public LocalDateTime getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(LocalDateTime updatedAt) { this.updatedAt = updatedAt; }
}
