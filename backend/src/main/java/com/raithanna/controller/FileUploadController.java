package com.raithanna.controller;

import com.raithanna.dto.ApiResponse;
import com.raithanna.service.S3StorageService;
import org.springframework.http.ResponseEntity;
import org.springframework.util.StringUtils;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.util.Map;

@RestController
@RequestMapping("/api/upload")
public class FileUploadController {

    private final S3StorageService s3StorageService;

    public FileUploadController(S3StorageService s3StorageService) {
        this.s3StorageService = s3StorageService;
    }

    @PostMapping
    public ResponseEntity<ApiResponse<Map<String, String>>> uploadFile(@RequestParam("file") MultipartFile file) {
        if (file.isEmpty()) {
            return ResponseEntity.badRequest().body(ApiResponse.error("Please select a file to upload."));
        }

        String originalFilename = StringUtils.hasText(file.getOriginalFilename())
                ? StringUtils.cleanPath(file.getOriginalFilename())
                : "file";
        String fileUrl = s3StorageService.uploadFile(file);
        String storedFilename = fileUrl.substring(fileUrl.lastIndexOf('/') + 1);
        return ResponseEntity.ok(ApiResponse.success("File uploaded successfully",
                Map.of("url", fileUrl, "filename", storedFilename, "originalName", originalFilename)));
    }
}
