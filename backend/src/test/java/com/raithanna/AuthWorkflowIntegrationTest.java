package com.raithanna;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.raithanna.controller.AdminController;
import com.raithanna.controller.AgentController;
import com.raithanna.controller.AuthController;
import com.raithanna.controller.CropDiseaseController;
import com.raithanna.controller.UserController;
import com.raithanna.entity.User;
import com.raithanna.exception.GlobalExceptionHandler;
import com.raithanna.repository.UserRepository;
import com.raithanna.security.AdminSessionStore;
import com.raithanna.security.JwtAuthenticationFilter;
import com.raithanna.security.JwtTokenProvider;
import com.raithanna.security.SecurityConfig;
import com.raithanna.service.AdminService;
import com.raithanna.service.AgentService;
import com.raithanna.service.AuthService;
import com.raithanna.service.CropDiseaseService;
import com.raithanna.service.CloudinaryService;
import com.raithanna.service.OtpService;
import com.raithanna.service.UserService;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.context.TestPropertySource;

import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicLong;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.options;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(controllers = {
        AdminController.class,
        AuthController.class,
        UserController.class,
        AgentController.class,
        CropDiseaseController.class
})
@Import({
        SecurityConfig.class,
        JwtAuthenticationFilter.class,
        JwtTokenProvider.class,
        AdminSessionStore.class,
        AuthService.class,
        OtpService.class,
        UserService.class,
        GlobalExceptionHandler.class
})
@TestPropertySource(properties = {
        "JWT_SECRET=test-only-signing-key-with-at-least-32-bytes",
        "ADMIN_PASSWORD=test-only-admin-password"
})
class AuthWorkflowIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private AdminSessionStore adminSessionStore;

    @MockBean
    private UserRepository userRepository;

    @MockBean
    private AgentService agentService;

    @MockBean
    private AdminService adminService;

    @MockBean
    private CropDiseaseService cropDiseaseService;

    @MockBean
    private CloudinaryService cloudinaryService;

    private final Map<String, User> usersByMobile = new ConcurrentHashMap<>();
    private final AtomicLong idSequence = new AtomicLong(100);

    @BeforeEach
    void setUpUserStore() {
        usersByMobile.clear();
        idSequence.set(100);

        when(userRepository.findByMobile(anyString())).thenAnswer(invocation -> {
            String mobile = invocation.getArgument(0);
            return Optional.ofNullable(usersByMobile.get(mobile));
        });
        when(userRepository.existsByMobile(anyString())).thenAnswer(invocation -> {
            String mobile = invocation.getArgument(0);
            return usersByMobile.containsKey(mobile);
        });
        when(userRepository.save(any(User.class))).thenAnswer(invocation -> {
            User u = invocation.getArgument(0);
            if (u.getId() == null) {
                u.setId(idSequence.incrementAndGet());
            }
            usersByMobile.put(u.getMobile(), u);
            return u;
        });
        when(agentService.getFarmerProfiles()).thenReturn(Collections.emptyList());
        when(cropDiseaseService.getAllRequests()).thenReturn(Collections.emptyList());
    }

    @Test
    void onRenderOtpPreflightAllowsPostAndStandardHeaders() throws Exception {
        mockMvc.perform(options("/api/auth/otp")
                        .header("Origin", "https://onrender.com")
                        .header("Access-Control-Request-Method", "POST")
                        .header("Access-Control-Request-Headers", "Authorization,Content-Type"))
                .andExpect(status().isOk())
                .andExpect(header().string("Access-Control-Allow-Origin", "https://onrender.com"))
                .andExpect(header().string("Access-Control-Allow-Methods", containsString("POST")))
                .andExpect(header().string("Access-Control-Allow-Headers", containsString("Authorization")))
                .andExpect(header().string("Access-Control-Allow-Headers", containsString("Content-Type")));
    }

    @Test
    void unregisteredUserOtpVerificationRedirectsToRegisterWithoutCreatingUser() throws Exception {
        String mobile = "9876543210";
        sendOtp(mobile);

        mockMvc.perform(post("/api/auth/verify-otp")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "mobile", mobile,
                                "otp", "123456",
                                "role", "Farmer"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.registered").value(false))
                .andExpect(jsonPath("$.data.profileComplete").value(false))
                .andExpect(jsonPath("$.data.nextAction").value("REGISTER"))
                .andExpect(jsonPath("$.data.token").doesNotExist());

        assertThat(usersByMobile).doesNotContainKey(mobile);
    }

    @Test
    void adminCanListRegisteredUsersWithAdminSession() throws Exception {
        User user = new User();
        user.setId(123L);
        user.setFullName("Registered Farmer");
        user.setMobile("9876543210");
        user.setEmail("farmer@example.com");
        user.setRole("Farmer");
        when(userRepository.findAll()).thenReturn(List.of(user));
        String adminToken = adminSessionStore.createSession("admin@gmail.com");

        mockMvc.perform(get("/api/admin/users")
                        .cookie(new Cookie("raithanna_admin_token", adminToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data[0].fullName").value("Registered Farmer"))
                .andExpect(jsonPath("$.data[0].mobile").value("9876543210"))
                .andExpect(jsonPath("$.data[0].password").doesNotExist());
    }

    @Test
    void invalidAndUnrequestedOtpAreRejected() throws Exception {
        String mobile = "9876543211";

        mockMvc.perform(post("/api/auth/verify-otp")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "mobile", mobile,
                                "otp", "123456",
                                "role", "Farmer"
                        ))))
                .andExpect(status().isBadRequest());

        sendOtp(mobile);

        mockMvc.perform(post("/api/auth/verify-otp")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "mobile", mobile,
                                "otp", "999999",
                                "role", "Farmer"
                        ))))
                .andExpect(status().isBadRequest());
    }

    @Test
    void registerAndSubsequentLoginWorkAcrossAllRolesAndRejectDuplicates() throws Exception {
        // 1. Farmer
        String farmerToken = registerAndRelogin(
                "9111111111", "Ravi Farmer", "Farmer", null, "Agent"
        );
        // 2. Vendor (Storage Providers)
        String vendorToken = registerAndRelogin(
                "9222222222", "Suresh Storage", "Vendor", "Storage Providers", "Farmer"
        );
        // 3. Agent
        String agentToken = registerAndRelogin(
                "9333333333", "Anita Agent", "Agent", null, "Farmer"
        );
        // 4. Agricultural Expert (Vendor with Agriculture Expert)
        String expertToken = registerAndRelogin(
                "9444444444", "Dr. Rao Expert", "Vendor", "Agriculture Expert", "Farmer"
        );

        // Duplicate mobile registration must fail with 409 Conflict
        sendOtp("9111111111");
        mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "fullName", "Duplicate User",
                                "mobile", "9111111111",
                                "otp", "123456",
                                "role", "Agent",
                                "state", "Telangana",
                                "district", "Ranga Reddy",
                                "mandal", "Ibrahimpatnam",
                                "village", "Turkayamjal"
                        ))))
                .andExpect(status().isConflict());

        // Role-based API isolation
        mockMvc.perform(get("/api/agent/farmer-profiles"))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(get("/api/agent/farmer-profiles")
                        .header("Authorization", "Bearer " + farmerToken))
                .andExpect(status().isForbidden());

        mockMvc.perform(get("/api/crop-diseases/requests")
                        .header("Authorization", "Bearer " + vendorToken))
                .andExpect(status().isForbidden());

        mockMvc.perform(get("/api/agent/farmer-profiles")
                        .header("Authorization", "Bearer " + expertToken))
                .andExpect(status().isForbidden());

        mockMvc.perform(get("/api/crop-diseases/requests")
                        .header("Authorization", "Bearer " + agentToken))
                .andExpect(status().isForbidden());

        mockMvc.perform(get("/api/agent/farmer-profiles")
                        .header("Authorization", "Bearer " + agentToken))
                .andExpect(status().isOk());

        mockMvc.perform(get("/api/crop-diseases/requests")
                        .header("Authorization", "Bearer " + expertToken))
                .andExpect(status().isOk());
    }

    @Test
    void incompleteProfileRedirectsToProfileUntilCompleted() throws Exception {
        User incomplete = new User();
        incomplete.setId(500L);
        incomplete.setMobile("9555555555");
        incomplete.setFullName("Partial Farmer");
        incomplete.setRole("Farmer");
        incomplete.setStatus("Active");
        usersByMobile.put(incomplete.getMobile(), incomplete);

        sendOtp("9555555555");
        MvcResult loginResult = mockMvc.perform(post("/api/auth/verify-otp")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "mobile", "9555555555",
                                "otp", "123456",
                                "role", "Farmer"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.registered").value(true))
                .andExpect(jsonPath("$.data.profileComplete").value(false))
                .andExpect(jsonPath("$.data.nextAction").value("COMPLETE_PROFILE"))
                .andReturn();

        JsonNode loginJson = objectMapper.readTree(loginResult.getResponse().getContentAsString());
        String token = loginJson.path("data").path("token").asText();

        // Cross-user profile edit must be forbidden
        mockMvc.perform(put("/api/users/profile")
                        .param("mobile", "9111111111")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("state", "Telangana"))))
                .andExpect(status().isForbidden());

        // Complete own profile
        mockMvc.perform(put("/api/users/profile")
                        .param("mobile", "9555555555")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "fullName", "Completed Farmer",
                                "state", "Telangana",
                                "district", "Warangal",
                                "mandal", "Hanamkonda",
                                "village", "Kazipet"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.profileCompleted").value(true));

        // Subsequent login now goes straight to DASHBOARD
        sendOtp("9555555555");
        mockMvc.perform(post("/api/auth/verify-otp")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "mobile", "9555555555",
                                "otp", "123456",
                                "role", "Farmer"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.registered").value(true))
                .andExpect(jsonPath("$.data.profileComplete").value(true))
                .andExpect(jsonPath("$.data.nextAction").value("DASHBOARD"));
    }

    private String registerAndRelogin(
            String mobile,
            String fullName,
            String role,
            String vendorType,
            String attemptedDifferentLoginRole
    ) throws Exception {
        sendOtp(mobile);

        Map<String, Object> registerPayload = new java.util.HashMap<>();
        registerPayload.put("fullName", fullName);
        registerPayload.put("mobile", mobile);
        registerPayload.put("otp", "123456");
        registerPayload.put("role", role);
        registerPayload.put("state", "Telangana");
        registerPayload.put("district", "Ranga Reddy");
        registerPayload.put("mandal", "Ibrahimpatnam");
        registerPayload.put("village", "Turkayamjal");
        if (vendorType != null) {
            registerPayload.put("vendorType", vendorType);
            registerPayload.put("vendorTypes", Collections.singletonList(vendorType));
        }

        mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(registerPayload)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.registered").value(true))
                .andExpect(jsonPath("$.data.profileComplete").value(true))
                .andExpect(jsonPath("$.data.role").value(role));

        // Subsequent login even if a different role was clicked on the login card returns DB role
        sendOtp(mobile);
        MvcResult loginResult = mockMvc.perform(post("/api/auth/verify-otp")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "mobile", mobile,
                                "otp", "123456",
                                "role", attemptedDifferentLoginRole
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.registered").value(true))
                .andExpect(jsonPath("$.data.profileComplete").value(true))
                .andExpect(jsonPath("$.data.nextAction").value("DASHBOARD"))
                .andExpect(jsonPath("$.data.role").value(role))
                .andReturn();

        JsonNode json = objectMapper.readTree(loginResult.getResponse().getContentAsString());
        return json.path("data").path("token").asText();
    }

    private void sendOtp(String mobile) throws Exception {
        mockMvc.perform(post("/api/auth/otp")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("mobile", mobile))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.otp").value("123456"));
    }
}
