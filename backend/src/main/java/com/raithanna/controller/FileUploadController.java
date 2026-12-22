package com.raithanna.controller;

import com.raithanna.dto.ApiResponse;
import com.raithanna.service.CloudinaryService;
import org.springframework.http.ResponseEntity;
import org.springframework.util.StringUtils;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.io.File;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.nio.file.StandardCopyOption;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

@RestController
@RequestMapping("/api/upload")
public class FileUploadController {

    private static final Set<String> IMAGE_EXTENSIONS = Set.of(
            ".avif", ".bmp", ".gif", ".heic", ".heif", ".jpeg", ".jpg",
            ".png", ".svg", ".tif", ".tiff", ".webp"
    );

    private final Path uploadDir = Paths.get("uploads").toAbsolutePath().normalize();
    private final CloudinaryService cloudinaryService;

    public FileUploadController(CloudinaryService cloudinaryService) {
        this.cloudinaryService = cloudinaryService;
    }

    @PostMapping
    public ResponseEntity<ApiResponse<Map<String, String>>> uploadFile(@RequestParam("file") MultipartFile file) {
        if (file.isEmpty()) {
            return ResponseEntity.badRequest().body(ApiResponse.error("Please select a file to upload."));
        }

        try {
            String originalFilename = StringUtils.cleanPath(file.getOriginalFilename() != null ? file.getOriginalFilename() : "file");
            String contentType = file.getContentType();
            if ((contentType != null && contentType.toLowerCase(Locale.ROOT).startsWith("image/")) ||
                    IMAGE_EXTENSIONS.stream().anyMatch(extension ->
                            originalFilename.toLowerCase(Locale.ROOT).endsWith(extension))) {
                String imageUrl = cloudinaryService.uploadImage(file);
                String filename = originalFilename.substring(originalFilename.lastIndexOf(File.separator) + 1);
                return ResponseEntity.ok(ApiResponse.success("Image uploaded successfully",
                        Map.of("url", imageUrl, "filename", filename, "originalName", filename)));
            }

            String extension = "";
            int extIndex = originalFilename.lastIndexOf(".");
            if (extIndex > 0) {
                extension = originalFilename.substring(extIndex);
            }

            String storedFilename = UUID.randomUUID().toString() + extension;
            Files.createDirectories(uploadDir);
            Path targetLocation = uploadDir.resolve(storedFilename);
            Files.copy(file.getInputStream(), targetLocation, StandardCopyOption.REPLACE_EXISTING);

            String fileUrl = "/uploads/" + storedFilename;
            return ResponseEntity.ok(ApiResponse.success("File uploaded successfully",
                    Map.of("url", fileUrl, "filename", storedFilename, "originalName", originalFilename)));
        } catch (IOException ex) {
            return ResponseEntity.internalServerError().body(ApiResponse.error("Failed to store file: " + ex.getMessage()));
        }
    }
}
