package com.raithanna.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.raithanna.entity.AgentApplication;
import com.raithanna.entity.AgentRequest;
import com.raithanna.entity.FarmerCropNeed;
import com.raithanna.exception.BadRequestException;
import com.raithanna.exception.ResourceNotFoundException;
import com.raithanna.repository.AgentApplicationRepository;
import com.raithanna.repository.AgentRequestRepository;
import com.raithanna.repository.FarmerCropNeedRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;

import java.time.LocalDateTime;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@Service
public class AgentService {

    private static final Logger logger = LoggerFactory.getLogger(AgentService.class);
    private static final ObjectMapper MAPPER = new ObjectMapper();

    private static final Map<String, String> REQUIREMENT_LABELS = Map.ofEntries(
            Map.entry("soilTest", "Soil Testing"),
            Map.entry("waterTesting", "Water Treatment"),
            Map.entry("funding", "Funding"),
            Map.entry("fencing", "Fencing"),
            Map.entry("machines", "Farm Machines"),
            Map.entry("training", "Farming Training"),
            Map.entry("manpower", "Manpower"),
            Map.entry("seeds", "Seeds"),
            Map.entry("pesticides", "Pesticides"),
            Map.entry("feeding", "Feeding Support"),
            Map.entry("support", "Other Farming Support"),
            Map.entry("insurance", "Insurance"),
            Map.entry("production", "Production Support"),
            Map.entry("marketing", "Marketing Support"),
            Map.entry("exporting", "Exporting Support"),
            Map.entry("storage", "Storage")
    );

    @Autowired
    private AgentRequestRepository agentRequestRepository;

    @Autowired
    private FarmerCropNeedRepository farmerCropNeedRepository;

    @Autowired
    private AgentApplicationRepository agentApplicationRepository;

    @Autowired
    private com.raithanna.repository.UserRepository userRepository;

    @Autowired
    private com.raithanna.repository.BusinessListingRepository businessListingRepository;

    public void assignRespectiveAgent(AgentRequest request) {
        if (StringUtils.hasText(request.getAssignedAgent())) {
            return;
        }
        try {
            List<com.raithanna.entity.User> agents = userRepository.findByRole("Agent");
            if (agents != null && !agents.isEmpty()) {
                String farmerKey = StringUtils.hasText(request.getFarmerId()) ? request.getFarmerId() :
                                   StringUtils.hasText(request.getFarmerPhone()) ? request.getFarmerPhone() :
                                   StringUtils.hasText(request.getFarmerName()) ? request.getFarmerName() : "default";
                int idx = Math.abs(farmerKey.hashCode()) % agents.size();
                com.raithanna.entity.User assigned = agents.get(idx);
                request.setAssignedAgent(String.valueOf(assigned.getId()));
            }
        } catch (Exception ignored) {
            // Leave unassigned when no agents can be resolved from database
        }
    }

    public List<AgentRequest> getAllAgentRequests() {
        List<AgentRequest> list = agentRequestRepository.findAllByOrderByCreatedAtDesc();
        for (AgentRequest r : list) {
            r.postLoad();
        }
        return list;
    }

    public List<AgentRequest> getAgentRequestsByAgent(String agentId, String mobile, String name) {
        return getAllAgentRequests();
    }

    public AgentRequest getAgentRequestById(String id) {
        AgentRequest request = agentRequestRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Agent request not found: " + id));
        request.postLoad();
        return request;
    }

    public AgentRequest createAgentRequest(AgentRequest request) {
        if (request.getId() == null || request.getId().isBlank()) {
            request.setId("REQ-" + System.currentTimeMillis() + "-" + UUID.randomUUID().toString().substring(0, 6));
        }
        if (request.getStatus() == null || request.getStatus().isBlank()) request.setStatus("New");
        if (request.getCreatedAt() == null) request.setCreatedAt(LocalDateTime.now());
        if (request.getFarmerName() == null || request.getFarmerName().isBlank()) {
            request.setFarmerName("Farmer");
        }

        AgentRequest target = request;
        if (agentRequestRepository.existsById(request.getId())) {
            AgentRequest existing = agentRequestRepository.findById(request.getId()).orElse(request);
            if (request.getFarmerName() != null) existing.setFarmerName(request.getFarmerName());
            if (request.getFarmerPhone() != null) existing.setFarmerPhone(request.getFarmerPhone());
            if (request.getCrop() != null) existing.setCrop(request.getCrop());
            if (request.getLandArea() != null) existing.setLandArea(request.getLandArea());
            if (request.getLocation() != null) existing.setLocation(request.getLocation());
            if (request.getStatus() != null) existing.setStatus(request.getStatus());
            if (request.getMachine() != null) existing.setMachine(request.getMachine());
            if (request.getNotes() != null) existing.setNotes(request.getNotes());
            if (request.getVerified() != null) existing.setVerified(request.getVerified());
            if (request.getAssignedAgent() != null) existing.setAssignedAgent(request.getAssignedAgent());
            if (request.getAssignedVendor() != null) existing.setAssignedVendor(request.getAssignedVendor());
            if (request.getRequirements() != null && !request.getRequirements().isEmpty()) {
                existing.setRequirements(request.getRequirements());
            }
            if (request.getRequirementDetails() != null && !request.getRequirementDetails().isEmpty()) {
                existing.setRequirementDetails(request.getRequirementDetails());
            }
            if (request.getMachineItems() != null) {
                existing.setMachineItems(request.getMachineItems());
            }
            if (request.getSupplyItems() != null) {
                existing.setSupplyItems(request.getSupplyItems());
            }
            if (request.getNotificationCounts() != null && !request.getNotificationCounts().isEmpty()) {
                existing.setNotificationCounts(request.getNotificationCounts());
            }
            if (request.getProgress() != null && !request.getProgress().isEmpty()) {
                existing.setProgress(request.getProgress());
            }
            target = existing;
        }

        assignRespectiveAgent(target);
        target.prePersist();
        AgentRequest saved = agentRequestRepository.save(target);
        saved.postLoad();
        return saved;
    }

    public AgentRequest updateAgentRequest(String id, AgentRequest updates) {
        AgentRequest existing = agentRequestRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Agent request not found: " + id));

        if (updates.getStatus() != null) existing.setStatus(updates.getStatus());
        if (updates.getMachine() != null) existing.setMachine(updates.getMachine());
        if (updates.getNotes() != null) existing.setNotes(updates.getNotes());
        if (updates.getVerified() != null) existing.setVerified(updates.getVerified());
        if (updates.getAssignedAgent() != null) existing.setAssignedAgent(updates.getAssignedAgent());
        if (updates.getAssignedVendor() != null) existing.setAssignedVendor(updates.getAssignedVendor());
        if (updates.getRequirements() != null && !updates.getRequirements().isEmpty()) {
            existing.setRequirements(updates.getRequirements());
        }
        if (updates.getRequirementDetails() != null && !updates.getRequirementDetails().isEmpty()) {
            existing.setRequirementDetails(updates.getRequirementDetails());
        }
        if (updates.getMachineItems() != null) existing.setMachineItems(updates.getMachineItems());
        if (updates.getSupplyItems() != null) existing.setSupplyItems(updates.getSupplyItems());
        if (updates.getNotificationCounts() != null && !updates.getNotificationCounts().isEmpty()) {
            existing.setNotificationCounts(updates.getNotificationCounts());
        }
        if (updates.getProgress() != null && !updates.getProgress().isEmpty()) {
            existing.setProgress(updates.getProgress());
        }

        existing.prePersist();
        AgentRequest saved = agentRequestRepository.save(existing);
        saved.postLoad();

        if (saved.getFarmerCropNeedId() != null && farmerCropNeedRepository.existsById(saved.getFarmerCropNeedId())) {
            FarmerCropNeed need = farmerCropNeedRepository.findById(saved.getFarmerCropNeedId()).orElse(null);
            if (need != null && saved.getProgress() != null) {
                need.setProgress(mapAgentProgressToFarmerCropNeed(saved));
                farmerCropNeedRepository.save(need);
            }
        }

        return saved;
    }

    public AgentRequest updateAgentRequestStatus(String id, String status) {
        AgentRequest existing = agentRequestRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Agent request not found: " + id));
        existing.setStatus(status);
        return agentRequestRepository.save(existing);
    }

    public AgentRequest updateAgentRequestProgress(String id, String progressJson) {
        AgentRequest existing = agentRequestRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Agent request not found: " + id));
        Map<String, Object> progress;
        try {
            progress = MAPPER.readValue(progressJson, new TypeReference<Map<String, Object>>() {});
        } catch (JsonProcessingException error) {
            throw new BadRequestException("Invalid agent request progress data.");
        }

        existing.setProgress(progress);
        AgentRequest saved = agentRequestRepository.save(existing);
        FarmerCropNeed need = null;
        if (StringUtils.hasText(saved.getFarmerCropNeedId())) {
            need = farmerCropNeedRepository.findById(saved.getFarmerCropNeedId()).orElse(null);
        }
        if (need == null) {
            need = farmerCropNeedRepository.findByAgentRequestId(saved.getId()).orElse(null);
        }
        if (need != null) {
            need.setProgress(mapAgentProgressToFarmerCropNeed(saved));
            farmerCropNeedRepository.save(need);
        }
        return saved;
    }

    private Map<String, Object> mapAgentProgressToFarmerCropNeed(AgentRequest request) {
        Map<String, Object> progress = new HashMap<>(request.getProgress());
        Object needStatusesValue = progress.get("needStatuses");
        Map<String, Object> needKeysByRequirement = request.getNeedKeysByRequirement();
        if (!(needStatusesValue instanceof Map<?, ?> needStatuses)
                || needKeysByRequirement.isEmpty()) {
            return progress;
        }

        Map<String, Object> mappedNeedStatuses = new HashMap<>();
        needKeysByRequirement.forEach((requirement, needKey) -> {
            if (needKey != null && needStatuses.containsKey(requirement)) {
                mappedNeedStatuses.put(String.valueOf(needKey), needStatuses.get(requirement));
            }
        });
        progress.put("needStatuses", mappedNeedStatuses);
        return progress;
    }

    private Map<String, Object> mapFarmerCropNeedProgressToAgent(
            Map<String, Object> needProgress,
            Map<String, Object> needKeysByRequirement) {
        Map<String, Object> progress = new HashMap<>(needProgress);
        Object needStatusesValue = progress.get("needStatuses");
        if (!(needStatusesValue instanceof Map<?, ?> needStatuses)
                || needKeysByRequirement.isEmpty()) {
            return progress;
        }

        Map<String, Object> mappedNeedStatuses = new HashMap<>();
        needKeysByRequirement.forEach((requirement, needKey) -> {
            if (needKey != null && needStatuses.containsKey(String.valueOf(needKey))) {
                mappedNeedStatuses.put(requirement, needStatuses.get(String.valueOf(needKey)));
            }
        });
        progress.put("needStatuses", mappedNeedStatuses);
        return progress;
    }

    public List<FarmerCropNeed> getAllFarmerCropNeeds() {
        List<FarmerCropNeed> list = farmerCropNeedRepository.findAllByOrderByCreatedAtDesc();
        for (FarmerCropNeed item : list) {
            item.postLoad();
        }
        return list;
    }

    public List<FarmerCropNeed> getFarmerCropNeedsByUserId(String userId) {
        if (!StringUtils.hasText(userId)) return List.of();
        List<FarmerCropNeed> list = farmerCropNeedRepository.findByFarmerIdOrderByCreatedAtDesc(userId);
        for (FarmerCropNeed item : list) {
            item.postLoad();
        }
        return list;
    }

    public List<FarmerCropNeed> getFarmerCropNeedsByFarmerMobile(String mobile) {
        if (!StringUtils.hasText(mobile)) return List.of();
        List<FarmerCropNeed> list = farmerCropNeedRepository.findByFarmerMobileOrderByCreatedAtDesc(mobile);
        for (FarmerCropNeed item : list) {
            item.postLoad();
        }
        return list;
    }

    public List<FarmerCropNeed> getFarmerCropNeedsByUserIdOrMobile(String userId, String mobile) {
        if (!StringUtils.hasText(userId) && !StringUtils.hasText(mobile)) {
            return List.of();
        }
        List<FarmerCropNeed> list = farmerCropNeedRepository.findByUserIdOrMobile(
                StringUtils.hasText(userId) ? userId : "",
                StringUtils.hasText(mobile) ? mobile : ""
        );
        for (FarmerCropNeed item : list) {
            item.postLoad();
        }
        return list;
    }

    public FarmerCropNeed createFarmerCropNeed(FarmerCropNeed need) {
        if (need.getId() == null || need.getId().isBlank()) {
            need.setId("need-" + System.currentTimeMillis() + "-" + UUID.randomUUID().toString().substring(0, 6));
        }
        if (need.getStatus() == null) need.setStatus("Pending");
        if (need.getCreatedAt() == null) need.setCreatedAt(LocalDateTime.now());
        if (need.getFarmerName() == null || need.getFarmerName().isBlank()) {
            need.setFarmerName("Farmer");
        }

        FarmerCropNeed target = need;
        if (farmerCropNeedRepository.existsById(need.getId())) {
            FarmerCropNeed existing = farmerCropNeedRepository.findById(need.getId()).orElse(need);
            if (need.getCrop() != null && !need.getCrop().isBlank()) existing.setCrop(need.getCrop());
            if (need.getLandSize() != null) existing.setLandSize(need.getLandSize());
            if (need.getSoil() != null) existing.setSoil(need.getSoil());
            if (need.getStage() != null) existing.setStage(need.getStage());
            if (need.getAgentRequestId() != null) existing.setAgentRequestId(need.getAgentRequestId());
            if (need.getFarmerId() != null && !need.getFarmerId().isBlank()) existing.setFarmerId(need.getFarmerId());
            if (need.getFarmerName() != null) existing.setFarmerName(need.getFarmerName());
            if (need.getFarmerMobile() != null) existing.setFarmerMobile(need.getFarmerMobile());
            if (need.getStatus() != null) existing.setStatus(need.getStatus());
            if (need.getNeeds() != null && !need.getNeeds().isEmpty()) {
                existing.setNeeds(need.getNeeds());
            }
            if (need.getProgress() != null && !need.getProgress().isEmpty()) {
                existing.setProgress(need.getProgress());
            }
            target = existing;
        }

        // Serialize transient maps to persistent JSON strings
        if (target.getNeeds() != null && !target.getNeeds().isEmpty()) {
            try {
                target.setNeedsJson(MAPPER.writeValueAsString(target.getNeeds()));
            } catch (Exception ignored) {}
        }
        if (target.getProgress() != null && !target.getProgress().isEmpty()) {
            try {
                target.setProgressJson(MAPPER.writeValueAsString(target.getProgress()));
            } catch (Exception ignored) {}
        }

        FarmerCropNeed saved = farmerCropNeedRepository.save(target);
        saved.postLoad();

        try {
            String reqId = target.getAgentRequestId();
            if (reqId == null || reqId.isBlank()) {
                reqId = "REQ-" + (target.getId() != null ? target.getId() : String.valueOf(System.currentTimeMillis()));
                target.setAgentRequestId(reqId);
                farmerCropNeedRepository.save(target);
            }
            AgentRequest agentReq = agentRequestRepository.findById(reqId).orElse(new AgentRequest());
            agentReq.setId(reqId);
            agentReq.setFarmerCropNeedId(target.getId());
            agentReq.setFarmerId(target.getFarmerId());
            agentReq.setFarmerName(StringUtils.hasText(target.getFarmerName()) ? target.getFarmerName() : "Farmer");
            agentReq.setFarmerPhone(target.getFarmerMobile() != null ? target.getFarmerMobile() : "");
            agentReq.setCrop(target.getCrop());
            agentReq.setLandArea(target.getLandSize() != null ? target.getLandSize() : "");
            if (agentReq.getLocation() == null || agentReq.getLocation().isBlank()) {
                agentReq.setLocation(resolveFarmerLocation(target.getFarmerId(), target.getFarmerMobile()));
            }
            if (agentReq.getRequestedDate() == null || agentReq.getRequestedDate().isBlank()) {
                agentReq.setRequestedDate(
                        target.getCreatedAt() != null
                                ? target.getCreatedAt().toLocalDate().toString()
                                : java.time.LocalDate.now().toString());
            }
            if (agentReq.getCategory() == null || agentReq.getCategory().isBlank()) {
                agentReq.setCategory("Crop Support");
            }
            if (agentReq.getStatus() == null || agentReq.getStatus().isBlank()) {
                agentReq.setStatus("New");
            }
            if (agentReq.getAssignedAgent() == null || agentReq.getAssignedAgent().isBlank()) {
                assignRespectiveAgent(agentReq);
            }
            java.util.List<String> requirements = new java.util.ArrayList<>();
            java.util.Map<String, Object> needKeys = new java.util.HashMap<>();
            if (target.getNeeds() != null) {
                for (java.util.Map.Entry<String, Object> entry : target.getNeeds().entrySet()) {
                    if ("Yes".equalsIgnoreCase(String.valueOf(entry.getValue()))) {
                        String label = REQUIREMENT_LABELS.getOrDefault(entry.getKey(), entry.getKey());
                        requirements.add(label);
                        needKeys.put(label, entry.getKey());
                    }
                }
            }
            if (requirements.isEmpty()) {
                requirements.add("General Support");
            }
            agentReq.setRequirements(requirements);
            agentReq.setNeedKeysByRequirement(needKeys);
            if (target.getProgress() != null && !target.getProgress().isEmpty()) {
                agentReq.setProgress(
                        mapFarmerCropNeedProgressToAgent(target.getProgress(), needKeys));
            }

            agentReq.prePersist();
            agentRequestRepository.save(agentReq);
        } catch (Exception ex) {
            logger.error("Failed to synchronize farmer crop need {} into agent_requests", target.getId(), ex);
        }

        return saved;
    }

    private String resolveFarmerLocation(String farmerId, String farmerMobile) {
        if (userRepository == null) {
            return "";
        }
        try {
            com.raithanna.entity.User farmer = null;
            if (StringUtils.hasText(farmerId)) {
                try {
                    farmer = userRepository.findById(Long.parseLong(farmerId)).orElse(null);
                } catch (NumberFormatException ignored) {}
            }
            if (farmer == null && StringUtils.hasText(farmerMobile)) {
                farmer = userRepository.findByMobile(farmerMobile).orElse(null);
            }
            if (farmer != null) {
                List<String> parts = new java.util.ArrayList<>();
                if (StringUtils.hasText(farmer.getVillage())) parts.add(farmer.getVillage());
                if (StringUtils.hasText(farmer.getMandal())) parts.add(farmer.getMandal());
                if (StringUtils.hasText(farmer.getDistrict())) parts.add(farmer.getDistrict());
                if (StringUtils.hasText(farmer.getState())) parts.add(farmer.getState());
                if (!parts.isEmpty()) {
                    return String.join(", ", parts);
                }
                if (StringUtils.hasText(farmer.getAddress())) {
                    return farmer.getAddress();
                }
            }
        } catch (Exception ignored) {}
        return "";
    }

    public void deleteFarmerCropNeed(String id) {
        if (farmerCropNeedRepository.existsById(id)) {
            farmerCropNeedRepository.deleteById(id);
        }
    }

    public List<AgentApplication> getAllAgentApplications() {
        return agentApplicationRepository.findAllByOrderByCreatedAtDesc();
    }

    public AgentApplication createAgentApplication(AgentApplication app) {
        if (app.getId() == null || app.getId().isBlank()) {
            app.setId("application-" + System.currentTimeMillis() + "-" + UUID.randomUUID().toString().substring(0, 6));
        }
        if (app.getStatus() == null) app.setStatus("Pending");
        if (app.getCreatedAt() == null) app.setCreatedAt(LocalDateTime.now());

        return agentApplicationRepository.save(app);
    }

    public AgentApplication updateAgentApplicationStatus(String id, String status) {
        AgentApplication existing = agentApplicationRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Agent application not found: " + id));
        existing.setStatus(status);
        return agentApplicationRepository.save(existing);
    }

    public List<Map<String, Object>> getFarmerProfiles() {
        List<Map<String, Object>> results = new java.util.ArrayList<>();
        List<String> farmerRoles = List.of("Farmer", "Tenant Farmer", "Landowner", "farmer");
        List<com.raithanna.entity.User> farmers = userRepository.findByRoleIn(farmerRoles);

        List<FarmerCropNeed> allCropNeeds = farmerCropNeedRepository.findAllByOrderByCreatedAtDesc();
        List<AgentRequest> allAgentRequests = agentRequestRepository.findAllByOrderByCreatedAtDesc();
        List<com.raithanna.entity.BusinessListing> allProduceListings = businessListingRepository.findByTypeOrderByCreatedAtDesc("crops");

        java.util.Set<String> processedFarmerKeys = new java.util.HashSet<>();

        for (com.raithanna.entity.User user : farmers) {
            String uidStr = String.valueOf(user.getId());
            String mobile = user.getMobile() != null ? user.getMobile().trim() : "";
            processedFarmerKeys.add(uidStr);
            if (!mobile.isEmpty()) processedFarmerKeys.add(mobile);

            Map<String, Object> profile = new java.util.LinkedHashMap<>();
            profile.put("id", uidStr);
            profile.put("userId", uidStr);
            profile.put("farmer", user.getFullName());
            profile.put("farmerName", user.getFullName());
            profile.put("name", user.getFullName());
            profile.put("phone", mobile);
            profile.put("mobile", mobile);
            profile.put("email", user.getEmail() != null ? user.getEmail() : "");
            profile.put("role", user.getRole());
            profile.put("status", user.getStatus() != null && !user.getStatus().isBlank() ? user.getStatus() : "Active");

            List<String> locParts = new java.util.ArrayList<>();
            if (StringUtils.hasText(user.getVillage())) locParts.add(user.getVillage());
            if (StringUtils.hasText(user.getMandal())) locParts.add(user.getMandal());
            if (StringUtils.hasText(user.getDistrict())) locParts.add(user.getDistrict());
            if (StringUtils.hasText(user.getState())) locParts.add(user.getState());
            String locationStr = String.join(", ", locParts);
            profile.put("location", locationStr);
            profile.put("village", user.getVillage());
            profile.put("mandal", user.getMandal());
            profile.put("district", user.getDistrict());
            profile.put("state", user.getState());

            List<FarmerCropNeed> userNeeds = allCropNeeds.stream()
                .filter(n -> (uidStr.equals(n.getFarmerId())) || (StringUtils.hasText(mobile) && mobile.equals(n.getFarmerMobile())))
                .toList();

            List<com.raithanna.entity.BusinessListing> userProduce = allProduceListings.stream()
                .filter(p -> (uidStr.equals(p.getFarmerId())) || (StringUtils.hasText(mobile) && mobile.equals(p.getFarmerPhone())))
                .toList();

            List<AgentRequest> userRequests = allAgentRequests.stream()
                .filter(r -> (uidStr.equals(r.getFarmerId())) || (StringUtils.hasText(mobile) && mobile.equals(r.getFarmerPhone())) || (user.getFullName() != null && user.getFullName().equalsIgnoreCase(r.getFarmerName())))
                .toList();

            int totalRequests = userNeeds.size() + userProduce.size() + userRequests.size();
            profile.put("requestsCount", totalRequests);

            String crop = "Not specified";
            String farmSize = "Not specified";
            String soil = "Not specified";
            String stage = "";

            if (!userNeeds.isEmpty()) {
                FarmerCropNeed latestNeed = userNeeds.get(0);
                if (StringUtils.hasText(latestNeed.getCrop())) crop = latestNeed.getCrop();
                if (StringUtils.hasText(latestNeed.getLandSize())) farmSize = latestNeed.getLandSize();
                if (StringUtils.hasText(latestNeed.getSoil())) soil = latestNeed.getSoil();
                if (StringUtils.hasText(latestNeed.getStage())) stage = latestNeed.getStage();
            } else if (!userProduce.isEmpty()) {
                com.raithanna.entity.BusinessListing latestProduce = userProduce.get(0);
                if (StringUtils.hasText(latestProduce.getCrop())) crop = latestProduce.getCrop();
                if (StringUtils.hasText(latestProduce.getLandAcres())) farmSize = latestProduce.getLandAcres() + " acres";
            } else if (!userRequests.isEmpty()) {
                AgentRequest latestReq = userRequests.get(0);
                if (StringUtils.hasText(latestReq.getCrop())) crop = latestReq.getCrop();
                if (StringUtils.hasText(latestReq.getLandArea())) farmSize = latestReq.getLandArea();
                if (StringUtils.hasText(latestReq.getLocation()) && locationStr.isBlank()) {
                    locationStr = latestReq.getLocation();
                    profile.put("location", locationStr);
                }
            }

            profile.put("crop", crop);
            profile.put("activeCrop", crop);
            profile.put("primaryCrop", crop);
            profile.put("farmSize", farmSize);
            profile.put("soil", soil);
            profile.put("stage", stage);
            profile.put("createdAt", user.getCreatedAt() != null ? user.getCreatedAt().toString() : "");

            results.add(profile);
        }

        for (FarmerCropNeed need : allCropNeeds) {
            String fId = need.getFarmerId() != null ? need.getFarmerId() : "";
            String fMob = need.getFarmerMobile() != null ? need.getFarmerMobile() : "";
            if ((!fId.isEmpty() && processedFarmerKeys.contains(fId)) || (!fMob.isEmpty() && processedFarmerKeys.contains(fMob))) {
                continue;
            }
            if (!fId.isEmpty()) processedFarmerKeys.add(fId);
            if (!fMob.isEmpty()) processedFarmerKeys.add(fMob);

            Map<String, Object> profile = new java.util.LinkedHashMap<>();
            String keyId = !fId.isEmpty() ? fId : "need-" + need.getId();
            profile.put("id", keyId);
            profile.put("userId", fId);
            profile.put("farmer", need.getFarmerName());
            profile.put("farmerName", need.getFarmerName());
            profile.put("phone", fMob);
            profile.put("mobile", fMob);
            profile.put("role", "Farmer");
            profile.put("status", need.getStatus() != null ? need.getStatus() : "Active");
            profile.put("location", resolveFarmerLocation(fId, fMob));
            String activeCrop = StringUtils.hasText(need.getCrop()) ? need.getCrop() : "Not specified";
            profile.put("crop", activeCrop);
            profile.put("activeCrop", activeCrop);
            profile.put("primaryCrop", activeCrop);
            profile.put("farmSize", need.getLandSize() != null ? need.getLandSize() : "Not specified");
            profile.put("soil", need.getSoil() != null ? need.getSoil() : "Not specified");
            profile.put("stage", need.getStage() != null ? need.getStage() : "");
            profile.put("requestsCount", 1);
            profile.put("createdAt", need.getCreatedAt() != null ? need.getCreatedAt().toString() : "");
            results.add(profile);
        }

        return results;
    }
}
