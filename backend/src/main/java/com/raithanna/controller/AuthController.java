package com.raithanna.controller;

import com.raithanna.dto.*;
import com.raithanna.security.JwtAuthenticationFilter;
import com.raithanna.security.JwtTokenProvider;
import com.raithanna.service.AuthService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseCookie;
import org.springframework.http.ResponseEntity;
import org.springframework.util.StringUtils;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/auth")
public class AuthController {

    private static final String AUTH_COOKIE_NAME = "raithanna_auth_token";

    @Autowired
    private AuthService authService;

    @Autowired
    private JwtTokenProvider tokenProvider;

    @Autowired
    private JwtAuthenticationFilter jwtFilter;

    @PostMapping("/otp")
    public ResponseEntity<ApiResponse<Map<String, String>>> sendOtp(@Valid @RequestBody OtpRequest request) {
        String otp = authService.sendOtp(request);
        return ResponseEntity
                .ok(ApiResponse.success("OTP sent successfully", Map.of("otp", otp, "mobile", request.getMobile())));
    }

    @PostMapping({"/login", "/verify-otp"})
    public ResponseEntity<ApiResponse<AuthResponse>> login(@Valid @RequestBody LoginRequest request) {
        AuthResponse response = authService.login(request);

        if (!response.isRegistered() || !StringUtils.hasText(response.getToken())) {
            return ResponseEntity.ok()
                    .header(HttpHeaders.SET_COOKIE, clearAuthCookie().toString())
                    .body(ApiResponse.success("Mobile verified. Registration required.", response));
        }

        String message = response.isProfileComplete()
                ? "Login successful"
                : "Profile completion required";

        return ResponseEntity.ok()
                .header(HttpHeaders.SET_COOKIE, buildAuthCookie(response.getToken()).toString())
                .body(ApiResponse.success(message, response));
    }

    @PostMapping("/register")
    public ResponseEntity<ApiResponse<AuthResponse>> register(@Valid @RequestBody RegisterRequest request) {
        AuthResponse response = authService.register(request);
        return ResponseEntity.status(HttpStatus.CREATED)
                .header(HttpHeaders.SET_COOKIE, clearAuthCookie().toString())
                .body(ApiResponse.success("Registration successful. Please log in.", response));
    }

    @GetMapping("/me")
    public ResponseEntity<ApiResponse<AuthResponse>> getCurrentUser(HttpServletRequest request) {
        String token = jwtFilter.getJwtFromRequest(request);
        if (!StringUtils.hasText(token) || !tokenProvider.validateToken(token)) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(ApiResponse.error("Not authenticated"));
        }
        String mobile = tokenProvider.getMobileFromJwt(token);
        AuthResponse user = authService.getCurrentUser(mobile);
        return ResponseEntity.ok(ApiResponse.success("Current user profile retrieved", user));
    }

    @PostMapping("/logout")
    public ResponseEntity<ApiResponse<Void>> logout() {
        return ResponseEntity.ok()
                .header(HttpHeaders.SET_COOKIE, clearAuthCookie().toString())
                .body(ApiResponse.success("Logout successful", null));
    }

    private ResponseCookie buildAuthCookie(String token) {
        return ResponseCookie.from(AUTH_COOKIE_NAME, token)
                .httpOnly(true)
                .secure(false)
                .path("/")
                .maxAge(7 * 24 * 3600)
                .sameSite("Lax")
                .build();
    }

    private ResponseCookie clearAuthCookie() {
        return ResponseCookie.from(AUTH_COOKIE_NAME, "")
                .httpOnly(true)
                .secure(false)
                .path("/")
                .maxAge(0)
                .sameSite("Lax")
                .build();
    }
}
