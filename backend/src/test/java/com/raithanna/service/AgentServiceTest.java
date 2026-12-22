package com.raithanna.service;

import com.raithanna.entity.AgentRequest;
import com.raithanna.entity.FarmerCropNeed;
import com.raithanna.entity.User;
import com.raithanna.repository.AgentRequestRepository;
import com.raithanna.repository.BusinessListingRepository;
import com.raithanna.repository.FarmerCropNeedRepository;
import com.raithanna.repository.UserRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.List;
import java.util.Map;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class AgentServiceTest {

    @Mock
    private AgentRequestRepository agentRequestRepository;

    @Mock
    private FarmerCropNeedRepository farmerCropNeedRepository;

    @Mock
    private UserRepository userRepository;

    @Mock
    private BusinessListingRepository businessListingRepository;

    @InjectMocks
    private AgentService agentService;

    @Test
    void includesActiveCropInFarmerProfiles() {
        User farmer = new User();
        farmer.setId(1L);
        farmer.setFullName("Rakesh");
        farmer.setRole("Farmer");

        FarmerCropNeed cropNeed = new FarmerCropNeed();
        cropNeed.setFarmerId("1");
        cropNeed.setCrop("Avocado");

        when(userRepository.findByRoleIn(anyList())).thenReturn(List.of(farmer));
        when(farmerCropNeedRepository.findAllByOrderByCreatedAtDesc()).thenReturn(List.of(cropNeed));
        when(agentRequestRepository.findAllByOrderByCreatedAtDesc()).thenReturn(List.of());
        when(businessListingRepository.findByTypeOrderByCreatedAtDesc("crops")).thenReturn(List.of());

        Map<String, Object> profile = agentService.getFarmerProfiles().get(0);

        assertEquals("Avocado", profile.get("activeCrop"));
    }

    @Test
    void mapsRequirementProgressToFarmerCropNeedKeys() {
        AgentRequest request = new AgentRequest();
        request.setId("request-1");
        request.setFarmerCropNeedId("need-1");
        request.setNeedKeysByRequirement(Map.of("Soil Testing", "soilTest"));

        FarmerCropNeed cropNeed = new FarmerCropNeed();
        cropNeed.setId("need-1");

        when(agentRequestRepository.findById("request-1")).thenReturn(Optional.of(request));
        when(agentRequestRepository.save(any(AgentRequest.class))).thenAnswer(invocation -> invocation.getArgument(0));
        when(farmerCropNeedRepository.findById("need-1")).thenReturn(Optional.of(cropNeed));
        when(farmerCropNeedRepository.save(any(FarmerCropNeed.class))).thenAnswer(invocation -> invocation.getArgument(0));

        agentService.updateAgentRequestProgress(
                "request-1",
                "{\"agentNotified\":true,\"needStatuses\":{\"Soil Testing\":true},\"completed\":false}");

        assertEquals(Boolean.TRUE, request.getProgress().get("needStatuses") instanceof Map<?, ?> statuses
                ? statuses.get("Soil Testing")
                : null);
        assertEquals(Boolean.TRUE, cropNeed.getProgress().get("needStatuses") instanceof Map<?, ?> statuses
                ? statuses.get("soilTest")
                : null);
    }

    @Test
    void savesMachineAndSupplyItemsInAgentRequest() {
        AgentRequest request = new AgentRequest();
        request.setId("request-items");

        AgentRequest updates = new AgentRequest();
        updates.setSupplyItems(Map.of(
                "Seeds", List.of(Map.of("name", "Paddy", "cost", "1200"))));
        updates.setMachineItems(List.of(Map.of("name", "Tractor", "cost", "5000")));

        when(agentRequestRepository.findById("request-items")).thenReturn(Optional.of(request));
        when(agentRequestRepository.save(any(AgentRequest.class))).thenAnswer(invocation -> invocation.getArgument(0));

        agentService.updateAgentRequest("request-items", updates);

        request.prePersist();
        request.setMachineItems(null);
        request.setSupplyItems(null);
        request.postLoad();

        assertEquals(List.of(Map.of("name", "Tractor", "cost", "5000")), request.getMachineItems());
        assertEquals(Map.of("Seeds", List.of(Map.of("name", "Paddy", "cost", "1200"))), request.getSupplyItems());
    }

    @Test
    void findsCropNeedByAgentRequestIdWhenDirectLinkIsMissing() {
        AgentRequest request = new AgentRequest();
        request.setId("request-2");
        request.setNeedKeysByRequirement(Map.of("Water Testing", "waterTesting"));

        FarmerCropNeed cropNeed = new FarmerCropNeed();
        cropNeed.setId("need-2");
        cropNeed.setAgentRequestId("request-2");

        when(agentRequestRepository.findById("request-2")).thenReturn(Optional.of(request));
        when(agentRequestRepository.save(any(AgentRequest.class))).thenAnswer(invocation -> invocation.getArgument(0));
        when(farmerCropNeedRepository.findByAgentRequestId("request-2")).thenReturn(Optional.of(cropNeed));
        when(farmerCropNeedRepository.save(any(FarmerCropNeed.class))).thenAnswer(invocation -> invocation.getArgument(0));

        agentService.updateAgentRequestProgress(
                "request-2",
                "{\"needStatuses\":{\"Water Testing\":true}}");

        assertEquals(Boolean.TRUE, cropNeed.getProgress().get("needStatuses") instanceof Map<?, ?> statuses
                ? statuses.get("waterTesting")
                : null);
    }

    @Test
    void mapsFarmerCropNeedProgressBackToRequirementLabels() {
        AgentRequest request = new AgentRequest();
        request.setId("request-3");
        request.setAssignedAgent("agent-1");

        FarmerCropNeed cropNeed = new FarmerCropNeed();
        cropNeed.setId("need-3");
        cropNeed.setAgentRequestId("request-3");
        cropNeed.setNeeds(Map.of("soilTest", "Yes"));
        cropNeed.setProgress(Map.of("needStatuses", Map.of("soilTest", true)));

        when(farmerCropNeedRepository.existsById("need-3")).thenReturn(true);
        when(farmerCropNeedRepository.findById("need-3")).thenReturn(Optional.of(cropNeed));
        when(farmerCropNeedRepository.save(any(FarmerCropNeed.class))).thenAnswer(invocation -> invocation.getArgument(0));
        when(agentRequestRepository.findById("request-3")).thenReturn(Optional.of(request));
        when(agentRequestRepository.save(any(AgentRequest.class))).thenAnswer(invocation -> invocation.getArgument(0));

        agentService.createFarmerCropNeed(cropNeed);

        assertEquals(Boolean.TRUE, request.getProgress().get("needStatuses") instanceof Map<?, ?> statuses
                ? statuses.get("Soil Testing")
                : null);
    }

    @Test
    void returnsAllFarmerRequestsForLoggedInAgent() {
        AgentRequest request = new AgentRequest();
        request.setId("REQ-100");
        request.setFarmerName("Ram");
        request.setCrop("Mango");
        request.setAssignedAgent("8");

        when(agentRequestRepository.findAllByOrderByCreatedAtDesc()).thenReturn(List.of(request));

        List<AgentRequest> results = agentService.getAgentRequestsByAgent("2", "9888888888", "abhi");

        assertEquals(1, results.size());
        assertEquals("REQ-100", results.get(0).getId());
    }

    @Test
    void returnsSingleAgentRequestByIdWithDeserializedFields() {
        AgentRequest request = new AgentRequest();
        request.setId("REQ-200");
        request.setFarmerName("Ram");
        request.setRequirementsJson("[\"Soil Testing\"]");

        when(agentRequestRepository.findById("REQ-200")).thenReturn(Optional.of(request));

        AgentRequest loaded = agentService.getAgentRequestById("REQ-200");

        assertEquals("REQ-200", loaded.getId());
        assertEquals(List.of("Soil Testing"), loaded.getRequirements());
    }
}
