package com.raithanna.service;

import com.raithanna.dto.AuthResponse;
import com.raithanna.dto.LoginRequest;
import com.raithanna.dto.OtpRequest;
import com.raithanna.dto.RegisterRequest;
import com.raithanna.entity.User;
import com.raithanna.exception.BadRequestException;
import com.raithanna.exception.DuplicateResourceException;
import com.raithanna.exception.ForbiddenException;
import com.raithanna.exception.ResourceNotFoundException;
import com.raithanna.repository.UserRepository;
import com.raithanna.security.JwtTokenProvider;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Arrays;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

@Service
public class AuthService {

    private static final Map<String, String> ALLOWED_ROLES = Map.ofEntries(
            Map.entry("farmer", "Farmer"),
            Map.entry("vendor", "Vendor"),
            Map.entry("agent", "Agent"),
            Map.entry("tenant farmer", "Tenant Farmer"),
            Map.entry("landowner", "Landowner"),
            Map.entry("buyer", "Buyer"),
            Map.entry("agricultural expert", "Agricultural Expert"),
            Map.entry("agriculture expert", "Agricultural Expert")
    );

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private JwtTokenProvider jwtTokenProvider;

    @Autowired
    private OtpService otpService;

    private final PasswordEncoder passwordEncoder = new BCryptPasswordEncoder();

    public String sendOtp(OtpRequest request) {
        return otpService.generateOtp(request.getMobile());
    }

    /**
     * Logs a user in with either a mobile number + password or the legacy OTP flow.
     * Never auto-creates accounts or overwrites registered user roles.
     */
    public AuthResponse login(LoginRequest request) {
        String mobile = request.getMobile().trim();

        if (StringUtils.hasText(request.getPassword())) {
            return loginWithPassword(request, mobile);
        }

        if (!StringUtils.hasText(request.getOtp())) {
            throw new BadRequestException("Please enter your password or request an OTP.");
        }

        otpService.verifyOtp(mobile, request.getOtp());

        User user = userRepository.findByMobile(mobile).orElse(null);
        if (user == null) {
            return unregisteredResponse(request, mobile);
        }

        assertAccountActive(user);

        String token = jwtTokenProvider.generateToken(
                user.getMobile(),
                user.getRole(),
                user.getId(),
                user.getVendorType(),
                user.getVendorTypes()
        );
        return mapToAuthResponse(user, token);
    }

    private AuthResponse loginWithPassword(LoginRequest request, String mobile) {
        User user = userRepository.findByMobile(mobile).orElse(null);
        if (user == null) {
            return unregisteredResponse(request, mobile);
        }

        assertAccountActive(user);

        if (!matchesPassword(request.getPassword(), user.getPassword())) {
            throw new BadRequestException("Invalid mobile number or password.");
        }

        String token = jwtTokenProvider.generateToken(
                user.getMobile(),
                user.getRole(),
                user.getId(),
                user.getVendorType(),
                user.getVendorTypes()
        );
        return mapToAuthResponse(user, token);
    }

    private AuthResponse unregisteredResponse(LoginRequest request, String mobile) {
        AuthResponse unregistered = new AuthResponse();
        unregistered.setRegistered(false);
        unregistered.setProfileComplete(false);
        unregistered.setNextAction("REGISTER");
        unregistered.setMobile(mobile);
        unregistered.setRole(request.getRole());
        unregistered.setVendorType(request.getVendorType());
        return unregistered;
    }

    private void assertAccountActive(User user) {
        if ("Suspended".equalsIgnoreCase(user.getStatus()) || "Banned".equalsIgnoreCase(user.getStatus())) {
            throw new ForbiddenException("Your account is currently " + user.getStatus() + ". Please contact support.");
        }
    }

    /**
     * Accepts BCrypt-hashed passwords and plain-text values saved by older builds.
     */
    private boolean matchesPassword(String rawPassword, String storedPassword) {
        if (!StringUtils.hasText(rawPassword) || !StringUtils.hasText(storedPassword)) {
            return false;
        }
        if (storedPassword.startsWith("$2a$")
                || storedPassword.startsWith("$2b$")
                || storedPassword.startsWith("$2y$")) {
            return passwordEncoder.matches(rawPassword, storedPassword);
        }
        return MessageDigest.isEqual(
                rawPassword.getBytes(StandardCharsets.UTF_8),
                storedPassword.getBytes(StandardCharsets.UTF_8)
        );
    }

    /**
     * Registers a new user after OTP verification, rejecting duplicate mobile numbers.
     */
    public AuthResponse register(RegisterRequest request) {
        String mobile = request.getMobile().trim();
        otpService.verifyOtp(mobile, request.getOtp());

        if (userRepository.existsByMobile(mobile)) {
            throw new DuplicateResourceException("An account with this mobile number already exists. Please log in.");
        }

        String normalizedRole = normalizeRegistrationRole(request.getRole());

        User user = new User();
        user.setFullName(request.getFullName().trim());
        user.setMobile(mobile);
        user.setEmail(trimToNull(request.getEmail()));
        user.setRole(normalizedRole);
        user.setState(trimToNull(request.getState()));
        user.setDistrict(trimToNull(request.getDistrict()));
        user.setMandal(trimToNull(request.getMandal()));
        user.setVillage(trimToNull(request.getVillage()));
        String rawPassword = trimToNull(request.getPassword());
        user.setPassword(rawPassword == null ? null : passwordEncoder.encode(rawPassword));
        user.setStatus("Active");

        if ("Vendor".equalsIgnoreCase(normalizedRole)) {
            List<String> normalizedTypes = normalizeVendorTypes(request.getVendorTypes(), request.getVendorType());
            if (normalizedTypes.isEmpty()) {
                throw new BadRequestException("Please select a vendor type.");
            }
            user.setVendorType(trimToNull(request.getVendorType()) != null
                    ? request.getVendorType().trim()
                    : normalizedTypes.get(0));
            user.setVendorTypes(String.join(",", normalizedTypes));
            user.setVendorApprovalStatus("Pending");
        } else if ("Agricultural Expert".equalsIgnoreCase(normalizedRole)) {
            user.setVendorType("Agriculture Expert");
            user.setVendorTypes("Agriculture Expert");
        }

        user.setProfileCompleted(user.hasRequiredProfileFields());
        User saved = userRepository.save(user);

        String token = jwtTokenProvider.generateToken(
                saved.getMobile(),
                saved.getRole(),
                saved.getId(),
                saved.getVendorType(),
                saved.getVendorTypes()
        );
        return mapToAuthResponse(saved, token);
    }

    public AuthResponse getCurrentUser(String mobile) {
        User user = userRepository.findByMobile(mobile)
                .orElseThrow(() -> new ResourceNotFoundException("User not found with mobile: " + mobile));
        if ("Suspended".equalsIgnoreCase(user.getStatus()) || "Banned".equalsIgnoreCase(user.getStatus())) {
            throw new ForbiddenException("Your account is currently " + user.getStatus() + ".");
        }
        String token = jwtTokenProvider.generateToken(
                user.getMobile(),
                user.getRole(),
                user.getId(),
                user.getVendorType(),
                user.getVendorTypes()
        );
        return mapToAuthResponse(user, token);
    }

    public AuthResponse mapToAuthResponse(User user, String token) {
        boolean profileComplete = user.isProfileComplete();

        AuthResponse resp = new AuthResponse();
        resp.setToken(token);
        resp.setId(user.getId());
        resp.setMobile(user.getMobile());
        resp.setFullName(user.getFullName());
        resp.setEmail(user.getEmail());
        resp.setRole(user.getRole());
        resp.setVendorType(user.getVendorType());
        if (user.getVendorTypes() != null && !user.getVendorTypes().isBlank()) {
            List<String> types = Arrays.stream(user.getVendorTypes().split(","))
                    .map(String::trim)
                    .filter(s -> !s.isEmpty())
                    .collect(Collectors.toList());
            resp.setVendorTypes(types);
        } else if (user.getVendorType() != null && !user.getVendorType().isBlank()) {
            resp.setVendorTypes(Collections.singletonList(user.getVendorType().trim()));
        }
        resp.setState(user.getState());
        resp.setDistrict(user.getDistrict());
        resp.setMandal(user.getMandal());
        resp.setVillage(user.getVillage());
        resp.setAddress(user.getAddress());
        resp.setBusinessName(user.getBusinessName());
        resp.setOwnerName(user.getOwnerName() != null ? user.getOwnerName() : user.getFullName());
        resp.setTagline(user.getTagline());
        resp.setContactNumber(user.getContactNumber() != null ? user.getContactNumber() : user.getMobile());
        resp.setProfileImage(user.getProfileImage());
        resp.setVendorApprovalStatus(user.getVendorApprovalStatus());
        resp.setStatus(user.getStatus());
        resp.setRegistered(true);
        resp.setProfileComplete(profileComplete);
        resp.setNextAction(profileComplete ? "DASHBOARD" : "COMPLETE_PROFILE");
        return resp;
    }

    private String normalizeRegistrationRole(String rawRole) {
        if (rawRole == null || rawRole.isBlank()) {
            throw new BadRequestException("Role is required.");
        }
        String canonical = ALLOWED_ROLES.get(rawRole.trim().toLowerCase());
        if (canonical == null) {
            throw new BadRequestException("Unsupported role selected: " + rawRole);
        }
        return canonical;
    }

    private List<String> normalizeVendorTypes(List<String> vendorTypes, String singleVendorType) {
        List<String> collected = vendorTypes == null
                ? new java.util.ArrayList<>()
                : vendorTypes.stream()
                        .filter(v -> v != null && !v.isBlank())
                        .map(String::trim)
                        .distinct()
                        .collect(Collectors.toCollection(java.util.ArrayList::new));
        if (singleVendorType != null && !singleVendorType.isBlank()) {
            String trimmed = singleVendorType.trim();
            if (!collected.contains(trimmed)) {
                collected.add(0, trimmed);
            }
        }
        return collected;
    }

    private String trimToNull(String value) {
        if (value == null) return null;
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }
}
