package com.raithanna.service;

import com.raithanna.dto.HelpComplaintRequest;
import com.raithanna.entity.HelpComplaint;
import com.raithanna.exception.BadRequestException;
import com.raithanna.exception.ResourceNotFoundException;
import com.raithanna.repository.HelpComplaintRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Set;

@Service
public class HelpComplaintService {

    private static final Set<String> ALLOWED_STATUSES = Set.of("Open", "In Review", "Resolved");

    @Autowired
    private HelpComplaintRepository helpComplaintRepository;

    public HelpComplaint createRequest(HelpComplaintRequest request) {
        HelpComplaint complaint = new HelpComplaint();
        complaint.setName(request.getName().trim());
        complaint.setPhone(request.getPhone().trim());
        complaint.setTopic(request.getTopic().trim());
        complaint.setMessage(request.getMessage().trim());
        return helpComplaintRepository.save(complaint);
    }

    public List<HelpComplaint> getAllRequests() {
        return helpComplaintRepository.findAllByOrderBySubmittedAtDesc();
    }

    @Transactional
    public HelpComplaint updateStatus(Long id, String status) {
        if (status == null || !ALLOWED_STATUSES.contains(status.trim())) {
            throw new BadRequestException("Choose Open, In Review, or Resolved as the status.");
        }
        if (id == null) {
            throw new BadRequestException("A support request ID is required.");
        }

        HelpComplaint complaint = helpComplaintRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Help request not found: " + id));
        complaint.setStatus(status.trim());
        return helpComplaintRepository.save(complaint);
    }
}
