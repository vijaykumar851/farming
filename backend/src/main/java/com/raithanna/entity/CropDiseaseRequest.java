package com.raithanna.entity;

import com.fasterxml.jackson.annotation.JsonAlias;
import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.persistence.*;
import java.time.LocalDateTime;

@Entity
@Table(name = "crop_disease_requests")
public class CropDiseaseRequest {

    @Id
    @Column(length = 100)
    private String id;

    @Column(length = 100)
    private String farmerKey;

    @Column(nullable = false, length = 100)
    private String farmerName;

    @Column(length = 50)
    private String farmerPhone;

    @Column(length = 100)
    private String farmerId;

    @Column(name = "crop_name", length = 100)
    private String cropName;

    @Column(name = "crop", length = 100)
    @JsonProperty("crop")
    @JsonAlias({"cropName", "crop"})
    private String crop;

    @Column(length = 100)
    private String cropCategory;

    @Column(length = 255)
    private String location;

    @Column(length = 50)
    private String dateNoticed;

    @Column(columnDefinition = "TEXT")
    private String symptoms;

    @Column(length = 100)
    private String affectedArea;

    @Column(columnDefinition = "TEXT")
    private String photo;

    @Column(columnDefinition = "TEXT")
    @JsonProperty("photoDataUrl")
    @JsonAlias({"photoUrl", "photoDataUrl"})
    private String photoDataUrl;

    @Column(columnDefinition = "TEXT")
    private String photoUrl;

    @Column(length = 50)
    private String status = "Pending"; // Pending, Diagnosed, Resolved

    private Boolean isDemo = false;

    private LocalDateTime createdAt = LocalDateTime.now();

    public CropDiseaseRequest() {}

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }

    public String getFarmerKey() { return farmerKey; }
    public void setFarmerKey(String farmerKey) { this.farmerKey = farmerKey; }

    public String getFarmerName() { return farmerName; }
    public void setFarmerName(String farmerName) { this.farmerName = farmerName; }

    public String getFarmerPhone() { return farmerPhone; }
    public void setFarmerPhone(String farmerPhone) { this.farmerPhone = farmerPhone; }

    public String getFarmerId() { return farmerId; }
    public void setFarmerId(String farmerId) { this.farmerId = farmerId; }

    public String getCrop() {
        return crop != null && !crop.isBlank() ? crop : cropName;
    }
    public void setCrop(String crop) {
        this.crop = crop;
        this.cropName = crop;
    }

    public String getCropName() {
        return cropName != null && !cropName.isBlank() ? cropName : crop;
    }
    public void setCropName(String cropName) {
        this.cropName = cropName;
        this.crop = cropName;
    }

    public String getCropCategory() { return cropCategory; }
    public void setCropCategory(String cropCategory) { this.cropCategory = cropCategory; }

    public String getLocation() { return location; }
    public void setLocation(String location) { this.location = location; }

    public String getDateNoticed() { return dateNoticed; }
    public void setDateNoticed(String dateNoticed) { this.dateNoticed = dateNoticed; }

    public String getSymptoms() { return symptoms; }
    public void setSymptoms(String symptoms) { this.symptoms = symptoms; }

    public String getAffectedArea() { return affectedArea; }
    public void setAffectedArea(String affectedArea) { this.affectedArea = affectedArea; }

    public String getPhoto() { return photo; }
    public void setPhoto(String photo) { this.photo = photo; }

    public String getPhotoDataUrl() {
        return photoDataUrl != null && !photoDataUrl.isBlank() ? photoDataUrl : photoUrl;
    }
    public void setPhotoDataUrl(String photoDataUrl) {
        this.photoDataUrl = photoDataUrl;
        if (this.photoUrl == null || this.photoUrl.isBlank()) {
            this.photoUrl = photoDataUrl;
        }
    }

    public String getPhotoUrl() {
        return photoUrl != null && !photoUrl.isBlank() ? photoUrl : photoDataUrl;
    }
    public void setPhotoUrl(String photoUrl) {
        this.photoUrl = photoUrl;
        if (this.photoDataUrl == null || this.photoDataUrl.isBlank()) {
            this.photoDataUrl = photoUrl;
        }
    }

    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }

    public Boolean getIsDemo() { return isDemo; }
    public void setIsDemo(Boolean isDemo) { this.isDemo = isDemo; }

    public LocalDateTime getCreatedAt() { return createdAt; }
    public void setCreatedAt(LocalDateTime createdAt) { this.createdAt = createdAt; }
}
