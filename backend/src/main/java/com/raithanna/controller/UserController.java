package com.raithanna.controller;

import com.raithanna.dto.ApiResponse;
import com.raithanna.entity.User;
import com.raithanna.exception.ForbiddenException;
import com.raithanna.security.AuthenticatedUser;
import com.raithanna.service.CloudinaryService;
import com.raithanna.service.UserService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/users")
public class UserController {

    @Autowired
    private UserService userService;

    @Autowired
    private CloudinaryService cloudinaryService;

    @GetMapping
    @PreAuthorize("hasAnyRole('ADMIN', 'AGENT')")
    public ResponseEntity<ApiResponse<List<User>>> getAllUsers() {
        return ResponseEntity.ok(ApiResponse.success("Users retrieved", userService.getAllUsers()));
    }

    @GetMapping("/{id}")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<ApiResponse<User>> getUserById(@PathVariable Long id, Authentication authentication) {
        AuthenticatedUser actor = extractActor(authentication);
        if (!actor.admin() && !actor.hasRole("Agent") && !id.equals(actor.id())) {
            throw new ForbiddenException("You are not authorized to view another user's profile.");
        }
        return ResponseEntity.ok(ApiResponse.success("User retrieved", userService.getUserById(id)));
    }

    @GetMapping("/mobile/{mobile}")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<ApiResponse<User>> getUserByMobile(@PathVariable String mobile, Authentication authentication) {
        AuthenticatedUser actor = extractActor(authentication);
        if (!actor.admin() && !actor.hasRole("Agent") && !mobile.equals(actor.mobile())) {
            throw new ForbiddenException("You are not authorized to view another user's profile.");
        }
        return ResponseEntity.ok(ApiResponse.success("User retrieved", userService.getUserByMobile(mobile)));
    }

    @PutMapping("/profile")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<ApiResponse<User>> updateProfile(
            @RequestParam String mobile,
            @RequestBody Map<String, Object> updates,
            Authentication authentication) {
        AuthenticatedUser actor = extractActor(authentication);
        if (!actor.admin() && !mobile.equals(actor.mobile())) {
            throw new ForbiddenException("You can only update your own profile.");
        }
        if (!actor.admin()) {
            // Prevent privilege escalation via profile update payload
            updates.remove("role");
            updates.remove("status");
            updates.remove("vendorApprovalStatus");
        }
        return ResponseEntity.ok(ApiResponse.success("Profile updated", userService.updateProfile(mobile, updates)));
    }

    @PutMapping(value = "/profile", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<ApiResponse<User>> updateProfileWithImage(
            @RequestParam String mobile,
            @RequestPart("updates") Map<String, Object> updates,
            @RequestPart(value = "profileImage", required = false) MultipartFile profileImage,
            Authentication authentication) {
        AuthenticatedUser actor = extractActor(authentication);
        if (!actor.admin() && !mobile.equals(actor.mobile())) {
            throw new ForbiddenException("You can only update your own profile.");
        }
        if (!actor.admin()) {
            updates.remove("role");
            updates.remove("status");
            updates.remove("vendorApprovalStatus");
        }
        if (profileImage != null && !profileImage.isEmpty()) {
            updates.put("profileImage", cloudinaryService.uploadImage(profileImage));
        }
        return ResponseEntity.ok(ApiResponse.success("Profile updated", userService.updateProfile(mobile, updates)));
    }

    @PatchMapping("/{id}/status")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<ApiResponse<User>> updateUserStatus(@PathVariable Long id, @RequestBody Map<String, String> body) {
        String status = body.getOrDefault("status", "Active");
        return ResponseEntity.ok(ApiResponse.success("User status updated", userService.updateUserStatus(id, status)));
    }

    @PatchMapping("/{id}/vendor-status")
    @PreAuthorize("hasAnyRole('ADMIN', 'AGENT')")
    public ResponseEntity<ApiResponse<User>> updateVendorStatus(@PathVariable Long id, @RequestBody Map<String, String> body) {
        String status = body.getOrDefault("status", "Pending");
        return ResponseEntity.ok(ApiResponse.success("Vendor status updated", userService.updateVendorApprovalStatus(id, status)));
    }

    @DeleteMapping("/profile")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<ApiResponse<Void>> deleteOwnProfile(Authentication authentication) {
        AuthenticatedUser actor = extractActor(authentication);
        if (actor.admin()) {
            throw new ForbiddenException("Admin accounts cannot be deleted via profile endpoint.");
        }
        userService.deleteProfile(actor.id());
        return ResponseEntity.ok(ApiResponse.success("Account deleted", null));
    }

    private AuthenticatedUser extractActor(Authentication authentication) {
        if (authentication == null || !(authentication.getPrincipal() instanceof AuthenticatedUser actor)) {
            throw new ForbiddenException("Authentication required.");
        }
        return actor;
    }
}
