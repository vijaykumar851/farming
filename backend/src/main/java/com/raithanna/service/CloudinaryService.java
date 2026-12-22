package com.raithanna.service;

import com.cloudinary.Cloudinary;
import com.cloudinary.utils.ObjectUtils;
import com.raithanna.exception.BadRequestException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.net.URI;
import java.util.Arrays;
import java.util.Locale;
import java.util.Map;
import java.util.stream.Collectors;

@Service
public class CloudinaryService {

    private static final String UPLOAD_PATH = "/upload/";
    private static final String IMAGE_FOLDER = "raithanna";

    private final Cloudinary cloudinary;
    private final String cloudName;

    public CloudinaryService(
            Cloudinary cloudinary,
            @Value("${cloudinary.cloud-name}") String cloudName) {
        this.cloudinary = cloudinary;
        this.cloudName = cloudName;
    }

    public String uploadImage(MultipartFile file) {
        if (file == null || file.isEmpty()) {
            throw new BadRequestException("Please select an image to upload.");
        }

        String contentType = file.getContentType();
        if (contentType == null || !contentType.toLowerCase(Locale.ROOT).startsWith("image/")) {
            throw new BadRequestException("Only image files can be uploaded.");
        }

        try {
            Map<?, ?> uploadResult = cloudinary.uploader().upload(
                    file.getBytes(),
                    ObjectUtils.asMap("folder", IMAGE_FOLDER)
            );
            Object secureUrl = uploadResult.get("secure_url");
            if (!(secureUrl instanceof String url) || url.isBlank()) {
                throw new IllegalStateException("Cloudinary did not return a secure image URL.");
            }
            return url.replaceFirst(UPLOAD_PATH, UPLOAD_PATH + "f_auto,q_auto/");
        } catch (IOException error) {
            throw new IllegalStateException("Could not upload the image to Cloudinary.", error);
        }
    }

    public void deleteImage(String imageUrl) {
        String publicId = extractPublicId(imageUrl);
        if (publicId == null) return;

        try {
            cloudinary.uploader().destroy(publicId, ObjectUtils.emptyMap());
        } catch (IOException error) {
            throw new IllegalStateException("Could not delete the image from Cloudinary.", error);
        }
    }

    static void rejectInlineImageData(String imageUrl) {
        if (imageUrl != null && imageUrl.regionMatches(true, 0, "data:image/", 0, "data:image/".length())) {
            throw new BadRequestException("Upload images through the image upload endpoint instead of sending image data.");
        }
    }

    String extractPublicId(String imageUrl) {
        if (imageUrl == null || imageUrl.isBlank()) return null;

        try {
            URI uri = URI.create(imageUrl.trim());
            if (!"res.cloudinary.com".equalsIgnoreCase(uri.getHost())) return null;

            String[] segments = uri.getPath().split("/");
            int uploadIndex = -1;
            for (int index = 1; index < segments.length; index++) {
                if ("upload".equals(segments[index])) {
                    uploadIndex = index;
                    break;
                }
            }
            if (uploadIndex < 2 ||
                    !cloudName.equals(segments[1]) ||
                    !"image".equals(segments[uploadIndex - 1])) {
                return null;
            }

            int publicIdStart = uploadIndex + 1;
            if (publicIdStart < segments.length && "f_auto,q_auto".equals(segments[publicIdStart])) {
                publicIdStart++;
            }
            if (publicIdStart < segments.length && segments[publicIdStart].matches("v\\d+")) {
                publicIdStart++;
            }
            if (publicIdStart >= segments.length) return null;

            String publicId = Arrays.stream(segments, publicIdStart, segments.length)
                    .filter(segment -> !segment.isBlank())
                    .collect(Collectors.joining("/"));
            int extensionIndex = publicId.lastIndexOf('.');
            if (extensionIndex > publicId.lastIndexOf('/')) {
                publicId = publicId.substring(0, extensionIndex);
            }
            return publicId.startsWith(IMAGE_FOLDER + "/") ? publicId : null;
        } catch (IllegalArgumentException error) {
            return null;
        }
    }
}
