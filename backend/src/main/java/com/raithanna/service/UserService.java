package com.raithanna.service;

import com.raithanna.entity.User;
import com.raithanna.exception.ResourceNotFoundException;
import com.raithanna.repository.UserRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

@Service
public class UserService {

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private CloudinaryService cloudinaryService;

    public List<User> getAllUsers() {
        return userRepository.findAll();
    }

    public User getUserById(Long id) {
        return userRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("User not found with id: " + id));
    }

    public User getUserByMobile(String mobile) {
        return userRepository.findByMobile(mobile)
                .orElseThrow(() -> new ResourceNotFoundException("User not found with mobile: " + mobile));
    }

    public User updateProfile(String mobile, Map<String, Object> updates) {
        User user = getUserByMobile(mobile);
        String oldProfileImage = user.getProfileImage();

        if (updates.containsKey("fullName") && updates.get("fullName") != null) user.setFullName(String.valueOf(updates.get("fullName")));
        if (updates.containsKey("ownerName") && updates.get("ownerName") != null) {
            String ownerName = String.valueOf(updates.get("ownerName"));
            user.setOwnerName(ownerName);
            if (!updates.containsKey("fullName") || updates.get("fullName") == null) {
                user.setFullName(ownerName);
            }
        }
        if (updates.containsKey("email")) user.setEmail((String) updates.get("email"));
        if (updates.containsKey("businessName")) user.setBusinessName((String) updates.get("businessName"));
        if (updates.containsKey("state")) user.setState((String) updates.get("state"));
        if (updates.containsKey("district")) user.setDistrict((String) updates.get("district"));
        if (updates.containsKey("mandal")) user.setMandal((String) updates.get("mandal"));
        if (updates.containsKey("village")) user.setVillage((String) updates.get("village"));
        if (updates.containsKey("address")) user.setAddress((String) updates.get("address"));
        if (updates.containsKey("profileImage")) {
            String profileImage = (String) updates.get("profileImage");
            CloudinaryService.rejectInlineImageData(profileImage);
            user.setProfileImage(profileImage);
        }
        if (updates.containsKey("tagline")) user.setTagline((String) updates.get("tagline"));
        if (updates.containsKey("experienceYears")) user.setExperienceYears(String.valueOf(updates.get("experienceYears")));
        if (updates.containsKey("licenseNumber")) user.setLicenseNumber(String.valueOf(updates.get("licenseNumber")));
        if (updates.containsKey("serviceArea")) user.setServiceArea(String.valueOf(updates.get("serviceArea")));
        if (updates.containsKey("contactNumber")) user.setContactNumber(String.valueOf(updates.get("contactNumber")));
        if (updates.containsKey("phone") && !updates.containsKey("contactNumber")) user.setContactNumber(String.valueOf(updates.get("phone")));
        if (updates.containsKey("vendorType")) user.setVendorType(String.valueOf(updates.get("vendorType")));
        if (updates.containsKey("vendorTypes")) {
            Object vt = updates.get("vendorTypes");
            if (vt instanceof List) {
                @SuppressWarnings("unchecked")
                List<String> list = (List<String>) vt;
                if (!list.isEmpty()) {
                    user.setVendorTypes(String.join(",", list));
                }
            } else if (vt != null && !String.valueOf(vt).isBlank()) {
                user.setVendorTypes(String.valueOf(vt));
            }
        }
        if (updates.containsKey("extraDataJson")) user.setExtraDataJson(String.valueOf(updates.get("extraDataJson")));
        if (updates.containsKey("vendorApprovalStatus")) user.setVendorApprovalStatus((String) updates.get("vendorApprovalStatus"));
        if (updates.containsKey("status")) user.setStatus((String) updates.get("status"));

        user.setProfileCompleted(user.hasRequiredProfileFields());
        user.setUpdatedAt(LocalDateTime.now());
        User savedUser = userRepository.save(user);
        if (!java.util.Objects.equals(oldProfileImage, savedUser.getProfileImage())) {
            cloudinaryService.deleteImage(oldProfileImage);
        }
        return savedUser;
    }

    public User updateUserStatus(Long id, String status) {
        User user = getUserById(id);
        user.setStatus(status);
        if ("Vendor".equalsIgnoreCase(user.getRole()) && !"Blocked".equalsIgnoreCase(status)) {
            user.setVendorApprovalStatus(status);
        }
        user.setUpdatedAt(LocalDateTime.now());
        return userRepository.save(user);
    }

    public User updateVendorApprovalStatus(Long id, String approvalStatus) {
        User user = getUserById(id);
        user.setVendorApprovalStatus(approvalStatus);
        user.setUpdatedAt(LocalDateTime.now());
        return userRepository.save(user);
    }

    public void deleteProfile(Long id) {
        User user = getUserById(id);
        userRepository.delete(user);
        cloudinaryService.deleteImage(user.getProfileImage());
    }
}
