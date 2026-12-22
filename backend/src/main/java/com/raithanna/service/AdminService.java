package com.raithanna.service;

import com.raithanna.dto.AdminDashboardStats;
import com.raithanna.dto.AdminVendorDetailsDto;
import com.raithanna.entity.*;
import com.raithanna.exception.ResourceNotFoundException;
import com.raithanna.repository.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.time.LocalDateTime;
import java.time.YearMonth;
import java.time.format.TextStyle;
import java.util.*;
import java.util.stream.Collectors;

@Service
public class AdminService {

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private LandListingRepository landListingRepository;

    @Autowired
    private BusinessListingRepository businessListingRepository;

    @Autowired
    private SoilTestRequestRepository soilTestRequestRepository;

    @Autowired
    private CropDiseaseRequestRepository cropDiseaseRequestRepository;

    @Autowired
    private CropDiseaseReportRepository cropDiseaseReportRepository;

    @Autowired
    private VendorServiceRepository vendorServiceRepository;

    @Autowired
    private AgentRequestRepository agentRequestRepository;

    @Autowired
    private AgentApplicationRepository agentApplicationRepository;

    @Autowired
    private BuyerOrderRepository buyerOrderRepository;

    @Autowired
    private MachineryRequestRepository machineryRequestRepository;

    @Autowired
    private FarmVisitRequestRepository farmVisitRequestRepository;

    @Autowired
    private LeaseApplicationRepository leaseApplicationRepository;

    @Autowired
    private DailyUpdateRepository dailyUpdateRepository;

    @Autowired
    private AdminSettingRepository adminSettingRepository;

    public AdminDashboardStats getDashboardStats() {
        AdminDashboardStats stats = new AdminDashboardStats();

        List<User> users = safeList(userRepository.findAll());
        List<LandListing> lands = safeList(landListingRepository.findAll());
        List<BusinessListing> businessListings = safeList(businessListingRepository.findAll());
        List<VendorService> vendorServices = safeList(vendorServiceRepository.findAll());
        List<AgentRequest> agentRequests = safeList(agentRequestRepository.findAll());
        List<AgentApplication> agentApplications = safeList(agentApplicationRepository.findAll());
        List<SoilTestRequest> soilRequests = safeList(soilTestRequestRepository.findAll());
        List<CropDiseaseRequest> diseaseRequests = safeList(cropDiseaseRequestRepository.findAll());
        List<CropDiseaseReport> diseaseReports = safeList(cropDiseaseReportRepository.findAll());
        List<BuyerOrder> buyerOrders = safeList(buyerOrderRepository.findAll());
        List<MachineryRequest> machineryRequests = safeList(machineryRequestRepository.findAll());
        List<FarmVisitRequest> farmVisits = safeList(farmVisitRequestRepository.findAll());
        List<LeaseApplication> leaseApplications = safeList(leaseApplicationRepository.findAll());
        List<DailyUpdate> dailyUpdates = safeList(dailyUpdateRepository.findAll());

        long farmerCount = users.stream().filter(this::isFarmerRole).count();
        long storageVendorCount = users.stream().filter(u -> isVendorRole(u) && isStorageProvider(u)).count();
        long serviceVendorCount = users.stream().filter(u -> isVendorRole(u) && !isStorageProvider(u)).count();
        long totalVendorCount = storageVendorCount + serviceVendorCount;
        long agentCount = users.stream().filter(u -> "Agent".equalsIgnoreCase(trim(u.getRole()))).count();
        long verifiedCount = users.stream().filter(this::isVerifiedUser).count();
        long otherUserCount = Math.max(users.size() - farmerCount - totalVendorCount, 0);

        List<BusinessListing> cropListings = businessListings.stream()
                .filter(b -> "crops".equalsIgnoreCase(b.getType()))
                .toList();
        List<BusinessListing> storageFacilityListings = businessListings.stream()
                .filter(b -> "storageFacilities".equalsIgnoreCase(b.getType()))
                .toList();

        stats.setTotalUsers(users.size());
        stats.setTotalFarmers(farmerCount);
        stats.setTotalVendors(totalVendorCount);
        stats.setTotalAgents(agentCount);
        stats.setServiceProviders(serviceVendorCount);
        stats.setStorageProviders(storageVendorCount + storageFacilityListings.size());
        stats.setVerifiedUsers(verifiedCount);

        stats.setTotalLandListings(lands.size());
        stats.setTotalCropListings(cropListings.size());
        stats.setTotalSoilTests(soilRequests.size());
        stats.setTotalDiseaseRequests(diseaseRequests.size());

        long pendingAgentReqs = agentRequests.stream().filter(r -> isPendingOrActiveRequest(r.getStatus())).count();
        long pendingSoilReqs = soilRequests.stream().filter(r -> isPendingStatus(r.getStatus())).count();
        long pendingDiseaseReqs = diseaseRequests.stream().filter(r -> isPendingStatus(r.getStatus())).count();
        long pendingMachineryReqs = machineryRequests.stream().filter(r -> isPendingStatus(r.getStatus())).count();
        long pendingFarmVisits = farmVisits.stream().filter(r -> isPendingStatus(r.getStatus())).count();
        long pendingAgentApps = agentApplications.stream().filter(a -> isPendingStatus(a.getStatus())).count();
        long pendingLeaseApps = leaseApplications.stream().filter(a -> isPendingOrActiveLease(a.getStatus())).count();
        long pendingVendorUsers = users.stream().filter(u -> isVendorRole(u) && isPendingStatus(u.getVendorApprovalStatus())).count();
        long pendingBuyerOrders = buyerOrders.stream().filter(o -> isPendingStatus(o.getStatus())).count();

        long totalPending = pendingAgentReqs + pendingSoilReqs + pendingDiseaseReqs
                + pendingMachineryReqs + pendingFarmVisits + pendingAgentApps;
        stats.setPendingRequests(totalPending);

        long activeBusinessCount = businessListings.stream()
                .filter(b -> !"Sold".equalsIgnoreCase(trim(b.getStatus())) && !"Blocked".equalsIgnoreCase(trim(b.getStatus())))
                .count();
        long activeVendorServiceCount = vendorServices.stream()
                .filter(s -> !"Blocked".equalsIgnoreCase(trim(s.getStatus())))
                .count();
        long activeBuyerOrders = buyerOrders.stream()
                .filter(o -> !"Rejected".equalsIgnoreCase(trim(o.getStatus())) && !"Cancelled".equalsIgnoreCase(trim(o.getStatus())))
                .count();
        long activeLeases = leaseApplications.stream()
                .filter(a -> "Agreement Finalized".equalsIgnoreCase(trim(a.getStatus())) || "Under Negotiation".equalsIgnoreCase(trim(a.getStatus())))
                .count();
        long acceptedVisits = farmVisits.stream()
                .filter(v -> "accepted".equalsIgnoreCase(trim(v.getStatus())))
                .count();
        stats.setActiveDeals(activeBusinessCount + activeVendorServiceCount + lands.size() + activeBuyerOrders + activeLeases + acceptedVisits);

        long enquiriesTotal = (long) agentRequests.size() + soilRequests.size() + diseaseRequests.size()
                + machineryRequests.size() + farmVisits.size() + buyerOrders.size() + leaseApplications.size();
        stats.setTotalEnquiries(enquiriesTotal);

        Map<String, Long> rolesMap = users.stream()
                .collect(Collectors.groupingBy(u -> u.getRole() != null ? u.getRole() : "User", Collectors.counting()));
        stats.setUserRolesBreakdown(rolesMap);

        Map<String, Long> vendorApprovalMap = users.stream()
                .filter(this::isVendorRole)
                .collect(Collectors.groupingBy(
                        u -> u.getVendorApprovalStatus() != null ? u.getVendorApprovalStatus() : "Pending",
                        Collectors.counting()));
        stats.setVendorApprovalBreakdown(vendorApprovalMap);

        Map<String, Long> distribution = new LinkedHashMap<>();
        distribution.put("farmers", farmerCount);
        distribution.put("serviceProviders", serviceVendorCount);
        distribution.put("storageProviders", storageVendorCount);
        distribution.put("others", otherUserCount);
        distribution.put("total", (long) users.size());
        stats.setUserDistribution(distribution);

        stats.setMonthlyGrowth(buildMonthlyGrowth(users));
        stats.setRecentActivities(buildRecentActivities(
                users, businessListings, lands, vendorServices, agentRequests,
                diseaseRequests, diseaseReports, soilRequests, buyerOrders, farmVisits, dailyUpdates));
        stats.setPendingApprovals(buildPendingApprovals(
                pendingVendorUsers, pendingAgentApps, pendingDiseaseReqs,
                pendingSoilReqs, pendingAgentReqs, pendingBuyerOrders, pendingLeaseApps));

        return stats;
    }

    private <T> List<T> safeList(List<T> list) {
        return list != null ? list : List.of();
    }

    private String trim(String value) {
        return value == null ? "" : value.trim();
    }

    private boolean isFarmerRole(User u) {
        String role = trim(u.getRole()).toLowerCase();
        return role.equals("farmer") || role.equals("tenant farmer") || role.equals("landowner");
    }

    private boolean isVendorRole(User u) {
        return "vendor".equalsIgnoreCase(trim(u.getRole()));
    }

    private boolean isStorageProvider(User u) {
        String combined = (trim(u.getVendorType()) + " " + trim(u.getVendorTypes())).toLowerCase();
        return combined.contains("storage");
    }

    private boolean isVerifiedUser(User u) {
        String status = trim(u.getStatus());
        if ("Blocked".equalsIgnoreCase(status) || "Suspended".equalsIgnoreCase(status)
                || "Banned".equalsIgnoreCase(status) || "Rejected".equalsIgnoreCase(status)) {
            return false;
        }
        if (isVendorRole(u)) {
            return "Active".equalsIgnoreCase(trim(u.getVendorApprovalStatus()));
        }
        return "Active".equalsIgnoreCase(status) || status.isEmpty();
    }

    private boolean isPendingStatus(String status) {
        String s = trim(status).toLowerCase();
        return s.isEmpty() || s.equals("pending") || s.equals("new") || s.equals("open") || s.equals("requested");
    }

    private boolean isPendingOrActiveRequest(String status) {
        String s = trim(status).toLowerCase();
        return !s.equals("completed") && !s.equals("cancelled") && !s.equals("rejected");
    }

    private boolean isPendingOrActiveLease(String status) {
        String s = trim(status).toLowerCase();
        return s.equals("application submitted") || s.equals("under negotiation") || s.equals("pending");
    }

    private List<Map<String, Object>> buildMonthlyGrowth(List<User> users) {
        YearMonth now = YearMonth.now();
        List<YearMonth> window = new ArrayList<>();
        for (int i = 11; i >= 0; i--) {
            window.add(now.minusMonths(i));
        }

        Map<YearMonth, Long> farmerByMonth = new HashMap<>();
        Map<YearMonth, Long> providerByMonth = new HashMap<>();
        for (User u : users) {
            LocalDateTime createdAt = u.getCreatedAt();
            if (createdAt == null) continue;
            YearMonth ym = YearMonth.from(createdAt);
            if (isFarmerRole(u)) {
                farmerByMonth.merge(ym, 1L, Long::sum);
            } else {
                providerByMonth.merge(ym, 1L, Long::sum);
            }
        }

        List<Map<String, Object>> growth = new ArrayList<>();
        for (YearMonth ym : window) {
            Map<String, Object> point = new LinkedHashMap<>();
            point.put("monthKey", ym.toString());
            point.put("month", ym.getMonth().getDisplayName(TextStyle.SHORT, Locale.ENGLISH));
            point.put("farmers", farmerByMonth.getOrDefault(ym, 0L));
            point.put("providers", providerByMonth.getOrDefault(ym, 0L));
            growth.add(point);
        }
        return growth;
    }

    private List<Map<String, Object>> buildRecentActivities(
            List<User> users,
            List<BusinessListing> businessListings,
            List<LandListing> lands,
            List<VendorService> vendorServices,
            List<AgentRequest> agentRequests,
            List<CropDiseaseRequest> diseaseRequests,
            List<CropDiseaseReport> diseaseReports,
            List<SoilTestRequest> soilRequests,
            List<BuyerOrder> buyerOrders,
            List<FarmVisitRequest> farmVisits,
            List<DailyUpdate> dailyUpdates
    ) {
        record EventItem(LocalDateTime ts, Map<String, Object> payload) {}
        List<EventItem> events = new ArrayList<>();

        for (User u : users) {
            events.add(new EventItem(u.getCreatedAt(), activityMap(
                    "user",
                    "New " + (u.getRole() != null ? u.getRole() : "User") + " Registered",
                    (u.getFullName() != null ? u.getFullName() : u.getMobile())
                            + (u.getVendorType() != null && !u.getVendorType().isBlank() ? " (" + u.getVendorType() + ")" : ""),
                    u.getCreatedAt(),
                    "/admin/users")));
        }
        for (BusinessListing b : businessListings) {
            events.add(new EventItem(b.getCreatedAt(), activityMap(
                    "listing",
                    "New " + formatBusinessTypeLabel(b.getType()) + " Listing",
                    (b.getTitle() != null ? b.getTitle() : "Listing") + " by " + fallback(b.getFarmerName(), "Farmer"),
                    b.getCreatedAt(),
                    "crops".equalsIgnoreCase(b.getType()) ? "/admin/crops" : "/admin/farmer-vendors")));
        }
        for (LandListing l : lands) {
            events.add(new EventItem(l.getCreatedAt(), activityMap(
                    "land",
                    "Farmland Listed for Lease",
                    fallback(l.getLandName(), "Farmland") + " (" + (l.getArea() != null ? l.getArea() : 0) + " " + fallback(l.getUnit(), "Acres") + ") by " + fallback(l.getOwnerName(), "Owner"),
                    l.getCreatedAt(),
                    "/admin/farmer-vendors")));
        }
        for (VendorService vs : vendorServices) {
            events.add(new EventItem(vs.getCreatedAt(), activityMap(
                    "vendor",
                    "Vendor Service Published",
                    fallback(vs.getTitle(), "Service") + " · " + fallback(vs.getServiceType(), "Service") + " by " + fallback(vs.getVendorName(), "Vendor"),
                    vs.getCreatedAt(),
                    "/admin/providers")));
        }
        for (AgentRequest ar : agentRequests) {
            events.add(new EventItem(ar.getCreatedAt(), activityMap(
                    "agent",
                    "Farmer Support Request (" + fallback(ar.getStatus(), "New") + ")",
                    fallback(ar.getCrop(), "Crop") + " for " + fallback(ar.getFarmerName(), "Farmer"),
                    ar.getCreatedAt(),
                    "/admin/crops")));
        }
        for (CropDiseaseRequest cdr : diseaseRequests) {
            events.add(new EventItem(cdr.getCreatedAt(), activityMap(
                    "disease",
                    "Crop Disease Report (" + fallback(cdr.getStatus(), "Pending") + ")",
                    fallback(cdr.getCrop(), "Crop") + " submitted by " + fallback(cdr.getFarmerName(), "Farmer"),
                    cdr.getCreatedAt(),
                    "/admin/disease")));
        }
        for (CropDiseaseReport rep : diseaseReports) {
            events.add(new EventItem(rep.getCreatedAt(), activityMap(
                    "expert",
                    "Expert Diagnosis Submitted",
                    fallback(rep.getCrop(), "Crop") + " diagnosed by " + fallback(rep.getExpertName(), "Agricultural Expert"),
                    rep.getCreatedAt(),
                    "/admin/disease")));
        }
        for (SoilTestRequest str : soilRequests) {
            events.add(new EventItem(str.getCreatedAt(), activityMap(
                    "soil",
                    "Soil Testing Request (" + fallback(str.getStatus(), "Pending") + ")",
                    fallback(str.getCrop(), "Crop") + " requested by " + fallback(str.getFarmerName(), "Farmer"),
                    str.getCreatedAt(),
                    "/admin/dashboard")));
        }
        for (BuyerOrder bo : buyerOrders) {
            events.add(new EventItem(bo.getCreatedAt(), activityMap(
                    "order",
                    "Buyer Order (" + fallback(bo.getStatus(), "Pending") + ")",
                    fallback(bo.getCropName(), "Produce") + " ordered by " + fallback(bo.getBuyerName(), "Buyer"),
                    bo.getCreatedAt(),
                    "/admin/dashboard")));
        }
        for (FarmVisitRequest fv : farmVisits) {
            events.add(new EventItem(fv.getSubmittedAt(), activityMap(
                    "visit",
                    "Farm Visit Scheduled (" + fallback(fv.getStatus(), "Pending") + ")",
                    fallback(fv.getCrop(), "Farm") + " · Visitor: " + fallback(fv.getVisitorName(), "Visitor"),
                    fv.getSubmittedAt(),
                    "/admin/dashboard")));
        }
        for (DailyUpdate du : dailyUpdates) {
            events.add(new EventItem(du.getCreatedAt(), activityMap(
                    "update",
                    "Market & Advisory Update",
                    fallback(du.getExpertName(), "Agent / Expert") + (du.getDate() != null ? " · " + du.getDate() : ""),
                    du.getCreatedAt(),
                    "/admin/announcements")));
        }

        return events.stream()
                .sorted((a, b) -> {
                    LocalDateTime ta = a.ts() != null ? a.ts() : LocalDateTime.MIN;
                    LocalDateTime tb = b.ts() != null ? b.ts() : LocalDateTime.MIN;
                    return tb.compareTo(ta);
                })
                .limit(8)
                .map(EventItem::payload)
                .toList();
    }

    private Map<String, Object> activityMap(String type, String title, String detail, LocalDateTime ts, String href) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("type", type);
        m.put("title", title);
        m.put("detail", detail);
        m.put("timestamp", ts != null ? ts.toString() : null);
        m.put("href", href);
        return m;
    }

    private String formatBusinessTypeLabel(String type) {
        if (type == null) return "Business";
        return switch (type) {
            case "crops" -> "Crop";
            case "inventory" -> "Equipment / Input";
            case "storageFacilities" -> "Storage Facility";
            case "valueAddition" -> "Value Addition";
            case "projects" -> "Farm Project";
            default -> "Business";
        };
    }

    private String fallback(String value, String def) {
        return (value != null && !value.isBlank()) ? value : def;
    }

    private List<Map<String, Object>> buildPendingApprovals(
            long pendingVendorUsers,
            long pendingAgentApps,
            long pendingDiseaseReqs,
            long pendingSoilReqs,
            long pendingAgentReqs,
            long pendingBuyerOrders,
            long pendingLeaseApps
    ) {
        List<Map<String, Object>> items = new ArrayList<>();
        if (pendingVendorUsers > 0) {
            items.add(approvalMap("Vendor Account Approvals", "Vendor registrations awaiting admin approval", pendingVendorUsers, "vendor", "/admin/providers"));
        }
        if (pendingAgentApps > 0) {
            items.add(approvalMap("Field Agent Applications", "Agent applications awaiting verification", pendingAgentApps, "agent", "/admin/agents"));
        }
        if (pendingDiseaseReqs > 0) {
            items.add(approvalMap("Crop Disease Reports", "Farmer crop disease cases awaiting diagnosis", pendingDiseaseReqs, "disease", "/admin/disease"));
        }
        if (pendingSoilReqs > 0) {
            items.add(approvalMap("Soil Test Requests", "Pending farm soil test bookings", pendingSoilReqs, "soil", "/admin/dashboard"));
        }
        if (pendingAgentReqs > 0) {
            items.add(approvalMap("Active Crop Support Requests", "Farmer requests requiring agent fulfillment", pendingAgentReqs, "request", "/admin/crops"));
        }
        if (pendingBuyerOrders > 0) {
            items.add(approvalMap("Pending Buyer Orders", "Produce orders awaiting farmer response", pendingBuyerOrders, "order", "/admin/dashboard"));
        }
        if (pendingLeaseApps > 0) {
            items.add(approvalMap("Lease Applications", "Tenancy applications under review or negotiation", pendingLeaseApps, "lease", "/admin/farmer-vendors"));
        }
        return items;
    }

    private Map<String, Object> approvalMap(String title, String detail, long count, String type, String href) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("title", title);
        m.put("detail", detail);
        m.put("count", count);
        m.put("type", type);
        m.put("href", href);
        return m;
    }

    public List<AdminSetting> getAllSettings() {
        return adminSettingRepository.findAll();
    }

    public String getSetting(String key) {
        return adminSettingRepository.findBySettingKey(key)
                .map(AdminSetting::getSettingValue)
                .orElse(null);
    }

    public AdminSetting saveSetting(String key, String value) {
        AdminSetting setting = adminSettingRepository.findBySettingKey(key)
                .orElse(new AdminSetting(key, value));
        setting.setSettingValue(value);
        setting.setUpdatedAt(LocalDateTime.now());
        return adminSettingRepository.save(setting);
    }

    public AdminVendorDetailsDto getVendorDetails(Long vendorId) {
        if (vendorId == null) {
            throw new ResourceNotFoundException("Vendor id is required.");
        }
        User vendor = userRepository.findById(vendorId)
                .orElseThrow(() -> new ResourceNotFoundException("Vendor not found with id: " + vendorId));

        String accountId = String.valueOf(vendor.getId());
        String mobile = trim(vendor.getMobile());
        String contactPhone = trim(vendor.getContactNumber());

        List<VendorService> services = safeList(vendorServiceRepository.findAll()).stream()
                .filter(vs -> matchesAccountId(vs.getVendorId(), accountId, mobile)
                        || matchesPhone(vs.getVendorPhone(), mobile, contactPhone)
                        || matchesPhone(vs.getContactNumber(), mobile, contactPhone))
                .sorted(Comparator.comparing(
                        VendorService::getCreatedAt,
                        Comparator.nullsLast(Comparator.reverseOrder())))
                .toList();

        List<BusinessListing> listings = safeList(businessListingRepository.findAll()).stream()
                .filter(b -> matchesAccountId(b.getFarmerId(), accountId, mobile)
                        || matchesPhone(b.getFarmerPhone(), mobile, contactPhone))
                .sorted(Comparator.comparing(
                        BusinessListing::getCreatedAt,
                        Comparator.nullsLast(Comparator.reverseOrder())))
                .toList();

        List<LandListing> landListings = safeList(landListingRepository.findAll()).stream()
                .filter(l -> matchesAccountId(l.getOwnerId(), accountId, mobile)
                        || matchesPhone(l.getOwnerPhone(), mobile, contactPhone))
                .sorted(Comparator.comparing(
                        LandListing::getCreatedAt,
                        Comparator.nullsLast(Comparator.reverseOrder())))
                .toList();

        Set<String> vendorEntityIds = new HashSet<>();
        services.stream().map(VendorService::getId).map(this::trim).filter(s -> !s.isEmpty()).forEach(vendorEntityIds::add);
        listings.stream().map(BusinessListing::getId).map(this::trim).filter(s -> !s.isEmpty()).forEach(vendorEntityIds::add);
        landListings.stream().map(LandListing::getId).map(this::trim).filter(s -> !s.isEmpty()).forEach(vendorEntityIds::add);

        List<BuyerOrder> orders = safeList(buyerOrderRepository.findAll()).stream()
                .filter(o -> matchesPhone(o.getBuyerPhone(), mobile, contactPhone)
                        || (!trim(o.getListingId()).isEmpty() && vendorEntityIds.contains(trim(o.getListingId()))))
                .sorted(Comparator.comparing(
                        BuyerOrder::getCreatedAt,
                        Comparator.nullsLast(Comparator.reverseOrder())))
                .toList();

        List<CropDiseaseReport> diseaseReports = safeList(cropDiseaseReportRepository.findAll()).stream()
                .filter(r -> matchesAccountId(r.getExpertId(), accountId, mobile)
                        || matchesPhone(r.getExpertPhone(), mobile, contactPhone))
                .sorted(Comparator.comparing(
                        CropDiseaseReport::getCreatedAt,
                        Comparator.nullsLast(Comparator.reverseOrder())))
                .toList();

        List<SoilTestRequest> soilTestRequests = safeList(soilTestRequestRepository.findAll()).stream()
                .filter(s -> matchesAccountId(s.getTesterId(), accountId, mobile))
                .sorted(Comparator.comparing(
                        SoilTestRequest::getCreatedAt,
                        Comparator.nullsLast(Comparator.reverseOrder())))
                .toList();

        List<AgentRequest> agentRequests = safeList(agentRequestRepository.findAll()).stream()
                .filter(ar -> matchesAccountId(ar.getAssignedVendor(), accountId, mobile))
                .sorted(Comparator.comparing(
                        AgentRequest::getCreatedAt,
                        Comparator.nullsLast(Comparator.reverseOrder())))
                .toList();

        List<MachineryRequest> machineryRequests = safeList(machineryRequestRepository.findAll()).stream()
                .filter(mr -> matchesPhone(mr.getFarmerPhone(), mobile, contactPhone))
                .sorted(Comparator.comparing(
                        MachineryRequest::getCreatedAt,
                        Comparator.nullsLast(Comparator.reverseOrder())))
                .toList();

        List<FarmVisitRequest> farmVisits = safeList(farmVisitRequestRepository.findAll()).stream()
                .filter(fv -> (!trim(fv.getListingId()).isEmpty() && vendorEntityIds.contains(trim(fv.getListingId())))
                        || matchesAccountId(fv.getFarmerId(), accountId, mobile)
                        || matchesPhone(fv.getFarmerPhone(), mobile, contactPhone)
                        || matchesAccountId(fv.getVisitorId(), accountId, mobile)
                        || matchesPhone(fv.getPhone(), mobile, contactPhone))
                .sorted(Comparator.comparing(
                        FarmVisitRequest::getSubmittedAt,
                        Comparator.nullsLast(Comparator.reverseOrder())))
                .toList();

        AdminVendorDetailsDto dto = new AdminVendorDetailsDto();
        dto.setVendor(vendor);
        dto.setServices(services);
        dto.setListings(listings);
        dto.setLandListings(landListings);
        dto.setOrders(orders);
        dto.setDiseaseReports(diseaseReports);
        dto.setSoilTestRequests(soilTestRequests);
        dto.setAgentRequests(agentRequests);
        dto.setMachineryRequests(machineryRequests);
        dto.setFarmVisits(farmVisits);

        Map<String, Long> counts = new LinkedHashMap<>();
        counts.put("servicesCount", (long) services.size());
        counts.put("listingsCount", (long) (listings.size() + landListings.size()));
        counts.put("ordersCount", (long) orders.size());
        long relatedCount = (long) diseaseReports.size() + soilTestRequests.size()
                + agentRequests.size() + machineryRequests.size() + farmVisits.size();
        counts.put("relatedCount", relatedCount);
        counts.put("totalRelatedRecords", (long) services.size() + listings.size() + landListings.size() + orders.size() + relatedCount);
        dto.setCounts(counts);

        return dto;
    }

    private boolean matchesAccountId(String candidateId, String accountId, String mobile) {
        String candidate = trim(candidateId);
        if (candidate.isEmpty()) return false;
        if (candidate.equals(accountId)) return true;
        if (candidate.equalsIgnoreCase("vendor-" + accountId)
                || candidate.equalsIgnoreCase("user-" + accountId)
                || candidate.equalsIgnoreCase("farmer-" + accountId)) {
            return true;
        }
        if (!mobile.isEmpty()) {
            return candidate.equals(mobile)
                    || candidate.equalsIgnoreCase("vendor-" + mobile)
                    || candidate.equalsIgnoreCase("farmer-" + mobile);
        }
        return false;
    }

    private boolean matchesPhone(String candidatePhone, String primaryMobile, String secondaryPhone) {
        String candidate = trim(candidatePhone);
        if (candidate.isEmpty()) return false;
        return (!primaryMobile.isEmpty() && candidate.equals(primaryMobile))
                || (!secondaryPhone.isEmpty() && candidate.equals(secondaryPhone));
    }
}
