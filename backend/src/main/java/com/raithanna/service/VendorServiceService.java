package com.raithanna.service;

import com.raithanna.entity.MachineryRequest;
import com.raithanna.entity.VendorService;
import com.raithanna.exception.ResourceNotFoundException;
import com.raithanna.repository.MachineryRequestRepository;
import com.raithanna.repository.VendorServiceRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

@Service
public class VendorServiceService {

    @Autowired
    private VendorServiceRepository vendorServiceRepository;

    @Autowired
    private CloudinaryService cloudinaryService;

    @Autowired
    private MachineryRequestRepository machineryRequestRepository;

    public List<VendorService> getAllServices() {
        return vendorServiceRepository.findAllByOptionalType(null);
    }

    public List<VendorService> getServicesByType(String serviceType) {
        return vendorServiceRepository.findAllByOptionalType(serviceType);
    }

    public List<VendorService> getServices(String type, String vendorId, String phone) {
        String vid = (vendorId != null && !vendorId.isBlank()) ? vendorId.trim() : null;
        String vphone = (phone != null && !phone.isBlank()) ? phone.trim() : null;
        if (vid != null || vphone != null) {
            return vendorServiceRepository.findByVendorAndOptionalType(type, vid, vphone);
        }
        return vendorServiceRepository.findAllByOptionalType(type);
    }

    public List<VendorService> getServicesByVendor(String type, String vendorId, String phone) {
        String vid = (vendorId != null && !vendorId.isBlank()) ? vendorId.trim() : null;
        String vphone = (phone != null && !phone.isBlank()) ? phone.trim() : null;
        if (vphone == null && vid != null && vid.contains("-")) {
            String candidate = vid.substring(vid.lastIndexOf("-") + 1);
            if (candidate.matches("\\d{10}")) {
                vphone = candidate;
            }
        }
        if (vid == null && vphone == null) {
            return List.of();
        }
        return vendorServiceRepository.findByVendorAndOptionalType(type, vid, vphone);
    }

    public List<VendorService> getServicesByVendorId(String vendorId) {
        return vendorServiceRepository.findByVendorIdOrderByCreatedAtDesc(vendorId);
    }

    public VendorService getServiceById(String id) {
        return vendorServiceRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Vendor service not found with id: " + id));
    }

    public VendorService createService(VendorService service) {
        if (service.getId() == null || service.getId().isBlank()) {
            String typePrefix = (service.getServiceType() != null && !service.getServiceType().isBlank())
                    ? service.getServiceType().toLowerCase()
                    : "service";
            service.setId(typePrefix + "-" + System.currentTimeMillis() + "-" + UUID.randomUUID().toString().substring(0, 6));
        }
        if (service.getServiceType() != null) {
            service.setServiceType(service.getServiceType().toUpperCase());
        } else {
            service.setServiceType("GENERAL");
        }
        if (service.getStatus() == null || service.getStatus().isBlank()) {
            service.setStatus("Active");
        }
        service.syncFields();
        CloudinaryService.rejectInlineImageData(service.getImageUrl());
        return vendorServiceRepository.save(service);
    }

    public VendorService updateService(String id, VendorService updates) {
        VendorService existing = getServiceById(id);
        String oldImageUrl = existing.getImageUrl();

        if (updates.getServiceType() != null && !updates.getServiceType().isBlank()) existing.setServiceType(updates.getServiceType().toUpperCase());
        if (updates.getTitle() != null) existing.setTitle(updates.getTitle());
        if (updates.getServiceName() != null) existing.setServiceName(updates.getServiceName());
        if (updates.getProductName() != null) existing.setProductName(updates.getProductName());
        if (updates.getMachineName() != null) existing.setMachineName(updates.getMachineName());
        if (updates.getCategory() != null) existing.setCategory(updates.getCategory());
        if (updates.getMainCategory() != null) existing.setMainCategory(updates.getMainCategory());
        if (updates.getSubCategory() != null) existing.setSubCategory(updates.getSubCategory());
        if (updates.getBrand() != null) existing.setBrand(updates.getBrand());
        if (updates.getCompany() != null) existing.setCompany(updates.getCompany());
        if (updates.getRate() != null) existing.setRate(updates.getRate());
        if (updates.getPrice() != null) existing.setPrice(updates.getPrice());
        if (updates.getUnit() != null) existing.setUnit(updates.getUnit());
        if (updates.getPriceUnit() != null) existing.setPriceUnit(updates.getPriceUnit());
        if (updates.getQuantity() != null) existing.setQuantity(updates.getQuantity());
        if (updates.getQuantityAvailable() != null) existing.setQuantityAvailable(updates.getQuantityAvailable());
        if (updates.getCapacity() != null) existing.setCapacity(updates.getCapacity());
        if (updates.getServiceArea() != null) existing.setServiceArea(updates.getServiceArea());
        if (updates.getLocation() != null) existing.setLocation(updates.getLocation());
        if (updates.getContactNumber() != null) existing.setContactNumber(updates.getContactNumber());
        if (updates.getDescription() != null) existing.setDescription(updates.getDescription());
        if (updates.getImageUrl() != null && !updates.getImageUrl().isBlank()) existing.setImageUrl(updates.getImageUrl());
        if (updates.getDocumentUrl() != null) existing.setDocumentUrl(updates.getDocumentUrl());
        if (updates.getStatus() != null) existing.setStatus(updates.getStatus());
        if (updates.getExtraDataJson() != null) existing.setExtraDataJson(updates.getExtraDataJson());
        if (updates.getVendorName() != null) existing.setVendorName(updates.getVendorName());
        if (updates.getVendorPhone() != null) existing.setVendorPhone(updates.getVendorPhone());

        existing.syncFields();
        CloudinaryService.rejectInlineImageData(existing.getImageUrl());
        VendorService savedService = vendorServiceRepository.save(existing);
        if (!java.util.Objects.equals(oldImageUrl, savedService.getImageUrl())) {
            cloudinaryService.deleteImage(oldImageUrl);
        }
        return savedService;
    }

    public List<VendorService> saveServices(String serviceType, List<VendorService> services, String vendorId, String phone) {
        List<VendorService> result = new ArrayList<>();
        String normalizedType = (serviceType != null && !serviceType.isBlank()) ? serviceType.toUpperCase() : "GENERAL";

        for (VendorService s : services) {
            s.setServiceType(normalizedType);
            if ((s.getVendorId() == null || s.getVendorId().isBlank()) && vendorId != null) {
                s.setVendorId(vendorId);
            }
            if ((s.getVendorPhone() == null || s.getVendorPhone().isBlank()) && phone != null) {
                s.setVendorPhone(phone);
            }
            if ((s.getContactNumber() == null || s.getContactNumber().isBlank()) && phone != null) {
                s.setContactNumber(phone);
            }

            if (s.getId() != null && vendorServiceRepository.existsById(s.getId())) {
                result.add(updateService(s.getId(), s));
            } else {
                result.add(createService(s));
            }
        }
        return result;
    }

    public void deleteService(String id) {
        VendorService existing = vendorServiceRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Vendor service not found: " + id));
        vendorServiceRepository.delete(existing);
        cloudinaryService.deleteImage(existing.getImageUrl());
    }

    public List<MachineryRequest> getAllMachineryRequests() {
        return machineryRequestRepository.findAllByOrderByCreatedAtDesc();
    }

    public MachineryRequest createMachineryRequest(MachineryRequest request) {
        if (request.getId() == null || request.getId().isBlank()) {
            request.setId("machinery-req-" + System.currentTimeMillis() + "-" + UUID.randomUUID().toString().substring(0, 6));
        }
        if (request.getStatus() == null) request.setStatus("Pending");
        if (request.getCreatedAt() == null) request.setCreatedAt(LocalDateTime.now());

        return machineryRequestRepository.save(request);
    }

    public MachineryRequest updateMachineryRequestStatus(String id, String status) {
        MachineryRequest existing = machineryRequestRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Machinery request not found: " + id));
        existing.setStatus(status);
        return machineryRequestRepository.save(existing);
    }
}
