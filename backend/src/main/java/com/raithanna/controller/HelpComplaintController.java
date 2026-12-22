package com.raithanna.controller;

import com.raithanna.dto.ApiResponse;
import com.raithanna.dto.HelpComplaintRequest;
import com.raithanna.entity.HelpComplaint;
import com.raithanna.service.HelpComplaintService;
import jakarta.validation.Valid;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/help-complaints")
public class HelpComplaintController {

    @Autowired
    private HelpComplaintService helpComplaintService;

    @PostMapping
    public ResponseEntity<ApiResponse<HelpComplaint>> submitRequest(
            @Valid @RequestBody HelpComplaintRequest request
    ) {
        HelpComplaint created = helpComplaintService.createRequest(request);
        return ResponseEntity.ok(ApiResponse.success("Support request submitted", created));
    }

    @GetMapping
    public ResponseEntity<ApiResponse<List<HelpComplaint>>> getRequests() {
        return ResponseEntity.ok(ApiResponse.success("Support requests retrieved", helpComplaintService.getAllRequests()));
    }

    @PatchMapping("/{id}/status")
    public ResponseEntity<ApiResponse<HelpComplaint>> updateStatus(
            @PathVariable Long id,
            @RequestBody Map<String, String> body
    ) {
        HelpComplaint updated = helpComplaintService.updateStatus(id, body == null ? null : body.get("status"));
        return ResponseEntity.ok(ApiResponse.success("Support request status updated", updated));
    }
}
